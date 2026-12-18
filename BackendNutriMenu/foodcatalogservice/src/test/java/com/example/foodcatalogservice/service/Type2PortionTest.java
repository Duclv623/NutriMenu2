package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.DishIngredient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;

class Type2PortionTest {
    private final FoodCatalogService service = new FoodCatalogService(null, null, null, null, null, null, JsonMapper.builder().build(), null, null);
    private static final String QUALITY = """
            {"type2ReferenceEligible":true,"missingFields":[],"glycemicEvidence":{
            "status":"COMPARABLE_PUBLISHED_GI","reference":{"gi":55},"screeningGl":0}}
            """;

    private Dish dish(String quality) {
        return Dish.builder().nutritionBasis(Dish.NIN_SOURCE_PORTION).nutritionQualityJson(quality)
                .caloriesKcal(BigDecimal.TEN).netCarbG(BigDecimal.ZERO).fiberG(BigDecimal.ZERO)
                .proteinG(BigDecimal.ONE).fatG(BigDecimal.ZERO).cholesterolMg(BigDecimal.ZERO)
                .sodiumMg(BigDecimal.ZERO).build();
    }

    @Test void onlyAcceptsExplicitWorkbookZerosWithMatchingLoad() {
        String quality = """
                {"glycemicEvidence":{"status":"NOT_APPLICABLE","zeroIsCode":true}}
                """;
        var recipe = dish(quality);
        recipe.setCatalogUse("estimate");
        recipe.setNutritionBasis("INGREDIENT_SUM_PER_SERVING");
        recipe.setEstimatedGi(BigDecimal.ZERO);
        recipe.setGlycemicLoad(BigDecimal.ZERO);
        assertNull(service.type2Portion(recipe));
        recipe.getIngredients().add(DishIngredient.builder().build());
        assertNotNull(service.type2Portion(recipe));
        recipe.setNutritionQualityJson(quality.replace("true", "false"));
        assertNull(service.type2Portion(recipe));
        recipe.setNutritionQualityJson(quality.replace("NOT_APPLICABLE", "PROXY_ESTIMATE"));
        assertNull(service.type2Portion(recipe));
        recipe.setNutritionQualityJson(quality);
        recipe.setGlycemicLoad(BigDecimal.ONE);
        assertNull(service.type2Portion(recipe));
        recipe.setGlycemicLoad(null);
        assertNull(service.type2Portion(recipe));
        recipe.setGlycemicLoad(BigDecimal.ZERO);
        recipe.setEstimatedGi(null);
        assertNull(service.type2Portion(recipe));
        recipe.setEstimatedGi(new BigDecimal("-0.01"));
        assertNull(service.type2Portion(recipe));
        recipe.setEstimatedGi(BigDecimal.ONE);
        assertNull(service.type2Portion(recipe));
    }

    @Test void onlyAcceptsCompleteServingEvidenceIncludingKnownZeros() {
        assertNotNull(service.type2Portion(dish(QUALITY)));
        for (String key : new String[]{"energyKcal","carbohydrateG","proteinG","fatG","fiberG","cholesterolMg","sodiumMg"}) {
            assertNull(service.type2Portion(dish(QUALITY.replace("[]", "[\"" + key + "\"]"))), key);
        }
        assertNull(service.type2Portion(dish(QUALITY.replace("55", "55.01"))));
        assertNull(service.type2Portion(dish(QUALITY.replace("55", "null"))));
        assertNull(service.type2Portion(dish(QUALITY.replace(":0", ":null"))));
        assertNull(service.type2Portion(dish(QUALITY.replace("COMPARABLE_PUBLISHED_GI", "NOT_APPLICABLE"))));
        assertNull(service.type2Portion(dish("{")));
        Dish team = dish(QUALITY);
        team.setSource("NHOM_RECIPE");
        assertNull(service.type2Portion(team));
        team.setEstimatedGi(BigDecimal.valueOf(55));
        team.setGlycemicLoad(BigDecimal.ZERO);
        assertNotNull(service.type2Portion(team));
        team.setCholesterolMg(null);
        assertNull(service.type2Portion(team));
    }
}
