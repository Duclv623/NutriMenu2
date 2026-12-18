package com.example.foodcatalogservice.dao.repository;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.DishRole;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.entity.enums.MedicalTag;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
@Repository
public interface DishRepository extends JpaRepository<Dish, Long> {
    Optional<Dish> findByCode(String code);
    List<Dish> findByCodeIn(List<String> codes);

    @Query("""
        SELECT DISTINCT d FROM Dish d
        JOIN d.mealSlots ms
        WHERE d.isActive = true
          AND (d.catalogUse IS NULL OR d.catalogUse NOT IN ('lookup', 'reserve'))
          AND (d.createdByUserId IS NULL OR d.createdByUserId = :userId)
          AND (d.createdByUserId IS NULL OR substring(d.code, 1, 3) = 'QA_')
          AND d.estimatedGi <= :maxGi
          AND (d.nutritionBasis IS NULL OR d.nutritionBasis <> 'INGREDIENT_SUM_PER_SERVING'
               OR (d.catalogUse = 'estimate' AND d.estimatedGi >= 0 AND d.glycemicLoad IS NOT NULL))
          AND (d.nutritionBasis IS NULL OR d.nutritionBasis NOT IN ('NIN_SOURCE_PORTION','NHOM_RECIPE'))
          AND ms IN :slots
          AND (:hasExcludedIds = false OR d.id NOT IN :excludedDishIds)
          AND NOT EXISTS (
              SELECT 1 FROM Dish d2 JOIN d2.medicalTags mt
              WHERE d2 = d AND mt IN :excludedTags
          )
        ORDER BY d.popularityScore DESC, d.glycemicLoad ASC
    """)
    List<Dish> findCandidatesForSolver(
            @Param("userId") Long userId,
            @Param("maxGi") BigDecimal maxGi,
            @Param("slots") Set<MealSlot> slots,
            @Param("hasExcludedIds") boolean hasExcludedIds,
            @Param("excludedDishIds") Set<Long> excludedDishIds,
            @Param("excludedTags") Set<MedicalTag> excludedTags
    );

    @Query("""
        SELECT DISTINCT d FROM Dish d JOIN d.mealSlots ms
        WHERE d.isActive = true AND d.createdByUserId IS NULL
          AND d.nutritionBasis = 'NIN_SOURCE_PORTION'
          AND ms IN :slots
          AND (:hasExcludedIds = false OR d.id NOT IN :excludedDishIds)
        ORDER BY d.popularityScore DESC, d.id
    """)
    List<Dish> findNinCandidates(@Param("slots") Set<MealSlot> slots, @Param("hasExcludedIds") boolean hasExcludedIds,
                                 @Param("excludedDishIds") Set<Long> excludedDishIds);

    @Query("""
        SELECT d FROM Dish d
        WHERE d.isActive = true AND d.createdByUserId IS NULL
          AND ((d.source = 'NHOM_RECIPE' AND d.catalogUse = 'type2')
            OR (d.nutritionBasis = 'INGREDIENT_SUM_PER_SERVING' AND d.catalogUse = 'estimate'))
        ORDER BY d.id
    """)
    List<Dish> findPlanningRecipes();

    @Query("""
        SELECT d FROM Dish d
        WHERE d.isActive = true
          AND (d.createdByUserId IS NULL OR d.createdByUserId = :userId)
        ORDER BY d.glycemicLoad ASC, d.popularityScore DESC
    """)
    List<Dish> findFoodLibrary(@Param("userId") long userId);

    @Query("""
        SELECT d FROM Dish d
        WHERE d.isActive = true
          AND d.createdByUserId IS NULL
          AND d.id <> :currentDishId
          AND (d.nutritionBasis IS NULL OR d.nutritionBasis <> 'INGREDIENT_SUM_PER_SERVING'
               OR (d.catalogUse = 'estimate' AND d.estimatedGi >= 0 AND d.glycemicLoad IS NOT NULL))
          AND (d.nutritionBasis IS NULL OR d.nutritionBasis NOT IN ('NIN_SOURCE_PORTION','NHOM_RECIPE'))
          AND d.dishRole = :role
          AND (:slot IS NULL OR :slot MEMBER OF d.mealSlots)
          AND d.giLevel IN ('NONE', 'LOW', 'MEDIUM')
          AND d.netCarbG BETWEEN :minCarb AND :maxCarb
          AND d.caloriesKcal BETWEEN :minCal AND :maxCal
        ORDER BY ABS(d.glycemicLoad - :targetGl) ASC
    """)
    List<Dish> findSimilarAlternatives(
            @Param("currentDishId") Long currentDishId,
            @Param("role") DishRole role,
            @Param("slot") MealSlot slot,
            @Param("minCarb") BigDecimal minCarb,
            @Param("maxCarb") BigDecimal maxCarb,
            @Param("minCal") BigDecimal minCal,
            @Param("maxCal") BigDecimal maxCal,
            @Param("targetGl") BigDecimal targetGl
    );
}
