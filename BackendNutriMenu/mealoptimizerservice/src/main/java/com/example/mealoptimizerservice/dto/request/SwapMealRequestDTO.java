package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;

public record SwapMealRequestDTO(@Min(1) long baseVersion, @Min(0) long profileVersion,
                         @NotBlank String itemId, @NotBlank String dishId, @DecimalMin("0.5") @DecimalMax("3") double servingMultiplier,
                         @Size(max=100) String previewSignature,
                         @jakarta.validation.Valid RepeatConfirmation repeatConfirmation) {
    public SwapMealRequestDTO(long baseVersion, long profileVersion, String itemId, String dishId,
                              double servingMultiplier, String previewSignature) {
        this(baseVersion, profileVersion, itemId, dishId, servingMultiplier, previewSignature, null);
    }
}
