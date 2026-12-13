package com.example.mealoptimizerservice.service;

import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

final class ShoppingRules {
    private ShoppingRules() {}
    enum Section {
        meat("Thịt", 20, "PORK", "BEEF", "POULTRY"),
        fish("Cá & hải sản", 20, "FISH_SEAFOOD"),
        vegetables("Rau củ", 50, "LEAFY_VEG", "ROOT_FRUIT_VEG"),
        fruit("Trái cây", 50, "FRUIT"),
        starch("Tinh bột", 10, "RICE_GRAIN", "NOODLE_TUBER"),
        eggs("Trứng & đậu phụ", 10, "EGG", "SOY_TOFU"),
        dairy("Sữa & chế phẩm", 10, "MILK_DAIRY"),
        nuts("Các loại hạt", 10, "NUT_SEED"),
        seasoning("Gia vị cơ bản", 0, "CONDIMENT"),
        oil("Dầu mỡ", 10, "OIL_FAT"),
        other("Khác", 10);

        final String label;
        final int step;
        final Set<String> groups;
        Section(String label, int step, String... groups) {
            this.label = label;
            this.step = step;
            this.groups = Set.of(groups);
        }
        static Section of(String group) {
            for (var section : values()) if (section.groups.contains(group)) return section;
            return other;
        }
    }

    record Amount(BigDecimal value, String unit) {}
    record Ingredient(String id, String name, String group, BigDecimal grams, String text,
                      String basis, BigDecimal divisor, boolean estimated) {
        String pantryKey() {
            return id.matches("[0-9]+") ? "i-" + id : "n-" + fingerprint(normalize(alias(name).name()));
        }
        Amount amount() {
            Amount parsed = parse(text);
            if (parsed != null && group.equals("EGG") && parsed.unit().equals("quả")) return parsed;
            return grams != null && grams.signum() >= 0 ? new Amount(grams, "g") : parsed;
        }
    }
    private record Alias(String name, String group) {}
    private static final Map<String, Alias> ALIASES = loadAliases();
    private static Map<String, Alias> loadAliases() {
        var aliases = new HashMap<String, Alias>();
        try (var in = new ClassPathResource("shopping-aliases.json").getInputStream()) {
            new ObjectMapper().readTree(in).properties().forEach(entry -> {
                for (var line : entry.getValue()) {
                    String[] names = line.asText().split("\\|");
                    for (String name : names) aliases.put(normalize(name), new Alias(names[0], entry.getKey()));
                }
            });
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return Map.copyOf(aliases);
    }
    static String normalize(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).strip().replaceAll("\\s+", " ");
    }
    private static Alias alias(String name) {
        return ALIASES.getOrDefault(normalize(name), new Alias(name.strip(), "MIXED"));
    }

    // Keep the browser's UTF-16 and unsigned 32-bit buy2 / pantry identifiers across upgrades.
    static String fingerprint(String value) {
        int a = 0x811c9dc5, b = 5381;
        for (int i = 0; i < value.length(); i++) {
            a = (a ^ value.charAt(i)) * 16777619;
            b = b * 33 ^ value.charAt(i);
        }
        return Integer.toUnsignedString(a, 36) + "-" + Integer.toUnsignedString(b, 36);
    }

    private static final Pattern AMOUNT = Pattern.compile(
            "(\\d+(?:\\.\\d+)?|½|¼|¾)\\s*(kg|g|ml|l|quả|củ|chiếc|tép|lát|nhánh|thìa cà phê|thìa canh|nhúm|nắm)");
    static Amount parse(String raw) {
        var match = AMOUNT.matcher(normalize(raw).replace(',', '.'));
        if (!match.matches()) return null;
        var value = switch (match.group(1)) {
            case "½" -> new BigDecimal("0.5");
            case "¼" -> new BigDecimal("0.25");
            case "¾" -> new BigDecimal("0.75");
            default -> new BigDecimal(match.group(1));
        };
        return switch (match.group(2)) {
            case "kg" -> new Amount(value.movePointRight(3), "g");
            case "l" -> new Amount(value.movePointRight(3), "ml");
            default -> new Amount(value, match.group(2));
        };
    }
    static BigDecimal purchase(BigDecimal total, String unit, Section section) {
        if (section == Section.seasoning || unit.isEmpty()) return null;
        int step = switch (unit) {
            case "g" -> total.compareTo(BigDecimal.valueOf(50)) < 0 ? 5 : section.step;
            case "ml" -> 10;
            case "quả", "củ", "chiếc" -> 1;
            default -> 0;
        };
        if (step == 0) return total;
        var size = BigDecimal.valueOf(step);
        return total.divide(size, 0, RoundingMode.CEILING).multiply(size);
    }

    static String text(JsonNode node, String field) {
        return node.path(field).asText("");
    }
    static BigDecimal decimal(JsonNode node, String field) {
        return node.path(field).isNumber() ? node.path(field).decimalValue() : null;
    }

    static List<Ingredient> ingredients(JsonNode food, ObjectMapper json, Set<String> warnings) {
        String dish = text(food, "nameVi"), code = text(food, "code");
        String basis = Set.of("NHOM_RECIPE", "INGREDIENT_SUM_PER_SERVING").contains(text(food, "nutritionBasis")) ? "raw"
                : !text(food, "sourceRecordId").isEmpty() || code.startsWith("NIN_BULK_")
                || code.startsWith("GI_PUBLISHED_") ? "source" : "raw";
        var source = new ArrayList<Ingredient>();
        for (JsonNode row : food.path("recipeBreakdown")) {
            String name = text(row, "ingredientNameVi");
            source.add(new Ingredient(text(row, "ingredientId"), name, row.path("ingredientGroup").asText(alias(name).group()),
                    decimal(row, "rawWeightG"), text(row, "sourceAmountText"), basis, BigDecimal.ONE, false));
        }
        String quality = text(food, "nutritionQualityJson");
        if (!quality.isBlank()) {
            try {
                JsonNode info = json.readTree(quality);
                if (!info.isObject() || !info.path("blockingOcrUncertainties").isEmpty()) warnings.add(dish);
                int i = 0;
                for (JsonNode note : info.path("nonQuantifiedSourceAnnotations")) {
                    warnings.add(dish);
                    String name = note.path("name_vi").asText(text(note, "nameSourceText"));
                    String id = text(food, "id") + "-source-note-" + i++;
                    if (!name.isBlank() && source.stream().noneMatch(r -> normalize(r.name()).equals(normalize(name))))
                        source.add(new Ingredient(id, name, alias(name).group(), null,
                                "Nguồn chưa ghi định lượng riêng", basis, BigDecimal.ONE, false));
                }
            } catch (tools.jackson.core.JacksonException ignored) {
                warnings.add(dish);
            }
        }
        // Estimates fill gaps only when the guide defines a serving. Never add both recipes.
        var guide = food.path("cookingIngredients");
        String kind = text(guide, "basis");
        BigDecimal divisor = switch (kind) {
            case "suggested" -> BigDecimal.ONE;
            case "image" -> decimal(guide, "portionDivisor");
            default -> null;
        };
        if (divisor == null || divisor.signum() <= 0 || !guide.path("items").isArray()) return source;
        var estimates = new ArrayList<Ingredient>();
        for (JsonNode row : guide.path("items")) {
            Alias match = alias(text(row, "name"));
            if (match.name().isBlank()) continue;
            estimates.add(new Ingredient("guide-" + fingerprint(normalize(match.name())), match.name(),
                    match.group(), null, text(row, "amount"), kind, divisor, true));
        }
        if (source.isEmpty()) return estimates;
        return source.stream().map(row -> {
            if (row.grams() != null || parse(row.text()) != null) return row;
            return estimates.stream().filter(line -> normalize(line.name()).equals(normalize(alias(row.name()).name())))
                    .findFirst().map(line -> new Ingredient(row.id(), row.name(), row.group(), null, line.text(), kind,
                            divisor, true)).orElse(row);
        }).toList();
    }
}
