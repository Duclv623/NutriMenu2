package com.menufood.userservice.service;

import com.menufood.userservice.dto.request.NutritionProfileRequestDTO;
import com.menufood.userservice.mapper.NutritionProfileMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class WeightPreviewServiceTest {
    private final WeightPreviewService previews = new WeightPreviewService(new NutritionProfileMapper());

    @Test void maintenanceUsesTheCurrentWeightEvenWhenTheDraftContainsAnOldTarget() {
        var input = new NutritionProfileRequestDTO();
        input.setGoal("maintain");
        input.setHeight(BigDecimal.valueOf(169));
        input.setWeight(BigDecimal.valueOf(70));
        input.setTargetWeight(BigDecimal.valueOf(62));
        input.setActivityLevel("light");
        input.setGender("male");
        input.setDateOfBirth(LocalDate.now().minusYears(40));
        var mapper = new NutritionProfileMapper();
        assertEquals(input.getWeight(), mapper.toUserProfile(input).getTargetWeight());
        assertFalse(mapper.toResponse("Minh", null).getMealProfileIssue().isBlank());
        for (var option : previews.preview(input).options()) {
            assertEquals(2206L, option.energy().targetKcal());
            assertNull(option.days());
        }
    }

    @Test void calculatesPacesBeforeConfirmationWithoutSavingOrChangingTheDraft() {
        var input = new NutritionProfileRequestDTO();
        input.setDateOfBirth(LocalDate.now().minusYears(40));
        input.setGender("male");
        input.setActivityLevel("light");
        input.setHeight(BigDecimal.valueOf(169));
        input.setWeight(BigDecimal.valueOf(70));
        input.setTargetWeight(BigDecimal.valueOf(62));
        input.setGoal("lose");
        var result = previews.preview(input);
        assertEquals(List.of(1985L, 1875L, 1765L), result.options().stream().map(o -> o.energy().targetKcal()).toList());
        assertEquals(61600.0 / 331, result.options().get(1).days());
        assertEquals(-331, result.options().get(1).adjustmentKcal());
        assertEquals(400, result.options().get(1).limitKcal());
        assertEquals(15, result.options().get(1).nominalPercent());
        assertFalse(result.options().get(1).capped());
        assertTrue(result.legacyOptions().isEmpty());
        input.setCompareLegacy(true);
        assertEquals(1806, previews.preview(input).legacyOptions().get(1).energy().targetKcal());
        assertEquals(1875, previews.preview(input).options().get(1).energy().targetKcal());
        input.setGoal("gain");
        input.setTargetWeight(BigDecimal.valueOf(75));
        assertNotNull(previews.preview(input).options().getFirst().unavailableReason());
        input.setUnintentionalWeightLoss(false);
        assertEquals(List.of(2316L, 2427L, 2537L), previews.preview(input).options().stream().map(o -> o.energy().targetKcal()).toList());
        assertEquals(24.51, result.bmi(), 0.01);
        assertFalse(input.isConfirmed());
        input.setSpecialDiet(true);
        assertTrue(previews.preview(input).options().stream().allMatch(o -> o.energy() == null && o.days() == null));
    }
}
