package com.example.mealoptimizerservice.client;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.entity.enums.DishRole;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import tools.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

@Slf4j
@Component
public class FoodCatalogIntegrationClient {

    private static final String DISHES_PATH = "/api/v1/internal/dishes";

    private final RestClient restClient;

    public FoodCatalogIntegrationClient(@Value("${app.services.food-catalog-url}") String foodCatalogUrl) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(2_000);
        requestFactory.setReadTimeout(3_000);
        this.restClient = RestClient.builder()
                .baseUrl(foodCatalogUrl)
                .requestFactory(requestFactory)
                .build();
    }

    public List<DishSolverDto> fetchCandidatesForSolver(
            Long userId, BigDecimal maxGi, Set<MedicalTag> contraindications,
            Set<Long> excludedDishIds, Set<MealSlot> requiredMealSlots) {
        return fetchCandidatesForSolver(userId, maxGi, contraindications, excludedDishIds, requiredMealSlots,
                false, false, false);
    }

    List<DishSolverDto> fetchCandidatesForSolver(Long userId, BigDecimal maxGi, Set<MedicalTag> contraindications,
            Set<Long> excludedDishIds, Set<MealSlot> requiredMealSlots, boolean generalReference,
            boolean type2Reference, boolean teamRecipe) {
        try {
            List<DishSolverDto> dishes = restClient.post()
                    .uri(DISHES_PATH + "/candidates")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new CandidateFilter(userId, maxGi, contraindications, excludedDishIds,
                            requiredMealSlots.stream().map(MealSlot::catalogSlot).collect(java.util.stream.Collectors.toSet()),
                            generalReference, type2Reference, teamRecipe))
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<DishSolverDto>>() {});
            if (dishes == null) {
                throw new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Food Catalog không trả về danh sách món ăn.");
            }
            return dishes;
        } catch (RestClientException e) {
            throw catalogFailure(e);
        }
    }

    public List<DishSolverDto> combinedType2Candidates(Long userId, BigDecimal maxGi, Set<MedicalTag> tags,
            Set<Long> excludedIds, Set<MealSlot> slots, boolean teamOnly) {
        if (maxGi == null)
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT, "Thiếu ngưỡng GI của thực đơn típ 2.");
        Set<MedicalTag> allergies = java.util.EnumSet.noneOf(MedicalTag.class);
        for (MedicalTag tag : tags) {
            if (tag.name().startsWith("ALLERGEN_")) allergies.add(tag);
            else if (tag != MedicalTag.HIGH_GI && tag != MedicalTag.HIGH_GL)
                throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                        "Hai nguồn món chưa đủ dữ liệu để kiểm tra nhãn " + tag + ".");
        }
        var candidates = new java.util.ArrayList<>(fetchCandidatesForSolver(userId, maxGi, allergies,
                excludedIds, slots, true, true, true));
        if (!teamOnly && allergies.isEmpty())
            candidates.addAll(fetchCandidatesForSolver(userId, maxGi, Set.of(), excludedIds, slots, true, true, false));
        var eligible = candidates.stream()
                .filter(d -> d.supportsType2(maxGi) && !excludedIds.contains(d.getDishId()))
                .filter(d -> slots.stream().anyMatch(d::fitsType2Slot))
                .toList();
        requireMealGroups(eligible, slots, maxGi, teamOnly || !allergies.isEmpty()
                ? "Hãy kiểm tra danh sách dị ứng và thực phẩm không ăn trong hồ sơ. Chỉ sửa nếu đã nhập sai."
                : "Hãy kiểm tra mục tiêu trong hồ sơ hoặc thử lại sau khi danh mục được bổ sung.");
        return eligible;
    }

    public static void requireMealGroups(List<DishSolverDto> dishes, Set<MealSlot> slots) {
        requireMealGroups(dishes, slots, BigDecimal.valueOf(55), "");
    }

    private static void requireMealGroups(List<DishSolverDto> dishes, Set<MealSlot> slots, BigDecimal maxGi, String advice) {
        var missing = new java.util.ArrayList<String>();
        if (dishes.stream().noneMatch(d -> d.getRole() == DishRole.COMPOSITE_DISH
                && d.fitsType2Slot(MealSlot.BREAKFAST))) missing.add("món bữa sáng");
        if (!coversMainMeals(dishes, DishRole.MAIN_STARCH)) missing.add("tinh bột");
        if (!coversMainMeals(dishes, DishRole.PROTEIN_DISH)) missing.add("món đạm (cần 2 món khác nhau)");
        if (!coversMainMeals(dishes, DishRole.VEGGIE_DISH)) missing.add("món rau (cần 2 món khác nhau)");
        long snacks = slots.stream().filter(MealSlot::isSnack).count();
        if (dishes.stream().filter(d -> d.fitsType2Slot(MealSlot.AFTERNOON_SNACK))
                .map(DishSolverDto::getDishId).distinct().count() < snacks)
            missing.add("bữa phụ (cần " + snacks + " món riêng)");
        if (!missing.isEmpty()) throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                ("Thiếu món đủ điều kiện cho các nhóm " + String.join(", ", missing)
                        + ". Món cần có đủ dữ liệu dinh dưỡng, GI ≤ " + maxGi.stripTrailingZeros().toPlainString()
                        + " và GL theo khẩu phần. " + advice).strip());
    }

    private static boolean coversMainMeals(List<DishSolverDto> dishes, DishRole role) {
        var mains = dishes.stream().filter(d -> d.getRole() == role)
                .filter(d -> d.fitsType2Slot(MealSlot.LUNCH) || d.fitsType2Slot(MealSlot.DINNER)).toList();
        return mains.stream().anyMatch(d -> d.fitsType2Slot(MealSlot.LUNCH))
                && mains.stream().anyMatch(d -> d.fitsType2Slot(MealSlot.DINNER))
                && (role == DishRole.MAIN_STARCH || mains.stream().map(DishSolverDto::getDishId).distinct().count() >= 2);
    }

    public List<JsonNode> shoppingRecipes(String authorization, Set<String> ids) {
        List<JsonNode> recipes = new java.util.ArrayList<>();
        var all = List.copyOf(ids);
        try {
            for (int i = 0; i < all.size(); i += 100) {
                var batch = all.subList(i, Math.min(i + 100, all.size()));
                var rows = restClient.get().uri("/api/foods/shopping-recipes?ids={ids}", String.join(",", batch))
                        .header("Authorization", authorization).retrieve().body(new ParameterizedTypeReference<List<JsonNode>>() {});
                if (rows == null) throw new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Thiếu dữ liệu công thức");
                recipes.addAll(rows);
            }
            return recipes;
        } catch (RestClientException e) {
            throw catalogFailure(e);
        }
    }

    private record PlanningExclusions(Set<Long> dishIds, Set<String> unmatched) {}

    public Set<Long> planningExclusions(Set<String> entries) {
        try {
            var result = restClient.post().uri(DISHES_PATH + "/exclusions")
                    .contentType(MediaType.APPLICATION_JSON).body(entries).retrieve().body(PlanningExclusions.class);
            if (result == null || result.dishIds() == null || result.unmatched() == null)
                throw new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Thiếu dữ liệu đối chiếu món không ăn.");
            if (!result.unmatched().isEmpty())
                throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                        "Chưa nhận diện được mục không ăn " + String.join(", ", result.unmatched())
                                + ". Hãy kiểm tra tên nguyên liệu và tách từng mục bằng dấu phẩy trong hồ sơ.");
            return result.dishIds();
        } catch (RestClientException e) {
            throw catalogFailure(e);
        }
    }

    public JsonNode food(String authorization, String id) {
        try {
            return restClient.get().uri("/api/foods/{id}?historical=true", id).header("Authorization", authorization)
                    .retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            throw catalogFailure(e);
        }
    }

    private OptimizerBusinessException catalogFailure(RestClientException error) {
        log.warn("Food Catalog request failed ({})", error.getClass().getSimpleName());
        if (error instanceof ResourceAccessException
                || (error instanceof org.springframework.web.client.RestClientResponseException response
                    && response.getStatusCode().is5xxServerError())) {
            return new OptimizerBusinessException(HttpStatus.SERVICE_UNAVAILABLE, "Không kết nối được với Food Catalog.");
        }
        return new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Food Catalog trả về lỗi khi lấy dữ liệu món ăn.");
    }

    private record CandidateFilter(
            Long userId,
            BigDecimal maxGiAllowed,
            Set<MedicalTag> excludedMedicalTags,
            Set<Long> excludedRecentDishIds,
            Set<MealSlot.CatalogSlot> requiredMealSlots,
            boolean generalReference,
            boolean type2Reference, boolean teamRecipe) {
    }
}
