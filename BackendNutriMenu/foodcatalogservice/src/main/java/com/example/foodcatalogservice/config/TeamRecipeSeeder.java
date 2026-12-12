package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dao.repository.*;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.service.CatalogMealPolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.*;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix="app.catalog", name="seed-enabled", havingValue="true", matchIfMissing=true)
public class TeamRecipeSeeder implements CommandLineRunner {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final IngredientRepository ingredients;
    private final DishRepository dishes;
    private final CatalogMealPolicy meals;
    private static final String SOURCE = "NHOM_RECIPE";

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        JsonNode seed;
        try (var input = new ClassPathResource("catalog/team-recipes.json").getInputStream()) {
            seed = json.readTree(input);
        }
        jdbc.execute("SELECT pg_advisory_xact_lock(8132, 3)");
        // Hibernate update does not relax NOT NULL on existing installations.
        relax("ingredients", "total_carb_g", "fiber_g");
        relax("dish_ingredients", "cooked_weight_g", "applied_yield_factor");
        relax("dishes", "standard_serving_cooked_g", "total_carb_g", "fiber_g", "sodium_mg", "cholesterol_mg",
                "purine_mg", "potassium_mg", "saturated_fat_g", "estimated_gi", "glycemic_load",
                "fiber_scaled_x10","gl_scaled_x10","sodium_scaled_x10","cholesterol_scaled_x10");

        Map<String, Ingredient> byCode = new HashMap<>();
        Set<String> changedIngredients = new HashSet<>();
        for (var row : seed.path("ingredients")) {
            String code = row.path("code").asText();
            String key = "NHOM_" + row.path("source").asText() + "_" + code;
            Ingredient ing = ingredients.findByVfcCode(key).orElseGet(Ingredient::new);
            if (ing.getId() != null) {
                if (code.equals(ing.getSourceFoodCode()) && row.path("source").asText().equals(ing.getComponentSource())
                        && Objects.equals(ing.getNameVi(), row.path("name").asText())
                        && same(ing.getCaloriesPer100g(), num(row,"energy"))
                        && same(ing.getAvailableCarbG(), num(row,"available"))
                        && same(ing.getTotalCarbG(), num(row,"total"))
                        && compatible(ing.getFiberG(), num(row,"fiber"))
                        && compatible(ing.getSodiumMg(), num(row,"sodium"))
                        && compatible(ing.getCholesterolMg(), num(row,"cholesterol"))
                        && same(ing.getFatG(), num(row,"fat")) && same(ing.getProteinG(), num(row,"protein"))) {
                    if (ing.getFiberG() == null) ing.setFiberG(num(row,"fiber"));
                    if (ing.getSodiumMg() == null) ing.setSodiumMg(num(row,"sodium"));
                    if (ing.getCholesterolMg() == null) ing.setCholesterolMg(num(row,"cholesterol"));
                } else changedIngredients.add(code);
                byCode.put(code, ing);
                continue;
            }
            ing.setVfcCode(key);
            ing.setSourceFoodCode(code);
            ing.setComponentSource(row.path("source").asText());
            ing.setSourceCarbG(num(row,"carb"));
            ing.setFctPage(row.path("page").isNumber() ? row.get("page").asInt() : null);
            ing.setCarbBasis(row.path("basis").asText());
            ing.setAvailableCarbG(num(row,"available"));
            ing.setNameVi(row.path("name").asText());
            ing.setIngredientGroup(IngredientGroup.valueOf(row.path("group").asText()));
            ing.setCaloriesPer100g(num(row,"energy"));
            ing.setTotalCarbG(num(row,"total"));
            ing.setFiberG(num(row,"fiber"));
            ing.setProteinG(num(row,"protein"));
            ing.setFatG(num(row,"fat"));
            ing.setSodiumMg(num(row,"sodium"));
            ing.setGiValue(null);
            ing.setPurineMg(null);
            ing.setPotassiumMg(null);
            ing.setSaturatedFatG(null);
            ing.setCholesterolMg(num(row,"cholesterol"));
            ing.getAllergenTags().clear();
            row.path("tags").forEach(tag -> ing.getAllergenTags().add(MedicalTag.valueOf(tag.asText())));
            byCode.put(code,ingredients.save(ing));
        }
        // Keep status, portions, ingredients and manually managed tags on existing recipes.
        for (var row : seed.path("dishes")) {
            String code = row.path("code").asText();
            if (row.path("lines").valueStream().anyMatch(line -> changedIngredients.contains(line.path("code").asText())))
                continue;
            Dish dish = dishes.findByCode(code).orElseGet(Dish::new);
            if (dish.getId()!=null && !SOURCE.equals(dish.getSource())) throw new IllegalStateException(code);
            if (dish.getId() != null) {
                refreshMissingEvidence(dish, row, byCode);
                continue;
            }
            dish.setSource(SOURCE);
            dish.setNutritionBasis(SOURCE);
            dish.setSourceRecordId(code);
            dish.setServingWeightBasis("RAW_EDIBLE_INPUT_PER_SERVING");
            dish.setCode(code);
            dish.setNameVi(row.path("name").asText());
            dish.setDiabeticCookingTip(row.path("prep").asText());
            dish.setCookingMethod(CookingMethod.valueOf(row.path("method").asText()));
            dish.setDishRole(DishRole.valueOf(row.path("role").asText()));
            dish.setPrimaryIngredientGroup(IngredientGroup.valueOf(row.path("group").asText()));
            dish.setIsActive(true);
            dish.setHouseholdUnitLabel("1 khẩu phần theo công thức");
            dish.setCaloriesKcal(num(row,"energy")); dish.setTotalCarbG(num(row,"total"));
            dish.setNetCarbG(num(row,"available")); dish.setProteinG(num(row,"protein"));
            dish.setFatG(num(row,"fat")); dish.setFiberG(num(row,"fiber")); dish.setSodiumMg(num(row,"sodium"));
            dish.setPotassiumMg(null); dish.setCholesterolMg(num(row,"cholesterol")); dish.setPurineMg(null); dish.setSaturatedFatG(null);
            dish.setEstimatedGi(num(row.path("giReference"),"gi")); dish.setGiLevel(GiLevel.fromValue(dish.getEstimatedGi()));
            dish.setGlycemicLoad(num(row,"gl"));
            dish.setStandardServingCookedG(null);
            dish.setMinServingScaledX2(1); dish.setMaxServingScaledX2(4); dish.setStepServingScaledX2(1);
            dish.getMealSlots().clear();
            dish.getMealSlots().addAll(meals.forCatalog(dish.getNameVi(), dish.getDishRole()));
            dish.getMedicalTags().clear();
            Map<String,DishIngredient> previous = new HashMap<>();
            dish.getIngredients().forEach(link -> previous.put(link.getIngredient().getVfcCode(),link));
            for (var line : row.path("lines")) {
                Ingredient ing = Objects.requireNonNull(byCode.get(line.path("code").asText()));
                DishIngredient link = previous.remove(ing.getVfcCode());
                if (link==null) {
                    link=new DishIngredient(); link.setDish(dish); link.setIngredient(ing); dish.getIngredients().add(link);
                }
                link.setRawWeightG(num(line,"grams")); link.setIsMainIngredient(line.equals(row.path("lines").get(0)));
                dish.getMedicalTags().addAll(ing.getAllergenTags());
            }
            dish.getIngredients().removeAll(previous.values());
            var quality = json.createObjectNode().put("source",SOURCE).put("ingredientsComplete",true)
                    .put("availableCarbExact",row.path("availableExact").asText());
            addSources(quality, row);
            var evidence = quality.putObject("glycemicEvidence");
            if (dish.getEstimatedGi()!=null) {
                evidence.put("status","COMPARABLE_PUBLISHED_GI").set("reference",row.path("giReference"));
                evidence.put("screeningGl",dish.getGlycemicLoad());
            } else evidence.put("status","GI_UNKNOWN");
            quality.put("type2ReferenceEligible", dish.getEstimatedGi()!=null && dish.getGlycemicLoad()!=null);
            quality.put("carbohydrateDefinition","AVAILABLE_CARB_ESTIMATE");
            String metadata = json.writeValueAsString(quality);
            dish.setNutritionQualityJson(metadata);
            dishes.saveAndFlush(dish);
            jdbc.update("UPDATE dishes SET nutrition_quality_json=? WHERE id=?",metadata,dish.getId());
        }
    }

    private static boolean same(BigDecimal value, BigDecimal source) {
        return value == null ? source == null : source != null && value.compareTo(source) == 0;
    }

    private static boolean compatible(BigDecimal value, BigDecimal source) {
        return value == null || same(value, source);
    }

    private static void addSources(ObjectNode quality, JsonNode row) {
        quality.put("portionReviewNote", "Dinh dưỡng ước tính từ định lượng từng nguyên liệu. "
                + "Giá trị thực tế có thể thay đổi khi chế biến và để ráo.");
        quality.set("portionReviewSources", row.path("nutrientSources"));
    }

    private void refreshMissingEvidence(Dish dish, JsonNode row, Map<String, Ingredient> ingredientsByCode) {
        if (dish.getCreatedByUserId() != null || dish.servingCount() != 1
                || !SOURCE.equals(dish.getNutritionBasis())
                || !"1 khẩu phần theo công thức".equals(dish.getHouseholdUnitLabel())
                || !row.path("role").asText().equals(dish.getDishRole().name())
                || !row.path("code").asText().equals(dish.getSourceRecordId())
                || !row.path("name").asText().equals(dish.getNameVi())
                || !row.path("method").asText().equals(dish.getCookingMethod().name())
                || !row.path("prep").asText().equals(dish.getDiabeticCookingTip())
                || !same(dish.getCaloriesKcal(), num(row,"energy"))
                || !same(dish.getProteinG(), num(row,"protein")) || !same(dish.getFatG(), num(row,"fat"))
                || !same(dish.getNetCarbG(), num(row,"available"))
                || !same(dish.getTotalCarbG(), num(row,"total"))
                || !compatible(dish.getFiberG(), num(row,"fiber"))
                || !compatible(dish.getSodiumMg(), num(row,"sodium"))
                || !compatible(dish.getCholesterolMg(), num(row,"cholesterol"))
                || dish.getIngredients().size() != row.path("lines").size()
                || dish.getNutritionQualityJson() == null
                || !(json.readTree(dish.getNutritionQualityJson()) instanceof ObjectNode quality)
                || !SOURCE.equals(quality.path("source").asText())) return;
        for (var line : row.path("lines")) {
            var expected = ingredientsByCode.get(line.path("code").asText());
            if (expected == null || dish.getIngredients().stream().noneMatch(link ->
                    expected.getId().equals(link.getIngredient().getId())
                    && same(link.getRawWeightG(), num(line,"grams")))) return;
        }
        if (dish.getFiberG() == null) dish.setFiberG(num(row,"fiber"));
        if (dish.getSodiumMg() == null) dish.setSodiumMg(num(row,"sodium"));
        if (dish.getCholesterolMg() == null) dish.setCholesterolMg(num(row,"cholesterol"));
        if (!quality.has("portionReviewNote")) addSources(quality, row);
        var reference = row.path("giReference");
        if (reference.isObject() && dish.getEstimatedGi() == null && dish.getGlycemicLoad() == null
                && "GI_UNKNOWN".equals(quality.path("glycemicEvidence").path("status").asText())) {
            dish.setEstimatedGi(num(reference,"gi"));
            dish.setGiLevel(GiLevel.fromValue(dish.getEstimatedGi()));
            dish.setGlycemicLoad(num(row,"gl"));
            var evidence = quality.putObject("glycemicEvidence");
            evidence.put("status","COMPARABLE_PUBLISHED_GI").set("reference", reference);
            evidence.put("screeningGl",dish.getGlycemicLoad());
            quality.put("type2ReferenceEligible",true);
        }
        String updated = json.writeValueAsString(quality);
        if (!updated.equals(dish.getNutritionQualityJson()) && jdbc.update(
                "UPDATE dishes SET nutrition_quality_json=? WHERE id=? AND nutrition_quality_json=?",
                updated, dish.getId(), dish.getNutritionQualityJson()) != 1)
            throw new IllegalStateException("Concurrent recipe update: " + dish.getCode());
    }

    private void relax(String table, String... columns) {
        List<String> required=jdbc.queryForList("SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=? AND is_nullable='NO'",String.class,table);
        for (String column : columns) if (required.contains(column))
            jdbc.execute("ALTER TABLE "+table+" ALTER COLUMN "+column+" DROP NOT NULL");
    }

    private static BigDecimal num(JsonNode row,String key) {
        var value=row.path(key);
        return value.isNumber() ? value.decimalValue() : null;
    }
}
