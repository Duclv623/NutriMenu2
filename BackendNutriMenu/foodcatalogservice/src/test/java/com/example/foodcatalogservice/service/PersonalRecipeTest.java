package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient;
import com.example.foodcatalogservice.controller.FoodLibraryController;
import com.example.foodcatalogservice.controller.AdminCatalogController;
import com.example.foodcatalogservice.controller.InternalSolverCatalogController;
import com.example.foodcatalogservice.dto.request.CandidateFilterRequest;
import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dao.repository.IngredientRepository;
import com.example.foodcatalogservice.dao.repository.UserFoodPreferenceRepository;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.UserFoodPreference;
import com.example.foodcatalogservice.entity.enums.CookingMethod;
import com.example.foodcatalogservice.entity.enums.DishRole;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import com.example.foodcatalogservice.entity.enums.PreferenceType;
import com.example.foodcatalogservice.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "app.catalog.seed-enabled=false", "spring.datasource.url=jdbc:h2:mem:recipes;MODE=PostgreSQL",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.sql.init.mode=never",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"
})
class PersonalRecipeTest {
    private static final String PATH = "/api/foods/tools/users/me/custom-dishes";
    private static final String AUTH = "Authorization";
    @Autowired FoodCatalogService catalog;
    @Autowired IngredientService search;
    @Autowired CatalogSearch catalogSearch;
    @Autowired PersonalRecipeService recipes;
    @Autowired DishRepository dishes;
    @Autowired IngredientRepository ingredients;
    @Autowired UserFoodPreferenceRepository preferences;
    @Autowired ObjectMapper json;
    MockMvc mvc;
    long chicken;
    long unsupported;

    @BeforeEach
    void setup() {
        var accounts = new UserIdentityClient("http://localhost") {
            @Override public Identity identity(String token) {
                return new Identity("A".equals(token) ? 11 : 22);
            }
        };
        var controller = new FoodLibraryController(catalog, accounts, null, search, recipes);
        mvc = MockMvcBuilders.standaloneSetup(controller,
                        new AdminCatalogController(catalog, null, search), new InternalSolverCatalogController(catalog, catalogSearch))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        chicken = ingredients.save(Ingredient.builder().nameVi("Ức gà").ingredientGroup(IngredientGroup.POULTRY)
                .caloriesPer100g(new BigDecimal("120")).proteinG(new BigDecimal("23")).build()).getId();
        unsupported = ingredients.save(Ingredient.builder().nameVi("Ức gà nguồn").componentSource("NIN")
                .ingredientGroup(IngredientGroup.POULTRY).build()).getId();
    }

    private String body(long ingredient, int portions) {
        return """
                {"nameVi":"Gà hấp", "code":"QA_fake", "createdByUserId":22, "dishRole":"PROTEIN_DISH",
                 "mealSlots":["LUNCH","DINNER"], "cookingMethod":"STEAMED","householdUnitLabel":"1 đĩa",
                 "recipeServings":%d, "preparationSteps":["Sơ chế","Hấp chín"],
                 "recipeItems":[{"ingredientId":%d,"rawWeightG":300,"mainIngredient":true}]}
                """.formatted(portions, ingredient);
    }

    @Test
    void panFriedRecipeKeepsFatAndCholesterolWithoutExtraWarnings() throws Exception {
        var ingredient = mvc.perform(post("/api/v1/admin/ingredients").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"vfcCode":"TEST_EGG","nameVi":"Trứng","ingredientGroup":"EGG",
                             "caloriesPer100g":140,"totalCarbG":1,"fiberG":0,"proteinG":12,
                             "fatG":10,"cholesterolMg":300,"sodiumMg":150,"giValue":0,
                             "allergenTags":["ALLERGEN_EGG"]}
                            """))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsByteArray();
        var id = json.readTree(ingredient).get("id").asLong();
        var recipe = body(id, 2).replace("STEAMED", "PAN_FRIED").replace("Gà hấp", "Trứng áp chảo");
        var preview = mvc.perform(post(PATH + "/preview").header(AUTH, "A")
                        .contentType(MediaType.APPLICATION_JSON).content(recipe))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fatG").value(15.0))
                .andExpect(jsonPath("$.cholesterolMg").value(450.0))
                .andExpect(jsonPath("$.medicalTags", org.hamcrest.Matchers.contains("ALLERGEN_EGG")))
                .andReturn().getResponse().getContentAsByteArray();
        var simulation = mvc.perform(post("/api/v1/admin/dishes/simulate-nutrition")
                        .contentType(MediaType.APPLICATION_JSON).content("""
                            {"cookingMethod":"PAN_FRIED",
                             "recipeItems":[{"ingredientId":%d,"rawWeightG":150,"isMainIngredient":true}]}
                            """.formatted(id)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fatG").value(15.0))
                .andExpect(jsonPath("$.cholesterolMg").value(450.0))
                .andExpect(jsonPath("$.triggeredMedicalTags", org.hamcrest.Matchers.contains("ALLERGEN_EGG")))
                .andReturn().getResponse().getContentAsByteArray();
        for (var response : List.of(ingredient, preview, simulation)) {
            assertThat(json.readTree(response).propertyNames())
                    .doesNotContain("saturatedFatG", "potassiumMg", "purineMg");
        }
    }

    @Test
    void previewSaveEditAndArchiveByOwner() throws Exception {
        var payload = body(chicken, 2);
        long before = dishes.count();
        mvc.perform(post(PATH + "/preview").header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk()).andExpect(jsonPath("$.energyKcal").value(180.0));
        assertThat(dishes.count()).isEqualTo(before);
        var saved = mvc.perform(post(PATH).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk()).andExpect(jsonPath("$.energyKcal").value(180.0))
                .andExpect(jsonPath("$.catalogUse").value("personal")).andExpect(jsonPath("$.createdByUserId").value(11))
                .andExpect(jsonPath("$.solverEligible").value(false))
                .andReturn().getResponse().getContentAsByteArray();
        var data = json.readTree(saved);
        var id = data.get("id").asLong();
        assertThat(data.get("code").asText()).startsWith("PERSONAL_");
        String path = PATH + "/" + id;
        String detail = "/api/foods/" + id;
        mvc.perform(get(detail).header(AUTH,"A")).andExpect(jsonPath("$.recipeBreakdown[0].rawWeightG").value(150.0))
                .andExpect(jsonPath("$.recipeBreakdown[0].recipeWeightG").value(300.0))
                .andExpect(jsonPath("$.recipeBreakdown[0].mainIngredient").value(true))
                .andExpect(jsonPath("$.preparationSteps[1]").value("Hấp chín"));
        mvc.perform(get(detail).header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(get(detail).header("X-User-Id", "11")).andExpect(status().isBadRequest());
        String serving = "/api/foods/tools/dishes/" + id + "/calculate-serving";
        mvc.perform(get(serving).header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(get(serving).header(AUTH,"A")).andExpect(status().isOk())
                .andExpect(jsonPath("$.multiplier").value(1.0))
                .andExpect(jsonPath("$.caloriesKcal").value(180.0));
        mvc.perform(get("/api/v1/internal/dishes/" + id + "/solver-dto").param("userId", "11"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/admin/dishes/" + id)).andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/admin/dishes/" + id + "/status").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isActive\":false}")).andExpect(status().isNotFound());
        assertThat(catalog.getCandidateDishesForSolver(CandidateFilterRequest.builder().userId(11L).build())).isEmpty();
        mvc.perform(get("/api/foods").header(AUTH,"B")).andExpect(jsonPath("$").isEmpty());
        mvc.perform(put(path).header(AUTH,"B").contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isNotFound());
        mvc.perform(delete(path).header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(put(path).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON)
                        .content(body(chicken, 3).replace("300,", "301,").replace("Hấp chín", "Hấp kỹ")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.energyKcal").value(120.4));
        mvc.perform(get("/api/foods").header(AUTH,"A")).andExpect(jsonPath("$[0].recipeServings").value(3))
                .andExpect(jsonPath("$[0].recipeBreakdown[0].recipeWeightG").value(301.0))
                .andExpect(jsonPath("$[0].preparationSteps[1]").value("Hấp kỹ"));
        mvc.perform(delete(path).header(AUTH,"A")).andExpect(status().isNoContent());
        assertThat(dishes.findById(id).orElseThrow().getIsActive()).isFalse();
        mvc.perform(get(detail).header(AUTH,"A")).andExpect(status().isNotFound());
        mvc.perform(get(detail).param("historical","true").header(AUTH,"A"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.preparationSteps[1]").value("Hấp kỹ"))
                .andExpect(jsonPath("$.solverEligible").value(false));
        mvc.perform(get(detail).param("historical","true").header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(put("/api/me/favorites/" + id).header(AUTH,"A")).andExpect(status().isNotFound());
        mvc.perform(get("/api/foods").header(AUTH,"A")).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get("/api/foods/preferences").header(AUTH,"A")).andExpect(jsonPath("$.favorites").isEmpty());
        mvc.perform(put(path).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isNotFound());
    }

    @Test
    void personalRecipesRejectPreferencesAndHideOldMarks() throws Exception {
        var saved = mvc.perform(post(PATH).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON)
                        .content(body(chicken, 2))).andExpect(status().isOk()).andReturn().getResponse();
        long id = json.readTree(saved.getContentAsByteArray()).get("id").asLong();
        String favorite = "/api/me/favorites/" + id;
        String dislike = "/api/foods/tools/users/me/dishes/" + id + "/dislike";
        mvc.perform(put(favorite).header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(post(dislike).header(AUTH,"B")).andExpect(status().isNotFound());
        mvc.perform(put(favorite).header(AUTH,"A")).andExpect(status().isUnprocessableEntity());
        mvc.perform(post(dislike).header(AUTH,"A")).andExpect(status().isUnprocessableEntity());
        assertThat(preferences.findByUserIdAndDishId(11L, id)).isEmpty();

        var oldMark = UserFoodPreference.builder().userId(11L).dish(dishes.findById(id).orElseThrow()).build();
        for (var type : PreferenceType.values()) {
            oldMark.setPreferenceType(type);
            oldMark = preferences.save(oldMark);
            mvc.perform(get("/api/foods/preferences").header(AUTH,"A"))
                    .andExpect(jsonPath("$.favorites").isEmpty()).andExpect(jsonPath("$.disliked").isEmpty());
        }
        mvc.perform(delete(PATH + "/" + id).header(AUTH,"A")).andExpect(status().isNoContent());
        assertThat(preferences.findByUserIdAndDishId(11L, id)).isEmpty();
    }

    @Test
    @Transactional
    void sharedDishPreferencesArePrivateAndSwitchBetweenFavoriteAndDislike() throws Exception {
        String id = dishes.save(Dish.builder().code("SHARED_CHICKEN").nameVi("Gà hấp")
                .catalogUse("lookup").cookingMethod(CookingMethod.STEAMED).dishRole(DishRole.PROTEIN_DISH)
                .primaryIngredientGroup(IngredientGroup.POULTRY).householdUnitLabel("1 đĩa").build()).getId().toString();
        String favorite = "/api/me/favorites/" + id;
        String dislike = "/api/foods/tools/users/me/dishes/" + id + "/dislike";
        String preferences = "/api/foods/preferences";
        mvc.perform(put(favorite).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(put(favorite).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(get(preferences).header(AUTH,"A")).andExpect(status().isOk())
                .andExpect(jsonPath("$.favorites.length()").value(1))
                .andExpect(jsonPath("$.favorites[0]").value(id)).andExpect(jsonPath("$.disliked").isEmpty());
        mvc.perform(get(preferences).header(AUTH,"B")).andExpect(jsonPath("$.favorites").isEmpty());
        mvc.perform(post(dislike).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(delete(favorite).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(delete(dislike).header(AUTH,"B")).andExpect(status().isNoContent());
        mvc.perform(get(preferences).header(AUTH,"A")).andExpect(jsonPath("$.favorites").isEmpty())
                .andExpect(jsonPath("$.disliked[0]").value(id));
        mvc.perform(delete(dislike).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(delete(dislike).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(get(preferences).header(AUTH,"A")).andExpect(jsonPath("$.favorites").isEmpty())
                .andExpect(jsonPath("$.disliked").isEmpty());
        mvc.perform(post(dislike).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(put(favorite).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(delete(dislike).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(get(preferences).header(AUTH,"A")).andExpect(jsonPath("$.favorites[0]").value(id))
                .andExpect(jsonPath("$.disliked").isEmpty());
        mvc.perform(delete(favorite).header(AUTH,"A")).andExpect(status().isNoContent());
        mvc.perform(get(preferences).header(AUTH,"A")).andExpect(jsonPath("$.favorites").isEmpty())
                .andExpect(jsonPath("$.disliked").isEmpty());
    }

    @Test
    void normalizesLegacySnackTimesForPreviewSaveAndEdit() throws Exception {
        var snack = body(chicken, 2).replace("\"LUNCH\",\"DINNER\"", "\"SNACK\"");
        var legacy = snack.replace("\"SNACK\"", "\"MORNING_SNACK\",\"AFTERNOON_SNACK\"");
        mvc.perform(post(PATH + "/preview").header(AUTH, "A").contentType(MediaType.APPLICATION_JSON).content(legacy))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mealSlots.length()").value(1))
                .andExpect(jsonPath("$.mealSlots[0]").value("SNACK")).andExpect(jsonPath("$.energyKcal").value(180.0));
        var saved = mvc.perform(post(PATH).header(AUTH, "A").contentType(MediaType.APPLICATION_JSON).content(legacy))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mealSlots.length()").value(1))
                .andExpect(jsonPath("$.mealSlots[0]").value("SNACK")).andReturn().getResponse();
        long id = json.readTree(saved.getContentAsByteArray()).path("id").asLong();
        mvc.perform(put(PATH + "/" + id).header(AUTH, "A").contentType(MediaType.APPLICATION_JSON).content(snack))
                .andExpect(status().isOk());
        mvc.perform(put(PATH + "/" + id).header(AUTH, "A").contentType(MediaType.APPLICATION_JSON)
                        .content(snack.replace("\"SNACK\"", "\"SNACK\",\"LUNCH\"")))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/foods/" + id).header(AUTH, "A")).andExpect(status().isOk())
                .andExpect(jsonPath("$.mealSlots.length()").value(1)).andExpect(jsonPath("$.mealSlots[0]").value("SNACK"))
                .andExpect(jsonPath("$.energyKcal").value(180.0)).andExpect(jsonPath("$.solverEligible").value(false));
        mvc.perform(delete(PATH + "/" + id).header(AUTH, "A")).andExpect(status().isNoContent());
    }

    @Test
    void editsIngredientsAndKeepsTheSameNutrientsAfterReload() throws Exception {
        var veg = ingredients.save(Ingredient.builder().nameVi("Bông cải xanh").ingredientGroup(IngredientGroup.MIXED)
                .caloriesPer100g(new BigDecimal("34")).totalCarbG(new BigDecimal("7")).fiberG(new BigDecimal("2"))
                .proteinG(new BigDecimal("3")).fatG(new BigDecimal("0.4")).sodiumMg(new BigDecimal("33")).build());
        var original = body(chicken, 1);
        var created = mvc.perform(post(PATH).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(original))
                .andExpect(status().isOk()).andReturn().getResponse();
        long id = json.readTree(created.getContentAsByteArray()).path("id").asLong();
        var mixed = body(chicken, 2).replace("\"recipeItems\":[",
                "\"recipeItems\":[{\"ingredientId\":" + veg.getId() + ",\"rawWeightG\":200},");
        var preview = mvc.perform(post(PATH + "/preview").header(AUTH,"A").contentType(MediaType.APPLICATION_JSON)
                        .content(mixed)).andExpect(status().isOk()).andExpect(jsonPath("$.energyKcal").value(214.0))
                .andExpect(jsonPath("$.netCarbG").value(5.0)).andReturn().getResponse();
        mvc.perform(put(PATH + "/" + id).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(mixed))
                .andExpect(status().isOk());
        var reloaded = mvc.perform(get("/api/foods/" + id).header(AUTH,"A"))
                .andExpect(jsonPath("$.recipeBreakdown[0].ingredientNameVi").value("Bông cải xanh"))
                .andExpect(jsonPath("$.recipeBreakdown[1].recipeWeightG").value(300.0))
                .andReturn().getResponse();
        var expected = json.readTree(preview.getContentAsByteArray());
        var actual = json.readTree(reloaded.getContentAsByteArray());
        for (String field : new String[]{"energyKcal", "proteinG", "fatG", "netCarbG", "fiberG", "sodiumMg"}) {
            assertThat(actual.path(field).doubleValue()).as(field).isEqualTo(expected.path(field).doubleValue());
        }
        mvc.perform(put(PATH + "/" + id).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(original))
                .andExpect(status().isOk());
        mvc.perform(get("/api/foods/" + id).header(AUTH,"A"))
                .andExpect(jsonPath("$.recipeBreakdown.length()").value(1))
                .andExpect(jsonPath("$.recipeBreakdown[0].rawWeightG").value(300.0));
        mvc.perform(delete(PATH + "/" + id).header(AUTH,"A")).andExpect(status().isNoContent());
    }

    @Test
    void searchAndValidationMatchTheCalculationEngine() throws Exception {
        mvc.perform(get("/api/foods/tools/ingredients").param("keyword", "uc ga"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[?(@.nameVi == 'Ức gà nguồn')]").isEmpty())
                .andExpect(jsonPath("$.content[0].nameVi").value("Ức gà"));
        var regular = body(chicken, 1);
        var duplicate = regular.replace("300,", "300},{\"ingredientId\":" + chicken + ",\"rawWeightG\":100,");
        mvc.perform(post(PATH).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(duplicate))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message").value("Nguyên liệu bị trùng. Hãy gộp định lượng vào một dòng."));
        for (String invalid : new String[]{body(unsupported, 1), body(chicken, 0), regular.replace("300,", "-1,"),
                regular.replace("\"recipeServings\":1", "\"recipeServings\":1.5")}) {
            mvc.perform(post(PATH).header(AUTH,"A").contentType(MediaType.APPLICATION_JSON).content(invalid))
                    .andExpect(status().is4xxClientError());
        }
    }
}
