package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.controller.AdminCatalogController;
import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dao.repository.IngredientRepository;
import com.example.foodcatalogservice.dao.repository.YieldFactorRepository;
import com.example.foodcatalogservice.dto.request.SafetyCheckRequest;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.DishIngredient;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "app.catalog.seed-enabled=false", "spring.datasource.url=jdbc:h2:mem:admincatalog;MODE=PostgreSQL",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.sql.init.mode=never", "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"
})
class AdminCatalogTest {
    private static final String ADMIN = "/api/v1/admin/";
    @Autowired FoodCatalogService catalog;
    @Autowired AdminCatalogController controller;
    @Autowired DishRepository dishes;
    @Autowired IngredientRepository ingredients;
    @Autowired YieldFactorRepository factors;
    @Autowired ObjectMapper json;
    MockMvc mvc;

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    private Ingredient sourceIngredient(String code) {
        return ingredients.save(Ingredient.builder().vfcCode(code).nameVi("Gạo tẻ").componentSource("NIN")
                .sourceFoodCode(code).availableCarbG(BigDecimal.TEN).ingredientGroup(IngredientGroup.RICE_GRAIN)
                .caloriesPer100g(new BigDecimal("350")).totalCarbG(BigDecimal.TEN).giValue(new BigDecimal("50")).build());
    }

    private Dish sourceDish(String code, Ingredient rice) {
        Dish dish = Dish.builder().nameVi("Cơm").code(code).dishRole(DishRole.MAIN_STARCH)
                .primaryIngredientGroup(IngredientGroup.RICE_GRAIN).householdUnitLabel("1 bát")
                .nutritionBasis("INGREDIENT_SUM_PER_SERVING").catalogUse("estimate").recipeServings(1)
                .cookingMethod(CookingMethod.BOILED).estimatedGi(new BigDecimal("50"))
                .glycemicLoad(new BigDecimal("12")).caloriesKcal(new BigDecimal("219")).build();
        dish.getMealSlots().add(MealSlot.LUNCH);
        dish.getRecipeSteps().add("Nấu cơm.");
        dish.getIngredients().add(DishIngredient.builder().dish(dish).ingredient(rice)
                .rawWeightG(new BigDecimal("65")).isMainIngredient(true).build());
        return dishes.save(dish);
    }

    @Test
    void protectsSourceAndAllowsIndependentCopyEditAndRecalculation() throws Exception {
        var rice = sourceIngredient("RICE");
        var original = sourceDish("SOURCE", rice);
        String path = ADMIN + "dishes";
        String body = """
                {"code":"COPY","nameVi":"Cơm mới","dishRole":"MAIN_STARCH","mealSlots":["LUNCH"],
                 "cookingMethod":"BOILED","householdUnitLabel":"1 bát","preparationSteps":["Nấu cơm."],
                 "recipeItems":[{"ingredientId":%d,"rawWeightG":65,"isMainIngredient":true}]}
                """.formatted(rice.getId());
        mvc.perform(put(path + "/" + original.getId()).contentType(APPLICATION_JSON).content(body))
                .andExpect(status().isConflict());
        mvc.perform(post(path).contentType(APPLICATION_JSON).content(body.replace("COPY", "SOURCE")))
                .andExpect(status().isConflict());
        var created = mvc.perform(post(path).contentType(APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.recipeLocked").value(false))
                .andExpect(jsonPath("$.catalogUse").value("lookup")).andExpect(jsonPath("$.energyKcal").value(227.5))
                .andExpect(jsonPath("$.recipeBreakdown[0].mainIngredient").value(true))
                .andExpect(jsonPath("$.sourceRecordId").doesNotExist())
                .andExpect(jsonPath("$.solverEligible").value(false))
                .andExpect(jsonPath("$.type2PlanEligible").value(false))
                .andReturn().getResponse().getContentAsByteArray();
        long id = json.readTree(created).path("id").asLong();
        assertThat(id).isNotEqualTo(original.getId());
        mvc.perform(put(path + "/" + id).contentType(APPLICATION_JSON)
                        .content(body.replace(":65,", ":80,").replace("Nấu cơm.", "Nấu chín.")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.energyKcal").value(280));
        mvc.perform(post(ADMIN + "ingredients/" + rice.getId() + "/recalculate-affected-dishes"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.affectedDishesCount").value(1))
                .andExpect(jsonPath("$.updatedDishCodes[0]").value("COPY"))
                .andExpect(jsonPath("$.skippedDishesCount").value(1))
                .andExpect(jsonPath("$.skippedDishCodes[0]").value("SOURCE"));
        mvc.perform(get(path + "/" + id)).andExpect(jsonPath("$.preparationSteps[0]").value("Nấu chín."))
                .andExpect(jsonPath("$.recipeBreakdown[0].rawWeightG").value(80));
        mvc.perform(get(path + "/" + original.getId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.recipeLocked").value(true)).andExpect(jsonPath("$.energyKcal").value(219))
                .andExpect(jsonPath("$.recipeBreakdown[0].rawWeightG").value(65))
                .andExpect(jsonPath("$.preparationSteps[0]").value("Nấu cơm."));
    }

    @Test
    void protectsEvenUnusedSourceIngredientsAndReportsBulkFailuresPerRow() throws Exception {
        var ingredient = sourceIngredient("LOCKED");
        var path = ADMIN + "ingredients";
        String row = """
                {"vfcCode":"LOCKED","nameVi":"Gạo mới","ingredientGroup":"RICE_GRAIN",
                 "caloriesPer100g":300,"totalCarbG":62,"fiberG":1,"proteinG":5,"fatG":1,"giValue":30}
                """;
        mvc.perform(put(path + "/" + ingredient.getId()).contentType(APPLICATION_JSON).content(row))
                .andExpect(status().isConflict());
        mvc.perform(delete(path + "/" + ingredient.getId())).andExpect(status().isConflict());
        mvc.perform(post(path + "/bulk-import").contentType(APPLICATION_JSON)
                        .content("[" + row + "," + row.replace("LOCKED", "NEW") + "]"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.insertedCount").value(1)).andExpect(jsonPath("$.updatedCount").value(0));
        mvc.perform(get(path).param("keyword", "locked")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].sourceLocked").value(true))
                .andExpect(jsonPath("$.content[0].nameVi").value("Gạo tẻ"));
        long editable = ingredients.findByVfcCode("NEW").orElseThrow().getId();
        mvc.perform(put(path + "/" + editable).contentType(APPLICATION_JSON).content(row.replace("LOCKED", "NEW")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.sourceLocked").value(false));
        mvc.perform(delete(path + "/" + editable)).andExpect(status().isNoContent());
    }

    @Test
    void comparesEstimatedGlWithoutClearingSafetyWarnings() {
        var dish = sourceDish("GL", sourceIngredient("GL_RICE"));
        var request = new SafetyCheckRequest(Set.of(), BigDecimal.TEN);
        var result = catalog.checkPersonalizedSafety(dish.getId(), request);
        assertThat(result.isSafeForPatient()).isFalse();
        assertThat(result.getDetailedWarnings()).anyMatch(s -> s.contains(") vượt giới hạn"))
                .anyMatch(s -> s.contains("tiếp xúc chéo"));
        request.setMaxAllowedGlPerMeal(new BigDecimal("12"));
        assertThat(catalog.checkPersonalizedSafety(dish.getId(), request).getDetailedWarnings())
                .anyMatch(s -> s.contains("không vượt"));
        dish.setEstimatedGi(BigDecimal.ZERO);
        dishes.save(dish);
        assertThat(catalog.checkPersonalizedSafety(dish.getId(), request).getDetailedWarnings())
                .anyMatch(s -> s.contains("Chưa đủ dữ liệu để đối chiếu GL"));
    }

    @Test
    void updatesYieldByIngredientOrGroupWithoutDuplicatingEither() throws Exception {
        long id = sourceIngredient("YIELD").getId();
        var path = ADMIN + "yield-factors";
        String group = """
                {"ingredientGroup":"RICE_GRAIN","cookingMethod":"STEAMED","yieldFactor":1.5,"oilAbsorptionPct":0}
                """;
        long before = factors.count();
        for (String body : new String[]{group, group.replace("{", "{\"ingredientId\":" + id + ",")}) {
            mvc.perform(post(path).contentType(APPLICATION_JSON).content(body)).andExpect(status().isCreated());
            mvc.perform(post(path).contentType(APPLICATION_JSON).content(body.replace("1.5","1.7")))
                    .andExpect(status().isCreated()).andExpect(jsonPath("$.yieldFactor").value(1.7));
        }
        assertThat(factors.count()).isEqualTo(before + 2);
    }
}
