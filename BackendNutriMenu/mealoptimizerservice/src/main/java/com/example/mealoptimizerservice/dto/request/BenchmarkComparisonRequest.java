package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;
import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BenchmarkComparisonRequest {
    @NotNull private Long profileIdA;
    @NotNull private Long profileIdB;
    @NotNull private GenerateDailyMealRequest sampleRequest;
}
