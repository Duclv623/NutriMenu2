package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

// Older clients send only the four nutrition fields. Omitted role counts must stay unchanged.
public record UpdateMealTemplateRequest(
        @NotNull @PositiveOrZero @Max(100) @Digits(integer = 3, fraction = 2) BigDecimal calorieRatioPct,
        @NotNull @PositiveOrZero @Digits(integer = 3, fraction = 2) BigDecimal minNetCarbG,
        @NotNull @PositiveOrZero @Digits(integer = 3, fraction = 2) BigDecimal maxNetCarbG,
        @NotNull @PositiveOrZero @Digits(integer = 3, fraction = 2) BigDecimal maxGl,
        Boolean allowCompositeDish,
        @PositiveOrZero Integer reqMainStarch,
        @PositiveOrZero Integer reqProteinDish,
        @PositiveOrZero Integer reqVeggieDish,
        @PositiveOrZero Integer reqSoup,
        @PositiveOrZero Integer reqSnack) {

    @AssertTrue(message = "Lượng carb tối thiểu không được vượt quá lượng tối đa.")
    public boolean isCarbRangeValid() {
        return minNetCarbG == null || maxNetCarbG == null || minNetCarbG.compareTo(maxNetCarbG) <= 0;
    }
}
