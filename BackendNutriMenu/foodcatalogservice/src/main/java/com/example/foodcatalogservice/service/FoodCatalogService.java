package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.dto.DishSolverDto;
import com.example.foodcatalogservice.dto.RecipeIngredientDto;
import com.example.foodcatalogservice.dto.request.*;
import com.example.foodcatalogservice.dto.response.*;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import com.example.foodcatalogservice.exception.ResourceNotFoundException;
import com.example.foodcatalogservice.dao.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FoodCatalogService {
    @Transactional
    public void removeUserDishPreference(Long userId, Long dishId, PreferenceType type) {
        preferenceRepository.findByUserIdAndDishId(userId, dishId)
                .filter(preference -> preference.getPreferenceType() == type)
                .ifPresent(preferenceRepository::delete);
    }

    private final DishRepository dishRepository;
    private final CatalogSelection selection;
    private final CatalogMealPolicy mealPolicy;
    private final IngredientRepository ingredientRepository;
    private final UserFoodPreferenceRepository preferenceRepository;
    private final NutritionCalculationEngine calculationEngine;

    private final tools.jackson.databind.ObjectMapper json;
    private final CatalogAllergens allergens;
    private final CatalogGlycemia glycemia;

    // -------------------------------------------------------------------------
    // ADMIN OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional
    public DishDetailResponse updateDishStatus(Long dishId, boolean isActive) {
        Dish dish = getCatalogDish(dishId);
        dish.setIsActive(isActive);
        return DishDetailResponse.fromEntity(dishRepository.save(dish), false);
    }

    @Transactional
    public DishDetailResponse updateDishPopularity(Long dishId, int popularityScore) {
        Dish dish = getCatalogDish(dishId);
        dish.setPopularityScore(popularityScore);
        return DishDetailResponse.fromEntity(dishRepository.save(dish), false);
    }

    @Transactional
    public DishDetailResponse updateServingRules(Long dishId, UpdateServingRulesRequest req) {
        Dish dish = getCatalogDish(dishId);
        if (req.getMinServingScaledX2() > req.getMaxServingScaledX2()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "minServingScaledX2 không được lớn hơn maxServingScaledX2");
        }
        if (dish.getDishRole() == DishRole.COMPOSITE_DISH && req.getStepServingScaledX2() == 1) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST,
                    "Món ăn trọn gói (COMPOSITE_DISH như Phở, Bún) bắt buộc stepServingScaledX2 = 2 để tránh CP-SAT gợi ý 0.5 tô!");
        }
        dish.setMinServingScaledX2(req.getMinServingScaledX2());
        dish.setMaxServingScaledX2(req.getMaxServingScaledX2());
        dish.setStepServingScaledX2(req.getStepServingScaledX2());
        dish.setHouseholdUnitLabel(req.getHouseholdUnitLabel());
        return DishDetailResponse.fromEntity(dishRepository.save(dish), false);
    }

    @Transactional
    public DishDetailResponse overrideMedicalTags(Long dishId, OverrideMedicalTagsRequest req) {
        Dish dish = getCatalogDish(dishId);
        dish.setMedicalTags(new HashSet<>(req.getMedicalTags()));
        dish.setLockManualTags(req.getLockManualTags());
        return DishDetailResponse.fromEntity(dishRepository.save(dish), false);
    }

    @Transactional(readOnly = true)
    public SimulationResultResponse simulateRecipeNutrition(SimulateRecipeRequest req) {
        Dish tempDish = new Dish();
        tempDish.setCookingMethod(req.getCookingMethod());

        List<DishIngredient> tempItems = new ArrayList<>();
        BigDecimal totalRawG = BigDecimal.ZERO;

        for (RecipeItemRequest itemReq : req.getRecipeItems()) {
            Ingredient ing = ingredientRepository.findById(itemReq.getIngredientId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nguyên liệu ID: " + itemReq.getIngredientId()));
            DishIngredient di = DishIngredient.builder()
                    .dish(tempDish)
                    .ingredient(ing)
                    .rawWeightG(itemReq.getRawWeightG())
                    .isMainIngredient(itemReq.isMainIngredient())
                    .build();
            tempItems.add(di);
            totalRawG = totalRawG.add(itemReq.getRawWeightG());
        }

        calculationEngine.computeNutritionAndMedicalTags(tempDish, tempItems);
        TrafficLightBadge badge = TrafficLightBadge.evaluate(tempDish.getEstimatedGi(), tempDish.getGlycemicLoad());

        List<String> recommendations = new ArrayList<>();
        if (tempDish.getMedicalTags().contains(MedicalTag.HIGH_GL)) {
            recommendations.add("Tải lượng đường huyết (GL = " + tempDish.getGlycemicLoad() + ") vượt ngưỡng 20. Hãy giảm 25% khối lượng tinh bột hoặc thêm rau xanh.");
        }
        if (tempDish.getMedicalTags().contains(MedicalTag.HIGH_SODIUM)) {
            recommendations.add("Lượng Natri (" + tempDish.getSodiumMg() + "mg) vượt ngưỡng 600mg/khẩu phần.");
        }
        if (recommendations.isEmpty()) {
            recommendations.add("Chưa phát hiện cảnh báo từ các chỉ số đã có. Cần kiểm tra khẩu phần và thực đơn cả ngày.");
        }

        return SimulationResultResponse.builder()
                .totalRawWeightG(totalRawG)
                .totalCookedWeightG(tempDish.getStandardServingCookedG())
                .caloriesKcal(tempDish.getCaloriesKcal())
                .totalCarbG(tempDish.getTotalCarbG())
                .fiberG(tempDish.getFiberG())
                .netCarbG(tempDish.getNetCarbG())
                .proteinG(tempDish.getProteinG())
                .fatG(tempDish.getFatG())
                .cholesterolMg(tempDish.getCholesterolMg())
                .sodiumMg(tempDish.getSodiumMg())
                .estimatedGi(tempDish.getEstimatedGi())
                .giLevel(tempDish.getGiLevel())
                .glycemicLoad(tempDish.getGlycemicLoad())
                .trafficLightBadge(badge)
                .triggeredMedicalTags(tempDish.getMedicalTags())
                .medicalRecommendations(recommendations)
                .build();
    }

    @Transactional
    public DishDetailResponse createDish(CreateDishRequest req, Long createdByUserId) {
        return create(req, createdByUserId, createdByUserId == null ? "lookup" : "personal");
    }

    @Transactional
    public DishDetailResponse seedDish(CreateDishRequest req, Long createdByUserId) {
        return create(req, createdByUserId, null);
    }

    private DishDetailResponse create(CreateDishRequest req, Long createdByUserId, String usage) {
        Dish dish = new Dish();
        dish.setCatalogUse(usage);
        dish.setCreatedByUserId(createdByUserId);
        populateAndComputeDish(dish, req);
        return libraryDetail(dishRepository.save(dish));
    }

    @Transactional
    public DishDetailResponse updateDish(Long dishId, CreateDishRequest req) {
        Dish dish = getCatalogDish(dishId);
        if (dish.isRecipeLocked()) {
            throw new BusinessRuleException(HttpStatus.CONFLICT,
                    "Công thức nguồn chỉ được tra cứu. Hãy sao chép thành món mới để chỉnh sửa.");
        }
        populateAndComputeDish(dish, req);
        return libraryDetail(dishRepository.save(dish));
    }

    @Transactional(readOnly = true)
    public SolverCoverageDiagnosticResponse analyzeSolverCoverage(SolverCoverageDiagnosticRequest req) {
        BigDecimal maxGi = req.getMaxGiAllowed() != null ? req.getMaxGiAllowed() : new BigDecimal("55.0");
        Set<MedicalTag> excludedTags = (req.getExcludedMedicalTags() == null || req.getExcludedMedicalTags().isEmpty())
                ? Set.of(MedicalTag.HIGH_GI) : req.getExcludedMedicalTags();
        boolean hasExIds = req.getExcludedRecentDishIds() != null && !req.getExcludedRecentDishIds().isEmpty();
        Set<Long> safeExIds = hasExIds ? req.getExcludedRecentDishIds() : Set.of(-1L);

        List<Dish> eligible = dishRepository.findCandidatesForSolver(
                null, maxGi, EnumSet.allOf(MealSlot.class), hasExIds, safeExIds, excludedTags
        ).stream().filter(this::hasWorkbookGiIfRequired).toList();

        Map<MealSlot, Map<DishRole, Integer>> matrix = new EnumMap<>(MealSlot.class);
        for (MealSlot slot : MealSlot.values()) {
            Map<DishRole, Integer> roleCounts = new EnumMap<>(DishRole.class);
            for (DishRole role : DishRole.values()) roleCounts.put(role, 0);
            matrix.put(slot, roleCounts);
        }

        for (Dish d : eligible) {
            for (MealSlot slot : d.getMealSlots()) {
                matrix.get(slot).merge(d.getDishRole(), 1, Integer::sum);
            }
        }

        List<String> warnings = new ArrayList<>();
        for (MealSlot mainSlot : List.of(MealSlot.LUNCH, MealSlot.DINNER)) {
            for (DishRole requiredRole : List.of(DishRole.MAIN_STARCH, DishRole.PROTEIN_DISH, DishRole.VEGGIE_DISH, DishRole.SOUP)) {
                int count = matrix.get(mainSlot).getOrDefault(requiredRole, 0);
                if (count < 2) {
                    warnings.add(String.format(
                            "NGUY CƠ INFEASIBLE tại [%s - %s]: Chỉ còn %d món hợp lệ (Cần tối thiểu >= 2 món).",
                            mainSlot, requiredRole, count));
                }
            }
        }

        return SolverCoverageDiagnosticResponse.builder()
                .isSolverReady(warnings.isEmpty())
                .totalEligibleDishes(eligible.size())
                .slotRoleMatrix(matrix)
                .bottleneckWarnings(warnings)
                .build();
    }

    // -------------------------------------------------------------------------
    // USER - PATIENT OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public List<DishDetailResponse> getFoodLibrary(long userId) {
        return dishRepository.findFoodLibrary(userId).stream().map(this::libraryDetail).toList();
    }

    @Transactional(readOnly = true)
    public DishDetailResponse getVisibleDish(Long userId, long id) {
        return libraryDetail(visibleDish(userId, id));
    }

    @Transactional(readOnly = true)
    public DishDetailResponse getHistoricalDish(long userId, long id) {
        // Older plans may refer to an archived dish. Keep this read separate from active recipe tools.
        Dish dish = dishRepository.findById(id)
                .filter(d -> d.getCreatedByUserId() == null || d.getCreatedByUserId() == userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn ID: " + id));
        return libraryDetail(dish);
    }

    public record ShoppingRecipe(Long id, String nameVi, String code, String sourceRecordId, String nutritionBasis,
                                 String nutritionQualityJson, List<RecipeIngredientDto> recipeBreakdown,
                                 tools.jackson.databind.JsonNode cookingIngredients) {}

    private static class Guides {
        static final tools.jackson.databind.JsonNode DATA = load();
        private static tools.jackson.databind.JsonNode load() {
            try (var in = new org.springframework.core.io.ClassPathResource("catalog/cooking-guides.json").getInputStream()) {
                return new tools.jackson.databind.ObjectMapper().readTree(in);
            } catch (java.io.IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<ShoppingRecipe> shoppingRecipes(long userId, List<Long> ids) {
        // Historical recipes have the same visibility as getHistoricalDish, including archived personal dishes.
        return dishRepository.findAllById(ids).stream()
                .filter(d -> d.getCreatedByUserId() == null || d.getCreatedByUserId() == userId)
                .map(d -> {
                    var detail = DishDetailResponse.fromEntity(d, true);
                    var guide = d.getCreatedByUserId() == null && d.getCode() != null
                            ? Guides.DATA.path(d.getCode()).get("ingredients") : null;
                    return new ShoppingRecipe(d.getId(), d.getNameVi(), d.getCode(), d.getSourceRecordId(),
                            d.getNutritionBasis(), d.getNutritionQualityJson(), detail.getRecipeBreakdown(), guide);
                }).toList();
    }

    private boolean visibleTo(Dish dish, Long userId) {
        return dish.getCreatedByUserId() == null || (Objects.equals(dish.getCreatedByUserId(), userId)
                && Boolean.TRUE.equals(dish.getIsActive()));
    }

    private Dish visibleDish(Long userId, long id) {
        return dishRepository.findById(id).filter(dish -> visibleTo(dish, userId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn ID: " + id));
    }

    DishDetailResponse libraryDetail(Dish dish) {
        var detail = reviewedDetail(dish, true);
        if (dish.getCreatedByUserId() == null && dish.getCode() != null) {
            var steps = Guides.DATA.path(dish.getCode()).path("steps");
            if (steps.isArray() && !steps.isEmpty()) {
                List<String> instructions = new ArrayList<>();
                steps.forEach(step -> instructions.add(step.asText()));
                detail.setPreparationSteps(instructions);
                detail.setPreparationGuideKind("catalog_recipe");
            }
        }
        detail.setCatalogUse(selection.catalogUse(dish));
        detail.setType2PlanEligible(detail.isSolverEligible()
                && (selection.isType2(dish) || CatalogSelection.isEstimate(dish)) && type2Portion(dish) != null);
        detail.setAllergenScreening(allergens.screen(dish));
        return detail;
    }

    private boolean supportsPreferences(Dish dish) {
        return !dish.isPersonalRecipe() && !"personal".equals(dish.getCatalogUse());
    }


    private DishDetailResponse reviewedDetail(Dish dish, boolean breakdown) {
        var detail = DishDetailResponse.fromEntity(dish, breakdown);
        if (dish.isCatalogRecipe()) detail.setGiLevel(GiLevel.valueOf(glycemia.level(dish)));
        if (!dish.hasNinReferenceNutrition() && !dish.isTeamRecipe()) {
            if (detail.getGiLevel() == GiLevel.NONE && detail.getEstimatedGi() != null
                    && detail.getEstimatedGi().signum() == 0)
                detail.setEstimatedGi(null);
            return detail;
        }
        var review = glycemia.review(dish);
        detail.setEstimatedGi(review == null ? null : review.displayGi());
        detail.setGiModeled(review != null && review.usesModelGi());
        detail.setGiLevel(review == null ? GiLevel.NONE : GiLevel.valueOf(review.level()));
        boolean missingCarb = glycemia.unresolvedGlucid(dish);
        if (missingCarb) {
            detail.setNetCarbG(null);
            detail.setTotalCarbG(null);
            detail.setSolverEligible(false);
        }
        if (dish.getNutritionQualityJson() != null && (review == null || missingCarb)
                && json.readTree(dish.getNutritionQualityJson()) instanceof tools.jackson.databind.node.ObjectNode quality) {
            if (review == null) quality.putObject("glycemicEvidence").put("status", "UNAVAILABLE");
            if (missingCarb) quality.put("type2ReferenceEligible", false);
            detail.setNutritionQualityJson(json.writeValueAsString(quality));
        }
        return detail;
    }

    @Transactional(readOnly = true)
    public DishDetailResponse getDishDetail(Long dishId) {
        return libraryDetail(getCatalogDish(dishId));
    }

    @Transactional
    public void setUserDishPreference(Long userId, Long dishId, PreferenceType type) {
        Dish dish = visibleDish(userId, dishId);
        if (!supportsPreferences(dish)) {
            throw new BusinessRuleException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Không thể đánh dấu yêu thích hoặc không thích cho công thức cá nhân.");
        }
        UserFoodPreference pref = preferenceRepository.findByUserIdAndDishId(userId, dishId)
                .orElse(UserFoodPreference.builder()
                        .userId(userId)
                        .dish(dish)
                        .preferenceType(type)
                        .build());
        pref.setPreferenceType(type);
        pref.setUpdatedAt(LocalDateTime.now());
        preferenceRepository.save(pref);
    }

    @Transactional(readOnly = true)
    public UserPreferenceResponse getUserPreferences(Long userId) {
        List<String> favorites = new ArrayList<>();
        List<String> disliked = new ArrayList<>();
        for (var pref : preferenceRepository.findByUserId(userId)) {
            var dish = pref.getDish();
            if (!visibleTo(dish, userId) || !supportsPreferences(dish)) continue;
            switch (pref.getPreferenceType()) {
                case FAVORITE -> favorites.add(dish.getId().toString());
                case DISLIKE -> disliked.add(dish.getId().toString());
            }
        }
        return new UserPreferenceResponse(favorites, disliked);
    }

    private BigDecimal servingAmount(BigDecimal amount, BigDecimal multiplier) {
        return amount == null ? null : amount.multiply(multiplier).setScale(1,RoundingMode.HALF_UP);
    }

    @Transactional(readOnly = true)
    public DynamicServingResponse calculateDynamicServing(Long dishId, BigDecimal multiplier) {
        if (multiplier == null || multiplier.compareTo(new BigDecimal("0.25")) < 0 || multiplier.compareTo(new BigDecimal("4.0")) > 0) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Hệ số khẩu phần (multiplier) phải nằm trong khoảng [0.25, 4.0]");
        }
        Dish d = getDishOrThrow(dishId);
        boolean reference = d.hasNinReferenceNutrition();

        BigDecimal adjCookedG = servingAmount(d.getStandardServingCookedG(), multiplier);
        BigDecimal adjCal = d.getCaloriesKcal().multiply(multiplier).setScale(1, RoundingMode.HALF_UP);
        BigDecimal adjNetCarb = glycemia.unresolvedGlucid(d) ? null : servingAmount(d.getNetCarbG(), multiplier);
        BigDecimal adjFiber = servingAmount(d.getFiberG(), multiplier);
        BigDecimal adjProtein = d.getProteinG().multiply(multiplier).setScale(1, RoundingMode.HALF_UP);
        BigDecimal adjFat = d.getFatG().multiply(multiplier).setScale(1, RoundingMode.HALF_UP);
        BigDecimal adjSodium = servingAmount(d.getSodiumMg(), multiplier);
        BigDecimal adjChol = servingAmount(d.getCholesterolMg(), multiplier);
        BigDecimal adjGl = servingAmount(d.getGlycemicLoad(), multiplier);

        TrafficLightBadge badge = reference || d.isTeamRecipe() || d.isPersonalRecipe() || d.isCatalogRecipe()
                || d.getEstimatedGi() == null || adjGl == null ? null : TrafficLightBadge.evaluate(d.getEstimatedGi(), adjGl);
        boolean isGlExceeded = !reference && adjGl != null && adjGl.compareTo(new BigDecimal("20.0")) >= 0;
        String warningMsg = d.isCatalogRecipe() ? "Dinh dưỡng ước tính theo công thức. Chưa xác minh GI, GL và nhãn dị ứng." :
                d.isPersonalRecipe() ? "Dinh dưỡng ước tính từ công thức cá nhân. Chưa đủ dữ liệu để xác nhận mức độ phù hợp." :
                d.isTeamRecipe() || reference ? null : isGlExceeded
                ? String.format("CẢNH BÁO: Nếu ăn %.1f khẩu phần này, tải lượng đường huyết (GL) tăng lên %s (>= 20), dễ gây tăng đường huyết sau ăn!", multiplier, adjGl)
                : "Lượng đường huyết của khẩu phần này nằm trong ngưỡng an toàn.";

        List<RecipeIngredientDto> adjIngredients = d.getIngredients().stream()
                .map(di -> RecipeIngredientDto.builder()
                        .ingredientId(di.getIngredient().getId())
                        .ingredientNameVi(di.getIngredient().getNameVi())
                        .ingredientGroup(di.getIngredient().getIngredientGroup())
                        .rawWeightG(di.servingWeightG().multiply(multiplier).setScale(1, RoundingMode.HALF_UP))
                        .appliedYieldFactor(di.getAppliedYieldFactor())
                        .cookedWeightG(servingAmount(di.getCookedWeightG(), multiplier))
                        .isMainIngredient(Boolean.TRUE.equals(di.getIsMainIngredient()))
                        .build()).toList();

        return DynamicServingResponse.builder()
                .dishId(d.getId())
                .dishNameVi(d.getNameVi())
                .multiplier(multiplier)
                .adjustedHouseholdLabel(multiplier.stripTrailingZeros().toPlainString() + " x (" + d.getHouseholdUnitLabel() + ")")
                .adjustedCookedWeightG(reference ? null : adjCookedG)
                .caloriesKcal(d.reportedNutrient("energyKcal", adjCal))
                .netCarbG(d.reportedNutrient("carbohydrateG", adjNetCarb))
                .fiberG(d.reportedNutrient("fiberG", adjFiber))
                .proteinG(d.reportedNutrient("proteinG", adjProtein))
                .fatG(d.reportedNutrient("fatG", adjFat))
                .sodiumMg(d.reportedNutrient("sodiumMg", adjSodium))
                .cholesterolMg(d.reportedNutrient("cholesterolMg", adjChol))
                .estimatedGi(reference ? null : d.getEstimatedGi())
                .adjustedGlycemicLoad(reference ? null : adjGl)
                .adjustedBadge(badge)
                .isGlExceededWarning(isGlExceeded)
                .medicalWarningMessage(warningMsg)
                .adjustedIngredients(adjIngredients)
                .build();
    }

    @Transactional(readOnly = true)
    public SafetyCheckResponse checkPersonalizedSafety(Long dishId, SafetyCheckRequest req) {
        Dish d = getDishOrThrow(dishId);
        BigDecimal maxGl = Objects.requireNonNullElse(req.getMaxAllowedGlPerMeal(), new BigDecimal("20.0"));
        if (d.isPersonalRecipe()) {
            Set<MedicalTag> conflicts=EnumSet.noneOf(MedicalTag.class);
            if (req.getPatientContraindications()!=null) {
                conflicts.addAll(d.getMedicalTags());
                conflicts.retainAll(req.getPatientContraindications());
            }
            List<String> warnings = new ArrayList<>();
            warnings.add(conflicts.isEmpty()
                    ? "Đã đối chiếu thành phần khai báo. Cần kiểm tra nhãn sản phẩm và nguy cơ tiếp xúc chéo."
                    : "Thành phần công thức trùng với dị ứng đã lưu.");
            addEstimatedGlCheck(d, maxGl, warnings);
            return SafetyCheckResponse.builder().dishId(dishId).dishNameVi(d.getNameVi()).isSafeForPatient(false)
                    .conflictingTags(conflicts).detailedWarnings(warnings)
                    .cookingAdjustmentTips(List.of()).build();
        }
        if (d.isCatalogRecipe() || d.isTeamRecipe() || d.hasNinReferenceNutrition()) {
            var screening = allergens.screen(d);
            Set<MedicalTag> avoid = Objects.requireNonNullElse(req.getPatientContraindications(), Set.of());
            Set<MedicalTag> conflicts = EnumSet.noneOf(MedicalTag.class);
            conflicts.addAll(d.getMedicalTags());
            conflicts.addAll(screening.detected());
            conflicts.retainAll(avoid);
            List<String> warnings = new ArrayList<>();
            if ("suggested".equals(screening.basis()) && !avoid.isEmpty())
                warnings.add("Danh sách nguyên liệu chỉ là gợi ý, chưa đủ để kiểm tra dị ứng.");
            else if (!conflicts.isEmpty()) warnings.add("Dữ liệu món có thành phần trùng với mục cần tránh.");
            else if (avoid.contains(MedicalTag.ALLERGEN_SEAFOOD) && screening.detected().contains(MedicalTag.ALLERGEN_FISH))
                warnings.add("Món có thành phần từ cá. Hồ sơ ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không.");
            else if (!screening.allows(avoid)) warnings.add("Chưa đủ dữ liệu để loại trừ mục cần tránh trong hồ sơ.");
            else warnings.add("Chưa thấy thành phần trùng với dị ứng đã chọn trong dữ liệu hiện có.");
            warnings.add("Cần kiểm tra nhãn sản phẩm và nguy cơ tiếp xúc chéo trước khi dùng.");
            if (d.isCatalogRecipe()) addEstimatedGlCheck(d, maxGl, warnings);
            return SafetyCheckResponse.builder().dishId(dishId).dishNameVi(d.getNameVi()).isSafeForPatient(false)
                    .conflictingTags(conflicts).detailedWarnings(warnings)
                    .cookingAdjustmentTips(List.of()).build();
        }
        Set<MedicalTag> conflicts = new HashSet<>(d.getMedicalTags());
        if (req.getPatientContraindications() != null) {
            conflicts.retainAll(req.getPatientContraindications());
        } else {
            conflicts.clear();
        }

        List<String> warnings = new ArrayList<>();
        List<String> tips = new ArrayList<>();

        if (d.getGlycemicLoad().compareTo(maxGl) > 0) {
            warnings.add("Tải lượng đường huyết của món (" + d.getGlycemicLoad() + ") vượt quá giới hạn mỗi bữa của bạn (" + maxGl + ").");
            tips.add("Hãy giảm khẩu phần ăn xuống 0.5 khẩu phần và ăn kèm rau lá xanh luộc trước.");
        }
        if (conflicts.contains(MedicalTag.HIGH_SODIUM)) {
            warnings.add("Hàm lượng Natri cao (" + d.getSodiumMg() + "mg).");
            tips.add("Giảm 50% lượng muối/nước mắm khi chế biến và hạn chế chan nước kho.");
        }

        boolean isSafe = conflicts.isEmpty() && warnings.isEmpty();
        return SafetyCheckResponse.builder()
                .dishId(d.getId())
                .dishNameVi(d.getNameVi())
                .isSafeForPatient(isSafe)
                .badge(TrafficLightBadge.evaluate(d.getEstimatedGi(), d.getGlycemicLoad()))
                .conflictingTags(conflicts)
                .detailedWarnings(warnings)
                .cookingAdjustmentTips(tips)
                .build();
    }

    private boolean hasWorkbookGiIfRequired(Dish dish) {
        return !dish.isCatalogRecipe() || glycemia.hasEstimatedGi(dish);
    }

    private void addEstimatedGlCheck(Dish dish, BigDecimal limit, List<String> warnings) {
        var gl = dish.getGlycemicLoad();
        if (gl == null || !glycemia.hasEstimatedGi(dish)) {
            warnings.add("Chưa đủ dữ liệu để đối chiếu GL của một khẩu phần với giới hạn mỗi bữa.");
            return;
        }
        warnings.add("GL ước tính của một khẩu phần (" + gl.toPlainString() + ") "
                + (gl.compareTo(limit) > 0 ? "vượt" : "không vượt")
                + " giới hạn mỗi bữa (" + limit.toPlainString() + ").");
    }

    @Transactional(readOnly = true)
    public List<DishDetailResponse> findAlternatives(Long dishId, MealSlot mealSlot) {
        Dish current = getDishOrThrow(dishId);
        if (current.hasNinReferenceNutrition() || current.isTeamRecipe()) return List.of();
        BigDecimal minCarb = current.getNetCarbG().multiply(new BigDecimal("0.80")).subtract(new BigDecimal("5.0")).max(BigDecimal.ZERO);
        BigDecimal maxCarb = current.getNetCarbG().multiply(new BigDecimal("1.20")).add(new BigDecimal("5.0"));
        BigDecimal minCal = current.getCaloriesKcal().multiply(new BigDecimal("0.80"));
        BigDecimal maxCal = current.getCaloriesKcal().multiply(new BigDecimal("1.20"));

        return dishRepository.findSimilarAlternatives(
                        current.getId(), current.getDishRole(), mealSlot,
                        minCarb, maxCarb, minCal, maxCal, current.getGlycemicLoad())
                .stream()
                .filter(this::hasWorkbookGiIfRequired)
                .limit(10)
                .map(d -> reviewedDetail(d, false))
                .toList();
    }

    @Transactional(readOnly = true)
    public DishComparisonResponse compareTwoDishes(Long dish1Id, Long dish2Id) {
        Dish d1 = getDishOrThrow(dish1Id);
        Dish d2 = getDishOrThrow(dish2Id);
        if (d1.isPersonalRecipe() || d2.isPersonalRecipe() || d1.isTeamRecipe() || d2.isTeamRecipe()
                || d1.hasNinReferenceNutrition() || d2.hasNinReferenceNutrition()
                || d1.getGlycemicLoad() == null || d2.getGlycemicLoad() == null) {
            var first = reviewedDetail(d1, false);
            var second = reviewedDetail(d2, false);
            BigDecimal carb1 = first.getNetCarbG(), carb2 = second.getNetCarbG();
            return DishComparisonResponse.builder().dish1(first).dish2(second)
                    .netCarbDiffG(carb1 == null || carb2 == null ? null : carb1.subtract(carb2))
                    .comparisonSummaryVi("Chưa đủ GI/GL để so sánh tác động đường huyết.").build();
        }

        Dish better = d1.getGlycemicLoad().compareTo(d2.getGlycemicLoad()) <= 0 ? d1 : d2;
        Dish worse = better == d1 ? d2 : d1;

        String summary = String.format(
                "Nên ưu tiên chọn [%s] vì có Tải lượng đường huyết thấp hơn (GL = %s so với %s của %s) và cung cấp %sg chất xơ.",
                better.getNameVi(), better.getGlycemicLoad(), worse.getGlycemicLoad(), worse.getNameVi(), better.getFiberG()
        );

        return DishComparisonResponse.builder()
                .dish1(reviewedDetail(d1, false))
                .dish2(reviewedDetail(d2, false))
                .netCarbDiffG(d1.getNetCarbG().subtract(d2.getNetCarbG()))
                .fiberDiffG(d1.getFiberG().subtract(d2.getFiberG()))
                .giDiff(d1.getEstimatedGi().subtract(d2.getEstimatedGi()))
                .glDiff(d1.getGlycemicLoad().subtract(d2.getGlycemicLoad()))
                .recommendedDishIdForDiabetic(better.getId())
                .comparisonSummaryVi(summary)
                .build();
    }

    // -------------------------------------------------------------------------
    // INTERNAL CP-SAT SOLVER OPERATIONS
    // -------------------------------------------------------------------------
    @Transactional(readOnly = true)
    public List<DishSolverDto> getCandidateDishesForSolver(CandidateFilterRequest req) {
        BigDecimal maxGi = req.getMaxGiAllowed() != null ? req.getMaxGiAllowed() : new BigDecimal("55.0");
        Set<Long> mergedExcludedIds = new HashSet<>(req.getExcludedRecentDishIds() != null ? req.getExcludedRecentDishIds() : Set.of());
        Map<Long, PreferenceType> preferences = new HashMap<>();
        if (req.getLikedDishIds() != null)
            req.getLikedDishIds().forEach(id -> preferences.put(id, PreferenceType.FAVORITE));

        if (req.getUserId() != null) {
            for (UserFoodPreference pref : preferenceRepository.findByUserId(req.getUserId())) {
                if (!supportsPreferences(pref.getDish())) continue;
                preferences.put(pref.getDish().getId(), pref.getPreferenceType());
            }
        }

        boolean hasExcludedIds = !mergedExcludedIds.isEmpty();
        Set<Long> safeExcludedIds = hasExcludedIds ? mergedExcludedIds : Set.of(-1L);
        Set<MedicalTag> safeExcludedTags = (req.getExcludedMedicalTags() == null || req.getExcludedMedicalTags().isEmpty())
                ? Set.of(MedicalTag.HIGH_GI) : req.getExcludedMedicalTags();
        Set<MealSlot> slots = (req.getRequiredMealSlots() == null || req.getRequiredMealSlots().isEmpty())
                ? EnumSet.allOf(MealSlot.class) : req.getRequiredMealSlots();
        Set<MedicalTag> avoid = Objects.requireNonNullElse(req.getExcludedMedicalTags(), Set.of());
        if (Boolean.TRUE.equals(req.getTeamRecipe())) {
            if (!Boolean.TRUE.equals(req.getGeneralReference()) || !Boolean.TRUE.equals(req.getType2Reference())) return List.of();
            return dishRepository.findPlanningRecipes().stream()
                    .filter(d -> selection.isType2(d) || CatalogSelection.isEstimate(d))
                    .filter(d -> avoid.isEmpty() || allergens.screen(d).allows(avoid))
                    .filter(d -> !mergedExcludedIds.contains(d.getId()) && Collections.disjoint(d.getMedicalTags(), avoid)
                            && !Collections.disjoint(d.getMealSlots(), slots))
                    .filter(d -> avoid.isEmpty() || (!d.getIngredients().isEmpty() && d.getIngredients().stream()
                            .allMatch(item -> Collections.disjoint(item.getIngredient().getAllergenTags(), avoid))))
                    .map(d -> toType2ReferenceCandidate(d, preferences.get(d.getId())))
                    .filter(Objects::nonNull)
                    .filter(d -> d.getReferenceGi().compareTo(maxGi) <= 0).toList();
        }
        if (Boolean.TRUE.equals(req.getGeneralReference())) {
            boolean type2Reference = Boolean.TRUE.equals(req.getType2Reference());
            return dishRepository.findNinCandidates(slots, hasExcludedIds, safeExcludedIds).stream()
                    .filter(d -> !glycemia.unresolvedGlucid(d))
                    .filter(d -> !type2Reference || selection.isType2(d))
                    .filter(d -> avoid.isEmpty() || (type2Reference && allergens.screen(d).allows(avoid)))
                    .map(d -> type2Reference
                            ? toType2ReferenceCandidate(d, preferences.get(d.getId()))
                            : toSolverDto(d, preferences.get(d.getId())))
                    .filter(Objects::nonNull)
                    .filter(d -> !type2Reference || d.getReferenceGi().compareTo(maxGi) <= 0)
                    .filter(d -> !Collections.disjoint(d.getValidMealSlots(), slots)).toList();
        }
        int limitPerRole = (req.getMaxCandidatesPerRole() == null || req.getMaxCandidatesPerRole() <= 0)
                ? 25 : req.getMaxCandidatesPerRole();

        List<Dish> rawCandidates = dishRepository.findCandidatesForSolver(
                req.getUserId(), maxGi, slots, hasExcludedIds, safeExcludedIds, safeExcludedTags
        );

        Map<DishRole, List<Dish>> groupedByRole = rawCandidates.stream()
                .filter(this::hasWorkbookGiIfRequired)
                .collect(Collectors.groupingBy(Dish::getDishRole));

        List<DishSolverDto> result = new ArrayList<>();
        for (Map.Entry<DishRole, List<Dish>> entry : groupedByRole.entrySet()) {
            entry.getValue().stream()
                    .limit(limitPerRole)
                    .map(d -> toSolverDto(d, preferences.get(d.getId())))
                    .forEach(result::add);
        }
        return result;
    }

    boolean eligibleForType2(Dish dish) {
        // Administrative approval still requires a published reference.
        return !dish.isCatalogRecipe() && dish.getCreatedByUserId() == null
                && !dish.getMealSlots().isEmpty() && type2Portion(dish) != null;
    }

    private static final Set<String> REQUIRED_NUTRIENTS = Set.of("energyKcal", "carbohydrateG", "proteinG",
            "fatG", "fiberG", "sodiumMg", "cholesterolMg", "gi", "gl", "glycemicLoad", "estimatedGi");

    record Type2Portion(BigDecimal gi, long gl, long carb, long energy, long sodium, long cholesterol) {}

    private static final Set<String> WORKBOOK_ESTIMATES =
            Set.of("REFERENCE_ESTIMATE", "WEIGHTED_ESTIMATE", "PROXY_ESTIMATE");

    // Preserve the source classification and require explicit evidence for GI 0.
    Type2Portion type2Portion(Dish dish) {
        if (dish.getNutritionQualityJson() == null || (glycemia != null && glycemia.unresolvedGlucid(dish))) return null;
        boolean estimate = CatalogSelection.isEstimate(dish);
        if (!estimate && !dish.isTeamRecipe() && !dish.hasNinReferenceNutrition()) return null;
        try {
            var quality = json.readTree(dish.getNutritionQualityJson());
            var missing = quality.path("missingFields");
            if (dish.hasNinReferenceNutrition() && !missing.isArray()) return null;
            if (missing.isArray()) {
                for (var field : missing) {
                    if (REQUIRED_NUTRIENTS.contains(field.asText())) return null;
                }
            }
            var evidence = quality.path("glycemicEvidence");
            if (estimate) {
                var estimatedGi = dish.getEstimatedGi();
                if (estimatedGi == null || dish.getGlycemicLoad() == null || dish.getIngredients().isEmpty()) return null;
                boolean valid = estimatedGi.signum() == 0
                        ? CatalogGlycemia.hasZeroEvidence(evidence, dish.getGlycemicLoad())
                        : WORKBOOK_ESTIMATES.contains(evidence.path("status").asText(""));
                return valid ? portion(dish, estimatedGi, dish.getGlycemicLoad()) : null;
            }
            var gi = evidence.path("reference").path("gi");
            var gl = evidence.path("screeningGl");
            if (!quality.path("type2ReferenceEligible").asBoolean(false)
                    || !"COMPARABLE_PUBLISHED_GI".equals(evidence.path("status").asText())
                    || !gi.isNumber() || !gl.isNumber())
                return null;
            if (dish.isTeamRecipe() && (dish.getEstimatedGi() == null || dish.getGlycemicLoad() == null
                    || dish.getEstimatedGi().compareTo(gi.decimalValue()) != 0
                    || dish.getGlycemicLoad().compareTo(gl.decimalValue()) != 0)) return null;
            return portion(dish, gi.decimalValue(), gl.decimalValue());
        } catch (tools.jackson.core.JacksonException | ArithmeticException error) {
            return null;
        }
    }

    private static Type2Portion portion(Dish dish, BigDecimal gi, BigDecimal gl) {
        BigDecimal energy = dish.getCaloriesKcal();
        if (gi.signum() < 0 || gi.compareTo(BigDecimal.valueOf(55)) > 0 || gl.signum() < 0
                || energy == null || energy.signum() <= 0 || Arrays.asList(dish.getNetCarbG(), dish.getSodiumMg(),
                dish.getCholesterolMg(), dish.getFiberG(), dish.getProteinG(), dish.getFatG()).stream()
                .anyMatch(value -> value == null || value.signum() < 0)) return null;
        return new Type2Portion(gi, hundredths(gl), hundredths(dish.getNetCarbG()),
                hundredths(energy), hundredths(dish.getSodiumMg()), hundredths(dish.getCholesterolMg()));
    }

    private static long hundredths(BigDecimal value) {
        return value.movePointRight(2).longValueExact();
    }

    private DishSolverDto toType2ReferenceCandidate(Dish dish, PreferenceType preference) {
        var portion = type2Portion(dish);
        if (portion == null) return null;
        var candidate = toSolverDto(dish, preference);
        // Preserve the per-serving GI/GL pair, including estimates from the workbook.
        candidate.setGlX10(Math.round(portion.gl() / 10.0));
        candidate.setReferenceGi(portion.gi());
        candidate.setReferenceGlX100(portion.gl());
        candidate.setSourceCarbsX100(portion.carb());
        candidate.setEnergyX100(portion.energy());
        candidate.setSodiumX100(portion.sodium());
        candidate.setCholesterolX100(portion.cholesterol());
        if (dish.getPrimaryIngredientGroup() == IngredientGroup.FRUIT && dish.servingCount() > 0) {
            BigDecimal grams = dish.isTeamRecipe() || dish.isCatalogRecipe() ? dish.getIngredients().stream()
                    .filter(link -> link.getIngredient().getIngredientGroup() == IngredientGroup.FRUIT)
                    .map(DishIngredient::getRawWeightG).filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(dish.servingCount()), 2, RoundingMode.HALF_UP)
                    : dish.getStandardServingCookedG();
            if (grams != null && grams.signum() > 0) candidate.setFruitGramsX100(hundredths(grams));
        }
        return candidate;
    }

    @Transactional(readOnly = true)
    public DishSolverDto getSingleSolverDto(Long dishId, Long userId, boolean activeOnly) {
        Dish dish = getCatalogDish(dishId);
        boolean visibleToUser = dish.getCreatedByUserId() == null || Objects.equals(dish.getCreatedByUserId(), userId);
        if (!visibleToUser || (activeOnly && (!Boolean.TRUE.equals(dish.getIsActive()) || dish.hasNinReferenceNutrition() || dish.isTeamRecipe()))) {
            throw new ResourceNotFoundException("Không tìm thấy món ăn ID: " + dishId);
        }
        return toSolverDto(dish, null);
    }

    @Transactional(readOnly = true)
    public List<DishDetailResponse> getBatchDetails(List<Long> dishIds) {
        return dishRepository.findAllById(dishIds).stream()
                .filter(d -> !d.isPersonalRecipe())
                .map(d -> DishDetailResponse.fromEntity(d, false))
                .toList();
    }

    // -------------------------------------------------------------------------
    // HELPERS
    // -------------------------------------------------------------------------
    // Administrative catalog edits and solver requests carry no verified recipe owner.
    private Dish getCatalogDish(Long dishId) {
        return dishRepository.findById(dishId).filter(dish -> dish.getCreatedByUserId() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn ID: " + dishId));
    }

    private Dish getDishOrThrow(Long dishId) {
        return dishRepository.findById(dishId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món ăn ID: " + dishId));
    }

    private void populateAndComputeDish(Dish dish, CreateDishRequest req) {
        String code = req.getCode().trim();
        if (!code.equals(dish.getCode()) && dishRepository.findByCode(code).isPresent()) {
            throw new BusinessRuleException(HttpStatus.CONFLICT, "Mã món đã tồn tại. Hãy chọn mã khác.");
        }
        var ids = new LinkedHashSet<Long>();
        for (var item : req.getRecipeItems()) {
            if (!ids.add(item.getIngredientId()))
                throw new BusinessRuleException(HttpStatus.UNPROCESSABLE_ENTITY, "Hãy gộp các dòng trùng nguyên liệu.");
        }
        var available = ingredientRepository.findRecipeIngredientsByIdIn(ids).stream()
                .collect(Collectors.toMap(Ingredient::getId, ingredient -> ingredient));
        if (available.size() != ids.size()) {
            throw new BusinessRuleException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Có nguyên liệu không tồn tại hoặc thiếu dữ liệu tính dinh dưỡng. Hãy thay nguyên liệu đó.");
        }
        dish.setCode(code);
        dish.setNameVi(req.getNameVi());
        dish.setImageUrl(req.getImageUrl());
        dish.setDiabeticCookingTip(req.getDiabeticCookingTip());
        dish.setCookingMethod(req.getCookingMethod());
        dish.setDishRole(req.getDishRole());
        dish.setHouseholdUnitLabel(req.getHouseholdUnitLabel());
        dish.getMealSlots().clear();
        dish.getMealSlots().addAll(mealPolicy.validate(req.getMealSlots()));
        if (req.getPreparationSteps() != null) {
            dish.getRecipeSteps().clear();
            req.getPreparationSteps().forEach(step -> dish.getRecipeSteps().add(step.trim()));
        }

        if (req.getDishRole() == DishRole.COMPOSITE_DISH) {
            dish.setMinServingScaledX2(2);
            dish.setMaxServingScaledX2(2);
            dish.setStepServingScaledX2(2);
        } else if (req.getMinServingScaledX2() != null && req.getMaxServingScaledX2() != null) {
            dish.setMinServingScaledX2(req.getMinServingScaledX2());
            dish.setMaxServingScaledX2(req.getMaxServingScaledX2());
            dish.setStepServingScaledX2(req.getStepServingScaledX2() != null ? req.getStepServingScaledX2() : 1);
        } else {
            dish.setMinServingScaledX2(1);
            dish.setMaxServingScaledX2(3);
            dish.setStepServingScaledX2(1);
        }

        // Keep managed links when the edited recipe still uses the same ingredient.
        dish.getIngredients().removeIf(row -> !ids.contains(row.getIngredient().getId()));
        var existing = dish.getIngredients().stream()
                .collect(Collectors.toMap(row -> row.getIngredient().getId(), row -> row));
        int position = 0;
        for (RecipeItemRequest itemReq : req.getRecipeItems()) {
            DishIngredient row = existing.get(itemReq.getIngredientId());
            if (row == null) {
                row = DishIngredient.builder().dish(dish).ingredient(available.get(itemReq.getIngredientId())).build();
                dish.getIngredients().add(row);
            }
            row.setRecipePosition(position++);
            row.setRawWeightG(itemReq.getRawWeightG());
            row.setIsMainIngredient(itemReq.isMainIngredient());
        }

        calculationEngine.computeNutritionAndMedicalTags(dish, dish.getIngredients());
    }

    private static Long scaleX10(Dish dish, BigDecimal value) {
        // Preserve unknown nutrients in recipes and the legacy zero for other sources.
        if (value == null) return dish.isTeamRecipe() || dish.isCatalogRecipe() ? null : 0L;
        return value.movePointRight(1).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    private DishSolverDto toSolverDto(Dish d, PreferenceType preference) {
        Map<Long, DishSolverDto.RawIngredientNeedDto> rawIngredients = new LinkedHashMap<>();
        for (DishIngredient item : d.getIngredients()) {
            Ingredient ingredient = item.getIngredient();
            rawIngredients.put(ingredient.getId(), DishSolverDto.RawIngredientNeedDto.builder()
                    .ingredientId(ingredient.getId())
                    .ingredientNameVi(ingredient.getNameVi())
                    .group(ingredient.getIngredientGroup())
                    .rawWeightG(item.getRawWeightG())
                    .build());
        }
        return DishSolverDto.builder()
                .dishId(d.getId())
                .code(d.getCode())
                .nameVi(d.getNameVi())
                .role(d.getDishRole())
                .ingredientGroup(d.getPrimaryIngredientGroup())
                .validMealSlots(d.getMealSlots())
                .caloriesX10(scaleX10(d, d.getCaloriesKcal()))
                .netCarbX10(scaleX10(d, d.getNetCarbG()))
                .sourceCarbsX100(d.hasNinReferenceNutrition() && d.reportedNutrient("carbohydrateG", d.getNetCarbG()) != null
                        ? d.getNetCarbG().movePointRight(2).longValueExact() : null)
                .fiberX10(scaleX10(d, d.getFiberG()))
                .proteinX10(scaleX10(d, d.getProteinG()))
                .fatX10(scaleX10(d, d.getFatG()))
                .glX10(scaleX10(d, d.getGlycemicLoad()))
                .fiberUnavailable(d.reportedNutrient("fiberG", d.getFiberG()) == null)
                .sodiumUnavailable(d.reportedNutrient("sodiumMg", d.getSodiumMg()) == null)
                .cholesterolUnavailable(d.reportedNutrient("cholesterolMg", d.getCholesterolMg()) == null)
                .sodiumX10(scaleX10(d, d.getSodiumMg()))
                .cholesterolX10(scaleX10(d, d.getCholesterolMg()))
                .standardServingCookedG(d.getStandardServingCookedG())
                .minServingX2(d.getMinServingScaledX2())
                .maxServingX2(d.getMaxServingScaledX2())
                .stepServingX2(d.getStepServingScaledX2())
                .basePreferenceScore(d.getPopularityScore())
                .preference(preference)
                .householdUnitLabel(d.getHouseholdUnitLabel())
                .rawIngredientsPerServing(rawIngredients)
                .build();
    }
}
