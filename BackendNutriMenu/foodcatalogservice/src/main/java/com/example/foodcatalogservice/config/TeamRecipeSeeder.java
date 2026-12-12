package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dao.repository.*;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.*;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix="app.catalog", name="seed-enabled", havingValue="true", matchIfMissing=true)
public class TeamRecipeSeeder implements CommandLineRunner {
    @org.springframework.beans.factory.annotation.Value("${app.catalog.recipe-max-carb-without-gi:9}")
    private BigDecimal maxCarbWithoutGi;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final IngredientRepository ingredients;
    private final DishRepository dishes;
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
        for (var row : seed.path("ingredients")) {
            String code = row.path("code").asText();
            String key = "NHOM_" + row.path("source").asText() + "_" + code;
            Ingredient ing = ingredients.findByVfcCode(key).orElseGet(Ingredient::new);
            if (ing.getId() != null) {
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
            ing.setCholesterolMg(null);
            ing.getAllergenTags().clear();
            row.path("tags").forEach(tag -> ing.getAllergenTags().add(MedicalTag.valueOf(tag.asText())));
            byCode.put(code,ingredients.save(ing));
        }
        // Seed missing recipes only. Status, portions and tags are managed in the database.
        for (var row : seed.path("dishes")) {
            String code = row.path("code").asText();
            Dish dish = dishes.findByCode(code).orElseGet(Dish::new);
            if (dish.getId()!=null && !SOURCE.equals(dish.getSource())) throw new IllegalStateException(code);
            if (dish.getId() != null) continue;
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
            dish.setPotassiumMg(null); dish.setCholesterolMg(null); dish.setPurineMg(null); dish.setSaturatedFatG(null);
            dish.setEstimatedGi(num(row.path("giReference"),"gi")); dish.setGiLevel(GiLevel.fromValue(dish.getEstimatedGi()));
            dish.setGlycemicLoad(num(row,"gl"));
            dish.setStandardServingCookedG(null);
            dish.setMinServingScaledX2(1); dish.setMaxServingScaledX2(4); dish.setStepServingScaledX2(1);
            dish.getMealSlots().clear();
            dish.getMealSlots().addAll(dish.getDishRole()==DishRole.SNACK
                    ? Set.of(MealSlot.MORNING_SNACK,MealSlot.AFTERNOON_SNACK)
                    : Set.of(MealSlot.BREAKFAST,MealSlot.LUNCH,MealSlot.DINNER));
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
            var evidence = quality.putObject("glycemicEvidence");
            if (dish.getEstimatedGi()!=null) {
                evidence.put("status","COMPARABLE_PUBLISHED_GI").set("reference",row.path("giReference"));
                evidence.put("screeningGl",dish.getGlycemicLoad());
            } else evidence.put("status","GI_UNKNOWN");
            boolean belowLimit = new BigDecimal(row.path("availableExact").asText()).compareTo(maxCarbWithoutGi)<=0;
            boolean proxy = belowLimit && dish.getDishRole()!=DishRole.MAIN_STARCH && dish.getDishRole()!=DishRole.SNACK;
            quality.put("type2ReferenceEligible", dish.getEstimatedGi()!=null || proxy);
            quality.put("carbohydrateDefinition","AVAILABLE_CARB_ESTIMATE");
            if (dish.getEstimatedGi()==null && proxy)
                evidence.put("status","LOW_CARB_PROXY").put("label","GL thấp ước tính theo quy ước hệ thống");
            String metadata = json.writeValueAsString(quality);
            dish.setNutritionQualityJson(metadata);
            dishes.saveAndFlush(dish);
            jdbc.update("UPDATE dishes SET nutrition_quality_json=? WHERE id=?",metadata,dish.getId());
        }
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
