package com.example.foodcatalogservice.dao.repository;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.GiLevel;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface IngredientRepository extends JpaRepository<Ingredient, Long> {
    Optional<Ingredient> findByVfcCode(String vfcCode);

    String RECIPE_INGREDIENTS = """
        SELECT i FROM Ingredient i
        WHERE i.componentSource IS NULL
          AND i.totalCarbG IS NOT NULL AND i.fiberG IS NOT NULL
          AND i.saturatedFatG IS NOT NULL AND i.sodiumMg IS NOT NULL
          AND i.potassiumMg IS NOT NULL AND i.purineMg IS NOT NULL AND i.giValue IS NOT NULL
        """;

    @Query(RECIPE_INGREDIENTS + " AND i.id IN :ids")
    List<Ingredient> findRecipeIngredientsByIdIn(@Param("ids") Set<Long> ids);

    @Query(RECIPE_INGREDIENTS + """
          AND i.nameNormalized LIKE CONCAT('%', :keyword, '%')
        ORDER BY i.nameVi, i.id
    """)
    List<Ingredient> searchRecipeIngredients(@Param("keyword") String keyword, Pageable pageable);

    @Query("""
        SELECT i FROM Ingredient i
        WHERE (:group IS NULL OR i.ingredientGroup = :group)
          AND (:giLevel IS NULL OR i.giLevel = :giLevel)
          AND (:kw IS NULL OR :kw = '' OR i.nameNormalized LIKE CONCAT('%', :kw, '%') OR LOWER(i.vfcCode) LIKE CONCAT('%', :kw, '%'))
        ORDER BY i.nameVi ASC
    """)
    Page<Ingredient> searchIngredients(
            @Param("group") IngredientGroup group,
            @Param("giLevel") GiLevel giLevel,
            @Param("kw") String normalizedKeyword,
            Pageable pageable
    );
}
