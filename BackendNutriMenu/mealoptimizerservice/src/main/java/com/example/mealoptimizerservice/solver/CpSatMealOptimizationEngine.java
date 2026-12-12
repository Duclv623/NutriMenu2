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
 * Ngưỡng cứng V1 dùng x200 để giữ số liệu theo khẩu phần đến hai chữ số thập phân.
 * Mục tiêu mềm và mô phỏng quản trị dùng x20:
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
        private boolean combinedType2;
        private Long includeDishId;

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

        List<DishSolverDto> candidates = ctx.isCombinedType2()
                ? ctx.getCandidates().stream().filter(d -> d.supportsType2(BigDecimal.valueOf(50))).toList()
                : ctx.getCandidates();
        LinearExprBuilder objective = LinearExpr.newBuilder();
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
                boolean allowed = ctx.isCombinedType2() ? dish.fitsType2Slot(slot) : dish.getValidMealSlots().contains(slot);
                if (!allowed) continue;

                String suffix = slot.name() + "_" + dish.getDishId();
                BoolVar x = model.newBoolVar("x_" + suffix);
                IntVar s = model.newIntVar(0, dish.getMaxServingX2(), "s_" + suffix);
                totalDecisionVars += 2;
                // Channeling: x = 0 => s = 0 ; x = 1 => minServingX2 <= s <= maxServingX2
                model.addEquality(s, 0).onlyEnforceIf(x.not());
                model.addGreaterOrEqual(s, dish.getMinServingX2()).onlyEnforceIf(x);
                model.addLessOrEqual(s, dish.getMaxServingX2()).onlyEnforceIf(x);

                if (dish.getStepServingX2() > 1) {
                    for (int value = 1; value <= dish.getMaxServingX2(); value++)
                        if (value % dish.getStepServingX2() != 0) model.addDifferent(s, value);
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

        if (ctx.getIncludeDishId() != null) {
            // Only filtered candidates have decision variables. An unavailable dish makes the day infeasible.
            LinearExprBuilder requested = LinearExpr.newBuilder();
            for (var slotVars : xVars.values()) {
                BoolVar selected = slotVars.get(ctx.getIncludeDishId());
                if (selected != null) requested.add(selected);
            }
            model.addGreaterOrEqual(requested, 1);
        }

        // 2. RÀNG BUỘC CỨNG: CẤU TRÚC MÂM CƠM VIỆT NAM & TRẦN ĐƯỜNG HUYẾT TỪNG BỮA
        for (MealSlotTemplate slotTpl : slots) {
            MealSlot slot = slotTpl.getMealSlot();
            Map<Long, BoolVar> slotX = xVars.get(slot);
            Map<Long, IntVar> slotS = sVars.get(slot);

            if (ctx.isCombinedType2()) {
                enforceType2ReferenceMeal(model, candidates, slot, slotX);
                LinearExprBuilder energy = LinearExpr.newBuilder();
                for (DishSolverDto dish : candidates) {
                    IntVar serving = slotS.get(dish.getDishId());
                    if (serving != null) energy.addTerm(serving, dish.getCaloriesX10());
                }
                long mealTarget = scaleToX20(ctx.getTargetCaloriesKcal().multiply(slotTpl.getCalorieRatioPct()).movePointLeft(2));
                addRangePenalty(model, objective, energy, mealTarget, mealTarget,
                        ctx.getWeightProfile().getWeightCalorieDeviation(), "energy_" + slot);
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
            if (ctx.isEnforcePerMealCarbAndGlCeiling() && !ctx.isCombinedType2()) {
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
        LinearExprBuilder totalGl = LinearExpr.newBuilder();
        LinearExprBuilder exactEnergy = LinearExpr.newBuilder();
        LinearExprBuilder roundedEnergy = LinearExpr.newBuilder();
        LinearExprBuilder fruitX200 = LinearExpr.newBuilder();
        LinearExprBuilder totalSodium = LinearExpr.newBuilder();
        LinearExprBuilder totalCholesterol = LinearExpr.newBuilder();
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
                if (ctx.isCombinedType2()) {
                    // Positive half-portions round up by 0.005 in the saved item when both factors are odd.
                    // Use the exact lower energy bound and the rounded upper bounds.
                    IntVar odd = null;
                    if (((dish.getEnergyX100() | dish.getSodiumX100() | dish.getCholesterolX100()
                            | dish.getReferenceGlX100()) & 1) != 0 && dish.getStepServingX2() % 2 != 0) {
                        odd = model.newIntVar(0, 1, "half_" + slot + "_" + dish.getDishId());
                        model.addModuloEquality(odd, s, 2);
                    }
                    exactEnergy.addTerm(s, dish.getEnergyX100());
                    addPortion(roundedEnergy, s, odd, dish.getEnergyX100());
                    addPortion(totalGl, s, odd, dish.getReferenceGlX100());
                    addPortion(totalSodium, s, odd, dish.getSodiumX100());
                    addPortion(totalCholesterol, s, odd, dish.getCholesterolX100());
                    fruitX200.addTerm(s, dish.getFruitGramsX100());
                } else {
                    totalGl.addTerm(s, dish.getGlX10());
                    totalSodium.addTerm(s, dish.getSodiumX10());
                    totalCholesterol.addTerm(s, dish.getCholesterolX10());
                }

                int perturbation = ctx.isEnableRandomPerturbation()
                        ? ThreadLocalRandom.current().nextInt(-18, 19) : 0;
                totalPrefScore.addTerm(x, Math.max(10, dish.getBasePreferenceScore() + perturbation));
            }
        }

        // 5. RÀNG BUỘC CỨNG TOÀN NGÀY: GL <= 80/day, NATRI < 2400mg/day, CHOLESTEROL < 300mg/day
        if (ctx.isCombinedType2()) {
            model.addLessOrEqual(totalGl, 80 * 200);
            model.addLessOrEqual(totalSodium, 2400 * 200 - 1);
            model.addLessOrEqual(totalCholesterol, 300 * 200 - 1);
        } else {
            model.addLessOrEqual(totalGl, scaleToX20(Objects.requireNonNullElse(ctx.getMaxDailyGl(), BigDecimal.valueOf(80))));
            model.addLessOrEqual(totalSodium, scaleToX20(Objects.requireNonNullElse(ctx.getMaxDailySodiumMg(), BigDecimal.valueOf(2400))));
            model.addLessOrEqual(totalCholesterol, scaleToX20(Objects.requireNonNullElse(ctx.getMaxDailyCholesterolMg(), BigDecimal.valueOf(300))));
        }

        // Đảm bảo Chất xơ đạt tối thiểu 20g/ngày (biến bù fiberUnder để phạt nếu thiếu)
        long minDailyFiberX20 = scaleToX20(ctx.getMinDailyFiberG() != null ? ctx.getMinDailyFiberG() : new BigDecimal("20.0"));
        IntVar fiberUnder = model.newIntVar(0, 5_000, "fiber_under");
        model.addGreaterOrEqual(LinearExpr.newBuilder().add(totalFiberX20).add(fiberUnder), minDailyFiberX20);

        long targetCalX20 = scaleToX20(ctx.getTargetCaloriesKcal());
        long targetCarbX20 = scaleToX20(ctx.getTargetNetCarbG());
        long targetProtX20 = scaleToX20(ctx.getTargetProteinG());
        long targetFatX20 = scaleToX20(ctx.getTargetFatG());
        if (ctx.isCombinedType2()) {
            model.addGreaterOrEqual(exactEnergy, targetCalX20 * 9);
            model.addLessOrEqual(roundedEnergy, targetCalX20 * 11);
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
        objective.addTerm(carbOver, wp.getWeightCarbDeviation() * 3 / 2);
        objective.addTerm(carbUnder, wp.getWeightCarbDeviation());
        if (ctx.isCombinedType2()) {
            // Preferred gram targets come from the profile. The percentage ranges
            // describe the energy actually supplied by the selected dishes.
            var calories = totalCalX20.build();
            addMacroPenalty(model, objective, calories, totalCarbX20.build(), 4, 50, 60,
                    wp.getWeightCarbDeviation(), "carb");
            addMacroPenalty(model, objective, calories, totalProtX20.build(), 4, 15, 20,
                    wp.getWeightProteinFatDeviation(), "protein");
            addMacroPenalty(model, objective, calories, totalFatX20.build(), 9, 20, 30,
                    wp.getWeightProteinFatDeviation(), "fat");
            addRangePenalty(model, objective, totalFiberX20, 20 * 20, 25 * 20, wp.getWeightFiberBonus(), "fiber");
            addRangePenalty(model, objective, fruitX200, 100 * 200, 200 * 200, 1, "fruit");
        } else {
            objective.addTerm(totalGl.build(), wp.getWeightGlycemicLoad());
        }

        // Phạt lệch Calo, Đạm, Béo và phạt thiếu Chất xơ dưới 20g/ngày
        objective.addTerm(calOver, wp.getWeightCalorieDeviation());
        objective.addTerm(calUnder, wp.getWeightCalorieDeviation());
        objective.addTerm(protOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(protUnder, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatUnder, wp.getWeightProteinFatDeviation());
        objective.addTerm(fiberUnder, wp.getWeightFiberBonus() * 3);

        // Thưởng Chất xơ & Điểm yêu thích (Mang dấu âm trong hàm Minimize)
        if (!ctx.isCombinedType2()) objective.addTerm(totalFiberX20.build(), -wp.getWeightFiberBonus());
        objective.addTerm(totalPrefScore.build(), -wp.getWeightPreferenceBonus());

        model.minimize(objective);

        // 7. KÍCH HOẠT CP-SAT SOLVER
        CpSolver solver = new CpSolver();
        double remaining = deadline == Long.MAX_VALUE ? wp.getMaxTimeSeconds()
                : (deadline - System.nanoTime()) / 1_000_000_000.0;
        if (remaining <= 0 || Thread.currentThread().isInterrupted()) {
            throw new java.util.concurrent.CancellationException("Solver deadline reached");
        }
        double solveBudget = ctx.isCombinedType2() ? 3.0 : wp.getMaxTimeSeconds();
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

    private static List<Literal> filterVarsByRole(List<DishSolverDto> candidates, Map<Long, BoolVar> slotX, DishRole role) {
        List<Literal> result = new ArrayList<>();
        for (DishSolverDto dish : candidates) {
            if (dish.getRole() == role && slotX.containsKey(dish.getDishId())) result.add(slotX.get(dish.getDishId()));
        }
        return result;
    }

    private static void addPortion(LinearExprBuilder total, IntVar serving, IntVar odd, long hundredths) {
        total.addTerm(serving, hundredths);
        if (odd != null && (hundredths & 1) != 0) total.add(odd);
    }

    private static void addMacroPenalty(CpModel model, LinearExprBuilder objective, LinearExpr calories,
                                        LinearExpr grams, int kcalPerGram, int minPct, int maxPct,
                                        long weight, String name) {
        // All amounts use x20. Express deviation in grams so the weight has
        // the same meaning as the point target, without dividing by a variable.
        IntVar deviation = model.newIntVar(0, 100_000, name + "_range_deviation");
        long factor = 100L * kcalPerGram;
        model.addGreaterOrEqual(LinearExpr.newBuilder().addTerm(grams, factor).addTerm(deviation, factor)
                .addTerm(calories, -minPct), 0);
        model.addLessOrEqual(LinearExpr.newBuilder().addTerm(grams, factor).addTerm(deviation, -factor)
                .addTerm(calories, -maxPct), 0);
        objective.addTerm(deviation, weight);
    }

    private static void addRangePenalty(CpModel model, LinearExprBuilder objective, LinearExprBuilder value,
                                        long low, long high, long weight, String name) {
        IntVar deviation = model.newIntVar(0, 100_000_000L, name + "_deviation");
        model.addGreaterOrEqual(LinearExpr.newBuilder().add(value).add(deviation), low);
        model.addLessOrEqual(LinearExpr.newBuilder().add(value).addTerm(deviation, -1), high);
        objective.addTerm(deviation, weight);
    }

    private void enforceType2ReferenceMeal(CpModel model, List<DishSolverDto> candidates, MealSlot slot,
                                           Map<Long, BoolVar> selected) {
        if (slot == MealSlot.SNACK) {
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
