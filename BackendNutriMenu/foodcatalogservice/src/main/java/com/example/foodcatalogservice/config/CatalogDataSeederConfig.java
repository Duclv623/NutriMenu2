package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dto.request.UpsertYieldFactorRequest;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.DishIngredient;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.enums.CookingMethod;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import com.example.foodcatalogservice.entity.enums.PreferenceType;
import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dao.repository.IngredientRepository;
import com.example.foodcatalogservice.dao.repository.UserFoodPreferenceRepository;
import com.example.foodcatalogservice.dao.repository.YieldFactorRepository;
import com.example.foodcatalogservice.service.FoodCatalogService;
import com.example.foodcatalogservice.service.IngredientService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Configuration(proxyBeanMethods = false)
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.catalog", name = "seed-enabled", havingValue = "true", matchIfMissing = true)
public class CatalogDataSeederConfig {

    private static final String SEED_RESOURCE = "catalog/food-catalog-vi-qa.json";

    private final ObjectMapper objectMapper;
    private final PlatformTransactionManager transactionManager;
    private final JdbcTemplate jdbcTemplate;
    private final IngredientRepository ingredientRepository;
    private final YieldFactorRepository yieldFactorRepository;
    private final DishRepository dishRepository;
    private final UserFoodPreferenceRepository preferenceRepository;
    private final FoodCatalogService catalogService;
    private final IngredientService ingredientService;

    @Bean
    @Order(1)
    public CommandLineRunner prepareCatalogSchema() {
        return args -> new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            jdbcTemplate.execute("SELECT pg_advisory_xact_lock(8132, 1)");
            // Older installations made unknown cooked weights and GI/GL non-nullable.
            relax("ingredients", "total_carb_g", "fiber_g");
            relax("dish_ingredients", "cooked_weight_g", "applied_yield_factor");
            relax("dishes", "standard_serving_cooked_g", "total_carb_g", "fiber_g", "sodium_mg", "cholesterol_mg",
                    "estimated_gi", "glycemic_load");
        });
    }

    @Bean
    public CommandLineRunner seedWorkbookCatalog() {
        return args -> {
            CatalogSeed data;
            try (var stream = new ClassPathResource(SEED_RESOURCE).getInputStream()) {
                data = objectMapper.readValue(stream, CatalogSeed.class);
            }
            if (data.metadata().schemaVersion() != 2) {
                throw new IllegalStateException("Unsupported Food Catalog seed schema: " + data.metadata().schemaVersion());
            }

            try (var stream = new ClassPathResource("catalog/cooking-guides.json").getInputStream()) {
                var guides = objectMapper.readTree(stream);
                new TransactionTemplate(transactionManager).executeWithoutResult(status -> seed(data, guides));
            }
            log.info("Catalog dataset {} ready: {} ingredient codes, {} yield rules, {} dish codes, {} preferences",
                    data.metadata().datasetId(), data.ingredients().size(), data.yieldRetentionFactors().size(),
                    data.dishes().size(), data.userFoodPreferences().size());
        };
    }

    private void seed(CatalogSeed data, JsonNode guides) {
        jdbcTemplate.execute("SELECT pg_advisory_xact_lock(8132, 1)");

        Map<String, Ingredient> ingredients = new HashMap<>();
        for (Ingredient row : data.ingredients()) {
            String code = row.getVfcCode();
            var ingredient = ingredientRepository.findByVfcCode(code).orElseGet(() -> ingredientRepository.save(row));
            if (ingredients.put(code, ingredient) != null) throw new IllegalArgumentException("Duplicate VFC: " + code);
        }
        for (YieldSeed factor : data.yieldRetentionFactors()) {
            seedYieldFactor(factor, ingredients);
        }

        var codes = data.dishes().stream().map(row -> row.required("code").asString()).toList();
        if (codes.stream().distinct().count() != codes.size()) throw new IllegalArgumentException("Duplicate dish code");
        var byCode = dishRepository.findByCodeIn(codes).stream().collect(Collectors.toMap(Dish::getCode, d -> d));
        Map<String, Long> dishIds = new HashMap<>();
        for (var row : data.dishes()) {
            String code = row.required("code").asString();
            Dish dish = byCode.get(code);
            if (dish == null) {
                dish = dishRepository.save(readDish(row, ingredients, guides.required(code).required("steps")));
            } else if (dish.isCatalogRecipe() && dish.getCreatedByUserId() == null
                    && (dish.getImageUrl() == null || dish.getImageUrl().isBlank())
                    && row.path("imageUrl").isString() && row.required("nameVi").asString().equals(dish.getNameVi())) {
                // Backfill the workbook installed before photos were bundled. Preserve admin overrides.
                dish.setImageUrl(row.get("imageUrl").asString());
            }
            dishIds.put(code, dish.getId());
        }
        for (PreferenceSeed preference : data.userFoodPreferences()) {
            Long dishId = requiredId(dishIds, preference.dishCode(), "dish");
            if (preferenceRepository.findByUserIdAndDishId(preference.userId(), dishId).isEmpty()) {
                catalogService.setUserDishPreference(preference.userId(), dishId, preference.preferenceType());
            }
        }
    }

    private void seedYieldFactor(YieldSeed factor, Map<String, Ingredient> ingredients) {
        Long ingredientId = factor.ingredientCode() == null
                ? null : requiredIngredient(ingredients, factor.ingredientCode()).getId();
        if (yieldFactorRepository.findRule(ingredientId, factor.ingredientGroup(), factor.cookingMethod()).isEmpty()) {
            ingredientService.upsertYieldFactor(UpsertYieldFactorRequest.builder()
                    .ingredientId(ingredientId)
                    .ingredientGroup(factor.ingredientGroup())
                    .cookingMethod(factor.cookingMethod())
                    .yieldFactor(factor.yieldFactor())
                    .oilAbsorptionPct(factor.oilAbsorptionPct())
                    .build());
        }
    }

    // These are precomputed per-serving values. Recalculating with QA yield factors
    // would change the workbook portions, inferred allergy tags and unavailable GI values.
    private Dish readDish(ObjectNode row, Map<String, Ingredient> ingredients, JsonNode steps) {
        var items = objectMapper.treeToValue(row.required("recipeItems"), RecipeSeed[].class);
        ObjectNode fields = row.deepCopy();
        fields.remove("recipeItems");
        Dish dish = objectMapper.treeToValue(fields, Dish.class);
        if (items.length == 0 || !steps.isArray() || steps.isEmpty())
            throw new IllegalArgumentException("Incomplete recipe: " + dish.getCode());
        dish.setRecipeSteps(new ArrayList<>(steps.size()));
        steps.forEach(step -> dish.getRecipeSteps().add(step.asString()));
        dish.setIngredients(new ArrayList<>(items.length));
        for (var item : items) {
            dish.getIngredients().add(DishIngredient.builder()
                    .dish(dish).ingredient(requiredIngredient(ingredients, item.ingredientCode()))
                    .rawWeightG(item.rawWeightG()).recipeWeightG(item.recipeWeightG())
                    .recipePosition(item.recipePosition()).sourceAmountText(item.sourceAmountText())
                    .appliedYieldFactor(item.appliedYieldFactor()).cookedWeightG(item.cookedWeightG())
                    .isMainIngredient(item.mainIngredient()).build());
        }
        return dish;
    }

    private static Ingredient requiredIngredient(Map<String, Ingredient> ingredients, String code) {
        var ingredient = ingredients.get(code);
        if (ingredient == null) throw new IllegalArgumentException("Unknown seed ingredient code: " + code);
        return ingredient;
    }

    private void relax(String table, String... columns) {
        List<String> required = jdbcTemplate.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = ? AND is_nullable = 'NO'
                """, String.class, table);
        for (String column : columns) if (required.contains(column))
            jdbcTemplate.execute("ALTER TABLE " + table + " ALTER COLUMN " + column + " DROP NOT NULL");
    }

    private static Long requiredId(Map<String, Long> ids, String code, String entity) {
        Long id = ids.get(code);
        if (id == null) {
            throw new IllegalArgumentException("Unknown seed " + entity + " code: " + code);
        }
        return id;
    }

    private record CatalogSeed(SeedMetadata metadata, List<Ingredient> ingredients,
                               List<YieldSeed> yieldRetentionFactors, List<ObjectNode> dishes,
                               List<PreferenceSeed> userFoodPreferences) {
    }

    private record SeedMetadata(String datasetId, int schemaVersion, List<Source> sources) {
    }

    private record Source(String key, String description, String url) {
    }

    private record YieldSeed(String ingredientCode, IngredientGroup ingredientGroup, CookingMethod cookingMethod,
                             BigDecimal yieldFactor, BigDecimal oilAbsorptionPct) {
    }

    private record RecipeSeed(String ingredientCode, BigDecimal rawWeightG, BigDecimal recipeWeightG,
                              int recipePosition, String sourceAmountText, BigDecimal appliedYieldFactor,
                              BigDecimal cookedWeightG, boolean mainIngredient) {}

    private record PreferenceSeed(Long userId, String dishCode, PreferenceType preferenceType) {
    }
}
