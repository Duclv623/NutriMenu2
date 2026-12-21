package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.dto.*;
import com.example.mealoptimizerservice.entity.*;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.exception.ResourceNotFoundException;
import com.example.mealoptimizerservice.dao.repository.*;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;
import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.dto.response.*;

// --- FILE: MealOptimizerService.java ---
@Service
@RequiredArgsConstructor
public class MealOptimizerService {

    private static final ZoneId PLAN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final SolverWeightProfileRepository profileRepo;
    private final MealSlotTemplateRepository templateRepo;
    private final MealPlanRepository mealPlanRepo;
    private final SolverAuditLogRepository auditLogRepo;
    private final FoodCatalogIntegrationClient catalogClient;
    private final CpSatMealOptimizationEngine cpSatEngine;

    @Qualifier("cpSatSolverBulkheadExecutor")
    private final ThreadPoolTaskExecutor solverExecutor;
    private final com.example.mealoptimizerservice.config.WeeklySettings weekly;

    // -------------------------------------------------------------------------
    // ADMIN OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public Page<SolverAuditLog> getAuditLogs(int page, int size) {
        return auditLogRepo.findAllByOrderByExecutedAtDesc(PageRequest.of(page, size));
    }

    @Transactional(readOnly = true)
    public SolverMetricsSummaryResponse getMetricsSummary() {
        List<SolverAuditLog> logs = auditLogRepo.findAll();
        long total = logs.size();
        long optimal = logs.stream().filter(l -> l.getSolverStatus() == SolverRunStatus.OPTIMAL).count();
        long feasible = logs.stream().filter(l -> l.getSolverStatus() == SolverRunStatus.FEASIBLE).count();
        long infeasible = logs.stream().filter(l -> l.getSolverStatus() == SolverRunStatus.INFEASIBLE).count();
        double avgMs = logs.stream().mapToLong(l -> l.getSolveTimeMs() != null ? l.getSolveTimeMs() : 0L).average().orElse(0.0);

        return SolverMetricsSummaryResponse.builder()
                .totalRuns(total)
                .optimalCount(optimal)
                .feasibleCount(feasible)
                .infeasibleCount(infeasible)
                .successRatePct(total > 0 ? ((optimal + feasible) * 100.0 / total) : 100.0)
                .avgSolveTimeMs(Math.round(avgMs * 10.0) / 10.0)
                .activeSolverThreads(solverExecutor.getActiveCount())
                .queuedSolverTasks(solverExecutor.getThreadPoolExecutor().getQueue().size())
                .build();
    }

    @Transactional
    public MealPlanResponse executeDryRunSandbox(GenerateDailyMealRequest req) {
        return simulate(req, "DRY_RUN");
    }

    @Transactional
    public BenchmarkComparisonResponse benchmarkTwoProfiles(BenchmarkComparisonRequest req) {
        SolverWeightProfile pA = profileRepo.findById(req.getProfileIdA())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Profile A: " + req.getProfileIdA()));
        SolverWeightProfile pB = profileRepo.findById(req.getProfileIdB())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Profile B: " + req.getProfileIdB()));

        req.getSampleRequest().setEnableRandomPerturbation(false);
        req.getSampleRequest().setWeightProfileId(pA.getId());
        MealPlanResponse resA = simulate(req.getSampleRequest(), "BENCHMARK_A");

        req.getSampleRequest().setWeightProfileId(pB.getId());
        MealPlanResponse resB = simulate(req.getSampleRequest(), "BENCHMARK_B");

        String conclusion = String.format(
                "Profile [%s] cho Tổng GL = %s (Lệch Carbs: %sg, Thời gian: %dms) | Profile [%s] cho Tổng GL = %s (Lệch Carbs: %sg, Thời gian: %dms).",
                pA.getNameVi(), resA.getActualTotalGl(),
                resA.getActualNetCarbG().subtract(resA.getTargetNetCarbG()).abs(), resA.getSolveTimeMs(),
                pB.getNameVi(), resB.getActualTotalGl(),
                resB.getActualNetCarbG().subtract(resB.getTargetNetCarbG()).abs(), resB.getSolveTimeMs()
        );

        return BenchmarkComparisonResponse.builder()
                .profileNameA(pA.getNameVi())
                .resultA(resA)
                .profileNameB(pB.getNameVi())
                .resultB(resB)
                .comparisonConclusionVi(conclusion)
                .build();
    }

    @Transactional(readOnly = true)
    public InfeasibilityDiagnosisResponse explainInfeasibility(GenerateDailyMealRequest req) {
        List<MealSlotTemplate> slots = getActiveTemplateOrThrow(req.getTemplateCode());
        List<DishSolverDto> candidates = catalogClient.fetchCandidatesForSolver(
                null, req.getMaxGiAllowed(), req.getPatientContraindications(), req.getExcludedDishIds(), mealSlotsOf(slots));
        SolverWeightProfile wp = getActiveWeightProfile(req.getWeightProfileId());

        List<String> conflicts = new ArrayList<>();
        List<String> recommendations = new ArrayList<>();

        for (MealSlotTemplate slotTpl : slots) {
            MealSlot slot = slotTpl.getMealSlot();
            if (Boolean.TRUE.equals(slotTpl.getAllowCompositeDish())) {
                long count = candidates.stream()
                        .filter(d -> d.getValidMealSlots().contains(slot.catalogSlot()) && d.getRole() == DishRole.COMPOSITE_DISH)
                        .count();
                if (count == 0) {
                    conflicts.add("Khung giờ [" + slot + "] yêu cầu món COMPOSITE_DISH nhưng kho ứng viên sau khi lọc = 0.");
                    recommendations.add("Bổ sung thêm món Phở/Bún/Cháo yến mạch GI thấp cho bữa sáng.");
                }
            }
        }

        CpSatMealOptimizationEngine.SolverInputContext baseCtx = CpSatMealOptimizationEngine.SolverInputContext.builder()
                .targetCaloriesKcal(req.getTargetCaloriesKcal())
                .targetNetCarbG(req.getTargetNetCarbG())
                .targetProteinG(req.getTargetProteinG())
                .targetFatG(req.getTargetFatG())
                .maxDailyGl(req.getMaxDailyGl())
                .maxDailySodiumMg(req.getMaxDailySodiumMg())
                .maxDailyCholesterolMg(req.getMaxDailyCholesterolMg())
                .minDailyFiberG(req.getMinDailyFiberG())
                .activeSlots(slots)
                .candidates(candidates)
                .weightProfile(wp)
                .build();

        CpSatMealOptimizationEngine.SolverExecutionResult baseRes = executeInsideBulkhead(baseCtx);
        if (baseRes.getStatus() != SolverRunStatus.INFEASIBLE) {
            return InfeasibilityDiagnosisResponse.builder()
                    .isFeasibleUnderStandardRules(true)
                    .detectedConflicts(List.of("Mô hình hoàn toàn khả thi (FEASIBLE/OPTIMAL), không có xung đột ràng buộc cứng."))
                    .actionableRecommendations(List.of("Có thể tiến hành tạo thực đơn bình thường."))
                    .build();
        }

        baseCtx.setEnforcePerMealCarbAndGlCeiling(false);
        CpSatMealOptimizationEngine.SolverExecutionResult relaxCarbRes = executeInsideBulkhead(baseCtx);
        if (relaxCarbRes.getStatus() != SolverRunStatus.INFEASIBLE) {
            conflicts.add("Xung đột tại Ràng buộc [Meal Carbs & GL Ceiling]: Khoảng [minNetCarbG, maxNetCarbG] hoặc trần maxGl của từng bữa quá hẹp so với định lượng các món hiện có.");
            recommendations.add("Nới rộng khoảng minNetCarbG..maxNetCarbG trong MealSlotTemplate thêm +/- 10g.");
        }

        return InfeasibilityDiagnosisResponse.builder()
                .isFeasibleUnderStandardRules(false)
                .detectedConflicts(conflicts)
                .actionableRecommendations(recommendations)
                .build();
    }

    // -------------------------------------------------------------------------
    // USER - PATIENT OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public MealPlanResponse getMealPlanDetail(Long userId, Long planId) {
        MealPlan plan = getMealPlanOrThrow(userId, planId);
        return MealPlanResponse.fromEntity(plan, null, evaluateMedicalWarnings(plan));
    }

    @Transactional
    public void deleteMealPlan(Long userId, Long planId) {
        MealPlan plan = getMealPlanOrThrow(userId, planId);
        mealPlanRepo.delete(plan);
    }

    @Transactional
    public MealPlanResponse updateMealItemStatus(Long userId, Long planId, Long itemId, MealItemStatus status) {
        MealPlan plan = getMealPlanOrThrow(userId, planId);
        MealPlanItem target = plan.getItems().stream()
                .filter(i -> Objects.equals(i.getId(), itemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn trong thực đơn ID: " + itemId));
        target.setStatus(status);
        plan.setUpdatedAt(java.time.LocalDateTime.now());
        plan.recalculateTotalsFromItems();
        return MealPlanResponse.fromEntity(mealPlanRepo.saveAndFlush(plan), null, evaluateMedicalWarnings(plan));
    }

    @Transactional
    public MealPlanResponse toggleMealItemLock(Long userId, Long planId, Long itemId, boolean isLocked) {
        MealPlan plan = getMealPlanOrThrow(userId, planId);
        MealPlanItem target = plan.getItems().stream()
                .filter(i -> Objects.equals(i.getId(), itemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn trong thực đơn ID: " + itemId));
        target.setIsLocked(isLocked);
        plan.setUpdatedAt(java.time.LocalDateTime.now());
        return MealPlanResponse.fromEntity(mealPlanRepo.saveAndFlush(plan), null, null);
    }

    @Transactional
    public MealPlanResponse rateMealPlan(Long userId, Long planId, RateMealPlanRequest req) {
        MealPlan plan = getMealPlanOrThrow(userId, planId);
        plan.setUserRating(req.getRating());
        plan.setUserFeedback(req.getFeedback());
        return MealPlanResponse.fromEntity(mealPlanRepo.saveAndFlush(plan), null, null);
    }

    @Transactional(readOnly = true)
    public NutritionalAnalyticsResponse getNutritionalAnalytics(Long userId, int days) {
        LocalDate today = LocalDate.now(PLAN_ZONE);
        List<MealPlan> plans = mealPlanRepo.findByUserIdAndPlanDateBetweenOrderByPlanDateAsc(
                userId, today.minusDays(days - 1L), today);
        if (plans.isEmpty()) {
            return NutritionalAnalyticsResponse.builder()
                    .analyzedDays(0).completedItemsCount(0)
                    .adherenceRatePct(BigDecimal.ZERO)
                    .avgDailyCaloriesKcal(BigDecimal.ZERO)
                    .avgDailyNetCarbG(BigDecimal.ZERO)
                    .avgDailyFiberG(BigDecimal.ZERO)
                    .avgDailyGl(BigDecimal.ZERO)
                    .build();
        }

        int totalItems = 0;
        int completedItems = 0;
        BigDecimal sumCal = BigDecimal.ZERO;
        BigDecimal sumCarb = BigDecimal.ZERO;
        BigDecimal sumFiber = BigDecimal.ZERO;
        BigDecimal sumGl = BigDecimal.ZERO;

        for (MealPlan p : plans) {
            sumCal = sumCal.add(p.getActualCaloriesKcal());
            sumCarb = sumCarb.add(p.getActualNetCarbG());
            if (p.getActualFiberG() != null) sumFiber = sumFiber.add(p.getActualFiberG());
            if (p.getActualTotalGl() != null) sumGl = sumGl.add(p.getActualTotalGl());
            for (MealPlanItem item : p.getItems()) {
                totalItems++;
                if (item.getStatus() == MealItemStatus.COMPLETED) completedItems++;
            }
        }

        BigDecimal countBd = BigDecimal.valueOf(plans.size());
        BigDecimal adherence = totalItems > 0
                ? BigDecimal.valueOf(completedItems * 100.0 / totalItems).setScale(1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        return NutritionalAnalyticsResponse.builder()
                .analyzedDays(plans.size())
                .completedItemsCount(completedItems)
                .adherenceRatePct(adherence)
                .avgDailyCaloriesKcal(sumCal.divide(countBd, 1, RoundingMode.HALF_UP))
                .avgDailyNetCarbG(sumCarb.divide(countBd, 1, RoundingMode.HALF_UP))
                .avgDailyFiberG(plans.stream().flatMap(plan -> plan.getItems().stream())
                        .anyMatch(item -> item.getStatus() != MealItemStatus.SKIPPED && item.isFiberUnavailable())
                        ? null : sumFiber.divide(countBd, 1, RoundingMode.HALF_UP))
                .avgDailyGl(plans.stream().anyMatch(plan -> plan.getActualTotalGl() == null || (plan.isGeneralReference() && !plan.isCombinedType2())) ? null : sumGl.divide(countBd, 1, RoundingMode.HALF_UP))
                .build();
    }

    @Transactional
    public MealPlanResponse generateOptimalDailyMealPlan(Long userId, GenerateDailyMealRequest req) {
        return generateOptimalDailyMealPlan(userId, req, MealRepetitionPolicy.forGeneration(
                mealPlanRepo, userId, req.getPlanDate(), 1, req.getIncludeDishId()));
    }

    @Transactional
    MealPlanResponse generateOptimalDailyMealPlan(Long userId, GenerateDailyMealRequest req, MealRepetitionPolicy history) {
        var date = req.getPlanDate();
        var ctx = WeeklyPlanner.eligible(prepareSolver(userId, req), history.around(date), req.getIncludeDishId());
        var plan = solveDay(userId, req, ctx, "DAILY_GEN").plan();
        validateGenerated(plan, history, req.getIncludeDishId());
        return savedResponse(mealPlanRepo.saveAndFlush(plan));
    }

    @Transactional
    public List<MealPlanResponse> generateWeeklyMealPlans(Long userId, GenerateDailyMealRequest daily) {
        return generateWeeklyMealPlans(userId, daily, MealRepetitionPolicy.forGeneration(
                mealPlanRepo, userId, daily.getPlanDate(), 7, daily.getIncludeDishId()));
    }

    @Transactional
    List<MealPlanResponse> generateWeeklyMealPlans(Long userId, GenerateDailyMealRequest daily, MealRepetitionPolicy history) {
        var start = daily.getPlanDate();
        var base = prepareSolver(userId, daily);
        // Keep managed objects and all repository calls on the transaction thread.
        base.setWeightProfile(base.getWeightProfile().toBuilder().build());
        base.setActiveSlots(base.getActiveSlots().stream().map(s -> s.toBuilder().build()).toList());
        var results = new WeeklyPlanner(weekly, cpSatEngine, solverExecutor).solve(start, base, history);
        List<MealPlan> week = new ArrayList<>(7);
        for (int day = 0; day < 7; day++) {
            var request = daily.toBuilder().planDate(start.plusDays(day))
                    .includeDishId(day == 0 ? daily.getIncludeDishId() : null).build();
            try {
                var plan = materialize(userId, request, base, results.get(day)).plan();
                validateGenerated(plan, history, request.getIncludeDishId());
                history.record(plan);
                week.add(plan);
            } catch (OptimizerBusinessException ex) {
                throw new OptimizerBusinessException(ex.getStatus(), WeeklyPlanner.message(start, day, ex.getMessage()));
            }
        }
        if (week.stream().map(MealPlan::getPlanDate).distinct().count() != 7)
            throw new OptimizerBusinessException(HttpStatus.INTERNAL_SERVER_ERROR, "Kết quả không đủ bảy ngày khác nhau.");
        for (int day = 0; day < 7; day++) recordAuditLog(userId, "WEEKLY_DAY_" + (day + 1), results.get(day));
        return mealPlanRepo.saveAllAndFlush(week).stream().map(this::savedResponse).toList();
    }

    private void validateGenerated(MealPlan plan, MealRepetitionPolicy history, Long pin) {
        var neighbors = history.around(plan.getPlanDate());
        var roles = new EnumMap<MealSlot, Set<DishRole>>(MealSlot.class);
        var unique = new HashSet<Long>();
        for (var item : plan.getItems()) {
            neighbors.requireAllowed(null, item.getDishId());
            if (!roles.computeIfAbsent(item.getMealSlot(), slot -> EnumSet.noneOf(DishRole.class)).add(item.getDishRole())
                    || (item.getDishRole() != DishRole.MAIN_STARCH && !unique.add(item.getDishId())))
                throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT, "Trùng món hoặc nhóm món trong ngày.");
        }
        var main = EnumSet.of(DishRole.MAIN_STARCH, DishRole.PROTEIN_DISH, DishRole.VEGGIE_DISH);
        var expected = EnergyBand.forTemplate(plan.getTemplateCode()).slots();
        var breakfast = roles.getOrDefault(MealSlot.BREAKFAST, Set.of());
        if (!breakfast.contains(DishRole.COMPOSITE_DISH)
                || !Set.of(DishRole.COMPOSITE_DISH, DishRole.SNACK).containsAll(breakfast)
                || !roles.keySet().equals(expected)
                || expected.stream().filter(MealSlot::isSnack)
                        .anyMatch(slot -> !Set.of(DishRole.SNACK).equals(roles.get(slot)))
                || !roles.getOrDefault(MealSlot.LUNCH, Set.of()).containsAll(main)
                || !roles.getOrDefault(MealSlot.DINNER, Set.of()).containsAll(main)
                || (pin != null && plan.getItems().stream().noneMatch(i -> pin.equals(i.getDishId())))
                || plan.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) > 0
                || plan.getActualSodiumMg() == null
                || plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) >= 0
                || plan.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) >= 0)
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Thực đơn chưa đủ các bữa theo mẫu, món đã chọn hoặc chưa đạt giới hạn dinh dưỡng.");
    }

    private MealPlanResponse savedResponse(MealPlan plan) {
        return MealPlanResponse.fromEntity(plan, null, List.of());
    }

    // -------------------------------------------------------------------------
    // INTERNAL OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public Set<Long> getRecentEatenDishIds(Long userId, int days) {
        LocalDate today = LocalDate.now(PLAN_ZONE);
        // This repository query uses an exclusive upper bound.
        return mealPlanRepo.findRecentDishIdsByUserId(userId, today.minusDays(days - 1L), today.plusDays(1));
    }

    // -------------------------------------------------------------------------
    // PRIVATE HELPERS & BULKHEAD EXECUTION
    // -------------------------------------------------------------------------
    private Set<MealSlot> mealSlotsOf(List<MealSlotTemplate> templates) {
        return templates.stream().map(MealSlotTemplate::getMealSlot).collect(Collectors.toSet());
    }

    private record SolvedDay(MealPlan plan, MathematicalBreakdownDto breakdown) {}

    private MealPlanResponse simulate(GenerateDailyMealRequest request, String operation) {
        var result = solveDay(null, request, prepareSolver(null, request), operation);
        return MealPlanResponse.fromEntity(result.plan(), result.breakdown(), evaluateMedicalWarnings(result.plan()));
    }

    private CpSatMealOptimizationEngine.SolverInputContext prepareSolver(Long userId, GenerateDailyMealRequest req) {
        List<MealSlotTemplate> slots = getActiveTemplateOrThrow(req.getTemplateCode());
        Set<Long> allExcludedDishIds = Objects.requireNonNullElse(req.getExcludedDishIds(), Set.of());
        if (userId != null && !req.isCombinedType2())
            throw new OptimizerBusinessException(HttpStatus.BAD_REQUEST, "Cần tạo thực đơn từ hồ sơ.");
        var band = EnergyBand.forTemplate(req.getTemplateCode());
        Set<MealSlot> requiredSlots = mealSlotsOf(slots);
        if (req.isCombinedType2() && (slots.size() != requiredSlots.size()
                || !requiredSlots.equals(band.slots())))
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT, "Thiếu cấu hình bữa ăn cho mẫu thực đơn đã chọn.");
        List<DishSolverDto> candidates = req.isCombinedType2()
                ? catalogClient.combinedType2Candidates(userId, req.getMaxGiAllowed(), req.getPatientContraindications(),
                        allExcludedDishIds, requiredSlots, req.isTeamRecipe())
                : catalogClient.fetchCandidatesForSolver(userId, req.getMaxGiAllowed(),
                        req.getPatientContraindications(), allExcludedDishIds, requiredSlots);
        if (req.getIncludeDishId() != null && candidates.stream().noneMatch(d -> req.getIncludeDishId().equals(d.getDishId())))
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Món đã chọn không phù hợp với bữa ăn, hồ sơ hoặc thiếu dữ liệu. Hãy chọn món khác hoặc để hệ thống chọn.");
        SolverWeightProfile wp = getActiveWeightProfile(req.getWeightProfileId());

        return CpSatMealOptimizationEngine.SolverInputContext.builder()
                .targetCaloriesKcal(req.getTargetCaloriesKcal())
                .targetNetCarbG(req.getTargetNetCarbG())
                .targetProteinG(req.getTargetProteinG())
                .targetFatG(req.getTargetFatG())
                .maxDailyGl(req.getMaxDailyGl())
                .maxDailySodiumMg(req.getMaxDailySodiumMg())
                .maxDailyCholesterolMg(req.getMaxDailyCholesterolMg())
                .minDailyFiberG(req.getMinDailyFiberG())
                .activeSlots(slots)
                .candidates(candidates)
                .weightProfile(wp)
                .enableRandomPerturbation(req.isEnableRandomPerturbation())
                .includeDishId(req.getIncludeDishId())
                .combinedType2(req.isCombinedType2())
                .energyPolicy(EnergyPolicy.FLEXIBLE).energyBand(band)
                .build();
    }

    private SolvedDay solveDay(Long userId, GenerateDailyMealRequest req,
                               CpSatMealOptimizationEngine.SolverInputContext ctx, String operationType) {
        CpSatMealOptimizationEngine.SolverExecutionResult result = executeInsideBulkhead(ctx);
        recordAuditLog(userId, operationType, result);
        return materialize(userId, req, ctx, result);
    }

    private SolvedDay materialize(Long userId, GenerateDailyMealRequest req,
                                  CpSatMealOptimizationEngine.SolverInputContext ctx,
                                  CpSatMealOptimizationEngine.SolverExecutionResult result) {
        if (result.getStatus() == SolverRunStatus.MODEL_INVALID)
            throw new OptimizerBusinessException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Mô hình tính thực đơn không hợp lệ. Hãy liên hệ quản trị viên.");
        if (userId != null && result.getStatus() != SolverRunStatus.FEASIBLE
                && result.getStatus() != SolverRunStatus.OPTIMAL)
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Không có tổ hợp món vừa đạt mức năng lượng ±" + ctx.getEnergyPolicy().tolerancePct
                            + "% vừa đáp ứng giới hạn dinh dưỡng và bộ lọc hiện tại."
                            + (req.getIncludeDishId() == null ? " Hãy thử ngày khác hoặc kiểm tra lại hồ sơ."
                            : " Hãy đổi món đã chọn hoặc để hệ thống chọn."));

        MealPlan plan = MealPlan.builder()
                .userId(userId != null ? userId : 0L)
                .sourceProfileVersion(req.getSourceProfileVersion())
                .planDate(req.getPlanDate())
                .targetCaloriesKcal(req.getTargetCaloriesKcal())
                .targetNetCarbG(req.getTargetNetCarbG())
                .targetProteinG(req.getTargetProteinG())
                .targetFatG(req.getTargetFatG())
                .solverStatus(result.getStatus())
                .maxGiAllowed(req.getMaxGiAllowed())
                .changePolicyRecorded(true).teamRecipe(req.isTeamRecipe()).combinedType2(req.isCombinedType2())
                .energyPolicyVersion(req.isCombinedType2() ? ctx.getEnergyPolicy().version : null)
                .generalReference(req.isGeneralReference())
                .templateCode(req.getTemplateCode())
                .maxDailyGl(req.getMaxDailyGl())
                .maxDailySodiumMg(req.isCombinedType2() || req.getMaxDailySodiumMg() == null
                        ? BigDecimal.valueOf(2000) : req.getMaxDailySodiumMg())
                .maxDailyCholesterolMg(req.getMaxDailyCholesterolMg())
                .minDailyFiberG(req.getMinDailyFiberG())
                .excludedDishIds(new HashSet<>(req.getExcludedDishIds() == null ? Set.of() : req.getExcludedDishIds()))
                .contraindications(new HashSet<>(req.getPatientContraindications() == null ? Set.of() : req.getPatientContraindications()))
                .solveTimeMs(result.getBreakdown().getSolveTimeMs())
                .items(new ArrayList<>())
                .build();

        BigDecimal exactEnergy = BigDecimal.ZERO;
        for (CpSatMealOptimizationEngine.SelectedDishSolution sel : result.getSelectedDishes()) {
            if (req.isCombinedType2()) {
                var dish = sel.getDish();
                if (!dish.supportsType2(req.getMaxGiAllowed())
                        || !dish.allowsType2Portion(sel.getMealSlot(), sel.getServingScaledX2())
                        || plan.getExcludedDishIds().contains(dish.getDishId()))
                    throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                            "Món hoặc khẩu phần chưa đáp ứng điều kiện bắt buộc.");
                exactEnergy = exactEnergy.add(dish.exactEnergy(sel.getServingScaledX2()));
            }
            MealPlanItem item = new MealPlanItem();
            item.setMealPlan(plan);
            item.setMealSlot(sel.getMealSlot());
            CheckedMealChangeService.writeItem(item, sel.getDish(), sel.getServingScaledX2());
            plan.getItems().add(item);
        }

        plan.recalculateTotalsFromItems();
        if (req.isCombinedType2() && !plan.getItems().isEmpty())
            CheckedMealChangeService.checkEnergy(plan, exactEnergy);
        return new SolvedDay(plan, result.getBreakdown());
    }

    private CpSatMealOptimizationEngine.SolverExecutionResult executeInsideBulkhead(
            CpSatMealOptimizationEngine.SolverInputContext ctx) {
        return SolverExecution.run(cpSatEngine, ctx, solverExecutor);
    }

    private List<String> evaluateMedicalWarnings(MealPlan plan) {
        if (plan.isGeneralReference()) return List.of();
        List<String> warnings = new ArrayList<>();
        Map<MealSlot, BigDecimal> glBySlot = new EnumMap<>(MealSlot.class);
        for (MealPlanItem item : plan.getItems()) {
            if (item.getStatus() != MealItemStatus.SKIPPED && item.getSnapshotGl() != null) {
                glBySlot.merge(item.getMealSlot(), item.getSnapshotGl(), BigDecimal::add);
            }
        }
        for (Map.Entry<MealSlot, BigDecimal> entry : glBySlot.entrySet()) {
            if (entry.getValue().compareTo(new BigDecimal("20.0")) > 0) {
                warnings.add("CẢNH BÁO ĐƯỜNG HUYẾT: Bữa [" + entry.getKey() + "] có tổng GL = "
                        + entry.getValue() + " (vượt ngưỡng 20.0).");
            }
        }
        if (plan.getActualTotalGl() != null && plan.getActualTotalGl().compareTo(new BigDecimal("80.0")) > 0) {
            warnings.add("CẢNH BÁO TẢI ĐƯỜNG HUYẾT NGÀY: Tổng GL cả ngày = " + plan.getActualTotalGl() + " (vượt ngưỡng 80.0/ngày).");
        }
        BigDecimal sodiumLimit = plan.getMaxDailySodiumMg();
        if (plan.getActualSodiumMg() != null && plan.getActualSodiumMg().compareTo(sodiumLimit) >= 0) {
            warnings.add("CẢNH BÁO MUỐI (NATRI): Tổng natri cả ngày là " + plan.getActualSodiumMg()
                    + " mg (giới hạn dưới " + sodiumLimit.toPlainString() + " mg/ngày).");
        }
        if (warnings.isEmpty()) {
            warnings.add(String.format(
                    "Tổng GL = %s/ngày | Natri = %smg | Cholesterol = %smg | Chất xơ = %sg.",
                    plan.getActualTotalGl(), plan.getActualSodiumMg(), plan.getActualCholesterolMg(), plan.getActualFiberG()
            ));
        }
        return warnings;
    }

    private void recordAuditLog(Long userId, String opType, CpSatMealOptimizationEngine.SolverExecutionResult res) {
        MathematicalBreakdownDto b = res.getBreakdown();
        BigDecimal calDev = (b.getCalOverKcal() != null && b.getCalUnderKcal() != null)
                ? b.getCalOverKcal().add(b.getCalUnderKcal()) : BigDecimal.ZERO;
        BigDecimal carbDev = (b.getCarbOverG() != null && b.getCarbUnderG() != null)
                ? b.getCarbOverG().add(b.getCarbUnderG()) : BigDecimal.ZERO;

        auditLogRepo.save(SolverAuditLog.builder()
                .userId(userId)
                .operationType(opType)
                .solverStatus(res.getStatus())
                .candidateCount(b.getTotalCandidatesEvaluated())
                .solveTimeMs(b.getSolveTimeMs())
                .objectiveValue(b.getObjectiveValue())
                .calDeviationKcal(calDev)
                .carbDeviationG(carbDev)
                .build());
    }

    private MealPlan getMealPlanOrThrow(Long userId, Long planId) {
        MealPlan plan = mealPlanRepo.findById(planId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thực đơn ID: " + planId));
        if (userId != null && !Objects.equals(plan.getUserId(), userId)) {
            throw new OptimizerBusinessException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập thực đơn này!");
        }
        return plan;
    }

    private List<MealSlotTemplate> getActiveTemplateOrThrow(String code) {
        String safeCode = (code == null || code.isBlank()) ? "STANDARD_4_MEALS" : code;
        List<MealSlotTemplate> list = templateRepo.findByTemplateCodeOrderByIdAsc(safeCode);
        if (list.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy mẫu cấu trúc bữa ăn: " + safeCode);
        }
        return list;
    }

    private SolverWeightProfile getActiveWeightProfile(Long profileId) {
        if (profileId != null) {
            return profileRepo.findById(profileId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cấu hình trọng số ID: " + profileId));
        }
        return profileRepo.findFirstByIsDefaultTrue()
                .orElseGet(() -> SolverWeightProfile.builder().code("DEFAULT").nameVi("Mặc định").build());
    }
}
