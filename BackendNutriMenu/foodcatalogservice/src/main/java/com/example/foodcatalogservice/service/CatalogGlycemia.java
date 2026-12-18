package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.GiLevel;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/** All quantities are per catalog serving, on the glucose = 100 scale. */
@Component
public class CatalogGlycemia {
    public record Source(String title, String url) {}
    public record PortionImage(String url, String sourceId, int divisor) {}
    public record ComponentGi(String name, String amount, BigDecimal availableCarbG, BigDecimal gi,
                              String giSource, String note) {}

    public record Term(String name, BigDecimal carbG, BigDecimal gi, String match, String source) {}

    /** Low-confidence model. It cannot turn a missing reference into a passing GI or GL. */
    public record Model(String method, BigDecimal gi, BigDecimal gl, BigDecimal carbG,
                        String basis, List<Term> terms) {
        public boolean scenarioOnly() { return "SEASONING_SCENARIO".equals(method); }

        void validate(String code, Review review, BigDecimal servingCarb, boolean quantified) {
            if (method == null || gi == null || gl == null || carbG == null || carbG.signum() <= 0
                    || terms == null || terms.isEmpty() || basis == null || basis.isBlank())
                throw new IllegalArgumentException("Missing GI model input for " + code);
            boolean valid = switch (method) {
                case "SEASONING_SCENARIO" -> "NIN_BULK_VPF_000193".equals(code) && quantified
                        && "INSUFFICIENT".equals(review.status()) && review.availableCarbG() == null
                        && servingCarb.signum() == 0 && review.portionImage() != null
                        && carbG.compareTo(new BigDecimal("1.045")) == 0 && terms.size() == 1;
                case "GL_PROXY" -> "GI_ONLY".equals(review.status()) && gi.compareTo(review.gi()) == 0;
                case "IMPUTED_RECIPE" -> "INSUFFICIENT".equals(review.status()) && quantified
                        && review.availableCarbG() != null;
                case "IMPUTED_SOURCE" -> "INSUFFICIENT".equals(review.status()) && review.availableCarbG() == null;
                default -> false;
            };
            boolean recipe = "IMPUTED_RECIPE".equals(method);
            BigDecimal expected = recipe ? review.availableCarbG() : servingCarb;
            if (!valid || (!scenarioOnly() && (servingCarb.signum() <= 0 || carbG.compareTo(expected) != 0)))
                throw new IllegalArgumentException("Invalid GI model for " + code);
            var grams = BigDecimal.ZERO;
            var weighted = BigDecimal.ZERO;
            for (var term : terms) {
                if (term == null || term.carbG() == null || term.carbG().signum() <= 0
                        || term.gi() == null || term.gi().signum() <= 0 || term.match() == null || term.match().isBlank()
                        || term.source() == null || !term.source().startsWith("https://")
                        || java.net.URI.create(term.source()).getHost() == null
                        || term.name() == null || term.name().isBlank())
                    throw new IllegalArgumentException("Invalid GI comparator for " + code);
                grams = grams.add(term.carbG());
                weighted = weighted.add(term.carbG().multiply(term.gi()));
            }
            if (grams.compareTo(carbG) != 0 || weighted.divide(grams, 3, RoundingMode.HALF_UP).compareTo(gi) != 0
                    || weighted.movePointLeft(2).setScale(2, RoundingMode.HALF_UP).compareTo(gl) != 0)
                throw new IllegalArgumentException("GI/GL model calculation mismatch for " + code);

            // A model can still add up after a source ingredient or its GI has changed.
            if (recipe && (review.ingredients() == null || review.ingredients().isEmpty()
                    || review.ingredients().stream().anyMatch(i -> i.availableCarbG() == null)))
                throw new IllegalArgumentException("Missing GI recipe inputs for " + code);
            if (review.ingredients() == null || scenarioOnly()) return;
            var inputs = review.ingredients().stream()
                    .filter(i -> i.availableCarbG() != null && i.availableCarbG().signum() > 0).toList();
            var known = inputs.stream().map(ComponentGi::availableCarbG).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (!recipe && known.compareTo(grams) > 0) {
                if (terms.size() != 1) throw new IllegalArgumentException("Conflicting carb sources for " + code);
                return;
            }
            int residual = known.compareTo(grams) < 0 ? 1 : 0;
            if ((recipe && residual != 0) || terms.size() != inputs.size() + residual)
                throw new IllegalArgumentException("GI term count mismatch for " + code);
            for (int index = 0; index < inputs.size(); index++) {
                var input = inputs.get(index);
                var term = terms.get(index);
                if (!input.name().equals(term.name()) || input.availableCarbG().compareTo(term.carbG()) != 0
                        || (input.gi() != null && (input.gi().compareTo(term.gi()) != 0
                            || !term.source().equals(input.giSource()))))
                    throw new IllegalArgumentException("Stale GI component for " + code);
            }
        }
    }

    public record Review(String status, BigDecimal gi, BigDecimal gl, BigDecimal availableCarbG,
                         String basis, List<Source> sources, List<ComponentGi> ingredients,
                         PortionImage portionImage, Model model) {
        // Only for the catalog display and its GI filter. Keep GI/GL for planning separate.
        public boolean usesModelGi() {
            return gi == null && model != null && !model.scenarioOnly() && "INSUFFICIENT".equals(status);
        }

        public BigDecimal displayGi() {
            return usesModelGi() ? model.gi() : gi;
        }

        public String level() {
            return GiLevel.fromValue(displayGi()).name();
        }
    }

    private record Entry(String name, String sourceId, String unit, BigDecimal carb, BigDecimal energy,
                         String method, Map<String, BigDecimal> weights, Review review) {}
    private final Map<String, Entry> entries = new HashMap<>();
    private final ObjectMapper json;

    public CatalogGlycemia(ObjectMapper json) throws IOException {
        this.json = json;
        // Historical NIN and team recipe evidence is bundled only with the test fixtures.
        if (!new ClassPathResource("catalog/nin-dishes.json").exists()) return;
        var reviews = read("glycemic-reviews");
        var guides = read("cooking-guides");
        for (var entry : read("glycemic-models").properties()) {
            if (!(reviews.get(entry.getKey()) instanceof tools.jackson.databind.node.ObjectNode review))
                throw new IllegalArgumentException("No GI review for " + entry.getKey());
            review.set("model", entry.getValue());
        }
        for (var row : read("nin-dishes")) register(row, false, reviews, guides);
        for (var row : read("team-recipes").path("dishes")) register(row, true, reviews, guides);
    }

    private JsonNode read(String name) throws IOException {
        String path = "cooking-guides".equals(name) ? "legacy/cooking-guides.json" : "catalog/" + name + ".json";
        try (var in = new ClassPathResource(path).getInputStream()) {
            return json.readTree(in);
        }
    }

    private void register(JsonNode row, boolean team, JsonNode reviews, JsonNode guides) {
        String code = row.path("code").asText();
        var ref = row.path("giReference");
        if (!ref.isObject() && !reviews.has(code)) return;
        int divisor = row.path("portionReview").path("portionDivisor").asInt(1);
        var guide = guides.path(code).path("ingredients");
        String unit = team ? "1 khẩu phần theo công thức" : divisor == 1 ? "phần theo nguồn"
                : "1/" + divisor + " phần theo ảnh nguồn";
        BigDecimal carb = team ? new BigDecimal(row.path("availableExact").asText())
                : perServing(row.path("carbohydrateG"), divisor);
        BigDecimal energy = perServing(row.path(team ? "energy" : "energyKcal"), divisor);
        if (carb == null || energy == null || carb.signum() < 0) return;
        Map<String, BigDecimal> weights = new HashMap<>();
        for (var line : row.path("lines")) weights.put(line.path("code").asText(), line.path("grams").decimalValue());
        Review review;
        if (ref.isObject()) {
            BigDecimal gi = ref.path("gi").decimalValue();
            if (gi.signum() <= 0 || ref.path("source").asText("").isBlank()) throw new IllegalArgumentException(code);
            var gl = load(gi, carb);
            review = new Review("COMPARABLE_PUBLISHED_GI", gi, gl, team ? carb : null,
                    ref.path("food").asText() + ". " + ref.path("limitation").asText()
                    + (team ? " GL tính theo carb khả dụng của công thức." :
                    " GL sàng lọc tính theo glucid nguồn, chưa xác nhận lượng carb khả dụng."),
                    List.of(new Source(ref.path("locator").asText(), ref.path("source").asText())), null, null, null);
        } else {
            var data = json.treeToValue(reviews.path(code), Review.class);
            boolean quantified = team || ("image".equals(guide.path("basis").asText())
                    && divisor == guide.path("portionDivisor").asInt(1));
            // New GI evidence has its own source. Never give a suggested cooking guide allergy clearance.
            var photo = data.portionImage();
            if (photo != null) {
                if (team || !row.path("sourceRecordId").asText().equals(photo.sourceId())
                        || photo.divisor() != divisor || photo.url() == null
                        || !photo.url().startsWith("https://viendinhduong.vn/storage/app/uploads/public/")
                        || data.ingredients() == null || data.ingredients().isEmpty()
                        || data.sources() == null || data.sources().stream().noneMatch(s -> photo.url().equals(s.url())))
                    throw new IllegalArgumentException("Invalid portion evidence for " + code);
                quantified = true;
            }
            review = validate(code, data, carb, quantified);
        }
        entries.put(code, new Entry(row.path(team ? "name" : "nameVi").asText(),
                team ? code : row.path("sourceRecordId").asText(), unit, carb, energy,
                team ? row.path("method").asText() : null, weights, review));
    }

    private static BigDecimal perServing(JsonNode value, int divisor) {
        return value.isNumber() ? value.decimalValue().divide(BigDecimal.valueOf(divisor), 2, RoundingMode.HALF_UP) : null;
    }

    private static BigDecimal load(BigDecimal gi, BigDecimal available) {
        return gi.multiply(available).movePointLeft(2).setScale(2, RoundingMode.HALF_UP);
    }

    static Review validate(String code, Review data, BigDecimal carb, boolean quantified) {
        BigDecimal gi = data.gi(), gl = data.gl(), available = data.availableCarbG();
        boolean calculated = false;
        // Require an explicit review before computing a mixed-dish value. An unreviewed
        // list can omit the broth, sauce or an entire ingredient.
        if ("ESTIMATE".equals(data.status()) && data.ingredients() != null && !data.ingredients().isEmpty()) {
            BigDecimal total = BigDecimal.ZERO, weighted = BigDecimal.ZERO;
            for (var item : data.ingredients()) {
                BigDecimal grams = item.availableCarbG();
                if (grams == null || grams.signum() < 0 || (grams.signum() > 0 &&
                        (item.gi() == null || item.gi().signum() <= 0 || item.giSource() == null || item.giSource().isBlank())))
                    throw new IllegalArgumentException("Incomplete recipe for " + code);
                if (grams.signum() == 0) continue;
                total = total.add(grams);
                weighted = weighted.add(grams.multiply(item.gi()));
            }
            if (total.signum() <= 0 || available != null && total.compareTo(available) != 0)
                throw new IllegalArgumentException("Available carb mismatch for " + code);
            var calculatedGi = weighted.divide(total, 3, RoundingMode.HALF_UP);
            var calculatedGl = weighted.movePointLeft(2).setScale(2, RoundingMode.HALF_UP);
            if ((gi != null && calculatedGi.compareTo(gi) != 0) || (gl != null && calculatedGl.compareTo(gl) != 0))
                throw new IllegalArgumentException("Ingredient calculation mismatch for " + code);
            available = total;
            gi = calculatedGi;
            gl = calculatedGl;
            calculated = true;
        }
        boolean valid = switch (data.status()) {
            case "ESTIMATE" -> quantified && gi != null && gi.signum() > 0 && available != null
                    && available.signum() > 0 && gl != null && (calculated || load(gi, available).compareTo(gl) == 0);
            case "NOT_APPLICABLE" -> quantified && gi == null && carb.signum() == 0 && available != null
                    && available.signum() == 0 && gl != null && gl.signum() == 0;
            case "GI_ONLY" -> gi != null && gi.signum() > 0 && gl == null;
            case "INSUFFICIENT" -> gi == null && gl == null;
            default -> false;
        };
        if (!valid || data.basis() == null || data.basis().isBlank() || data.sources() == null
                || data.sources().isEmpty() || data.sources().stream().anyMatch(s -> s.url() == null || s.url().isBlank()))
            throw new IllegalArgumentException("Invalid glycemic review for " + code);

        if (data.model() != null) data.model().validate(code, data, carb, quantified);
        return new Review(data.status(), gi, gl, available, data.basis(), data.sources(), data.ingredients(),
                data.portionImage(), data.model());
    }

    // The updated NIN entry for Thịt gà xào sả has blank glucid. Older imports used a zero placeholder.
    public boolean unresolvedGlucid(Dish dish) {
        return dish.hasNinReferenceNutrition() && "NIN_BULK_VPF_000193".equals(dish.getCode())
                && dish.getNetCarbG() != null && dish.getNetCarbG().signum() == 0;
    }

    public Review review(Dish dish) {
        Entry entry = entries.get(dish.getCode());
        if (entry == null || dish.getCreatedByUserId() != null || !entry.name().equals(dish.getNameVi())
                || !entry.sourceId().equals(dish.getSourceRecordId()) || !entry.unit().equals(dish.getHouseholdUnitLabel())
                || !matches(entry.energy(), dish.reportedNutrient("energyKcal", dish.getCaloriesKcal()))
                || !matches(entry.carb(), dish.reportedNutrient("carbohydrateG", dish.getNetCarbG()))) return null;
        if (entry.method() == null) return dish.hasNinReferenceNutrition() ? entry.review() : null;
        if (dish.getNutritionQualityJson() == null) return null;
        try {
            var quality = json.readTree(dish.getNutritionQualityJson());
            if (!quality.path("ingredientsComplete").asBoolean(false) || entry.carb().compareTo(
                    new BigDecimal(quality.path("availableCarbExact").asText(""))) != 0) return null;
        } catch (NumberFormatException | tools.jackson.core.JacksonException invalid) {
            return null;
        }
        if (!dish.isTeamRecipe() || dish.getCookingMethod() == null || !entry.method().equals(dish.getCookingMethod().name())
                || dish.getIngredients().size() != entry.weights().size()) return null;
        var remaining = new HashMap<>(entry.weights());
        for (var link : dish.getIngredients()) {
            var grams = remaining.remove(link.getIngredient().getSourceFoodCode());
            if (grams == null || !matches(grams, link.getRawWeightG())) return null;
        }
        return entry.review();
    }

    private static boolean matches(BigDecimal expected, BigDecimal actual) {
        return actual != null && expected.setScale(2, RoundingMode.HALF_UP).compareTo(actual) == 0;
    }

    // The workbook explicitly codes some low-carb recipes as GI 0, GL 0.
    // A default zero or a missing measurement alone is not enough.
    static boolean hasZeroEvidence(JsonNode evidence, BigDecimal gl) {
        return gl != null && gl.signum() == 0
                && "NOT_APPLICABLE".equals(evidence.path("status").asText(""))
                && evidence.path("zeroIsCode").isBoolean() && evidence.path("zeroIsCode").asBoolean();
    }

    boolean hasEstimatedGi(Dish dish) {
        var gi = dish.getEstimatedGi();
        if (gi == null || gi.signum() < 0) return false;
        if (gi.signum() > 0) return true;
        if (!dish.isCatalogRecipe() || dish.getNutritionQualityJson() == null) return false;
        try {
            var evidence = json.readTree(dish.getNutritionQualityJson()).path("glycemicEvidence");
            return hasZeroEvidence(evidence, dish.getGlycemicLoad());
        } catch (tools.jackson.core.JacksonException invalid) {
            return false;
        }
    }

    public String level(Dish dish) {
        if (dish.isCatalogRecipe() && dish.getEstimatedGi() != null && dish.getEstimatedGi().signum() == 0)
            return hasEstimatedGi(dish) ? GiLevel.LOW.name() : GiLevel.NONE.name();
        if (!dish.hasNinReferenceNutrition() && !dish.isTeamRecipe()) return GiLevel.fromValue(dish.getEstimatedGi()).name();
        Review value = review(dish);
        return value == null ? "NONE" : value.level();
    }
}
