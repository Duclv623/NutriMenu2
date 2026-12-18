package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.client.MealAccountClient.*;
import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.dto.response.*;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.mapper.MealPlanMapper;
import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import java.util.*;
import java.util.stream.Collectors;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.math.BigDecimal;
import static org.springframework.http.HttpStatus.*;

@Service
@RequiredArgsConstructor
@Transactional
public class PersonalMealPlanService {
    private final MealAccountClient accounts;
    private final FoodCatalogIntegrationClient catalog;
    private final MealOptimizerService optimizer;
    private final CheckedMealChangeService changes;
    private final MealPlanRepository plans;
    private final MealPlanMapper mapper;
    private final JdbcTemplate jdbc;
    private final Validator validator;
    private static final Map<String, String> ALLERGIES = Map.of("Hải sản", "ALLERGEN_SEAFOOD", "Trứng", "ALLERGEN_EGG",
            "Sữa", "ALLERGEN_DAIRY", "Đậu nành", "ALLERGEN_SOY", "Đậu phộng", "ALLERGEN_PEANUT",
            "Cá", "ALLERGEN_FISH", "Hạt", "ALLERGEN_NUT", "Lúa mì", "ALLERGEN_WHEAT");


    // Serializes concurrent public plan writes, including creation before a plan row exists.
    MealAccount accountForUpdate(String token) {
        var account = accounts.account(token);
        jdbc.query("select pg_advisory_xact_lock(?)", rs -> {}, account.serviceUserId());
        return account;
    }

    @Transactional(readOnly = true)
    public List<PersonalMealPlanResponseDTO> list(String token) {
        var account = accounts.account(token);
        return plans.findByUserIdOrderByPlanDateDesc(account.serviceUserId(), Pageable.unpaged())
                .map(plan -> mapper.toResponse(account, MealPlanResponse.fromEntity(plan, null, List.of()))).getContent();
    }

    @Transactional(readOnly = true)
    public List<PersonalMealPlanResponseDTO> inRange(MealAccount account, LocalDate from, LocalDate to) {
        return plans.findByUserIdAndPlanDateBetweenOrderByPlanDateAsc(account.serviceUserId(), from, to).stream()
                .map(plan -> mapper.toResponse(account, MealPlanResponse.fromEntity(plan, null, List.of()))).toList();
    }

    public record GenerationOptions(List<String> ids, Map<String, LocalDate> conflicts) {}

    @Transactional(readOnly = true)
    public GenerationOptions generationOptions(String token, long profileVersion, LocalDate date) {
        var account = accounts.account(token);
        var profile = account.profile();
        eligible(profile, profileVersion);
        var defaults = GenerateDailyMealRequest.builder().build();
        var candidates = catalog.combinedType2Candidates(account.serviceUserId(), defaults.getMaxGiAllowed(),
                        allergyTags(profile), exclusions(token, profile), EnergyBand.forKcal(profile.weightEnergy().targetKcal()).slots(),
                        !profile.excludedFoods().isEmpty());
        var conflicts = new HashMap<String, LocalDate>();
        if (date != null) {
            var neighbors = MealRepetitionPolicy.load(plans, account.serviceUserId(), date, 1).around(date);
            neighbors.dates().forEach((day, ids) ->
                    ids.forEach(id -> conflicts.putIfAbsent(id.toString(), day)));
        }
        var ids = candidates.stream().map(d -> d.getDishId().toString())
                .filter(id -> !conflicts.containsKey(id)).distinct().toList();
        return new GenerationOptions(ids, conflicts);
    }

    public List<PersonalMealPlanResponseDTO> generate(String token, GenerateMealPlanRequestDTO request) {
        var account = accountForUpdate(token);
        var profile = account.profile();
        eligible(profile, request.profileVersion());
        long userId = account.serviceUserId();
        var history = MealRepetitionPolicy.forGeneration(plans, userId, request.date(), request.days(), request.includeDishId());
        // Use recipes with quantified ingredients for free-text exclusions.
        boolean teamOnly = !profile.excludedFoods().isEmpty();

        // User Service already applied activity, weight goal and pace to this estimate.
        int kcal = profile.weightEnergy().targetKcal();
        var band = EnergyBand.forKcal(kcal);
        var tags = allergyTags(profile);
        tags.add(MedicalTag.HIGH_GI);
        tags.add(MedicalTag.HIGH_GL);
        var daily = GenerateDailyMealRequest.builder()
                .planDate(request.date()).sourceProfileVersion(profile.version())
                .generalReference(true).combinedType2(true).teamRecipe(teamOnly)
                .patientContraindications(tags).excludedDishIds(exclusions(token, profile))
                .includeDishId(request.includeDishId())
                .templateCode(band.templateCode()).targetCaloriesKcal(BigDecimal.valueOf(kcal))
                .targetNetCarbG(band.carbG(kcal))
                .targetProteinG(band.proteinG(kcal)).targetFatG(band.fatG(kcal))
                .build();
        if (!validator.validate(daily).isEmpty())
            throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Mục tiêu trong hồ sơ nằm ngoài phạm vi hỗ trợ.");

        var results = request.days() == 7
                ? optimizer.generateWeeklyMealPlans(userId, daily, history)
                : List.of(optimizer.generateOptimalDailyMealPlan(userId, daily, history));
        recheckProfile(token, profile);
        return results.stream().map(plan -> mapper.toResponse(account, plan)).toList();
    }

    public PersonalMealPlanResponseDTO change(String token, long id, SwapMealRequestDTO request, boolean preview) {
        var account = accountForUpdate(token);
        var plan = mapper.toResponse(account, optimizer.getMealPlanDetail(account.serviceUserId(), id));
        version(plan, request.baseVersion());
        eligible(account.profile(), request.profileVersion());
        if (!"COMBINED_TYPE2".equals(plan.planningMode()))
            throw new OptimizerBusinessException(CONFLICT, "Thực đơn cũ chỉ hỗ trợ xem và ghi nhật ký. Hãy tạo thực đơn mới để đổi món.");
        if (plan.profileVersion() != request.profileVersion() || plan.target() == null
                || plan.target().compareTo(BigDecimal.valueOf(account.profile().weightEnergy().targetKcal())) != 0)
            throw new OptimizerBusinessException(CONFLICT, "Hồ sơ đã thay đổi từ lúc tạo thực đơn");
        double scaled = request.servingMultiplier() * 2;
        if (scaled != Math.rint(scaled)) throw new OptimizerBusinessException(BAD_REQUEST, "Khẩu phần phải theo bước nửa suất");
        if (!preview && (request.previewSignature() == null || request.previewSignature().isBlank()))
            throw new OptimizerBusinessException(BAD_REQUEST, "Cần xem trước phương án trước khi xác nhận");
        var input = CheckedMealChangeRequest.builder().expectedVersion(request.baseVersion() - 1)
                .itemId(numericId(request.itemId())).newDishId(numericId(request.dishId())).newServingScaledX2((int) scaled)
                .contraindications(allergyTags(account.profile())).excludedDishIds(exclusions(token, account.profile()))
                .previewSignature(request.previewSignature()).build();
        var result = preview ? changes.preview(account.serviceUserId(), id, input) : changes.apply(account.serviceUserId(), id, input);
        if (!result.isValidationPassed()) throw new OptimizerBusinessException(BAD_GATEWAY, "Thay đổi chưa được xác nhận");
        recheckProfile(token, account.profile());
        return mapper.toResponse(account, result);
    }

    public PersonalMealPlanResponseDTO lock(String token, long id, long item, LockMealRequestDTO request) {
        var account = accountForUpdate(token);
        var plan = optimizer.getMealPlanDetail(account.serviceUserId(), id);
        version(mapper.toResponse(account, plan), request.baseVersion());
        return mapper.toResponse(account, optimizer.toggleMealItemLock(account.serviceUserId(), id, item, request.locked()));
    }

    public void delete(String token, long id) {
        optimizer.deleteMealPlan(accountForUpdate(token).serviceUserId(), id);
    }

    public void complete(String token, MealLogRequestDTO request) {
        String[] ids = request.key().split(":", -1);
        if (ids.length != 2) throw new OptimizerBusinessException(BAD_REQUEST, "Mã thực đơn/món không hợp lệ");
        optimizer.updateMealItemStatus(accountForUpdate(token).serviceUserId(), numericId(ids[0]), numericId(ids[1]),
                request.completed() ? MealItemStatus.COMPLETED : MealItemStatus.PLANNED);
    }

    @Transactional(readOnly = true)
    public JsonNode snapshot(String token, Long id, LocalDate planDate) {
        var account = accounts.account(token);
        if (id == null || (planDate != null && !plans.existsByIdAndUserIdAndPlanDate(id, account.serviceUserId(), planDate))) {
            var day = planDate != null ? planDate : LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
            id = plans.findFirstByUserIdAndPlanDateOrderByIdDesc(account.serviceUserId(), day)
                    .orElseThrow(() -> new OptimizerBusinessException(NOT_FOUND, "Chưa có thực đơn ngày " + day)).getId();
        }
        var saved = optimizer.getMealPlanDetail(account.serviceUserId(), id);
        var plan = mapper.toResponse(account, saved);
        if (plan.items().isEmpty() || !Set.of("OPTIMAL", "FEASIBLE").contains(plan.solverStatus()))
            throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Thực đơn chưa có kết quả sử dụng được");
        Map<String, JsonNode> dishes = new HashMap<>();
        plan.items().forEach(item -> dishes.computeIfAbsent(item.dishId(), key -> catalog.food(token, key)));
        return mapper.snapshot(account.profile(), plan, dishes, saved);
    }

    private static long numericId(String text) {
        try {
            long id = Long.parseLong(text);
            if (id > 0) return id;
        } catch (NumberFormatException ignored) { }
        throw new OptimizerBusinessException(BAD_REQUEST, "Mã tài nguyên không hợp lệ");
    }

    void eligible(Profile profile, long version) {
        if (profile.version() != version) throw new OptimizerBusinessException(CONFLICT, "Hồ sơ đã thay đổi; hãy tải lại");
        if (!profile.confirmed() || !profile.stableType2Only() || profile.age() < 18 || profile.pregnant() || profile.specialDiet())
            throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Chỉ hỗ trợ người trưởng thành đã xác nhận đái tháo đường típ 2 ổn định, không có bệnh kèm, không mang thai và không cần chế độ ăn đặc biệt. Hãy hỏi bác sĩ nếu chưa rõ.");
        var energy = profile.weightEnergy();
        if (energy == null || energy.targetKcal() < 1200 || energy.targetKcal() > 3500)
            throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT,
                    "Chưa có mức năng lượng phù hợp để tạo thực đơn. Hãy kiểm tra số đo, mức vận động và mục tiêu trong hồ sơ hoặc hỏi chuyên gia dinh dưỡng.");
    }

    private void recheckProfile(String token, Profile expected) {
        var current = accounts.account(token).profile();
        eligible(current, expected.version());
        if (!current.weightEnergy().equals(expected.weightEnergy()))
            throw new OptimizerBusinessException(CONFLICT, "Mục tiêu năng lượng đã thay đổi. Hãy tải lại hồ sơ.");
    }

    private void version(PersonalMealPlanResponseDTO plan, long expected) {
        if (plan.version() != expected) throw new OptimizerBusinessException(CONFLICT, "Thực đơn đã thay đổi; hãy tải lại");
    }

    Set<MedicalTag> allergyTags(Profile profile) {
        Set<MedicalTag> tags = new HashSet<>();
        for (String allergy : profile.allergies()) {
            String tag = ALLERGIES.getOrDefault(allergy, allergy);
            if (!ALLERGIES.containsValue(tag)) throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Chưa ánh xạ được dị ứng: " + allergy);
            tags.add(MedicalTag.valueOf(tag));
        }
        if (tags.contains(MedicalTag.ALLERGEN_SEAFOOD)) tags.add(MedicalTag.ALLERGEN_FISH);
        return tags;
    }

    Set<Long> exclusions(String token, Profile profile) {
        Set<Long> result = new LinkedHashSet<>();
        if (profile.excludedFoods().isEmpty()) return result;
        var dishes = catalog.foods(token).stream()
                .filter(d -> ("NHOM_RECIPE".equals(d.path("nutritionBasis").asText())
                        && "type2".equals(d.path("catalogUse").asText()))
                        || ("INGREDIENT_SUM_PER_SERVING".equals(d.path("nutritionBasis").asText())
                        && "estimate".equals(d.path("catalogUse").asText())))
                .toList();
        for (String restriction : profile.excludedFoods()) {
            boolean unaccented = restriction.chars().allMatch(c -> c < 128);
            Set<String> words = words(restriction, unaccented);
            boolean matched = false;
            for (JsonNode dish : dishes) {
                List<String> names = new ArrayList<>(); names.add(dish.path("nameVi").asText());
                dish.path("recipeBreakdown").forEach(i -> names.add(i.path("ingredientNameVi").asText()));
                if (!words.isEmpty() && names.stream().anyMatch(name -> words(name, unaccented).containsAll(words))) {
                    result.add(dish.path("id").asLong()); matched = true;
                }
            }
            if (!matched) throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Chưa nhận diện được mục không ăn: " + restriction);
        }
        dishes.forEach(d -> { if (d.path("recipeBreakdown").isEmpty()) result.add(d.path("id").asLong()); });
        return result;
    }

    private Set<String> words(String value, boolean unaccented) {
        String text = value.toLowerCase(Locale.ROOT);
        if (unaccented) text = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").replace('đ', 'd');
        return Arrays.stream(text.split("[^\\p{L}]+")).filter(s -> !s.isEmpty()).collect(Collectors.toSet());
    }

}
