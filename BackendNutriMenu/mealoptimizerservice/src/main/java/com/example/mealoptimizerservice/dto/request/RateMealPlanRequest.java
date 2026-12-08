package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;
import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class RateMealPlanRequest {
    @NotNull @Min(1) @Max(5)
    private Integer rating;
    private String feedback;
}
