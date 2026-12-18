package com.example.mealoptimizerservice.entity.enums;

import com.example.mealoptimizerservice.entity.enums.EnergyPolicy.Range;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Set;
import static com.example.mealoptimizerservice.entity.enums.MealSlot.*;

/** Selected once from the profile target. Saved plans retain the matching template code. */
public enum EnergyBand {
    LOW(1200, 1800, new Macro(50, 55, 60), new Macro(15, 17.5, 20), new Macro(20, 27.5, 30),
            new Range(18, 30), new Range(28, 38), EnumSet.of(BREAKFAST, LUNCH, AFTERNOON_SNACK, DINNER)),
    MEDIUM(1801, 2500, new Macro(40, 45, 50), new Macro(20, 22.5, 25), new Macro(30, 32.5, 40),
            new Range(18, 25), new Range(25, 35), EnumSet.complementOf(EnumSet.of(EVENING_SNACK))),
    HIGH(2501, 3500, new Macro(30, 35, 40), new Macro(20, 22.5, 25), new Macro(35, 42.5, 45),
            new Range(15, 25), new Range(20, 30), EnumSet.allOf(MealSlot.class));

    public record Macro(int minPct, double targetPct, int maxPct) {
        BigDecimal grams(int kcal, int kcalPerGram) {
            return BigDecimal.valueOf(kcal).multiply(BigDecimal.valueOf(targetPct))
                    .divide(BigDecimal.valueOf(100L * kcalPerGram), 1, RoundingMode.HALF_UP);
        }
    }

    private final int minKcal, maxKcal;
    public final Macro carb, protein, fat;
    private final Range breakfast, main;
    private final Set<MealSlot> slots;

    EnergyBand(int minKcal, int maxKcal, Macro carb, Macro protein, Macro fat,
               Range breakfast, Range main, EnumSet<MealSlot> slots) {
        this.minKcal = minKcal;
        this.maxKcal = maxKcal;
        this.carb = carb;
        this.protein = protein;
        this.fat = fat;
        this.breakfast = breakfast;
        this.main = main;
        this.slots = Collections.unmodifiableSet(slots);
    }

    public static EnergyBand forKcal(int kcal) {
        for (var band : values()) if (kcal >= band.minKcal && kcal <= band.maxKcal) return band;
        throw new IllegalArgumentException("Mục tiêu phải từ 1.200 đến 3.500 kcal/ngày.");
    }

    public static EnergyBand forTemplate(String code) {
        for (var band : values()) if (band.templateCode().equals(code)) return band;
        return LOW; // Legacy templates used four meals.
    }

    public Set<MealSlot> slots() { return slots; }
    public String templateCode() { return "STANDARD_" + slots.size() + "_MEALS"; }
    public BigDecimal carbG(int kcal) { return carb.grams(kcal, 4); }
    public BigDecimal proteinG(int kcal) { return protein.grams(kcal, 4); }
    public BigDecimal fatG(int kcal) { return fat.grams(kcal, 9); }

    public Range preferredShare(MealSlot slot) {
        return switch (slot) {
            case BREAKFAST -> breakfast;
            case LUNCH, DINNER -> main;
            case MORNING_SNACK, AFTERNOON_SNACK, EVENING_SNACK -> new Range(7, 14);
        };
    }

    // Nominal ratios for the legacy admin fields. Personal plans use preferredShare.
    public int nominalShare(MealSlot slot) {
        return switch (slot) {
            case BREAKFAST -> this == LOW ? 25 : 20;
            case LUNCH -> this == LOW ? 35 : this == MEDIUM ? 30 : 25;
            case DINNER -> this == HIGH ? 25 : 30;
            case MORNING_SNACK, AFTERNOON_SNACK, EVENING_SNACK -> 10;
        };
    }
}
