package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import java.text.Normalizer;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Match one profile entry against a single name at a time, keeping Vietnamese accents when provided. */
final class FoodExclusion {
    private static final Pattern WORD = Pattern.compile("\\p{L}+");
    private static final Set<String> BEEF = Set.of("thịt", "bò");
    private final boolean ascii;
    private final Set<String> terms;
    private final boolean beef;

    FoodExclusion(String entry) {
        ascii = entry.chars().allMatch(c -> c < 128);
        terms = words(entry, ascii);
        beef = terms.equals(ascii ? Set.of("thit", "bo") : BEEF);
    }

    boolean matches(Dish dish) {
        if (terms.isEmpty()) return false;
        return matchesName(dish.getNameVi()) || dish.getIngredients().stream()
                .anyMatch(link -> matches(link.getIngredient()));
    }

    private boolean matches(Ingredient ingredient) {
        // Cuts such as "nạm bò" have no "thịt" token. Dairy belongs to a separate group.
        if (beef && ingredient.getIngredientGroup() == IngredientGroup.BEEF) return true;
        return matchesName(ingredient.getNameVi());
    }

    private boolean matchesName(String name) {
        // "thit bo" must not match "thịt vịt bỏ da" or "thịt bồ câu".
        if (beef && ascii && !name.chars().allMatch(c -> c < 128))
            return words(name, false).containsAll(BEEF);
        return words(name, ascii).containsAll(terms);
    }

    private static Set<String> words(String value, boolean ascii) {
        String text = ascii ? VietnameseTextUtils.removeAccents(value)
                : Normalizer.normalize(value, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        return WORD.matcher(text).results().map(m -> m.group()).collect(Collectors.toSet());
    }
}
