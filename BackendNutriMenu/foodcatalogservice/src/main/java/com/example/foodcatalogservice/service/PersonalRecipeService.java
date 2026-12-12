package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dao.repository.IngredientRepository;
import com.example.foodcatalogservice.dao.repository.UserFoodPreferenceRepository;
import com.example.foodcatalogservice.dto.request.PersonalRecipeRequest;
import com.example.foodcatalogservice.dto.response.DishDetailResponse;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.DishIngredient;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.enums.CookingMethod;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import com.example.foodcatalogservice.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PersonalRecipeService {
    private final DishRepository dishes;
    private final IngredientRepository ingredients;
    private final UserFoodPreferenceRepository preferences;
    private final NutritionCalculationEngine nutrition;
    private final CatalogMealPolicy meals;

    @Transactional(readOnly = true)
    public DishDetailResponse preview(long userId, PersonalRecipeRequest request) {
        return detail(prepare(newRecipe(userId), request));
    }

    @Transactional
    public DishDetailResponse save(long userId, Long id, PersonalRecipeRequest request) {
        Dish dish = id == null ? newRecipe(userId) : ownedRecipe(userId, id);
        return detail(dishes.save(prepare(dish, request)));
    }

    @Transactional
    public void delete(long userId, long id) {
        Dish dish = ownedRecipe(userId, id);
        dish.setIsActive(false);
        preferences.deleteByDishId(id);
    }

    private Dish ownedRecipe(long userId, long id) {
        return dishes.findById(id)
                .filter(d -> d.isPersonalRecipe() && d.getCreatedByUserId() == userId && Boolean.TRUE.equals(d.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy công thức."));
    }

    private Dish newRecipe(long userId) {
        return Dish.builder().catalogUse("personal").createdByUserId(userId).code("PERSONAL_" + UUID.randomUUID()).build();
    }

    private DishDetailResponse detail(Dish dish) {
        var result = DishDetailResponse.fromEntity(dish, true);
        result.setCatalogUse("personal");
        return result;
    }

    private Dish prepare(Dish dish, PersonalRecipeRequest request) {
        if (request.getCookingMethod() == CookingMethod.AS_TESTED)
            throw invalid("Hãy chọn cách chế biến cho công thức.");
        var ids = new LinkedHashSet<Long>();
        for (var item : request.getRecipeItems()) {
            if (!ids.add(item.ingredientId())) throw invalid("Nguyên liệu bị trùng. Hãy gộp định lượng vào một dòng.");
        }
        Map<Long, Ingredient> available = new HashMap<>();
        for (var ingredient : ingredients.findRecipeIngredientsByIdIn(ids)) {
            available.put(ingredient.getId(), ingredient);
        }
        if (available.size() != ids.size()) throw invalid("Nguyên liệu không có trong danh mục tính dinh dưỡng.");

        dish.setNameVi(request.getNameVi().trim());
        dish.setImageUrl(imageUrl(request.getImageUrl()));
        dish.setHouseholdUnitLabel(request.getHouseholdUnitLabel().trim());
        dish.setDishRole(request.getDishRole());
        dish.setCookingMethod(request.getCookingMethod());
        dish.setRecipeServings(request.getRecipeServings().intValueExact());
        dish.getMealSlots().clear();
        dish.getMealSlots().addAll(meals.validate(request.getMealSlots()));
        dish.getRecipeSteps().clear();
        request.getPreparationSteps().forEach(step -> dish.getRecipeSteps().add(step.trim()));

        // Reuse managed rows so an edit never inserts a duplicate (dish_id, ingredient_id).
        var existing = new HashMap<Long, DishIngredient>();
        dish.getIngredients().removeIf(row -> !ids.contains(row.getIngredient().getId()));
        dish.getIngredients().forEach(row -> existing.put(row.getIngredient().getId(), row));
        int position = 0;
        for (var item : request.getRecipeItems()) {
            var row = existing.get(item.ingredientId());
            if (row == null) {
                row = DishIngredient.builder().dish(dish).ingredient(available.get(item.ingredientId())).build();
                dish.getIngredients().add(row);
            }
            row.setRecipePosition(position++);
            row.setRecipeWeightG(item.rawWeightG());
            row.setIsMainIngredient(Boolean.TRUE.equals(item.mainIngredient()));
            var weight = row.servingWeightG();
            if (weight.compareTo(new BigDecimal("0.01")) < 0 || weight.compareTo(new BigDecimal("9999.99")) > 0)
                throw invalid("Khối lượng mỗi nguyên liệu trong một phần phải từ 0,01 đến 9.999,99 g.");
            // Yield-factor queries can flush new ingredient rows during an edit.
            row.setRawWeightG(weight.setScale(2, RoundingMode.HALF_UP));
        }
        nutrition.computeNutritionAndMedicalTags(dish, dish.getIngredients());
        if (dish.getStandardServingCookedG().precision() > 6 || dish.getCaloriesKcal().precision() > 7
                || dish.getTotalCarbG().precision() > 6 || dish.getFiberG().precision() > 6
                || dish.getProteinG().precision() > 6 || dish.getFatG().precision() > 6
                || dish.getSaturatedFatG().precision() > 6
                || dish.getSodiumMg().precision() > 7 || dish.getGlycemicLoad().precision() > 5
                || dish.getPotassiumMg().precision() > 7 || dish.getCholesterolMg().precision() > 7
                || dish.getPurineMg().precision() > 7)
            throw invalid("Định lượng mỗi phần quá lớn. Hãy kiểm tra số gam và số khẩu phần.");
        return dish;
    }

    private String imageUrl(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            URI uri = URI.create(value.trim());
            if (uri.getHost() != null && ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme())))
                return uri.toString();
        } catch (IllegalArgumentException ignored) {
            // Report the same field error as an unsupported protocol.
        }
        throw invalid("Đường dẫn ảnh phải là địa chỉ HTTP hoặc HTTPS hợp lệ.");
    }

    private BusinessRuleException invalid(String message) {
        return new BusinessRuleException(HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
}
