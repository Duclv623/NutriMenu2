package com.example.foodcatalogservice.dao.repository;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.CookingMethod;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface YieldFactorRepository extends JpaRepository<YieldRetentionFactor, Long> {
    Optional<YieldRetentionFactor> findFirstByIngredientIdAndCookingMethodOrderByIdDesc(Long ingredientId, CookingMethod method);
    Optional<YieldRetentionFactor> findFirstByIngredientGroupAndCookingMethodAndIngredientIdIsNullOrderByIdDesc(
            IngredientGroup group, CookingMethod method);

    // Older installations can have multiple rows. Use the latest without deleting history.
    default Optional<YieldRetentionFactor> findRule(Long ingredientId, IngredientGroup group, CookingMethod method) {
        return ingredientId == null
                ? findFirstByIngredientGroupAndCookingMethodAndIngredientIdIsNullOrderByIdDesc(group, method)
                : findFirstByIngredientIdAndCookingMethodOrderByIdDesc(ingredientId, method);
    }
}
