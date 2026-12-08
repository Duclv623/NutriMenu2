package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ManualReplaceItemRequest {
    @NotNull
    private Long newDishId;
    @NotNull @Min(1) @Max(6)
    private Integer newServingScaledX2;
    @Valid
    private MealEditPolicy policy;
}
