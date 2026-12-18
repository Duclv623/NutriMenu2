package com.example.mealoptimizerservice.dto.response;

import com.example.mealoptimizerservice.entity.MealPlan;
import com.example.mealoptimizerservice.entity.MealPlanItem;
import com.example.mealoptimizerservice.entity.enums.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import com.example.mealoptimizerservice.dto.MathematicalBreakdownDto;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MealPlanResponse {
    private Long planId;
    private Long userId;
    private Long version;
    private Long sourceProfileVersion;
    private java.time.LocalDateTime createdAt;
    private String changeSignature;
    private boolean validationPassed;
    private boolean generalReference;
    private boolean teamRecipe;
    private boolean combinedType2;
    private Integer mainMealCarbsLimitG;
    private Integer snackCarbsLimitG;
    private LocalDate planDate;
    private SolverRunStatus solverStatus;
    private Long solveTimeMs;
    private BigDecimal targetCaloriesKcal;
    private String templateCode;
    private Integer energyPolicyVersion;
    private Integer energyTolerancePct;
    private BigDecimal minEnergyKcal;
    private BigDecimal maxEnergyKcal;
    private BigDecimal actualCaloriesKcal;
    private BigDecimal targetNetCarbG;
    private BigDecimal actualNetCarbG;
    private BigDecimal actualFiberG;
    private BigDecimal targetProteinG;
    private BigDecimal actualProteinG;
    private BigDecimal targetFatG;
    private BigDecimal actualFatG;
    private BigDecimal actualTotalGl;
    private BigDecimal actualSodiumMg;
    private BigDecimal actualCholesterolMg;
    private Integer userRating;
    private String userFeedback;
    private Map<MealSlot, List<MealPlanItemResponse>> mealsBySlot;
    private List<String> medicalWarnings;
    private MathematicalBreakdownDto mathBreakdown;

    public static MealPlanResponse fromEntity(MealPlan plan, MathematicalBreakdownDto math, List<String> warnings) {
        Map<MealSlot, List<MealPlanItemResponse>> grouped = new EnumMap<>(MealSlot.class);
        for (MealPlanItem item : plan.getItems()) {
            MealPlanItemResponse row = MealPlanItemResponse.fromEntity(item);
            if (plan.isGeneralReference() && !plan.isCombinedType2()) row.setGlycemicLoad(null);
            grouped.computeIfAbsent(item.getMealSlot(), k -> new ArrayList<>())
                    .add(row);
        }
        // The catalog and JPA can return the side before the main breakfast dish.
        var breakfast = grouped.get(MealSlot.BREAKFAST);
        if (plan.isCombinedType2() && breakfast != null)
            breakfast.sort(Comparator.comparing(row -> row.getDishRole() == DishRole.SNACK));
        var currentItems = plan.getItems().stream().filter(item -> item.getStatus() != MealItemStatus.SKIPPED).toList();
        var policy = plan.isCombinedType2() ? EnergyPolicy.recorded(plan.getEnergyPolicyVersion()) : null;
        var target = plan.getTargetCaloriesKcal();
        return MealPlanResponse.builder()
                .energyPolicyVersion(policy == null ? null : policy.version)
                .energyTolerancePct(policy == null ? null : policy.tolerancePct)
                .minEnergyKcal(policy == null || target == null ? null : policy.minimum(target))
                .maxEnergyKcal(policy == null || target == null ? null : policy.maximum(target))
                .planId(plan.getId())
                .generalReference(plan.isGeneralReference()).teamRecipe(plan.isTeamRecipe()).combinedType2(plan.isCombinedType2())
                .mainMealCarbsLimitG(plan.getMainMealCarbsLimitG())
                .snackCarbsLimitG(plan.getSnackCarbsLimitG())
                .userId(plan.getUserId())
                .version(plan.getVersion())
                .sourceProfileVersion(plan.getSourceProfileVersion()).createdAt(plan.getCreatedAt())
                .planDate(plan.getPlanDate())
                .solverStatus(plan.getSolverStatus())
                .solveTimeMs(plan.getSolveTimeMs())
                .templateCode(plan.getTemplateCode())
                .targetCaloriesKcal(plan.getTargetCaloriesKcal())
                .actualCaloriesKcal(plan.getActualCaloriesKcal())
                .targetNetCarbG(plan.getTargetNetCarbG())
                .actualNetCarbG(plan.getActualNetCarbG())
                .actualFiberG(currentItems.stream().anyMatch(MealPlanItem::isFiberUnavailable) ? null : plan.getActualFiberG())
                .targetProteinG(plan.getTargetProteinG())
                .actualProteinG(plan.getActualProteinG())
                .targetFatG(plan.getTargetFatG())
                .actualFatG(plan.getActualFatG())
                .actualTotalGl(plan.isGeneralReference() && !plan.isCombinedType2() ? null : plan.getActualTotalGl())
                .actualSodiumMg(currentItems.stream().anyMatch(MealPlanItem::isSodiumUnavailable) ? null : plan.getActualSodiumMg())
                .actualCholesterolMg(currentItems.stream().anyMatch(MealPlanItem::isCholesterolUnavailable) ? null : plan.getActualCholesterolMg())
                .userRating(plan.getUserRating())
                .userFeedback(plan.getUserFeedback())
                .mealsBySlot(grouped)
                .medicalWarnings(warnings != null ? warnings : Collections.emptyList())
                .mathBreakdown(plan.isGeneralReference() ? null : math)
                .build();
    }
}
