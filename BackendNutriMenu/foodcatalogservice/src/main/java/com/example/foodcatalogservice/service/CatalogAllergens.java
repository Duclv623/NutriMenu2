package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.MedicalTag;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.text.Normalizer;
import java.util.*;

import static com.example.foodcatalogservice.entity.enums.MedicalTag.*;

/** Screening of declared ingredients only. Never infer that a product is allergen-free. */
@Component
public class CatalogAllergens {
    private static final Set<MedicalTag> ALL = EnumSet.of(ALLERGEN_EGG, ALLERGEN_DAIRY, ALLERGEN_FISH,
            ALLERGEN_SEAFOOD, ALLERGEN_SOY, ALLERGEN_PEANUT, ALLERGEN_NUT, ALLERGEN_WHEAT);

    public record Screening(String basis, Set<MedicalTag> detected, Set<MedicalTag> unresolved,
                            List<String> unclearIngredients) {
        public boolean allows(Set<MedicalTag> avoid) {
            return ALL.containsAll(avoid) && Collections.disjoint(detected, avoid)
                    && Collections.disjoint(unresolved, avoid)
                    && !(avoid.contains(ALLERGEN_SEAFOOD)
                         && (detected.contains(ALLERGEN_FISH) || unresolved.contains(ALLERGEN_FISH)));
        }
    }

    private record Rule(Set<MedicalTag> detected, Set<MedicalTag> unresolved) {}
    private record Reference(String sourceId, String name, Set<String> recipeNames, Screening screening) {}
    private final Map<String, Reference> references = new HashMap<>();
    private final ObjectMapper json;

    public CatalogAllergens(ObjectMapper json) throws IOException {
        this.json = json;
        // Historical NIN and team recipe evidence is bundled only with the test fixtures.
        if (!new ClassPathResource("catalog/nin-dishes.json").exists()) return;
        Map<String, Rule> rules = new HashMap<>();
        for (var group : resource("allergen-ingredients")) {
            if (!group.path("names").isArray() || !group.path("detected").isArray() || !group.path("unresolved").isArray())
                throw new IllegalArgumentException("Invalid ingredient rule");
            var rule = new Rule(tags(group.path("detected")), tags(group.path("unresolved")));
            for (var ingredient : group.path("names")) {
                if (rules.put(key(ingredient.asText()), rule) != null)
                    throw new IllegalArgumentException("Duplicate ingredient: " + ingredient);
            }
        }
        var guides = resource("cooking-guides");
        for (var row : resource("nin-dishes")) {
            String code = row.path("code").asText();
            var ingredients = guides.path(code).path("ingredients");
            if (ingredients.isMissingNode()) continue;
            var detected = tags(row.path("allergenTitleTags"));
            row.path("allergenImageNotes").properties().forEach(e -> detected.add(MedicalTag.valueOf(e.getKey())));
            references.put(code, new Reference(row.path("sourceRecordId").asText(), row.path("nameVi").asText(),
                    Set.of(), screenGuide(ingredients, rules, detected, false)));
        }

        // A partially imported recipe must not pass just because its remaining links have no tags.
        var team = resource("team-recipes");
        Map<String, JsonNode> teamIngredients = new HashMap<>();
        for (var item : team.path("ingredients")) teamIngredients.put(item.path("code").asText(), item);
        for (var row : team.path("dishes")) {
            String code = row.path("code").asText();
            var ingredients = guides.path(code).path("ingredients");
            if (!"team".equals(ingredients.path("basis").asText(""))) continue;
            var names = new HashSet<String>();
            var detected = EnumSet.noneOf(MedicalTag.class);
            for (var line : row.path("lines")) {
                var item = Objects.requireNonNull(teamIngredients.get(line.path("code").asText()), code);
                names.add(key(item.path("name").asText()));
                detected.addAll(tags(item.path("tags")));
            }
            references.put(code, new Reference(code, row.path("name").asText(), Set.copyOf(names),
                    screenGuide(ingredients, rules, detected, true)));
        }
    }

    private static Screening screenGuide(JsonNode ingredients, Map<String, Rule> rules,
                                         Set<MedicalTag> detected, boolean team) {
        var unresolved = EnumSet.noneOf(MedicalTag.class);
        var unclear = new LinkedHashSet<String>();
        String basis = team ? "recipe" : ingredients.path("basis").asText("unavailable");
        if (!team && (!"image".equals(basis) || !ingredients.path("items").isArray() || ingredients.path("items").isEmpty()))
            unresolved.addAll(ALL);
        for (String field : List.of("items", "additional")) {
            var list = ingredients.path(field);
            if (!list.isMissingNode() && !list.isArray()) unresolved.addAll(ALL);
            for (var item : list) {
                String name = item.path("name").asText("");
                Rule rule = rules.get(key(name));
                if (rule == null || !rule.unresolved().isEmpty()) unclear.add(name);
                if (rule != null) detected.addAll(rule.detected());
                unresolved.addAll(rule == null ? ALL : rule.unresolved());
            }
        }
        return new Screening(basis, Set.copyOf(detected), Set.copyOf(unresolved), List.copyOf(unclear));
    }

    private JsonNode resource(String name) throws IOException {
        String path = "cooking-guides".equals(name) ? "legacy/cooking-guides.json" : "catalog/" + name + ".json";
        try (var input = new ClassPathResource(path).getInputStream()) {
            return json.readTree(input);
        }
    }

    private static String key(String name) {
        // Preserve Vietnamese accents (cá / cà, mì / mí).
        return Normalizer.normalize(name, Normalizer.Form.NFC).trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static EnumSet<MedicalTag> tags(JsonNode array) {
        var tags = EnumSet.noneOf(MedicalTag.class);
        for (var tag : array) {
            if ("*".equals(tag.asText())) tags.addAll(ALL);
            else tags.add(MedicalTag.valueOf(tag.asText()));
        }
        if (!ALL.containsAll(tags)) throw new IllegalArgumentException("Unsupported allergen: " + array);
        return tags;
    }

    public Screening screen(Dish dish) {
        var detected = EnumSet.noneOf(MedicalTag.class);
        detected.addAll(dish.getMedicalTags());
        detected.retainAll(ALL);
        var unresolved = EnumSet.noneOf(MedicalTag.class);
        String basis = "recipe";
        List<String> unclear = List.of();
        var recipeNames = new HashSet<String>();
        for (var link : dish.getIngredients()) {
            var ingredient = link.getIngredient();
            detected.addAll(ingredient.getAllergenTags());
            recipeNames.add(key(ingredient.getNameVi()));
        }
        if (dish.hasNinReferenceNutrition() || dish.isTeamRecipe()) {
            Reference reference = references.get(dish.getCode());
            if (reference == null || dish.getCreatedByUserId() != null
                    || dish.isTeamRecipe() != "recipe".equals(reference.screening().basis())
                    || !reference.recipeNames().equals(recipeNames)
                    || (dish.isTeamRecipe() && recipeNames.isEmpty())
                    || !reference.sourceId().equals(dish.getSourceRecordId()) || !reference.name().equals(dish.getNameVi())) {
                return new Screening("unavailable", detected, Set.copyOf(ALL), List.of());
            }
            var guide = reference.screening();
            basis = guide.basis();
            detected.addAll(guide.detected());
            unresolved.addAll(guide.unresolved());
            unclear = guide.unclearIngredients();
        } else if (dish.getIngredients().isEmpty()) {
            unresolved.addAll(ALL);
        }
        try {
            var quality = json.readTree(Objects.requireNonNullElse(dish.getNutritionQualityJson(), "{}"));
            var evidence = quality.path("perAllergenEvidence");
            var complete = quality.path("ingredientsComplete");
            if (!quality.isObject() || ((dish.hasNinReferenceNutrition() || dish.isTeamRecipe()) && !complete.isBoolean())
                    || (dish.isTeamRecipe() && !complete.asBoolean(false))
                    || (!evidence.isMissingNode() && !evidence.isObject())) unresolved.addAll(ALL);
            for (String field : List.of("blockingOcrUncertainties", "nonQuantifiedSourceAnnotations")) {
                var notes = quality.path(field);
                if (!notes.isMissingNode() && (!notes.isArray() || !notes.isEmpty())) unresolved.addAll(ALL);
            }
            for (MedicalTag tag : ALL) {
                var entry = evidence.path(tag.name());
                if (entry.isMissingNode()) continue;
                String status = entry.path("status").asText("");
                if ("PRESENT".equals(status)) detected.add(tag);
                else if (!"ABSENT_CONFIRMED".equals(status)) unresolved.add(tag);
            }
        } catch (tools.jackson.core.JacksonException invalidQuality) {
            unresolved.addAll(ALL);
        }
        return new Screening(basis, detected, unresolved, unclear);
    }
}
