package com.example.foodcatalogservice.dto.response;
import com.example.foodcatalogservice.dto.RecipeIngredientDto;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.service.CatalogAllergens;
import com.example.foodcatalogservice.service.PreparationGuide;
import com.example.foodcatalogservice.entity.enums.*;
import lombok.*;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Set;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DishDetailResponse {
    private Long id;
    private String code;
    private String catalogUse;
    private String source;
    private String recipePreparation;
    private String sourceRecordId;
    private String sourceUrl;
    private String nutritionBasis;
    private boolean recipeLocked;
    private String nutritionQualityJson;
    private String servingWeightBasis;
    private boolean solverEligible;
    private boolean type2PlanEligible;

    private String nameVi;
    private String imageUrl;
    private String imageSourceUrl;
    private String imageCredit;
    private String diabeticCookingTip;
    private DishRole role;
    private CookingMethod cookingMethod;
    private IngredientGroup primaryIngredientGroup;
    private BigDecimal standardServingCookedG;
    private String householdUnitLabel;
    private BigDecimal energyKcal;
    private BigDecimal totalCarbG;
    private BigDecimal fiberG;
    private BigDecimal netCarbG;
    private BigDecimal proteinG;
    private BigDecimal fatG;
    private BigDecimal cholesterolMg;
    private BigDecimal sodiumMg;
    private BigDecimal estimatedGi;
    private boolean giModeled;
    private GiLevel giLevel;
    private BigDecimal glycemicLoad;
    private TrafficLightBadge trafficLightBadge;
    private Set<MealSlot> mealSlots;
    private Set<MedicalTag> medicalTags;
    private CatalogAllergens.Screening allergenScreening;
    private Long createdByUserId;
    private Integer recipeServings;
    private List<RecipeIngredientDto> recipeBreakdown;
    private List<String> preparationSteps;
    private String preparationGuideKind;
    private Integer minServingScaledX2;
    private Integer maxServingScaledX2;
    private Integer stepServingScaledX2;

    public static DishDetailResponse fromEntity(Dish d, boolean includeBreakdown) {
        boolean reference = d.hasNinReferenceNutrition();
        boolean personal = d.isPersonalRecipe();
        boolean authored = (personal || d.isCatalogRecipe()) && d.getRecipeServings() != null;
        boolean adminSteps = includeBreakdown && !personal && !d.isRecipeLocked() && !d.getRecipeSteps().isEmpty();
        List<RecipeIngredientDto> breakdown = includeBreakdown && d.getIngredients() != null
                ? d.getIngredients().stream()
                .sorted(java.util.Comparator.comparing(di -> di.getRecipePosition() == null ? 0 : di.getRecipePosition()))
                .map(di -> RecipeIngredientDto.builder()
                .ingredientId(di.getIngredient().getId())
                .ingredientNameVi(di.getIngredient().getNameVi())
                .ingredientGroup(di.getIngredient().getIngredientGroup())
                .rawWeightG(di.servingWeightG())
                .recipeWeightG(di.getRecipeWeightG())
                .sourceAmountText(di.getSourceAmountText())
                .appliedYieldFactor(di.getAppliedYieldFactor())
                .cookedWeightG(di.getCookedWeightG())
                .isMainIngredient(Boolean.TRUE.equals(di.getIsMainIngredient()))
                .build()).toList()
                : Collections.emptyList();

        return DishDetailResponse.builder()
                .id(d.getId())
                .code(d.getCode()).source(d.getSource()).recipePreparation(d.isTeamRecipe() ? d.getDiabeticCookingTip() : null)
                .sourceRecordId(d.getSourceRecordId())
                .sourceUrl(d.getSourceUrl())
                .nutritionBasis(d.getNutritionBasis())
                .recipeLocked(d.isRecipeLocked())
                .nutritionQualityJson(d.getNutritionQualityJson())
                .servingWeightBasis(d.getServingWeightBasis())
                .solverEligible(!personal && Boolean.TRUE.equals(d.getIsActive()) && !d.getMealSlots().isEmpty()
                        && !"lookup".equals(d.getCatalogUse()) && !"reserve".equals(d.getCatalogUse()))
                .recipeServings(personal || d.isCatalogRecipe() ? d.servingCount() : null)

                .nameVi(d.getNameVi())
                .imageUrl(d.getImageUrl())
                .diabeticCookingTip(d.getDiabeticCookingTip())
                .preparationSteps(!includeBreakdown ? List.of() :
                        authored || adminSteps ? List.copyOf(d.getRecipeSteps()) : PreparationGuide.steps(d))
                .preparationGuideKind(d.isCatalogRecipe() || adminSteps ? "catalog_recipe" : authored ? "personal_recipe" : "method_based")
                .minServingScaledX2(d.getMinServingScaledX2())
                .maxServingScaledX2(d.getMaxServingScaledX2())
                .stepServingScaledX2(d.getStepServingScaledX2())
                .role(d.getDishRole())
                .cookingMethod(d.getCookingMethod())
                .primaryIngredientGroup(d.getPrimaryIngredientGroup())
                .standardServingCookedG(reference ? null : d.getStandardServingCookedG())
                .householdUnitLabel(d.getHouseholdUnitLabel())
                .energyKcal(d.reportedNutrient("energyKcal", d.getCaloriesKcal()))
                .totalCarbG(d.reportedNutrient("carbohydrateG", d.getTotalCarbG()))
                .fiberG(d.reportedNutrient("fiberG", d.getFiberG()))
                .netCarbG(d.reportedNutrient("carbohydrateG", d.getNetCarbG()))
                .proteinG(d.reportedNutrient("proteinG", d.getProteinG()))
                .fatG(d.reportedNutrient("fatG", d.getFatG()))
                .cholesterolMg(d.reportedNutrient("cholesterolMg", d.getCholesterolMg()))
                .sodiumMg(d.reportedNutrient("sodiumMg", d.getSodiumMg()))
                .estimatedGi(reference ? null : d.getEstimatedGi())
                .giLevel(reference ? null : d.getGiLevel())
                .glycemicLoad(reference ? null : d.getGlycemicLoad())
                .trafficLightBadge(reference || personal || d.isCatalogRecipe() || d.getEstimatedGi() == null || d.getGlycemicLoad() == null
                        ? null : TrafficLightBadge.evaluate(d.getEstimatedGi(), d.getGlycemicLoad()))
                .mealSlots(d.getMealSlots())
                .medicalTags(d.getMedicalTags())
                .createdByUserId(d.getCreatedByUserId())
                .recipeBreakdown(breakdown)
                .build();
    }
}
