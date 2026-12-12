package com.example.mealoptimizerservice.solver;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.dto.MathematicalBreakdownDto;
import com.example.mealoptimizerservice.entity.MealSlotTemplate;
import com.example.mealoptimizerservice.entity.SolverWeightProfile;
import com.example.mealoptimizerservice.entity.enums.*;
import com.google.ortools.sat.*;
import lombok.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

/**
 * LÕI THUẬT TOÁN QUY HOẠCH NGUYÊN GOOGLE OR-TOOLS CP-SAT
 * Đồng nhất hệ số nhân x20 (Scaled x20):
 *   - Dinh dưỡng món ăn: Scaled x10
 *   - Biến khẩu phần s[i,m]: Scaled x2 (1 = 0.5 khẩu phần, 2 = 1.0 khẩu phần, 3 = 1.5 khẩu phần)
 *   => Tích số (Nutr_X10 * s[i,m]) có đơn vị Scaled x20.
 */
@Slf4j
@Component
public class CpSatMealOptimizationEngine {

    @Data
    @Builder
    public static class SolverInputContext {
        private BigDecimal targetCaloriesKcal;
        private BigDecimal targetNetCarbG;
        private BigDecimal targetProteinG;
        private BigDecimal targetFatG;

        @Builder.Default
        private BigDecimal maxDailyGl = new BigDecimal("80.0");
        @Builder.Default
        private BigDecimal maxDailySodiumMg = new BigDecimal("2400.0");
        @Builder.Default
        private BigDecimal maxDailyCholesterolMg = new BigDecimal("300.0");
        @Builder.Default
        private BigDecimal minDailyFiberG = new BigDecimal("20.0");

        private List<MealSlotTemplate> activeSlots;
        private List<DishSolverDto> candidates;
        private SolverWeightProfile weightProfile;
        private boolean enableRandomPerturbation;
        private boolean generalReference;
        private boolean combinedType2;
        private Integer mainMealGlucidLimitG;
        private Integer snackGlucidLimitG;

        // Phục vụ Đổi 1 món lẻ (Partial Re-optimization) & Khóa món (Pin)
        @Builder.Default
        private Map<MealSlot, Set<Long>> lockedDishIdsBySlot = Collections.emptyMap();
        @Builder.Default
        private Map<MealSlot, Set<Long>> forbiddenDishIdsBySlot = Collections.emptyMap();
        @Builder.Default
        private Map<MealSlot, Map<Long, Integer>> fixedServingsBySlot = Collections.emptyMap();

        // Chế độ nới lỏng phục vụ chẩn đoán IIS
        @Builder.Default
        private boolean enforceAntiDuplicateProteinInMeal = true;
        @Builder.Default
        private boolean enforcePerMealCarbAndGlCeiling = true;
    }

    @Data
    @Builder
    public static class SelectedDishSolution {
        private MealSlot mealSlot;
        private DishSolverDto dish;
        private int servingScaledX2;
    }

    @Data
    @Builder
    public static class SolverExecutionResult {
        private SolverRunStatus status;
        private List<SelectedDishSolution> selectedDishes;
        private MathematicalBreakdownDto breakdown;
    }

    public SolverExecutionResult solveOptimalMealPlan(SolverInputContext ctx) {
        return solveOptimalMealPlan(ctx, Long.MAX_VALUE);
    }

    public SolverExecutionResult solveOptimalMealPlan(SolverInputContext ctx, long deadline) {
        long startTime = System.currentTimeMillis();
        CpModel model = new CpModel();

        List<DishSolverDto> candidates = ctx.getCandidates();
        List<MealSlotTemplate> slots = ctx.getActiveSlots();

        // Map lưu biến quyết định: x[m][i] thuộc {0,1} và s[m][i] thuộc {0, min..max}
        Map<MealSlot, Map<Long, BoolVar>> xVars = new EnumMap<>(MealSlot.class);
        Map<MealSlot, Map<Long, IntVar>> sVars = new EnumMap<>(MealSlot.class);
        int totalDecisionVars = 0;

        // 1. KHỞI TẠO BIẾN QUYẾT ĐỊNH & RÀNG BUỘC KÊNH (CHANNELING CONSTRAINTS)
        for (MealSlotTemplate slotTpl : slots) {
            MealSlot slot = slotTpl.getMealSlot();
            xVars.put(slot, new HashMap<>());
            sVars.put(slot, new HashMap<>());

            for (DishSolverDto dish : candidates) {
                if (!dish.getValidMealSlots().contains(slot)) continue;

                String suffix = slot.name() + "_" + dish.getDishId();
                BoolVar x = model.newBoolVar("x_" + suffix);
                IntVar s = model.newIntVar(0, dish.getMaxServingX2(), "s_" + suffix);
                totalDecisionVars += 2;
                if (ctx.isCombinedType2() &&
                        ((ctx.getMaxDailySodiumMg().compareTo(BigDecimal.valueOf(2400)) < 0 && dish.isSodiumUnavailable())
                        || (ctx.getMaxDailyCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0 && dish.isCholesterolUnavailable())))
                    model.addEquality(x, 0);

                // Channeling: x = 0 => s = 0 ; x = 1 => minServingX2 <= s <= maxServingX2
                model.addEquality(s, 0).onlyEnforceIf(x.not());
                model.addGreaterOrEqual(s, dish.getMinServingX2()).onlyEnforceIf(x);
                model.addLessOrEqual(s, dish.getMaxServingX2()).onlyEnforceIf(x);

                // Nếu stepServingX2 == 2 (chỉ ăn khẩu phần chẵn 1.0, 2.0): cấm s = 1 hoặc s = 3
                if (dish.getStepServingX2() == 2) {
                    for (int odd = 1; odd <= dish.getMaxServingX2(); odd += 2) {
                        model.addDifferent(s, odd);
                    }
                }

                // Khóa món (Pin / Partial Re-optimization)
                if (ctx.getLockedDishIdsBySlot().getOrDefault(slot, Set.of()).contains(dish.getDishId())) {
                    model.addEquality(x, 1);
                }
                Integer fixed = ctx.getFixedServingsBySlot().getOrDefault(slot, Map.of()).get(dish.getDishId());
                if (fixed != null) {
                    model.addEquality(x, 1);
                    model.addEquality(s, fixed);
                }
                // Cấm món vừa bị người dùng bấm "Đổi món"
                if (ctx.getForbiddenDishIdsBySlot().getOrDefault(slot, Set.of()).contains(dish.getDishId())) {
                    model.addEquality(x, 0);
                }

                xVars.get(slot).put(dish.getDishId(), x);
                sVars.get(slot).put(dish.getDishId(), s);
            }
        }

        LinearExprBuilder screeningGlDayX200 = LinearExpr.newBuilder();
        // 2. RÀNG BUỘC CỨNG: CẤU TRÚC MÂM CƠM VIỆT NAM & TRẦN ĐƯỜNG HUYẾT TỪNG BỮA
        for (MealSlotTemplate slotTpl : slots) {
            MealSlot slot = slotTpl.getMealSlot();
            Map<Long, BoolVar> slotX = xVars.get(slot);
            Map<Long, IntVar> slotS = sVars.get(slot);

            if (ctx.isGeneralReference()) {
                boolean type2Reference = ctx.isCombinedType2() || ctx.getMainMealGlucidLimitG() != null;
                if (type2Reference) enforceType2ReferenceMeal(model, candidates, slot, slotX);
                else enforceReferenceMeal(model, candidates, slotTpl, slotX);
                LinearExprBuilder energy = LinearExpr.newBuilder();
                LinearExprBuilder screeningGlX200 = LinearExpr.newBuilder();
                LinearExprBuilder sourceGlucidX200 = LinearExpr.newBuilder();
                for (DishSolverDto dish : candidates) {
                    IntVar serving = slotS.get(dish.getDishId());
                    if (serving != null) {
                        energy.addTerm(serving, dish.getCaloriesX10());
                        if (ctx.isCombinedType2()) {
                            // Reserve the source carb amount in the screening budget when GI is missing.
                            // This allowance is never returned as the dish's measured GL.
                            long allowance = dish.getReferenceGlX100() == null ? dish.getSourceGlucidX100() : dish.getReferenceGlX100();
                            screeningGlX200.addTerm(serving, allowance);
                            screeningGlDayX200.addTerm(serving, allowance);
                        }
                        if (type2Reference) sourceGlucidX200.addTerm(serving, dish.getSourceGlucidX100());
                    }
                }
                long dailyTarget = scaleToX20(ctx.getTargetCaloriesKcal());
                boolean snack = slot == MealSlot.MORNING_SNACK || slot == MealSlot.AFTERNOON_SNACK;
                model.addLinearConstraint(energy, dailyTarget * (snack ? 3 : 12) / 100,
                        dailyTarget * (snack ? 20 : 45) / 100);
                if (ctx.isCombinedType2()) {
                    model.addLinearConstraint(sourceGlucidX200, scaleToX20(slotTpl.getMinNetCarbG()) * 10,
                            scaleToX20(slotTpl.getMaxNetCarbG()) * 10);
                    model.addLessOrEqual(screeningGlX200, scaleToX20(slotTpl.getMaxGl()) * 10);
                } else if (type2Reference) {
                    int limit = snack ? ctx.getSnackGlucidLimitG() : ctx.getMainMealGlucidLimitG();
                    model.addLessOrEqual(sourceGlucidX200, limit * 200L);
                }
            } else if (Boolean.TRUE.equals(slotTpl.getAllowCompositeDish())) {
                // Bữa sáng: Chọn đúng 1 món COMPOSITE_DISH (Phở, Bún, Cháo, Miến)
                List<Literal> compVars = filterVarsByRole(candidates, slotX, DishRole.COMPOSITE_DISH);
                model.addEquality(LinearExpr.sum(compVars.toArray(new Literal[0])), 1);
                model.addEquality(LinearExpr.sum(slotX.values().toArray(new Literal[0])), 1);
            } else {
                // Bữa Trưa / Tối / Bữa Phụ: Ghép mâm theo đúng số lượng DishRole yêu cầu
                enforceExactRoleCount(model, candidates, slotX, DishRole.MAIN_STARCH, slotTpl.getReqMainStarch());
                enforceExactRoleCount(model, candidates, slotX, DishRole.PROTEIN_DISH, slotTpl.getReqProteinDish());
                enforceExactRoleCount(model, candidates, slotX, DishRole.VEGGIE_DISH, slotTpl.getReqVeggieDish());
                enforceExactRoleCount(model, candidates, slotX, DishRole.SOUP, slotTpl.getReqSoup());
                enforceExactRoleCount(model, candidates, slotX, DishRole.SNACK, slotTpl.getReqSnack());
            }

            // Kiểm soát Net Carb & GL từng bữa (Scaled x20)
            if (ctx.isEnforcePerMealCarbAndGlCeiling() && !ctx.isGeneralReference()) {
                LinearExprBuilder mealCarbX20 = LinearExpr.newBuilder();
                LinearExprBuilder mealGlX20 = LinearExpr.newBuilder();

                for (DishSolverDto dish : candidates) {
                    IntVar s = slotS.get(dish.getDishId());
                    if (s != null) {
                        mealCarbX20.addTerm(s, dish.getNetCarbX10());
                        mealGlX20.addTerm(s, dish.getGlX10());
                    }
                }

                long minCarbX20 = scaleToX20(slotTpl.getMinNetCarbG());
                long maxCarbX20 = scaleToX20(slotTpl.getMaxNetCarbG());
                long maxGlX20 = scaleToX20(slotTpl.getMaxGl());

                model.addLinearConstraint(mealCarbX20, minCarbX20, maxCarbX20);
                model.addLessOrEqual(mealGlX20, maxGlX20);
            }

            // Chống trùng lặp nhóm nguyên liệu đạm trong cùng 1 bữa (VD: Gà + Gà)
            if (ctx.isEnforceAntiDuplicateProteinInMeal()) {
                for (IngredientGroup proteinGroup : List.of(
                        IngredientGroup.PORK, IngredientGroup.BEEF, IngredientGroup.POULTRY,
                        IngredientGroup.FISH_SEAFOOD, IngredientGroup.SOY_TOFU)) {
                    List<Literal> groupVars = new ArrayList<>();
                    for (DishSolverDto dish : candidates) {
                        if (dish.getIngredientGroup() == proteinGroup && slotX.containsKey(dish.getDishId())) {
                            groupVars.add(slotX.get(dish.getDishId()));
                        }
                    }
                    if (groupVars.size() > 1) {
                        model.addLessOrEqual(LinearExpr.sum(groupVars.toArray(new Literal[0])), 1);
                    }
                }
            }
        }

        // 3. RÀNG BUỘC CỨNG: MỖI MÓN ĂN CHỈ XUẤT HIỆN TỐI ĐA 1 LẦN TRONG NGÀY
        for (DishSolverDto dish : candidates) {
            List<Literal> dishAcrossMeals = new ArrayList<>();
            for (MealSlotTemplate slotTpl : slots) {
                BoolVar x = xVars.get(slotTpl.getMealSlot()).get(dish.getDishId());
                if (x != null) dishAcrossMeals.add(x);
            }
            if (dishAcrossMeals.size() > 1 && !(ctx.isCombinedType2() && dish.getRole() == DishRole.MAIN_STARCH)) {
                model.addLessOrEqual(LinearExpr.sum(dishAcrossMeals.toArray(new Literal[0])), 1);
            }
        }

        // 4. BIẾN BÙ (SLACK VARIABLES) & TỔNG DINH DƯỠNG CẢ NGÀY
        LinearExprBuilder totalCalX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalCarbX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalProtX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalFatX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalFiberX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalGlX20 = LinearExpr.newBuilder();
        LinearExprBuilder referencedGlX200 = LinearExpr.newBuilder();
        LinearExprBuilder totalSodiumX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalCholesterolX20 = LinearExpr.newBuilder();
        LinearExprBuilder totalPrefScore = LinearExpr.newBuilder();

        for (MealSlotTemplate slotTpl : slots) {
            MealSlot slot = slotTpl.getMealSlot();
            for (DishSolverDto dish : candidates) {
                IntVar s = sVars.get(slot).get(dish.getDishId());
                BoolVar x = xVars.get(slot).get(dish.getDishId());
                if (s == null || x == null) continue;

                totalCalX20.addTerm(s, dish.getCaloriesX10());
                totalCarbX20.addTerm(s, dish.getNetCarbX10());
                totalProtX20.addTerm(s, dish.getProteinX10());
                totalFatX20.addTerm(s, dish.getFatX10());
                totalFiberX20.addTerm(s, dish.getFiberX10());
                totalGlX20.addTerm(s, dish.getGlX10());
                if (ctx.getMainMealGlucidLimitG() != null && dish.getReferenceGlX100() != null)
                    referencedGlX200.addTerm(s, dish.getReferenceGlX100());
                totalSodiumX20.addTerm(s, dish.getSodiumX10());
                totalCholesterolX20.addTerm(s, dish.getCholesterolX10());

                int perturbation = ctx.isEnableRandomPerturbation()
                        ? ThreadLocalRandom.current().nextInt(-18, 19) : 0;
                totalPrefScore.addTerm(x, Math.max(10, dish.getBasePreferenceScore() + perturbation));
            }
        }

        // 5. RÀNG BUỘC CỨNG TOÀN NGÀY: GL <= 80/day, NATRI < 2400mg/day, CHOLESTEROL < 200/300mg/day
        long maxDailyGlX20 = scaleToX20(ctx.getMaxDailyGl() != null ? ctx.getMaxDailyGl() : new BigDecimal("80.0"));
        if (ctx.isCombinedType2()) model.addLessOrEqual(screeningGlDayX200, maxDailyGlX20 * 10);
        if (!ctx.isGeneralReference()) model.addLessOrEqual(totalGlX20, maxDailyGlX20);

        long maxDailySodiumX20 = scaleToX20(ctx.getMaxDailySodiumMg() != null ? ctx.getMaxDailySodiumMg() : new BigDecimal("2400.0"));
        // Even for reference menus, the known sodium subtotal must fit the budget.
        model.addLessOrEqual(totalSodiumX20, maxDailySodiumX20);

        long maxDailyCholX20 = scaleToX20(ctx.getMaxDailyCholesterolMg() != null ? ctx.getMaxDailyCholesterolMg() : new BigDecimal("300.0"));
        if (ctx.isCombinedType2() || !ctx.isGeneralReference()) model.addLessOrEqual(totalCholesterolX20, maxDailyCholX20);

        // Đảm bảo Chất xơ đạt tối thiểu 20g/ngày (biến bù fiberUnder để phạt nếu thiếu)
        long minDailyFiberX20 = scaleToX20(ctx.getMinDailyFiberG() != null ? ctx.getMinDailyFiberG() : new BigDecimal("20.0"));
        IntVar fiberUnder = model.newIntVar(0, 5_000, "fiber_under");
        if (ctx.isCombinedType2() || !ctx.isGeneralReference()) {
            model.addGreaterOrEqual(LinearExpr.newBuilder().add(totalFiberX20).add(fiberUnder), minDailyFiberX20);
        }

        long targetCalX20 = scaleToX20(ctx.getTargetCaloriesKcal());
        long targetCarbX20 = scaleToX20(ctx.getTargetNetCarbG());
        long targetProtX20 = scaleToX20(ctx.getTargetProteinG());
        long targetFatX20 = scaleToX20(ctx.getTargetFatG());
        if (ctx.isCombinedType2() || ctx.getMainMealGlucidLimitG() != null) {
            model.addLinearConstraint(totalCalX20, targetCalX20 * 90 / 100, targetCalX20 * 110 / 100);
        }

        IntVar calOver = model.newIntVar(0, 100_000, "cal_over");
        IntVar calUnder = model.newIntVar(0, 100_000, "cal_under");
        model.addEquality(LinearExpr.newBuilder().add(totalCalX20).add(calUnder).addTerm(calOver, -1), targetCalX20);

        IntVar carbOver = model.newIntVar(0, 20_000, "carb_over");
        IntVar carbUnder = model.newIntVar(0, 20_000, "carb_under");
        model.addEquality(LinearExpr.newBuilder().add(totalCarbX20).add(carbUnder).addTerm(carbOver, -1), targetCarbX20);

        IntVar protOver = model.newIntVar(0, 20_000, "prot_over");
        IntVar protUnder = model.newIntVar(0, 20_000, "prot_under");
        model.addEquality(LinearExpr.newBuilder().add(totalProtX20).add(protUnder).addTerm(protOver, -1), targetProtX20);

        IntVar fatOver = model.newIntVar(0, 20_000, "fat_over");
        IntVar fatUnder = model.newIntVar(0, 20_000, "fat_under");
        model.addEquality(LinearExpr.newBuilder().add(totalFatX20).add(fatUnder).addTerm(fatOver, -1), targetFatX20);

        // 6. THIẾT LẬP HÀM MỤC TIÊU ĐA TRỌNG SỐ (MINIMIZE Z)
        SolverWeightProfile wp = ctx.getWeightProfile();
        LinearExprBuilder objective = LinearExpr.newBuilder();

        // Phạt lệch Carb (Phạt nặng gấp 1.5 lần nếu thừa Carb so với thiếu Carb)
        if (ctx.getMainMealGlucidLimitG() == null) {
            objective.addTerm(carbOver, wp.getWeightCarbDeviation() * 3 / 2);
            objective.addTerm(carbUnder, wp.getWeightCarbDeviation());
        }

        // Phạt tổng tải lượng đường huyết GL
        if (!ctx.isGeneralReference()) objective.addTerm(totalGlX20.build(), wp.getWeightGlycemicLoad());
        // Compare only the one GI-matched item required in each reference meal.
        // The remaining items contribute their reported glucid to the meal limit.
        if (ctx.getMainMealGlucidLimitG() != null)
            objective.addTerm(referencedGlX200.build(), Math.max(1L, wp.getWeightGlycemicLoad() / 10));

        // Phạt lệch Calo, Đạm, Béo và phạt thiếu Chất xơ dưới 20g/ngày
        objective.addTerm(calOver, wp.getWeightCalorieDeviation());
        objective.addTerm(calUnder, wp.getWeightCalorieDeviation());
        objective.addTerm(protOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(protUnder, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatUnder, wp.getWeightProteinFatDeviation());
        if (ctx.isCombinedType2() || !ctx.isGeneralReference()) objective.addTerm(fiberUnder, wp.getWeightFiberBonus() * 3);

        // Thưởng Chất xơ & Điểm yêu thích (Mang dấu âm trong hàm Minimize)
        if (!ctx.isGeneralReference()) objective.addTerm(totalFiberX20.build(), -wp.getWeightFiberBonus());
        objective.addTerm(totalPrefScore.build(), -wp.getWeightPreferenceBonus());

        model.minimize(objective);

        // 7. KÍCH HOẠT CP-SAT SOLVER
        CpSolver solver = new CpSolver();
        double remaining = deadline == Long.MAX_VALUE ? wp.getMaxTimeSeconds()
                : (deadline - System.nanoTime()) / 1_000_000_000.0;
        if (remaining <= 0 || Thread.currentThread().isInterrupted()) {
            throw new java.util.concurrent.CancellationException("Solver deadline reached");
        }
        double solveBudget = ctx.isGeneralReference() ? 3.0 : wp.getMaxTimeSeconds();
        solver.getParameters().setMaxTimeInSeconds(Math.min(solveBudget, remaining));
        solver.getParameters().setNumSearchWorkers(wp.getNumSearchWorkers());

        CpSolverStatus status = solver.solve(model);
        if (status == CpSolverStatus.UNKNOWN && deadline != Long.MAX_VALUE) {
            throw new java.util.concurrent.CancellationException("Solver timed out without a solution");
        }
        long elapsedMs = System.currentTimeMillis() - startTime;

        if (status == CpSolverStatus.OPTIMAL || status == CpSolverStatus.FEASIBLE) {
            List<SelectedDishSolution> selected = new ArrayList<>();
            for (MealSlotTemplate slotTpl : slots) {
                MealSlot slot = slotTpl.getMealSlot();
                for (DishSolverDto dish : candidates) {
                    BoolVar x = xVars.get(slot).get(dish.getDishId());
                    IntVar s = sVars.get(slot).get(dish.getDishId());
                    if (x != null && solver.booleanValue(x)) {
                        selected.add(SelectedDishSolution.builder()
                                .mealSlot(slot)
                                .dish(dish)
                                .servingScaledX2((int) solver.value(s))
                                .build());
                    }
                }
            }

            SolverRunStatus mappedStatus = (status == CpSolverStatus.OPTIMAL)
                    ? SolverRunStatus.OPTIMAL : SolverRunStatus.FEASIBLE;

            MathematicalBreakdownDto breakdown = MathematicalBreakdownDto.builder()
                    .solverStatus(mappedStatus)
                    .solveTimeMs(elapsedMs)
                    .objectiveValue(solver.objectiveValue())
                    .totalCandidatesEvaluated(candidates.size())
                    .totalDecisionVariables(totalDecisionVars)
                    .calOverKcal(unscaleFromX20(solver.value(calOver)))
                    .calUnderKcal(unscaleFromX20(solver.value(calUnder)))
                    .carbOverG(unscaleFromX20(solver.value(carbOver)))
                    .carbUnderG(unscaleFromX20(solver.value(carbUnder)))
                    .proteinOverG(unscaleFromX20(solver.value(protOver)))
                    .proteinUnderG(unscaleFromX20(solver.value(protUnder)))
                    .fatOverG(unscaleFromX20(solver.value(fatOver)))
                    .fatUnderG(unscaleFromX20(solver.value(fatUnder)))
                    .fiberUnderG(unscaleFromX20(solver.value(fiberUnder)))
                    .build();

            return SolverExecutionResult.builder()
                    .status(mappedStatus)
                    .selectedDishes(selected)
                    .breakdown(breakdown)
                    .build();
        }

        return SolverExecutionResult.builder()
                .status(SolverRunStatus.INFEASIBLE)
                .selectedDishes(Collections.emptyList())
                .breakdown(MathematicalBreakdownDto.builder()
                        .solverStatus(SolverRunStatus.INFEASIBLE)
                        .solveTimeMs(elapsedMs)
                        .totalCandidatesEvaluated(candidates.size())
                        .totalDecisionVariables(totalDecisionVars)
                        .build())
                .build();
    }

    private void enforceReferenceMeal(CpModel model, List<DishSolverDto> candidates,
                                      MealSlotTemplate template, Map<Long, BoolVar> selected) {
        MealSlot slot = template.getMealSlot();
        if (slot == MealSlot.BREAKFAST || slot == MealSlot.MORNING_SNACK || slot == MealSlot.AFTERNOON_SNACK) {
            model.addEquality(LinearExpr.sum(selected.values().toArray(new Literal[0])), 1);
            return;
        }
        List<Literal> composites = filterVarsByRole(candidates, selected, DishRole.COMPOSITE_DISH);
        BoolVar completeDish = model.newBoolVar("composite_" + slot);
        model.addEquality(LinearExpr.sum(composites.toArray(new Literal[0])), completeDish);
        Map<DishRole, Integer> components = Map.of(
                DishRole.MAIN_STARCH, template.getReqMainStarch(), DishRole.PROTEIN_DISH, template.getReqProteinDish(),
                DishRole.VEGGIE_DISH, template.getReqVeggieDish(), DishRole.SOUP, template.getReqSoup());
        components.forEach((role, count) -> {
            List<Literal> dishes = filterVarsByRole(candidates, selected, role);
            model.addEquality(LinearExpr.newBuilder().add(LinearExpr.sum(dishes.toArray(new Literal[0])))
                    .addTerm(completeDish, count), count);
        });
    }

    private List<Literal> filterVarsByRole(List<DishSolverDto> candidates, Map<Long, BoolVar> slotX, DishRole role) {
        List<Literal> list = new ArrayList<>();
        for (DishSolverDto d : candidates) {
            if (d.getRole() == role && slotX.containsKey(d.getDishId())) {
                list.add(slotX.get(d.getDishId()));
            }
        }
        return list;
    }

    private void enforceType2ReferenceMeal(CpModel model, List<DishSolverDto> candidates, MealSlot slot,
                                           Map<Long, BoolVar> selected) {
        if (slot == MealSlot.AFTERNOON_SNACK || slot == MealSlot.MORNING_SNACK) {
            model.addEquality(LinearExpr.sum(selected.values().toArray(new Literal[0])), 1);
            return;
        }
        if (slot == MealSlot.BREAKFAST) {
            var breakfasts = filterVarsByRole(candidates, selected, DishRole.COMPOSITE_DISH);
            model.addEquality(LinearExpr.sum(breakfasts.toArray(new Literal[0])), 1);
            model.addEquality(LinearExpr.sum(selected.values().toArray(new Literal[0])), 1);
            return;
        }
        for (DishRole role : List.of(DishRole.MAIN_STARCH, DishRole.PROTEIN_DISH, DishRole.VEGGIE_DISH)) {
            var items = filterVarsByRole(candidates, selected, role);
            model.addEquality(LinearExpr.sum(items.toArray(new Literal[0])), 1);
        }
        var soups = filterVarsByRole(candidates, selected, DishRole.SOUP);
        model.addLessOrEqual(LinearExpr.sum(soups.toArray(new Literal[0])), 1);
    }

    private void enforceExactRoleCount(
            CpModel model, List<DishSolverDto> candidates, Map<Long, BoolVar> slotX, DishRole role, int requiredCount) {
        List<Literal> roleVars = filterVarsByRole(candidates, slotX, role);
        if (!roleVars.isEmpty()) {
            model.addEquality(LinearExpr.sum(roleVars.toArray(new Literal[0])), requiredCount);
        } else if (requiredCount > 0) {
            BoolVar impossible = model.newBoolVar("missing_role_" + role);
            model.addEquality(impossible, 1);
            model.addEquality(impossible, 0);
        }
    }

    private static long scaleToX20(BigDecimal val) {
        if (val == null) return 0L;
        return val.multiply(new BigDecimal("20.0")).setScale(0, RoundingMode.HALF_UP).longValue();
    }

    private static BigDecimal unscaleFromX20(long scaledX20) {
        return BigDecimal.valueOf(scaledX20).divide(new BigDecimal("20.0"), 2, RoundingMode.HALF_UP);
    }
}
