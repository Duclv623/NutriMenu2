package com.example.mealoptimizerservice.dto.response;

import lombok.*;
import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NutritionalAnalyticsResponse {
    private int analyzedDays;
    private int completedItemsCount;
    private BigDecimal adherenceRatePct;
    private BigDecimal avgDailyCaloriesKcal;
    private BigDecimal avgDailyNetCarbG;
    private BigDecimal avgDailyFiberG;
    private BigDecimal avgDailyGl;
}
