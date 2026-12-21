package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.dto.request.CheckedMealChangeRequest;
import com.example.mealoptimizerservice.dto.request.MealEditPolicy;
import com.example.mealoptimizerservice.dto.response.MealPlanResponse;
import com.example.mealoptimizerservice.entity.*;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.dao.repository.*;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class CheckedMealChangeService {
    private final MealPlanRepository plans;
    private final MealSlotTemplateRepository templates;
    private final SolverWeightProfileRepository weights;
    private final FoodCatalogIntegrationClient catalog;
    private final CpSatMealOptimizationEngine engine;
    private final ThreadPoolTaskExecutor executor;

    public CheckedMealChangeService(MealPlanRepository plans, MealSlotTemplateRepository templates,
            SolverWeightProfileRepository weights, FoodCatalogIntegrationClient catalog,
            CpSatMealOptimizationEngine engine, @Qualifier("cpSatSolverBulkheadExecutor") ThreadPoolTaskExecutor executor) {
        this.plans=plans; this.templates=templates; this.weights=weights; this.catalog=catalog; this.engine=engine; this.executor=executor;
    }

    private OptimizerBusinessException error(HttpStatus code, String text) {
        return new OptimizerBusinessException(code, text);
    }

    private MealPlan owned(Long user, Long id, boolean write) {
        return (write ? plans.findOwnedForUpdate(id, user) : plans.findById(id).filter(p -> p.getUserId().equals(user)))
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy thực đơn thuộc tài khoản."));
    }

    @Transactional(readOnly=true)
    public MealPlanResponse preview(Long user, Long id, CheckedMealChangeRequest request) {
        return validate(owned(user,id,false), request, false).response();
    }

    @Transactional
    public MealPlanResponse apply(Long user, Long id, CheckedMealChangeRequest request) {
        MealPlan plan = owned(user,id,true);
        Validated result = validate(plan, request, true);
        if (request.getPreviewSignature()==null || !MessageDigest.isEqual(
                result.signature().getBytes(StandardCharsets.UTF_8), request.getPreviewSignature().getBytes(StandardCharsets.UTF_8)))
            throw error(HttpStatus.CONFLICT, "Phương án đã thay đổi. Hãy xem trước lại trước khi xác nhận.");
        return saveChange(plan, request, result);
    }

    private MealPlanResponse saveChange(MealPlan plan, CheckedMealChangeRequest request, Validated result) {
        MealPlanItem target = plan.getItems().stream().filter(i -> i.getId().equals(request.getItemId())).findFirst().orElseThrow();
        writeItem(target, result.dish(), request.getNewServingScaledX2());
        target.setStatus(MealItemStatus.MODIFIED);
        plan.setSolverStatus(SolverRunStatus.FEASIBLE);
        plan.setUpdatedAt(LocalDateTime.now());
        plan.recalculateTotalsFromItems();
        checkEnergy(plan, result.exactEnergy());
        checkSodium(plan);
        plan.setMaxDailySodiumMg(BigDecimal.valueOf(2000));
        MealPlan saved = plans.saveAndFlush(plan);
        MealPlanResponse response = MealPlanResponse.fromEntity(saved,null,List.of("Thay đổi đã được kiểm tra bằng CP-SAT với các món và khẩu phần còn lại được giữ nguyên."));
        response.setValidationPassed(true);
        return response;
    }

    private record Validated(MealPlanResponse response, DishSolverDto dish, String signature, BigDecimal exactEnergy) {}

    static void checkEnergy(MealPlan plan, BigDecimal exactEnergy) {
        var policy = EnergyPolicy.recorded(plan.getEnergyPolicyVersion());
        if (!policy.allows(plan.getTargetCaloriesKcal(), exactEnergy, plan.getActualCaloriesKcal()))
            throw new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Năng lượng cả ngày nằm ngoài khoảng ±" + policy.tolerancePct + "% của mục tiêu. Chưa lưu thay đổi.");
    }

    private void checkSodium(MealPlan plan) {
        if (plan.getActualSodiumMg() == null || plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) >= 0)
            throw error(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Tổng natri cả ngày phải dưới 2.000 mg. Chưa lưu thay đổi.");
    }

    private Validated validate(MealPlan plan, CheckedMealChangeRequest request, boolean confirming) {
        if (!Boolean.TRUE.equals(plan.getChangePolicyRecorded()))
            throw error(HttpStatus.CONFLICT,"Thực đơn cũ chưa lưu đủ quy tắc kiểm tra. Hãy tạo thực đơn mới trước khi đổi món.");
        if (!Objects.equals(plan.getVersion(), request.getExpectedVersion()))
            throw error(HttpStatus.CONFLICT,"Thực đơn đã thay đổi. Hãy tải lại và xem trước lại.");
        MealPlanItem target = plan.getItems().stream().filter(i -> i.getId().equals(request.getItemId())).findFirst()
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND,"Không tìm thấy món cần đổi."));
        if (Boolean.TRUE.equals(target.getIsLocked())) throw error(HttpStatus.CONFLICT,"Món đang khóa. Hãy chọn món khác để đổi.");
        if (target.getStatus()==MealItemStatus.COMPLETED) throw error(HttpStatus.CONFLICT,"Hãy bỏ ghi nhận đã ăn trước khi thay đổi món này.");
        if (target.getStatus()==MealItemStatus.SKIPPED)
            throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Món này đã được bỏ qua. Hãy chọn một món còn trong thực đơn.");
        if (target.getDishId().equals(request.getNewDishId()) && target.getServingScaledX2().equals(request.getNewServingScaledX2()))
            throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Hãy chọn món hoặc khẩu phần khác.");
        var neighbors = MealRepetitionPolicy.load(plans, plan.getUserId(), plan.getPlanDate(), 1)
                .around(plan.getPlanDate());
        neighbors.checkSelection(target.getDishId(), request.getNewDishId(), request.getRepeatConfirmation(), confirming);
        Set<MealSlot> slots = plan.getItems().stream().filter(i -> i.getStatus() != MealItemStatus.SKIPPED)
                .map(MealPlanItem::getMealSlot).collect(Collectors.toSet());
        List<MealSlotTemplate> active = templates.findByTemplateCodeOrderByIdAsc(plan.getTemplateCode());
        var band = EnergyBand.forTemplate(plan.getTemplateCode());
        if (!slots.equals(band.slots()) || active.size() != slots.size()
                || !active.stream().map(MealSlotTemplate::getMealSlot).collect(Collectors.toSet()).equals(slots))
            throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Các món còn lại chưa đủ bữa để kiểm tra dinh dưỡng. Thực đơn được giữ nguyên.");
        var policy = new MealEditPolicy(
                request.getExpectedVersion(), request.getExcludedDishIds(), request.getContraindications())
                .withRecordedFilters(plan);
        if (!plan.isCombinedType2() || !plan.isGeneralReference())
            throw error(HttpStatus.CONFLICT,"Hãy tạo thực đơn mới trước khi đổi món.");
        List<DishSolverDto> eligible = catalog.combinedType2Candidates(plan.getUserId(), plan.getMaxGiAllowed(),
                policy.contraindications(), policy.excludedDishIds(), slots, plan.isTeamRecipe());
        Map<Long,DishSolverDto> byId = eligible.stream().collect(Collectors.toMap(DishSolverDto::getDishId, d -> d, (a,b)->a));
        DishSolverDto replacement = byId.get(request.getNewDishId());
        if (replacement==null || replacement.getRole()!=target.getDishRole())
            throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Hãy chọn món cùng nhóm, phù hợp với bữa ăn và các điều kiện trong hồ sơ.");
        Map<MealSlot,Map<Long,Integer>> pins = new EnumMap<>(MealSlot.class);
        List<MealPlanItem> previewItems = new ArrayList<>();
        Set<Long> desiredIds = new HashSet<>();
        StringBuilder signature = new StringBuilder(plan.getId()+":"+plan.getVersion()+":"+new TreeSet<>(policy.excludedDishIds())+":"+new TreeSet<>(policy.contraindications()));
        var energyPolicy = EnergyPolicy.recorded(plan.getEnergyPolicyVersion());
        signature.append(":energy:").append(energyPolicy.version).append(':').append(plan.getTargetCaloriesKcal());
        signature.append(":calendar:").append(plan.getPlanDate());
        signature.append(":repeat:").append(request.getRepeatConfirmation());
        neighbors.dates().forEach((date, ids) -> signature.append('|').append(date).append('=').append(ids));
        BigDecimal exactEnergy = BigDecimal.ZERO;
        // JPA does not guarantee the order of this collection across preview and apply.
        for (MealPlanItem item : plan.getItems().stream().sorted(Comparator.comparing(MealPlanItem::getId)).toList()) {
            if (item.getStatus() == MealItemStatus.SKIPPED) {
                // Preserve historical rows in the preview without feeding them to the solver or daily totals.
                previewItems.add(item);
                signature.append("|skipped:").append(item.getId());
                continue;
            }
            boolean changed = item.getId().equals(target.getId());
            Long dishId = changed ? request.getNewDishId() : item.getDishId();
            int portions = changed ? request.getNewServingScaledX2() : item.getServingScaledX2();
            DishSolverDto dish = byId.get(dishId);
            if (dish==null || dish.getRole()!=item.getDishRole()
                    || !dish.allowsType2Portion(item.getMealSlot(), portions))
                throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Có món hoặc khẩu phần không đáp ứng quy tắc danh mục hiện tại.");
            if (!desiredIds.add(dishId) && !(plan.isCombinedType2() && dish.getRole() == DishRole.MAIN_STARCH)) throw error(HttpStatus.UNPROCESSABLE_ENTITY,"Món thay thế bị lặp trong ngày.");
            pins.computeIfAbsent(item.getMealSlot(), k->new HashMap<>()).put(dishId,portions);
            MealPlanItem preview = new MealPlanItem();
            preview.setId(item.getId()); preview.setMealSlot(item.getMealSlot());
            preview.setIsLocked(item.getIsLocked()); preview.setStatus(item.getStatus());
            writeItem(preview,dish,portions);
            if (!changed && !sameNutrition(item,preview))
                throw error(HttpStatus.CONFLICT,"Dữ liệu món đã thay đổi trong danh mục. Hãy cập nhật thực đơn trước khi đổi.");
            previewItems.add(preview);
            exactEnergy = exactEnergy.add(dish.exactEnergy(portions));
            signature.append('|').append(dish.getReferenceGi()).append(':').append(item.getId()).append(':').append(item.getMealSlot()).append(':').append(dishId).append(':').append(portions)
                    .append(':').append(preview.getSnapshotCaloriesKcal()).append(':').append(preview.getSnapshotNetCarbG())
                    .append(':').append(preview.getSnapshotProteinG()).append(':').append(preview.getSnapshotFatG())
                    .append(':').append(preview.getSnapshotFiberG()).append(':').append(preview.getSnapshotGl())
                    .append(':').append(preview.getSnapshotSodiumMg()).append(':').append(preview.getSnapshotCholesterolMg());
            if (dish.getRawIngredientsPerServing() != null)
                new TreeMap<>(dish.getRawIngredientsPerServing()).forEach((key,value) -> signature.append(':').append(key).append('=').append(value.getRawWeightG()));
        }
        Map<MealSlot,Set<Long>> forbidden = new EnumMap<>(MealSlot.class);
        for (MealSlot slot : slots) {
            Set<Long> ids = new HashSet<>(desiredIds);
            ids.removeAll(pins.get(slot).keySet());
            forbidden.put(slot,ids);
        }
        CpSatMealOptimizationEngine.SolverInputContext input = CpSatMealOptimizationEngine.SolverInputContext.builder()
                .targetCaloriesKcal(plan.getTargetCaloriesKcal()).targetNetCarbG(plan.getTargetNetCarbG())
                .targetProteinG(plan.getTargetProteinG()).targetFatG(plan.getTargetFatG())
                .combinedType2(plan.isCombinedType2()).energyPolicy(energyPolicy).energyBand(band)
                .activeSlots(active).candidates(eligible.stream().filter(d -> desiredIds.contains(d.getDishId())).toList())
                .weightProfile(weights.findFirstByIsDefaultTrue().orElseThrow(() -> error(HttpStatus.SERVICE_UNAVAILABLE,"Thiếu cấu hình solver.")))
                .fixedServingsBySlot(pins).forbiddenDishIdsBySlot(forbidden).enableRandomPerturbation(false).build();
        var solved = SolverExecution.run(engine, input, executor);
        if (solved.getStatus() == SolverRunStatus.MODEL_INVALID)
            throw error(HttpStatus.INTERNAL_SERVER_ERROR, "Mô hình kiểm tra đổi món không hợp lệ. Hãy liên hệ quản trị viên.");
        if (solved.getStatus()!=SolverRunStatus.OPTIMAL && solved.getStatus()!=SolverRunStatus.FEASIBLE)
            throw error(solved.getStatus()==SolverRunStatus.INFEASIBLE ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.SERVICE_UNAVAILABLE,
                    solved.getStatus()==SolverRunStatus.INFEASIBLE
                            ? "Các món còn lại và khẩu phần mới chưa cân đối được dinh dưỡng. Hãy thử món hoặc khẩu phần khác."
                            : "Đã hết thời gian kiểm tra. Thực đơn được giữ nguyên. Hãy thử lại sau.");
        MealPlan previewPlan = MealPlan.builder().id(plan.getId()).userId(plan.getUserId()).version(plan.getVersion())
                .planDate(plan.getPlanDate()).targetCaloriesKcal(plan.getTargetCaloriesKcal()).targetNetCarbG(plan.getTargetNetCarbG())
                .targetProteinG(plan.getTargetProteinG()).targetFatG(plan.getTargetFatG()).solverStatus(SolverRunStatus.FEASIBLE)
                .generalReference(plan.isGeneralReference()).teamRecipe(plan.isTeamRecipe()).combinedType2(plan.isCombinedType2())
                .templateCode(plan.getTemplateCode()).energyPolicyVersion(plan.getEnergyPolicyVersion()).items(previewItems).build();
        previewPlan.recalculateTotalsFromItems();
        checkEnergy(previewPlan, exactEnergy);
        checkSodium(previewPlan);
        String digest;
        try { digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(signature.toString().getBytes(StandardCharsets.UTF_8))); }
        catch (Exception exception) { throw new IllegalStateException(exception); }
        MealPlanResponse response = MealPlanResponse.fromEntity(previewPlan,solved.getBreakdown(),List.of("Xem trước đã được kiểm tra; chưa lưu thay đổi."));
        response.setSourceProfileVersion(plan.getSourceProfileVersion());
        response.setChangeSignature(digest); response.setValidationPassed(true);
        return new Validated(response,replacement,digest,exactEnergy);
    }

    static boolean sameNutrition(MealPlanItem a, MealPlanItem b) {
        return a.getSnapshotCaloriesKcal().compareTo(b.getSnapshotCaloriesKcal())==0
            && a.getSnapshotNetCarbG().compareTo(b.getSnapshotNetCarbG())==0
            && a.getSnapshotProteinG().compareTo(b.getSnapshotProteinG())==0
            && a.getSnapshotFatG().compareTo(b.getSnapshotFatG())==0
            && sameNumber(a.getSnapshotFiberG(),b.getSnapshotFiberG())
            && sameNumber(a.getSnapshotGl(),b.getSnapshotGl())
            && a.isFiberUnavailable() == b.isFiberUnavailable()
            && a.isSodiumUnavailable() == b.isSodiumUnavailable()
            && a.isCholesterolUnavailable() == b.isCholesterolUnavailable()
            && sameNumber(a.getSnapshotSodiumMg(),b.getSnapshotSodiumMg())
            && sameNumber(a.getSnapshotCholesterolMg(),b.getSnapshotCholesterolMg());
    }

    private static boolean sameNumber(BigDecimal a, BigDecimal b) { return a==null ? b==null : b!=null && a.compareTo(b)==0; }

    private static BigDecimal amount(long scaled, int portions) { return BigDecimal.valueOf(scaled).multiply(BigDecimal.valueOf(portions)).divide(new BigDecimal("20.0")); }

    private static BigDecimal portion(long hundredths, int portions) {
        return BigDecimal.valueOf(hundredths * portions).divide(BigDecimal.valueOf(200), 2, java.math.RoundingMode.HALF_UP);
    }

    static void writeItem(MealPlanItem item, DishSolverDto dish, int portions) {
        item.setDishId(dish.getDishId()); item.setCatalogDish(true); item.setDishCode(dish.getCode()); item.setDishNameVi(dish.getNameVi());
        item.setDishRole(dish.getRole()); item.setIngredientGroup(dish.getIngredientGroup()); item.setServingScaledX2(portions);
        item.setHouseholdUnitDisplay(item.getServingMultiplier()+" x ("+dish.getHouseholdUnitLabel()+")");
        item.setSnapshotProteinG(amount(dish.getProteinX10(), portions));
        item.setSnapshotFatG(amount(dish.getFatX10(), portions));
        item.setSnapshotFiberG(amount(dish.getFiberX10(), portions));
        if (dish.getEnergyX100() != null) {
            item.setSnapshotCaloriesKcal(portion(dish.getEnergyX100(), portions));
            item.setSnapshotNetCarbG(portion(dish.getSourceCarbsX100(), portions));
            item.setSnapshotGl(portion(dish.getReferenceGlX100(), portions));
            item.setSnapshotSodiumMg(portion(dish.getSodiumX100(), portions));
            item.setSnapshotCholesterolMg(portion(dish.getCholesterolX100(), portions));
        } else {
            // Administrative simulations use the regular catalog DTO.
            item.setSnapshotCaloriesKcal(amount(dish.getCaloriesX10(), portions));
            item.setSnapshotNetCarbG(amount(dish.getNetCarbX10(), portions));
            item.setSnapshotGl(amount(dish.getGlX10(), portions));
            item.setSnapshotSodiumMg(amount(dish.getSodiumX10(), portions));
            item.setSnapshotCholesterolMg(amount(dish.getCholesterolX10(), portions));
        }
        item.setFiberUnavailable(dish.isFiberUnavailable());
        item.setSodiumUnavailable(dish.isSodiumUnavailable());
        item.setCholesterolUnavailable(dish.isCholesterolUnavailable());
    }
}
