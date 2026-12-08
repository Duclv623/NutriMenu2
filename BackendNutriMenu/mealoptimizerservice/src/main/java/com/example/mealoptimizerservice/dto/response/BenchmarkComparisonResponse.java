package com.example.mealoptimizerservice.dto.response;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BenchmarkComparisonResponse {
    private String profileNameA;
    private MealPlanResponse resultA;
    private String profileNameB;
    private MealPlanResponse resultB;
    private String comparisonConclusionVi;
}
