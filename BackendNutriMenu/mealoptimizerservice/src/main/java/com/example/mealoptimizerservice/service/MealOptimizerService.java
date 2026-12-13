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
import java.util.*;
import java.util.stream.Collectors;
import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.dto.response.*;

// --- FILE: MealOptimizerService.java ---
@Service
@RequiredArgsConstructor
public class MealOptimizerService {

    private final SolverWeightProfileRepository profileRepo;
    private final MealSlotTemplateRepository templateRepo;
    private final MealPlanRepository mealPlanRepo;
    private final SolverAuditLogRepository auditLogRepo;
    private final FoodCatalogIntegrationClient catalogClient;
    private final CpSatMealOptimizationEngine cpSatEngine;

    @Qualifier("cpSatSolverBulkheadExecutor")
    private final ThreadPoolTaskExecutor solverExecutor;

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
                        .filter(d -> d.getValidMealSlots().contains(slot) && d.getRole() == DishRole.COMPOSITE_DISH)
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
    public ShoppingListResponse generateSmartShoppingList(Long userId, LocalDate fromDate, LocalDate toDate) {
        List<MealPlan> plans = mealPlanRepo.findByUserIdAndPlanDateBetweenOrderByPlanDateAsc(userId, fromDate, toDate);
        Map<Long, ShoppingListResponse.ShoppingItemDto> aggregated = new LinkedHashMap<>();
        Map<Long, Optional<DishSolverDto>> dishesById = new HashMap<>();
        int totalMeals = 0;

        for (MealPlan plan : plans) {
            for (MealPlanItem item : plan.getItems()) {
                if (item.getStatus() == MealItemStatus.SKIPPED) continue;
                totalMeals++;
                if (!Boolean.TRUE.equals(item.getCatalogDish())) continue;
                Map<Long, DishSolverDto.RawIngredientNeedDto> recipe = dishesById
                        .computeIfAbsent(item.getDishId(), id -> catalogClient.findDishById(id, userId, false))
                        .map(DishSolverDto::getRawIngredientsPerServing)
                        .orElseGet(Map::of);
                for (DishSolverDto.RawIngredientNeedDto rawNeed : recipe.values()) {
                    BigDecimal neededG = rawNeed.getRawWeightG()
                            .multiply(item.getServingMultiplier())
                            .setScale(1, RoundingMode.HALF_UP);
                    aggregated.compute(rawNeed.getIngredientId(), (id, existing) -> {
                        if (existing == null) {
                            return ShoppingListResponse.ShoppingItemDto.builder()
                                    .ingredientId(id)
                                    .ingredientNameVi(rawNeed.getIngredientNameVi())
                                    .group(rawNeed.getGroup())
                                    .totalRawWeightG(neededG)
                                    .build();
                        }
                        existing.setTotalRawWeightG(existing.getTotalRawWeightG().add(neededG));
                        return existing;
                    });
                }
            }
        }

        return ShoppingListResponse.builder()
                .fromDate(fromDate)
                .toDate(toDate)
                .totalMealsIncluded(totalMeals)
                .items(new ArrayList<>(aggregated.values()))
                .build();
    }

    @Transactional(readOnly = true)
    public NutritionalAnalyticsResponse getNutritionalAnalytics(Long userId, int days) {
        LocalDate from = LocalDate.now().minusDays(days);
        List<MealPlan> plans = mealPlanRepo.findByUserIdAndPlanDateBetweenOrderByPlanDateAsc(userId, from, LocalDate.now().plusDays(1));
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
        var plan = solveDay(userId, req, Set.of(), "DAILY_GEN").plan();
        return savedResponse(mealPlanRepo.saveAndFlush(plan));
    }

    @Transactional
    public List<MealPlanResponse> generateWeeklyMealPlans(Long userId, GenerateDailyMealRequest daily) {
        List<MealPlan> week = new ArrayList<>(7);
        Deque<Set<Long>> recent = new ArrayDeque<>();
        for (int day = 0; day < 7; day++) {
            var request = daily.toBuilder().planDate(daily.getPlanDate().plusDays(day))
                    .includeDishId(day == 0 ? daily.getIncludeDishId() : null).build();
            Set<Long> excluded = new HashSet<>();
            recent.forEach(excluded::addAll);
            MealPlan plan = solveDay(userId, request, excluded, "WEEKLY_DAY_" + (day + 1)).plan();
            week.add(plan);
            recent.addLast(plan.getItems().stream()
                    .filter(item -> item.getDishRole() == DishRole.PROTEIN_DISH
                            || item.getDishRole() == DishRole.COMPOSITE_DISH || item.getDishRole() == DishRole.SOUP)
                    .map(MealPlanItem::getDishId).collect(Collectors.toSet()));
            if (recent.size() > 2) recent.removeFirst();
        }
        // No plan writes until all seven days have a solution. The outer transaction
        // also covers the final profile check and the audit rows.
        return mealPlanRepo.saveAllAndFlush(week).stream().map(this::savedResponse).toList();
    }

    private MealPlanResponse savedResponse(MealPlan plan) {
        return MealPlanResponse.fromEntity(plan, null, List.of());
    }

    // -------------------------------------------------------------------------
    // INTERNAL OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public Set<Long> getRecentEatenDishIds(Long userId, int days) {
        LocalDate today = LocalDate.now();
        return mealPlanRepo.findRecentDishIdsByUserId(userId, today.minusDays(days), today.plusDays(1));
    }

    // -------------------------------------------------------------------------
    // PRIVATE HELPERS & BULKHEAD EXECUTION
    // -------------------------------------------------------------------------
    private Set<MealSlot> mealSlotsOf(List<MealSlotTemplate> templates) {
        return templates.stream().map(MealSlotTemplate::getMealSlot).collect(Collectors.toSet());
    }

    private record SolvedDay(MealPlan plan, MathematicalBreakdownDto breakdown) {}

    private MealPlanResponse simulate(GenerateDailyMealRequest request, String operation) {
        var result = solveDay(null, request, Set.of(), operation);
        return MealPlanResponse.fromEntity(result.plan(), result.breakdown(), evaluateMedicalWarnings(result.plan()));
    }

    private SolvedDay solveDay(Long userId, GenerateDailyMealRequest req, Set<Long> excludedDishIds, String operationType) {
        List<MealSlotTemplate> slots = getActiveTemplateOrThrow(req.getTemplateCode());
        Set<Long> allExcludedDishIds = new HashSet<>(excludedDishIds);
        if (req.getExcludedDishIds() != null) allExcludedDishIds.addAll(req.getExcludedDishIds());
        if (userId != null && !req.isCombinedType2())
            throw new OptimizerBusinessException(HttpStatus.BAD_REQUEST, "Cần tạo thực đơn từ hồ sơ.");
        Set<MealSlot> requiredSlots = mealSlotsOf(slots);
        if (req.isCombinedType2() && (slots.size() != requiredSlots.size()
                || !requiredSlots.equals(EnumSet.allOf(MealSlot.class))))
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT, "Thiếu cấu hình bốn bữa của thực đơn.");
        List<DishSolverDto> candidates = req.isCombinedType2()
                ? catalogClient.combinedType2Candidates(userId, req.getMaxGiAllowed(), req.getPatientContraindications(),
                        allExcludedDishIds, requiredSlots, req.isTeamRecipe())
                : catalogClient.fetchCandidatesForSolver(userId, req.getMaxGiAllowed(),
                        req.getPatientContraindications(), allExcludedDishIds, requiredSlots);
        if (req.getIncludeDishId() != null && candidates.stream().noneMatch(d -> req.getIncludeDishId().equals(d.getDishId())))
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Món được chọn thiếu dữ liệu hoặc không đáp ứng bộ lọc của hồ sơ.");
        SolverWeightProfile wp = getActiveWeightProfile(req.getWeightProfileId());

        CpSatMealOptimizationEngine.SolverInputContext ctx = CpSatMealOptimizationEngine.SolverInputContext.builder()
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
                .build();

        CpSatMealOptimizationEngine.SolverExecutionResult result = executeInsideBulkhead(ctx);
        recordAuditLog(userId, operationType, result);
        if (userId != null && result.getStatus() != SolverRunStatus.FEASIBLE
                && result.getStatus() != SolverRunStatus.OPTIMAL)
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Chưa tìm được thực đơn ngày " + req.getPlanDate() + " đáp ứng mức năng lượng, giới hạn dinh dưỡng trong ngày và bộ lọc của hồ sơ.");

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
                .generalReference(req.isGeneralReference())
                .templateCode(req.getTemplateCode())
                .maxDailyGl(req.getMaxDailyGl())
                .maxDailySodiumMg(req.getMaxDailySodiumMg())
                .maxDailyCholesterolMg(req.getMaxDailyCholesterolMg())
                .minDailyFiberG(req.getMinDailyFiberG())
                .excludedDishIds(new HashSet<>(req.getExcludedDishIds() == null ? Set.of() : req.getExcludedDishIds()))
                .contraindications(new HashSet<>(req.getPatientContraindications() == null ? Set.of() : req.getPatientContraindications()))
                .solveTimeMs(result.getBreakdown().getSolveTimeMs())
                .items(new ArrayList<>())
                .build();

        for (CpSatMealOptimizationEngine.SelectedDishSolution sel : result.getSelectedDishes()) {
            MealPlanItem item = new MealPlanItem();
            item.setMealPlan(plan);
            item.setMealSlot(sel.getMealSlot());
            CheckedMealChangeService.writeItem(item, sel.getDish(), sel.getServingScaledX2());
            plan.getItems().add(item);
        }

        plan.recalculateTotalsFromItems();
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
        if (plan.getActualSodiumMg() != null && plan.getActualSodiumMg().compareTo(new BigDecimal("2400.0")) > 0) {
            warnings.add("CẢNH BÁO MUỐI (NATRI): Tổng Natri cả ngày = " + plan.getActualSodiumMg() + "mg (vượt ngưỡng 2400mg/ngày).");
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
