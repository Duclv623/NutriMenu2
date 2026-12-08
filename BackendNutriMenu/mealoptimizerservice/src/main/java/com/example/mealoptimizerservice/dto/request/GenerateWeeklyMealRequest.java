package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;
import lombok.*;
import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GenerateWeeklyMealRequest {
    @NotNull
    private LocalDate startDate;
    @NotNull
    private GenerateDailyMealRequest dailyTargetTemplate;
}
