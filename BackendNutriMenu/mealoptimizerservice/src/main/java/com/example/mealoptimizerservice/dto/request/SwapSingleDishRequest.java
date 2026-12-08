package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;
import java.util.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SwapSingleDishRequest {
    @NotNull
    private Long droppedMealPlanItemId;
    @Builder.Default
    private Set<Long> additionalExcludedDishIds = new HashSet<>();
    @Valid
    private MealEditPolicy policy;
}
