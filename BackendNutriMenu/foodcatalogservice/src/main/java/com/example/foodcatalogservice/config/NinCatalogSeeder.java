package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.catalog", name = "seed-enabled", havingValue = "true", matchIfMissing = true)
public class NinCatalogSeeder implements CommandLineRunner {
    private static final String SOURCE_URL = "https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an";
    private final DishRepository dishes;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        NinDish[] source;
        try (var stream = new ClassPathResource("catalog/nin-dishes.json").getInputStream()) {
            source = json.readValue(stream, NinDish[].class);
        }
        jdbc.execute("SELECT pg_advisory_xact_lock(8132, 1)");
        Map<String, Dish> existing = new java.util.HashMap<>();
        dishes.findByCodeIn(Arrays.stream(source).map(NinDish::code).toList())
                .forEach(dish -> existing.put(dish.getCode(), dish));
        List<Dish> newDishes = new ArrayList<>();
        for (NinDish row : source) {
            Dish current = existing.get(row.code());
            if (current == null) {
                newDishes.add(mapDish(row));
            } else if (current.hasNinReferenceNutrition() && row.sourceRecordId().equals(current.getSourceRecordId())) {
                refreshSourceEvidence(current, row);
            }
        }
        dishes.saveAll(newDishes);
        log.info("NIN catalog: {} source dishes, {} inserted, {} with a planning role in the seed",
                source.length, newDishes.size(), Arrays.stream(source).filter(row -> row.role() != null).count());
    }

    private Dish mapDish(NinDish row) {
        DishRole role = row.role();
        Set<MealSlot> slots = role == null ? Set.of() : switch (role) {
            case COMPOSITE_DISH -> Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.DINNER);
            case SNACK -> Set.of(MealSlot.MORNING_SNACK, MealSlot.AFTERNOON_SNACK);
            default -> Set.of(MealSlot.LUNCH, MealSlot.DINNER);
        };
        List<String> missing = new ArrayList<>();
        var quality = json.createObjectNode();
        quality.put("carbohydrateDefinition", "UNSPECIFIED_SOURCE_GLUCID");
        quality.putObject("glycemicEvidence").put("status", "UNAVAILABLE");
        quality.put("planningRoleInferred", role != null);
        quality.put("ingredientsComplete", false);
        Dish dish = Dish.builder()
                .code(row.code()).nameVi(row.nameVi()).imageUrl(row.imageUrl())
                .sourceRecordId(row.sourceRecordId()).sourceUrl(SOURCE_URL)
                .nutritionBasis(Dish.NIN_SOURCE_PORTION).servingWeightBasis("SOURCE_PORTION_MASS_UNKNOWN")
                .householdUnitLabel("phần theo nguồn")
                .cookingMethod(CookingMethod.AS_TESTED)
                .dishRole(role == null ? DishRole.COMPOSITE_DISH : role)
                .primaryIngredientGroup(IngredientGroup.MIXED)
                .mealSlots(new HashSet<>(slots))
                .minServingScaledX2(1).stepServingScaledX2(1)
                .maxServingScaledX2(role == DishRole.COMPOSITE_DISH ? 4 : 5)
                .caloriesKcal(stored(row.energyKcal(), "energyKcal", missing))
                .proteinG(stored(row.proteinG(), "proteinG", missing))
                .fatG(stored(row.fatG(), "fatG", missing))
                .totalCarbG(stored(row.carbohydrateG(), "carbohydrateG", missing))
                .netCarbG(stored(row.carbohydrateG(), "carbohydrateG", null))
                .fiberG(stored(row.fiberG(), "fiberG", missing))
                .sodiumMg(stored(row.sodiumMg(), "sodiumMg", missing))
                .cholesterolMg(stored(row.cholesterolMg(), "cholesterolMg", missing))
                .giLevel(GiLevel.NONE).popularityScore(row.priority()).build();
        quality.set("missingFields", json.valueToTree(missing));
        setType2Evidence(quality, row, true);
        setAllergenEvidence(quality, row, true);
        dish.setNutritionQualityJson(json.writeValueAsString(quality));
        return dish;
    }

    private void refreshSourceEvidence(Dish current, NinDish row) {
        if (current.getNutritionQualityJson() == null
                || !(json.readTree(current.getNutritionQualityJson()) instanceof ObjectNode quality)) return;
        // Apply the reviewed GI mapping only to the unchanged source identity and nutrient basis.
        BigDecimal sourceCarb = current.reportedNutrient("carbohydrateG", current.getNetCarbG());
        boolean unchanged = current.getNameVi().equals(row.nameVi()) && (
                sourceCarb == null ? row.carbohydrateG() == null
                        : row.carbohydrateG() != null && sourceCarb.compareTo(row.carbohydrateG().setScale(2, RoundingMode.HALF_UP)) == 0);
        setType2Evidence(quality, row, unchanged);
        setAllergenEvidence(quality, row, current.getNameVi().equals(row.nameVi()));
        String updated = json.writeValueAsString(quality);
        if (!updated.equals(current.getNutritionQualityJson())) {
            jdbc.update("UPDATE dishes SET nutrition_quality_json = ? WHERE id = ? AND nutrition_quality_json = ?",
                    updated, current.getId(), current.getNutritionQualityJson());
        }
    }

    private void setType2Evidence(ObjectNode quality, NinDish row, boolean unchanged) {
        quality.put("type2ReferenceEligible", unchanged && row.type2ReferenceEligible());
        var evidence = quality.putObject("glycemicEvidence");
        GiReference reference = row.giReference();
        if (reference == null || !unchanged) {
            evidence.put("status", "UNAVAILABLE");
            return;
        }
        evidence.put("status", "COMPARABLE_PUBLISHED_GI");
        evidence.set("reference", json.valueToTree(reference));
        if (row.carbohydrateG() != null) {
            evidence.put("screeningGl", reference.gi().multiply(row.carbohydrateG()).movePointLeft(2)
                    .setScale(2, RoundingMode.HALF_UP));
        }
    }

    private void setAllergenEvidence(ObjectNode quality, NinDish row, boolean nameMatchesSource) {
        ObjectNode tags = quality.path("perAllergenEvidence") instanceof ObjectNode entries
                ? entries : json.createObjectNode();
        tags.properties().stream()
                .filter(entry -> Set.of("NIN_SOURCE_TITLE", "NIN_INGREDIENT_IMAGE").contains(entry.getValue().path("method").asText()))
                .map(Map.Entry::getKey).toList().forEach(tags::remove);
        if (nameMatchesSource) {
            for (MedicalTag tag : row.allergenTitleTags()) {
                allergenEvidence(tags, tag, "NIN_SOURCE_TITLE", row.nameVi(), SOURCE_URL);
            }
            row.allergenImageNotes().forEach((tag, note) ->
                    allergenEvidence(tags, tag, "NIN_INGREDIENT_IMAGE", note, row.imageUrl()));
        }
        if (tags.isEmpty()) quality.remove("perAllergenEvidence");
        else quality.set("perAllergenEvidence", tags);
    }

    private void allergenEvidence(ObjectNode tags, MedicalTag tag, String method, String evidence, String source) {
        tags.putObject(tag.name()).put("status", "PRESENT").put("method", method)
                .put("evidence", evidence).put("sourceUrl", source);
    }

    private BigDecimal stored(BigDecimal value, String field, List<String> missing) {
        if (value != null) return value;
        if (missing != null) missing.add(field);
        return BigDecimal.ZERO;
    }

    private record NinDish(String code, String imageUrl, String sourceRecordId, String nameVi, DishRole role,
                           BigDecimal energyKcal, BigDecimal proteinG, BigDecimal fatG,
                           BigDecimal carbohydrateG, BigDecimal fiberG, BigDecimal sodiumMg,
                           BigDecimal cholesterolMg, int priority, boolean type2ReferenceEligible, GiReference giReference,
                           List<MedicalTag> allergenTitleTags, Map<MedicalTag, String> allergenImageNotes) {}

    private record GiReference(String food, BigDecimal gi, String source, String locator, String limitation) {}
}
