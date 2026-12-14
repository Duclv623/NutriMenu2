package com.example.mealoptimizerservice.entity.enums;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** The version belongs to a saved plan, independently of later template changes. */
public enum EnergyPolicy {
    LEGACY(1, 10), FLEXIBLE(2, 3);

    public final int version;
    public final int tolerancePct;

    EnergyPolicy(int version, int tolerancePct) {
        this.version = version;
        this.tolerancePct = tolerancePct;
    }

    public static EnergyPolicy recorded(Integer version) {
        if (version == null || version == LEGACY.version) return LEGACY;
        if (version == FLEXIBLE.version) return FLEXIBLE;
        throw new IllegalStateException("Phiên bản quy tắc năng lượng chưa được hỗ trợ.");
    }

    public record Range(int minPct, int maxPct) {}

    public static Range preferredShare(MealSlot slot) {
        return switch (slot) {
            case BREAKFAST -> new Range(18, 30);
            case LUNCH, DINNER -> new Range(28, 38);
            case SNACK -> new Range(7, 14);
        };
    }

    public BigDecimal minimum(BigDecimal target) {
        return target.multiply(BigDecimal.valueOf(100 - tolerancePct, 2));
    }

    public BigDecimal maximum(BigDecimal target) {
        return target.multiply(BigDecimal.valueOf(100 + tolerancePct, 2));
    }

    public long minimumX200(BigDecimal target) {
        return minimum(target).multiply(BigDecimal.valueOf(200)).setScale(0, RoundingMode.CEILING).longValueExact();
    }

    public long maximumX200(BigDecimal target) {
        return maximum(target).multiply(BigDecimal.valueOf(200)).setScale(0, RoundingMode.FLOOR).longValueExact();
    }

    public boolean allows(BigDecimal target, BigDecimal exact, BigDecimal saved) {
        return exact.compareTo(minimum(target)) >= 0 && saved.compareTo(maximum(target)) <= 0
                && saved.compareTo(minimum(target)) >= 0;
    }
}
