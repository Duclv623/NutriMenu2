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
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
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

    private List<DishSolverDto> fetchCandidatesForSolver(Long userId, BigDecimal maxGi, Set<MedicalTag> contraindications,
            Set<Long> excludedDishIds, Set<MealSlot> requiredMealSlots, boolean generalReference,
            boolean type2Reference, boolean teamRecipe) {
        try {
            List<DishSolverDto> dishes = restClient.post()
                    .uri(DISHES_PATH + "/candidates")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new CandidateFilter(userId, maxGi, contraindications, excludedDishIds, requiredMealSlots,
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
        requireMealGroups(eligible);
        return eligible;
    }

    static void requireMealGroups(List<DishSolverDto> dishes) {
        var counts = dishes.stream().collect(java.util.stream.Collectors.groupingBy(
                DishSolverDto::getRole, java.util.stream.Collectors.mapping(DishSolverDto::getDishId,
                        java.util.stream.Collectors.toSet())));
        var missing = new java.util.ArrayList<String>();
        if (counts.getOrDefault(DishRole.MAIN_STARCH, Set.of()).size() < 1) missing.add("tinh bột");
        if (counts.getOrDefault(DishRole.PROTEIN_DISH, Set.of()).size() < 3) missing.add("món đạm (cần 3 món khác nhau)");
        if (counts.getOrDefault(DishRole.VEGGIE_DISH, Set.of()).size() < 3) missing.add("món rau (cần 3 món khác nhau)");
        if (counts.getOrDefault(DishRole.SNACK, Set.of()).size() < 1) missing.add("bữa phụ");
        if (!missing.isEmpty()) throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Thiếu món đủ dữ liệu dinh dưỡng, GI ≤ 50 và GL theo khẩu phần sau khi lọc theo hồ sơ và lịch ăn. Nhóm còn thiếu gồm "
                + String.join(", ", missing) + ".");
    }

    public Optional<DishSolverDto> findDishById(Long dishId, Long userId, boolean activeOnly) {
        try {
            DishSolverDto dish = restClient.get()
                    .uri(builder -> builder.path(DISHES_PATH + "/{id}/solver-dto")
                            .queryParamIfPresent("userId", Optional.ofNullable(userId))
                            .queryParam("activeOnly", activeOnly)
                            .build(dishId))
                    .retrieve()
                    .body(DishSolverDto.class);
            if (dish == null) {
                throw new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Food Catalog không trả về thông tin món ăn.");
            }
            return Optional.of(dish);
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        } catch (RestClientException e) {
            throw catalogFailure(e);
        }
    }

    public List<JsonNode> foods(String authorization) {
        try {
            var foods = restClient.get().uri("/api/foods").header("Authorization", authorization)
                    .retrieve().body(new ParameterizedTypeReference<List<JsonNode>>() {});
            if (foods == null) throw new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Thiếu danh sách món ăn");
            return foods;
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
        if (error instanceof ResourceAccessException) {
            return new OptimizerBusinessException(HttpStatus.SERVICE_UNAVAILABLE, "Không kết nối được với Food Catalog.");
        }
        return new OptimizerBusinessException(HttpStatus.BAD_GATEWAY, "Food Catalog trả về lỗi khi lấy dữ liệu món ăn.");
    }

    private record CandidateFilter(
            Long userId,
            BigDecimal maxGiAllowed,
            Set<MedicalTag> excludedMedicalTags,
            Set<Long> excludedRecentDishIds,
            Set<MealSlot> requiredMealSlots,
            boolean generalReference,
            boolean type2Reference, boolean teamRecipe) {
    }
}
