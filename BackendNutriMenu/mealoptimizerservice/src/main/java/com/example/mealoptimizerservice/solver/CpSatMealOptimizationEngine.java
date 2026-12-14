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
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

/**
 * LÕI THUẬT TOÁN QUY HOẠCH NGUYÊN GOOGLE OR-TOOLS CP-SAT
 * Năng lượng thực đơn cá nhân dùng x200, giữ cả phần lẻ 0,005 trước khi làm tròn.
 * Các chất dinh dưỡng mềm và mô phỏng quản trị dùng x20:
 *   - Dinh dưỡng món ăn: Scaled x10
 *   - Biến khẩu phần s[i,m]: Scaled x2 (1 = 0.5 khẩu phần, 2 = 1.0 khẩu phần, 3 = 1.5 khẩu phần)
 *   => Tích số (Nutr_X10 * s[i,m]) có đơn vị Scaled x20.
 */
@Slf4j
@Component
public class CpSatMealOptimizationEngine {
    private static final int PERSONAL_SEARCH_SECONDS = 3;
    private static final int WEEKLY_SEARCH_LIMIT_SECONDS = 8;

    @Data
    @Builder(toBuilder = true)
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
        private boolean weeklyDay;
        @Builder.Default
        private EnergyPolicy energyPolicy = EnergyPolicy.FLEXIBLE;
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
        long startTime = System.nanoTime();
        CpModel model = new CpModel();

        List<DishSolverDto> candidates = ctx.isCombinedType2()
                ? ctx.getCandidates().stream().filter(d -> d.supportsType2(BigDecimal.valueOf(50))).toList()
                : ctx.getCandidates();
        LinearExprBuilder objective = LinearExpr.newBuilder();
        List<MealSlotTemplate> slots = ctx.getActiveSlots();

        // A literal represents one legal serving of a dish in a slot. This avoids integer
        // channeling and parity variables, including for dishes sold as a single portion.
        Map<MealSlot, List<Portion>> choices = new EnumMap<>(MealSlot.class);
        Map<Long, List<Literal>> acrossMeals = new HashMap<>();
        int totalDecisionVars = 0;
        for (var template : slots) {
            var slot = template.getMealSlot();
            var portions = new ArrayList<Portion>();
            choices.put(slot, portions);
            var fixed = ctx.getFixedServingsBySlot().getOrDefault(slot, Map.of());
            var forbidden = ctx.getForbiddenDishIdsBySlot().getOrDefault(slot, Set.of());
            for (var dish : candidates) {
                boolean allowed = ctx.isCombinedType2() ? dish.fitsType2Slot(slot) : dish.getValidMealSlots().contains(slot);
                if (!allowed || forbidden.contains(dish.getDishId())) continue;
                int noise = ctx.isEnableRandomPerturbation() ? ThreadLocalRandom.current().nextInt(-18, 19) : 0;
                int score = dish.preferenceScore(noise);
                for (int half = dish.getMinServingX2(); half <= dish.getMaxServingX2(); half++) {
                    if (!dish.allowsPortion(half)) continue;
                    var pick = model.newBoolVar(slot + "_" + dish.getDishId() + "_" + half);
                    portions.add(new Portion(dish, half, pick, score));
                    if (!ctx.isCombinedType2() || dish.getRole() != DishRole.MAIN_STARCH)
                        acrossMeals.computeIfAbsent(dish.getDishId(), k -> new ArrayList<>()).add(pick);
                }
            }
            totalDecisionVars += portions.size();
            fixed.forEach((id, half) -> model.addExactlyOne(portions.stream()
                    .filter(p -> id.equals(p.dish().getDishId()) && p.half() == half).map(Portion::pick).toList()));
            enforceMealStructure(model, template, portions, ctx.isCombinedType2());
            if (ctx.isEnforcePerMealCarbAndGlCeiling() && !ctx.isCombinedType2()) {
                var mealCarbX20 = LinearExpr.newBuilder();
                var mealGlX20 = LinearExpr.newBuilder();
                for (var p : portions) {
                    mealCarbX20.addTerm(p.pick(), p.half() * p.dish().getNetCarbX10());
                    mealGlX20.addTerm(p.pick(), p.half() * p.dish().getGlX10());
                }
                model.addLinearConstraint(mealCarbX20, scaleToX20(template.getMinNetCarbG()), scaleToX20(template.getMaxNetCarbG()));
                model.addLessOrEqual(mealGlX20, scaleToX20(template.getMaxGl()));
            }
            if (ctx.isEnforceAntiDuplicateProteinInMeal()) {
                for (var group : List.of(IngredientGroup.PORK, IngredientGroup.BEEF, IngredientGroup.POULTRY,
                        IngredientGroup.FISH_SEAFOOD, IngredientGroup.SOY_TOFU)) {
                    var picks = portions.stream().filter(p -> p.dish().getIngredientGroup() == group).map(Portion::pick).toList();
                    if (picks.size() > 1) model.addAtMostOne(picks);
                }
            }
        }
        // Only starch may repeat across meals. Exactly one starch portion is allowed per main meal.
        for (var picks : acrossMeals.values()) if (picks.size() > 1) model.addAtMostOne(picks);
        if (ctx.getIncludeDishId() != null) {
            model.addBoolOr(choices.values().stream().flatMap(List::stream)
                    .filter(p -> ctx.getIncludeDishId().equals(p.dish().getDishId())).map(Portion::pick).toList());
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
        Map<MealSlot, LinearExprBuilder> mealEnergy = new EnumMap<>(MealSlot.class);
        LinearExprBuilder fruitX200 = LinearExpr.newBuilder();
        LinearExprBuilder totalSodium = LinearExpr.newBuilder();
        LinearExprBuilder totalCholesterol = LinearExpr.newBuilder();
        LinearExprBuilder totalPrefScore = LinearExpr.newBuilder();

        for (var entry : choices.entrySet()) {
            var meal = LinearExpr.newBuilder();
            if (ctx.isCombinedType2()) mealEnergy.put(entry.getKey(), meal);
            for (var portion : entry.getValue()) {
                var dish = portion.dish();
                var pick = portion.pick();
                int half = portion.half();
                totalCalX20.addTerm(pick, half * dish.getCaloriesX10());
                totalCarbX20.addTerm(pick, half * dish.getNetCarbX10());
                totalProtX20.addTerm(pick, half * dish.getProteinX10());
                totalFatX20.addTerm(pick, half * dish.getFatX10());
                totalFiberX20.addTerm(pick, half * dish.getFiberX10());
                if (ctx.isCombinedType2()) {
                    long exact = half * dish.getEnergyX100();
                    exactEnergy.addTerm(pick, exact);
                    roundedEnergy.addTerm(pick, roundedX200(exact));
                    meal.addTerm(pick, roundedX200(exact));
                    totalGl.addTerm(pick, roundedX200(half * dish.getReferenceGlX100()));
                    totalSodium.addTerm(pick, roundedX200(half * dish.getSodiumX100()));
                    totalCholesterol.addTerm(pick, roundedX200(half * dish.getCholesterolX100()));
                    fruitX200.addTerm(pick, half * dish.getFruitGramsX100());
                } else {
                    totalGl.addTerm(pick, half * dish.getGlX10());
                    totalSodium.addTerm(pick, half * dish.getSodiumX10());
                    totalCholesterol.addTerm(pick, half * dish.getCholesterolX10());
                }
                totalPrefScore.addTerm(pick, portion.score());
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
        long energyScale = ctx.isCombinedType2() ? 200 : 20;
        long targetEnergy = ctx.isCombinedType2()
                ? ctx.getTargetCaloriesKcal().multiply(BigDecimal.valueOf(200)).longValueExact() : targetCalX20;
        IntVar calOver = model.newIntVar(0, 5000 * energyScale, "cal_over");
        IntVar calUnder = model.newIntVar(0, 5000 * energyScale, "cal_under");
        LinearExprBuilder energyCost = LinearExpr.newBuilder();
        if (ctx.isCombinedType2()) {
            var policy = ctx.getEnergyPolicy();
            model.addGreaterOrEqual(exactEnergy, policy.minimumX200(ctx.getTargetCaloriesKcal()));
            var saved = model.newIntVar(policy.minimumX200(ctx.getTargetCaloriesKcal()),
                    policy.maximumX200(ctx.getTargetCaloriesKcal()), "saved_energy_x200");
            model.addEquality(saved, roundedEnergy);
            model.addEquality(LinearExpr.newBuilder().add(saved).add(calUnder).addTerm(calOver, -1), targetEnergy);
            // Shares are relative to the saved day. Both deviations are in 1/20,000 kcal.
            energyCost.addTerm(calOver, 100).addTerm(calUnder, 100);
            for (var entry : mealEnergy.entrySet()) {
                var range = EnergyPolicy.preferredShare(entry.getKey());
                var meal = entry.getValue().build();
                var outside = model.newIntVar(0, 100 * saved.getDomain().max(), "outside_" + entry.getKey());
                model.addGreaterOrEqual(LinearExpr.newBuilder().addTerm(meal, 100).add(outside)
                        .addTerm(saved, -range.minPct()), 0);
                model.addLessOrEqual(LinearExpr.newBuilder().addTerm(meal, 100).addTerm(outside, -1)
                        .addTerm(saved, -range.maxPct()), 0);
                energyCost.add(outside);
            }
        } else {
            model.addEquality(LinearExpr.newBuilder().add(totalCalX20).add(calUnder).addTerm(calOver, -1), targetEnergy);
        }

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
        if (!ctx.isCombinedType2()) {
            objective.addTerm(calOver, wp.getWeightCalorieDeviation());
            objective.addTerm(calUnder, wp.getWeightCalorieDeviation());
        }
        objective.addTerm(protOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(protUnder, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatOver, wp.getWeightProteinFatDeviation());
        objective.addTerm(fatUnder, wp.getWeightProteinFatDeviation());
        objective.addTerm(fiberUnder, wp.getWeightFiberBonus() * 3);

        // Thưởng Chất xơ & Điểm yêu thích (Mang dấu âm trong hàm Minimize)
        if (!ctx.isCombinedType2()) objective.addTerm(totalFiberX20.build(), -wp.getWeightFiberBonus());
        objective.addTerm(totalPrefScore.build(), -wp.getWeightPreferenceBonus());

        // Keep the original relative weights (other kcal terms used x20).
        if (ctx.isCombinedType2()) {
            model.minimize(LinearExpr.newBuilder().addTerm(objective.build(), 1000)
                    .addTerm(energyCost.build(), wp.getWeightCalorieDeviation()));
        } else model.minimize(objective);

        // 7. KÍCH HOẠT CP-SAT SOLVER
        CpSolver solver = new CpSolver();
        boolean weekly = ctx.isCombinedType2() && ctx.isWeeklyDay();
        // Leave time for the native solver to return and for us to read its solution.
        double remaining = deadline == Long.MAX_VALUE ? Double.POSITIVE_INFINITY
                : (deadline - System.nanoTime()) / 1_000_000_000.0 - (weekly ? 0.5 : 0);
        if (remaining <= 0 || Thread.currentThread().isInterrupted()) {
            throw new java.util.concurrent.CancellationException("Solver deadline reached");
        }
        double solveBudget = weekly ? WEEKLY_SEARCH_LIMIT_SECONDS
                : ctx.isCombinedType2() ? PERSONAL_SEARCH_SECONDS : wp.getMaxTimeSeconds();
        solver.getParameters().setMaxTimeInSeconds(Math.min(solveBudget, remaining));
        solver.getParameters().setNumSearchWorkers(wp.getNumSearchWorkers());
        if (ctx.isCombinedType2()) {
            solver.getParameters().setCpModelPresolve(false).setSymmetryLevel(0)
                    .setLinearizationLevel(2);
        }

        CpSolverStatus status = weekly
                ? solveWeeklyDay(solver, model, new CompletableFuture<Void>()
                        .completeOnTimeout(null, PERSONAL_SEARCH_SECONDS, TimeUnit.SECONDS))
                : solver.solve(model);
        long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startTime);
        if (status == CpSolverStatus.UNKNOWN) {
            log.warn("CP-SAT returned UNKNOWN after {} ms, candidates={}, weekly={}", elapsedMs, candidates.size(), weekly);
            throw new java.util.concurrent.CancellationException("Solver timed out without a solution");
        }

        if (status == CpSolverStatus.OPTIMAL || status == CpSolverStatus.FEASIBLE) {
            List<SelectedDishSolution> selected = new ArrayList<>();
            for (var template : slots) {
                var slot = template.getMealSlot();
                for (var p : choices.get(slot)) {
                    if (solver.booleanValue(p.pick())) selected.add(SelectedDishSolution.builder()
                            .mealSlot(slot).dish(p.dish()).servingScaledX2(p.half()).build());
                }
            }

            SolverRunStatus mappedStatus = (status == CpSolverStatus.OPTIMAL)
                    ? SolverRunStatus.OPTIMAL : SolverRunStatus.FEASIBLE;

            MathematicalBreakdownDto breakdown = MathematicalBreakdownDto.builder()
                    .solverStatus(mappedStatus)
                    .solveTimeMs(elapsedMs)
                    .objectiveValue(solver.objectiveValue() / (ctx.isCombinedType2() ? 1000 : 1))
                    .totalCandidatesEvaluated(candidates.size())
                    .totalDecisionVariables(totalDecisionVars)
                    .calOverKcal(BigDecimal.valueOf(solver.value(calOver)).divide(BigDecimal.valueOf(energyScale), 2, RoundingMode.HALF_UP))
                    .calUnderKcal(BigDecimal.valueOf(solver.value(calUnder)).divide(BigDecimal.valueOf(energyScale), 2, RoundingMode.HALF_UP))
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

        SolverRunStatus failure = status == CpSolverStatus.MODEL_INVALID
                ? SolverRunStatus.MODEL_INVALID : SolverRunStatus.INFEASIBLE;
        return SolverExecutionResult.builder()
                .status(failure)
                .selectedDishes(Collections.emptyList())
                .breakdown(MathematicalBreakdownDto.builder()
                        .solverStatus(failure)
                        .solveTimeMs(elapsedMs)
                        .totalCandidatesEvaluated(candidates.size())
                        .totalDecisionVariables(totalDecisionVars)
                        .build())
                .build();
    }

    // Keep the same search and objective. Stop at the usual budget if we have a
    // solution, or when the first feasible solution arrives during extra time.
    static CpSolverStatus solveWeeklyDay(CpSolver solver, CpModel model, CompletableFuture<Void> normalBudget) {
        var firstSolution = new CompletableFuture<Void>();
        var stop = CompletableFuture.allOf(firstSolution, normalBudget).thenRun(solver::stopSearch);
        var callback = new CpSolverSolutionCallback() {
            @Override public void onSolutionCallback() {
                firstSolution.complete(null);
            }
        };
        try {
            return solver.solve(model, callback);
        } finally {
            stop.cancel(false);
            normalBudget.cancel(false);
            callback.delete();
        }
    }

    private record Portion(DishSolverDto dish, int half, Literal pick, int score) {}

    // Non-negative quantities saved with HALF_UP to two decimals, still expressed in 1/200 units.
    private static long roundedX200(long exact) {
        return exact + (exact & 1);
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

    private static void enforceMealStructure(CpModel model, MealSlotTemplate template, List<Portion> portions,
                                             boolean personal) {
        var roles = new EnumMap<DishRole, List<Literal>>(DishRole.class);
        for (var p : portions) roles.computeIfAbsent(p.dish().getRole(), key -> new ArrayList<>()).add(p.pick());
        if (personal) {
            // fitsType2Slot already restricts breakfast and snack to their own roles.
            if (template.getMealSlot() == MealSlot.BREAKFAST || template.getMealSlot() == MealSlot.SNACK) {
                model.addExactlyOne(portions.stream().map(Portion::pick).toList());
            } else {
                for (var role : List.of(DishRole.MAIN_STARCH, DishRole.PROTEIN_DISH, DishRole.VEGGIE_DISH))
                    model.addExactlyOne(roles.getOrDefault(role, List.of()));
                model.addAtMostOne(roles.getOrDefault(DishRole.SOUP, List.of()));
            }
        } else if (Boolean.TRUE.equals(template.getAllowCompositeDish())) {
            model.addExactlyOne(roles.getOrDefault(DishRole.COMPOSITE_DISH, List.of()));
            model.addExactlyOne(portions.stream().map(Portion::pick).toList());
        } else {
            enforceExactRoleCount(model, roles, DishRole.MAIN_STARCH, template.getReqMainStarch());
            enforceExactRoleCount(model, roles, DishRole.PROTEIN_DISH, template.getReqProteinDish());
            enforceExactRoleCount(model, roles, DishRole.VEGGIE_DISH, template.getReqVeggieDish());
            enforceExactRoleCount(model, roles, DishRole.SOUP, template.getReqSoup());
            enforceExactRoleCount(model, roles, DishRole.SNACK, template.getReqSnack());
        }
    }

    private static void enforceExactRoleCount(CpModel model, Map<DishRole, List<Literal>> roles,
                                              DishRole role, int count) {
        model.addEquality(LinearExpr.sum(roles.getOrDefault(role, List.of()).toArray(Literal[]::new)), count);
    }

    private static long scaleToX20(BigDecimal val) {
        if (val == null) return 0L;
        return val.multiply(new BigDecimal("20.0")).setScale(0, RoundingMode.HALF_UP).longValue();
    }

    private static BigDecimal unscaleFromX20(long scaledX20) {
        return BigDecimal.valueOf(scaledX20).divide(new BigDecimal("20.0"), 2, RoundingMode.HALF_UP);
    }
}
