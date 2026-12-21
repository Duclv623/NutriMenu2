package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.*;
import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.dto.request.MealEditPolicy;
import com.example.mealoptimizerservice.dto.request.RepeatConfirmation;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO.Nutrition;
import com.example.mealoptimizerservice.entity.MealPlanItem;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.Collator;
import java.text.Normalizer;
import java.util.*;
import java.util.function.BiPredicate;
import static org.springframework.http.HttpStatus.*;

@Service
@RequiredArgsConstructor
public class ReplacementService {
    private final MealAccountClient accounts;
    private final PersonalMealPlanService meals;
    private final MealPlanRepository plans;
    private final FoodCatalogIntegrationClient catalog;

    public record Intent(Boolean keepDish, Boolean replaceDish, Boolean wholeDay,
                         @Positive BigDecimal requestedServings, @Positive BigDecimal servingFactor,
                         @Min(-1) @Max(1) Integer servingDirection,
                         @Size(max=6) Map<String, @NotNull @Min(-1) @Max(1) Integer> nutrientDirections,
                         @Size(max=30) List<@NotBlank @Size(max=100) String> preferredTerms,
                         @Size(max=30) List<@NotBlank @Size(max=100) String> excludedTerms) {
        public Intent {
            keepDish = Boolean.TRUE.equals(keepDish);
            replaceDish = Boolean.TRUE.equals(replaceDish);
            wholeDay = Boolean.TRUE.equals(wholeDay);
            if (preferredTerms == null) preferredTerms = List.of();
            if (excludedTerms == null) excludedTerms = List.of();
            if (nutrientDirections == null) nutrientDirections = Map.of();
        }
    }
    public record Request(@Positive long baseVersion, @PositiveOrZero long profileVersion, @Positive Long itemId,
                          @NotNull @Valid Intent intent) {}
    public record Option(String itemId, String dishId, String name, List<BigDecimal> portions,
                         BigDecimal amount, Nutrition nutrition, BigDecimal difference, Map<String, BigDecimal> energyByPortion,
                         boolean disliked, boolean favorite, RepeatConfirmation repeat) {}

    private static final Comparator<Option> ORDER = Comparator.comparing((Option o) -> o.repeat() != null)
            .thenComparing(Option::disliked)
            .thenComparing(o -> !o.favorite())
            .thenComparing(Option::difference)
            .thenComparing(Option::name, Collator.getInstance(Locale.forLanguageTag("vi")));

    @Transactional(readOnly = true)
    public List<Option> options(String token, long planId, Request request) {
        var account = accounts.account(token);
        var plan = plans.findById(planId).filter(p -> p.getUserId().equals(account.serviceUserId()))
                .orElseThrow(() -> new OptimizerBusinessException(NOT_FOUND, "Không tìm thấy thực đơn."));
        meals.eligible(account.profile(), request.profileVersion());
        if (!plan.isCombinedType2() || !plan.isGeneralReference() || !Boolean.TRUE.equals(plan.getChangePolicyRecorded())
                || plan.getTargetCaloriesKcal() == null
                || plan.getTargetCaloriesKcal().compareTo(BigDecimal.valueOf(account.profile().weightEnergy().targetKcal())) != 0
                || plan.getVersion() + 1 != request.baseVersion()
                || !Objects.equals(plan.getSourceProfileVersion(), request.profileVersion()))
            throw new OptimizerBusinessException(CONFLICT, "Hãy tải lại thực đơn hoặc tạo mới theo hồ sơ hiện tại.");
        var activeItems = plan.getItems().stream().filter(i -> i.getStatus() != MealItemStatus.SKIPPED).toList();
        var targets = activeItems.stream().filter(i -> request.itemId() == null || i.getId().equals(request.itemId()))
                .filter(i -> !Boolean.TRUE.equals(i.getIsLocked()) && i.getStatus() != MealItemStatus.COMPLETED).toList();
        if (targets.isEmpty()) return List.of();
        var neighbors = MealRepetitionPolicy.load(plans, account.serviceUserId(), plan.getPlanDate(), 1)
                .around(plan.getPlanDate());
        var tags = meals.allergyTags(account.profile());
        var policy = new MealEditPolicy(plan.getVersion(), meals.exclusions(account.profile()), tags)
                .withRecordedFilters(plan);
        // Use the same catalog, saved policy and serving increments as the signed preview.
        var candidates = catalog.combinedType2Candidates(account.serviceUserId(), plan.getMaxGiAllowed(),
                policy.contraindications(), policy.excludedDishIds(), EnergyBand.forTemplate(plan.getTemplateCode()).slots(), plan.isTeamRecipe());
        var byId = new HashMap<Long, DishSolverDto>();
        candidates.forEach(d -> byId.putIfAbsent(d.getDishId(), d));
        var result = new ArrayList<Option>();
        for (var target : targets) result.addAll(rank(target, candidates, request.intent(), activeItems,
                tags.contains(MedicalTag.ALLERGEN_SEAFOOD),
                (dish, half) -> dayAllows(plan, target, dish, half, byId), neighbors));
        result.sort(ORDER);
        return result;
    }

    static List<Option> rank(MealPlanItem target, List<DishSolverDto> dishes, Intent intent,
                             Collection<MealPlanItem> items, boolean avoidFish) {
        return rank(target, dishes, intent, items, avoidFish, (dish, half) -> true);
    }

    static List<Option> rank(MealPlanItem target, List<DishSolverDto> dishes, Intent intent,
                             Collection<MealPlanItem> items, boolean avoidFish,
                             BiPredicate<DishSolverDto, Integer> allowedPortion) {
        return rank(target, dishes, intent, items, avoidFish, allowedPortion, null);
    }

    private static List<Option> rank(MealPlanItem target, List<DishSolverDto> dishes, Intent intent,
                             Collection<MealPlanItem> items, boolean avoidFish,
                             BiPredicate<DishSolverDto, Integer> allowedPortion, MealRepetitionPolicy.Neighbors neighbors) {
        var options = new ArrayList<Option>();
        var original = nutrition(target);
        for (var dish : dishes) {
            boolean same = dish.getDishId().equals(target.getDishId());
            if (dish.getRole() != target.getDishRole() || !dish.fitsType2Slot(target.getMealSlot())
                    || (intent.keepDish() && !same) || (intent.replaceDish() && same)) continue;
            if (dish.getRole() != DishRole.MAIN_STARCH && items.stream().anyMatch(item ->
                    !Objects.equals(item.getId(), target.getId()) && dish.getDishId().equals(item.getDishId()))) continue;
            var names = new ArrayList<String>();
            names.add(dish.getNameVi());
            if (dish.getRawIngredientsPerServing() != null)
                dish.getRawIngredientsPerServing().values().forEach(i -> names.add(i.getIngredientNameVi()));
            if ((avoidFish && matches(names, "cá"))
                    || !intent.preferredTerms().stream().allMatch(term -> matches(names, term))
                    || (!intent.excludedTerms().isEmpty() && (names.size() == 1
                    || intent.excludedTerms().stream().anyMatch(term -> matches(names, term))))) continue;

            var portions = new ArrayList<BigDecimal>();
            var energyByPortion = new LinkedHashMap<String, BigDecimal>();
            Option closest = null;
            for (int half = Math.max(1, dish.getMinServingX2()); half <= Math.min(6, dish.getMaxServingX2()); half++) {
                if (!dish.allowsType2Portion(target.getMealSlot(), half)) continue;
                var amount = BigDecimal.valueOf(half).divide(BigDecimal.TWO);
                var old = target.getServingMultiplier();
                var requested = intent.requestedServings();
                if (requested == null && intent.servingFactor() != null) requested = old.multiply(intent.servingFactor());
                if ((same && amount.compareTo(old) == 0) || (requested != null && amount.compareTo(requested) != 0)
                        || (intent.servingDirection() != null && amount.compareTo(old) != intent.servingDirection())) continue;
                if (!allowedPortion.test(dish, half)) continue;
                var preview = new MealPlanItem();
                CheckedMealChangeService.writeItem(preview, dish, half);
                var next = nutrition(preview);
                if (!directionsMatch(intent, original, next, items)) continue;
                portions.add(amount);
                energyByPortion.put(amount.toPlainString(), next.energyKcal());
                var difference = original.energyKcal() != null && next.energyKcal() != null
                        ? next.energyKcal().subtract(original.energyKcal()).abs() : amount.subtract(old).abs().movePointRight(2);
                if (closest == null || difference.compareTo(closest.difference()) < 0)
                    closest = new Option(target.getId().toString(), dish.getDishId().toString(), dish.getNameVi(),
                            portions, amount, next, difference, energyByPortion,
                            dish.getPreference() == DishSolverDto.Preference.DISLIKE,
                            dish.getPreference() == DishSolverDto.Preference.FAVORITE,
                            neighbors == null ? null : neighbors.repeat(target.getDishId(), dish.getDishId()));
            }
            if (closest != null) options.add(closest);
        }
        options.sort(ORDER);
        return options;
    }

    static boolean dayAllows(com.example.mealoptimizerservice.entity.MealPlan plan, MealPlanItem target,
                             DishSolverDto replacement, int half, Map<Long, DishSolverDto> byId) {
        BigDecimal exactEnergy = BigDecimal.ZERO;
        BigDecimal energy = BigDecimal.ZERO, gl = BigDecimal.ZERO;
        BigDecimal sodium = BigDecimal.ZERO, cholesterol = BigDecimal.ZERO;
        var proteinGroups = EnumSet.of(IngredientGroup.PORK, IngredientGroup.BEEF, IngredientGroup.POULTRY,
                IngredientGroup.FISH_SEAFOOD, IngredientGroup.SOY_TOFU);
        var seen = new HashSet<String>();
        for (var item : plan.getItems()) {
            if (item.getStatus() == MealItemStatus.SKIPPED) continue;
            boolean changed = Objects.equals(item.getId(), target.getId());
            var dish = changed ? replacement : byId.get(item.getDishId());
            int portions = changed ? half : item.getServingScaledX2();
            if (dish == null || !dish.supportsType2(plan.getMaxGiAllowed()) || dish.getRole() != item.getDishRole()
                    || !dish.allowsType2Portion(item.getMealSlot(), portions)) return false;
            if (proteinGroups.contains(dish.getIngredientGroup())
                    && !seen.add(item.getMealSlot() + ":" + dish.getIngredientGroup())) return false;
            var preview = new MealPlanItem();
            CheckedMealChangeService.writeItem(preview, dish, portions);
            if (!changed && !CheckedMealChangeService.sameNutrition(item, preview)) return false;
            exactEnergy = exactEnergy.add(dish.exactEnergy(portions));
            energy = energy.add(preview.getSnapshotCaloriesKcal());
            gl = gl.add(preview.getSnapshotGl());
            sodium = sodium.add(preview.getSnapshotSodiumMg());
            cholesterol = cholesterol.add(preview.getSnapshotCholesterolMg());
        }
        return EnergyPolicy.recorded(plan.getEnergyPolicyVersion()).allows(plan.getTargetCaloriesKcal(), exactEnergy, energy)
                && gl.compareTo(BigDecimal.valueOf(80)) <= 0
                && sodium.compareTo(BigDecimal.valueOf(2000)) < 0
                && cholesterol.compareTo(BigDecimal.valueOf(300)) < 0;
    }

    private static Nutrition nutrition(MealPlanItem item) {
        return new Nutrition(item.getSnapshotCaloriesKcal(), item.getSnapshotNetCarbG(), item.getSnapshotProteinG(),
                item.getSnapshotFatG(), item.isFiberUnavailable() ? null : item.getSnapshotFiberG(),
                item.isSodiumUnavailable() ? null : item.getSnapshotSodiumMg());
    }

    private static boolean directionsMatch(Intent intent, Nutrition before, Nutrition after, Collection<MealPlanItem> items) {
        for (var rule : intent.nutrientDirections().entrySet()) {
            String field = rule.getKey();
            var a = nutrient(before, field);
            var b = nutrient(after, field);
            if (a == null || b == null || b.compareTo(a) != rule.getValue()) return false;
            // The unchanged servings cancel in the day delta, unless their nutrient is unknown.
            if (intent.wholeDay() && items.stream().anyMatch(i -> nutrient(nutrition(i), field) == null)) return false;
        }
        return true;
    }

    private static BigDecimal nutrient(Nutrition n, String key) {
        return switch (key) {
            case "energyKcal" -> n.energyKcal();
            case "netCarbG" -> n.netCarbG();
            case "proteinG" -> n.proteinG();
            case "fatG" -> n.fatG();
            case "fiberG" -> n.fiberG();
            case "sodiumMg" -> n.sodiumMg();
            default -> null;
        };
    }

    private static boolean matches(List<String> names, String term) {
        boolean ascii = term.chars().allMatch(c -> c < 128);
        String phrase = words(term, ascii);
        return names.stream().filter(Objects::nonNull).anyMatch(name -> words(name, ascii).contains(phrase));
    }

    private static String words(String value, boolean ascii) {
        String text = Normalizer.normalize(value, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        if (ascii) text = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").replace('đ','d');
        return " " + text.replaceAll("[^\\p{L}\\p{N}]+", " ").strip() + " ";
    }
}
