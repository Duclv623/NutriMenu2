package com.example.mealoptimizerservice.client;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class AllergyCandidateTest {
    @Test
    void allergiesRestrictSelectionToScreenedTeamRecipesAndKeepExclusions() {
        var allergies = Set.of(MedicalTag.ALLERGEN_EGG, MedicalTag.ALLERGEN_SEAFOOD);
        var calls = new ArrayList<Boolean>();
        var client = new FoodCatalogIntegrationClient("http://localhost") {
            @Override public List<DishSolverDto> fetchCandidatesForSolver(Long user, BigDecimal gi,
                    Set<MedicalTag> tags, Set<Long> excluded, Set<MealSlot> slots,
                    boolean general, boolean type2, boolean team) {
                assertEquals(allergies, tags);
                assertTrue(general && type2);
                assertEquals(Set.of(99L), excluded);
                calls.add(team);
                return List.of(DishSolverDto.builder().dishId(team ? 10L : 11L).sourceGlucidX100(400L).build());
            }
        };
        var missing = assertThrows(OptimizerBusinessException.class, () -> client.combinedType2Candidates(
                1L, BigDecimal.valueOf(50), allergies, Set.of(99L), Set.of(MealSlot.LUNCH), false));
        assertEquals(List.of(true), calls);
        assertTrue(missing.getMessage().contains("Thiếu món"));
        assertThrows(OptimizerBusinessException.class, () -> client.combinedType2Candidates(1L, null,
                allergies, Set.of(99L), Set.of(MealSlot.LUNCH), false));
        assertThrows(OptimizerBusinessException.class, () -> client.combinedType2Candidates(1L, BigDecimal.TEN,
                Set.of(MedicalTag.HIGH_SODIUM), Set.of(), Set.of(MealSlot.LUNCH), false));
    }
}
