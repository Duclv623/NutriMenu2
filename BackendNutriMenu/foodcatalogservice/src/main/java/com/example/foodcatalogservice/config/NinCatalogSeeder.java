package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.service.CatalogMealPolicy;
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
    private final CatalogMealPolicy meals;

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

    private Dish mapDish(NinDish source) {
        NinDish row = source.portion();
        DishRole role = row.role();
        Set<MealSlot> slots = meals.forCatalog(row.nameVi(), role);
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
                .householdUnitLabel(row.unit())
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
        portionNotes(quality, row);
        setType2Evidence(quality, row, true);
        setAllergenEvidence(quality, row, true);
        dish.setNutritionQualityJson(json.writeValueAsString(quality));
        return dish;
    }

    private void refreshSourceEvidence(Dish current, NinDish source) {
        if (current.getNutritionQualityJson() == null
                || !(json.readTree(current.getNutritionQualityJson()) instanceof ObjectNode quality)) return;
        if (current.getCreatedByUserId() != null || !current.getNameVi().equals(source.nameVi())
                || !quality.path("missingFields").isArray() || current.servingCount() != 1
                || current.getCookingMethod() != CookingMethod.AS_TESTED) return;
        NinDish row = source.portion();
        boolean unchanged = row.unit().equals(current.getHouseholdUnitLabel()) && matches(current, row);
        if (!unchanged && "phần theo nguồn".equals(current.getHouseholdUnitLabel()) && matches(current, source)) {
            // Write all seven nutrients together. The entity callback updates the solver's scaled columns.
            var missing = new ArrayList<String>();
            current.setCaloriesKcal(stored(row.energyKcal(), "energyKcal", missing));
            current.setProteinG(stored(row.proteinG(), "proteinG", missing));
            current.setFatG(stored(row.fatG(), "fatG", missing));
            current.setNetCarbG(stored(row.carbohydrateG(), "carbohydrateG", missing));
            current.setTotalCarbG(current.getNetCarbG());
            current.setFiberG(stored(row.fiberG(), "fiberG", missing));
            current.setSodiumMg(stored(row.sodiumMg(), "sodiumMg", missing));
            current.setCholesterolMg(stored(row.cholesterolMg(), "cholesterolMg", missing));
            current.setHouseholdUnitLabel(row.unit());
            quality.set("missingFields", json.valueToTree(missing));
            unchanged = true;
        }
        if (unchanged) portionNotes(quality, row);
        setType2Evidence(quality, row, unchanged);
        setAllergenEvidence(quality, row, true);
        String updated = json.writeValueAsString(quality);
        if (!updated.equals(current.getNutritionQualityJson())) {
            if (jdbc.update("UPDATE dishes SET nutrition_quality_json = ? WHERE id = ? AND nutrition_quality_json = ?",
                    updated, current.getId(), current.getNutritionQualityJson()) != 1)
                throw new IllegalStateException("Concurrent NIN update: " + row.code());
        }
    }

    private static boolean matches(Dish current, NinDish row) {
        return same(current, "energyKcal", current.getCaloriesKcal(), row.energyKcal())
                && same(current, "carbohydrateG", current.getNetCarbG(), row.carbohydrateG())
                && same(current, "carbohydrateG", current.getTotalCarbG(), row.carbohydrateG())
                && same(current, "proteinG", current.getProteinG(), row.proteinG())
                && same(current, "fatG", current.getFatG(), row.fatG())
                && same(current, "fiberG", current.getFiberG(), row.fiberG())
                && same(current, "sodiumMg", current.getSodiumMg(), row.sodiumMg())
                && same(current, "cholesterolMg", current.getCholesterolMg(), row.cholesterolMg());
    }

    private static boolean same(Dish current, String field, BigDecimal stored, BigDecimal source) {
        // A nonzero edit must survive even if legacy metadata still marks it missing.
        if (current.reportedNutrient(field, stored) == null)
            return source == null && (stored == null || stored.signum() == 0);
        return source != null && stored.compareTo(source.setScale(2, RoundingMode.HALF_UP)) == 0;
    }

    private void portionNotes(ObjectNode quality, NinDish row) {
        if (row.portionReview() == null && row.supplement() == null) return;
        var notes = new ArrayList<String>();
        var sources = new java.util.LinkedHashSet<String>();
        if (row.portionReview() != null) {
            notes.add(row.portionReview().note());
            sources.addAll(row.portionReview().sources());
            quality.put("portionDivisor", row.divisor());
        }
        if (row.supplement() != null) {
            notes.add(row.supplement().note());
            sources.add(row.supplement().source());
        }
        quality.put("portionReviewNote", String.join(" ", notes));
        quality.set("portionReviewSources", json.valueToTree(sources));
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
            BigDecimal available = reference.availableCarbG() == null ? row.carbohydrateG() : reference.availableCarbG();
            evidence.put("screeningGl", reference.gi().multiply(available).movePointLeft(2)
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
                           List<MedicalTag> allergenTitleTags, Map<MedicalTag, String> allergenImageNotes,
                           PortionReview portionReview, Supplement supplement) {
        int divisor() {
            return portionReview == null || portionReview.portionDivisor() == null ? 1 : portionReview.portionDivisor();
        }

        String unit() {
            return divisor() == 1 ? "phần theo nguồn" : "1/" + divisor() + " phần theo ảnh nguồn";
        }

        private BigDecimal scale(BigDecimal value) {
            return value == null ? null : value.divide(BigDecimal.valueOf(divisor()), 2, RoundingMode.HALF_UP);
        }

        NinDish portion() {
            if (supplement == null && divisor() == 1) return this;
            var extras = supplement == null ? Map.<String,BigDecimal>of() : supplement.values();
            return new NinDish(code, imageUrl, sourceRecordId, nameVi, role, scale(energyKcal), scale(proteinG),
                    scale(fatG), scale(carbohydrateG), scale(fiberG == null ? extras.get("fiberG") : fiberG),
                    scale(sodiumMg), scale(cholesterolMg == null ? extras.get("cholesterolMg") : cholesterolMg),
                    priority, type2ReferenceEligible, giReference, allergenTitleTags, allergenImageNotes,
                    portionReview, supplement);
        }
    }

    private record PortionReview(Integer portionDivisor, String note, List<String> sources) {}
    private record Supplement(Map<String,BigDecimal> values, String note, String source) {}
    private record GiReference(String food, BigDecimal gi, String source, String locator, String limitation,
                               BigDecimal availableCarbG) {}
}
