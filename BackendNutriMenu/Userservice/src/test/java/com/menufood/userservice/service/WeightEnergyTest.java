package com.menufood.userservice.service;

import com.menufood.userservice.dto.response.UserProfileResponseDTO;
import com.menufood.userservice.dto.response.WeightEnergy;
import com.menufood.userservice.entity.*;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;

class WeightEnergyTest {
    private UserProfileResponseDTO.UserProfileResponseDTOBuilder profile() {
        return UserProfileResponseDTO.builder().confirmed(true).stableType2Only(true).age(40).gender(Gender.MALE)
                .height(new BigDecimal("169")).weight(new BigDecimal("70")).targetWeight(new BigDecimal("62"))
                .unintentionalWeightLoss(false).energyFormula(EnergyFormula.PERCENT_V2)
                .activityLevel(ActivityLevel.LIGHT).goal(WeightGoal.LOSE_WEIGHT);
    }

    @Test void activityAppliesToUnroundedBmrForBothSexes() {
        var levels = new ActivityLevel[] {ActivityLevel.SEDENTARY, ActivityLevel.LIGHT, ActivityLevel.MODERATE,
                ActivityLevel.HIGH, ActivityLevel.VERY_HIGH};
        double[] factors = {1.2, 1.375, 1.55, 1.725, 1.9};
        for (int i = 0; i < levels.length; i++) {
            for (var sex : new Gender[] {Gender.MALE, Gender.FEMALE}) {
                var input = profile().gender(sex).activityLevel(levels[i]).goal(WeightGoal.MAINTAIN_WEIGHT).build();
                double bmr = sex == Gender.MALE ? 66.47 + 13.75*70 + 5.003*169 - 6.755*40
                        : 655.1 + 9.563*70 + 1.85*169 - 4.676*40;
                assertEquals(Math.round(bmr*factors[i]), WeightEnergy.estimate(input).targetKcal());
            }
        }
    }

    @Test void estimatesUsingActualWeightAndAppliesOneAdjustment() {
        for (WeightPace pace : WeightPace.values()) {
            var input = profile().weightPace(pace);
            assertEquals(new WeightEnergy(1604, 2206, 2206 - Math.round(2206 * pace.lossPercent / 100.0)), WeightEnergy.estimate(input.build()));
            assertEquals(2206 + Math.round(2206 * pace.gainPercent / 100.0), WeightEnergy.estimate(input.goal(WeightGoal.GAIN_WEIGHT)
                    .targetWeight(new BigDecimal("75")).build()).targetKcal());
        }
        assertEquals(new WeightEnergy(1588, 2183, 1856),
                WeightEnergy.estimate(profile().weight(new BigDecimal("68.8")).build()));
        assertEquals(2206, WeightEnergy.estimate(profile().goal(WeightGoal.MAINTAIN_WEIGHT).build()).targetKcal());
        assertEquals(2206, WeightEnergy.estimate(profile().targetWeight(new BigDecimal("70")).build()).targetKcal());
        assertEquals(1994, WeightEnergy.estimate(profile().gender(Gender.FEMALE).build()).maintenanceKcal());
    }

    @Test void limitsAdjustmentAndRejectsOutOfRangeAndUnreviewedGain() {
        var large = profile().weight(BigDecimal.valueOf(100)).activityLevel(ActivityLevel.HIGH)
                .weightPace(WeightPace.STRONG);
        var calc = WeightEnergy.calculate(large.build());
        assertEquals(2979, calc.energy().targetKcal());
        assertTrue(calc.capped());
        assertEquals(-500, calc.adjustmentKcal());
        assertNull(WeightEnergy.estimate(large.goal(WeightGoal.GAIN_WEIGHT).targetWeight(BigDecimal.valueOf(105)).build()));
        var gain = profile().goal(WeightGoal.GAIN_WEIGHT).targetWeight(BigDecimal.valueOf(75)).unintentionalWeightLoss(null);
        assertNull(WeightEnergy.estimate(gain.build()));
        assertNull(WeightEnergy.estimate(gain.unintentionalWeightLoss(true).build()));
        assertEquals(2427, WeightEnergy.estimate(gain.gainReviewConfirmed(true).build()).targetKcal());
        gain.weight(BigDecimal.valueOf(50)).unintentionalWeightLoss(false).gainReviewConfirmed(false);
        assertNull(WeightEnergy.estimate(gain.build()));
        assertNotNull(WeightEnergy.estimate(gain.gainReviewConfirmed(true).build()));
        assertNull(WeightEnergy.estimate(gain.weight(BigDecimal.valueOf(45)).build()));
        assertNull(WeightEnergy.estimate(profile().weight(BigDecimal.valueOf(55)).age(80)
                .targetWeight(BigDecimal.valueOf(53)).activityLevel(ActivityLevel.SEDENTARY).build()));
    }

    @Test void acceptsOnlyTargetsFrom1200AndAtMost3500AndRoundsHalfUp() {
        var low = profile().goal(WeightGoal.MAINTAIN_WEIGHT).height(BigDecimal.valueOf(145)).age(80)
                .activityLevel(ActivityLevel.SEDENTARY);
        assertNull(WeightEnergy.estimate(low.weight(BigDecimal.valueOf(54.34)).build()));
        assertEquals(1200, WeightEnergy.estimate(low.weight(BigDecimal.valueOf(54.44)).build()).targetKcal());
        assertEquals(1201, WeightEnergy.estimate(low.weight(BigDecimal.valueOf(54.5)).build()).targetKcal());
        var high = profile().goal(WeightGoal.MAINTAIN_WEIGHT).activityLevel(ActivityLevel.HIGH);
        assertEquals(3500, WeightEnergy.estimate(high.weight(BigDecimal.valueOf(100.89)).build()).targetKcal());
        assertNull(WeightEnergy.estimate(high.weight(BigDecimal.valueOf(100.93)).build()));
        var half = profile().weight(BigDecimal.valueOf(70.21)).build();
        assertEquals(new WeightEnergy(1607, 2210, 1878), WeightEnergy.estimate(half));
    }

    @Test void onlyExplicitOptInUpgradesOldPaceAndRestartsReview() {
        var mapper = new com.menufood.userservice.mapper.UserProfileMapper();
        var entity = new UserProfile();
        entity.setEnergyFormula(EnergyFormula.FIXED_V1);
        var request = new com.menufood.userservice.dto.request.UserProfileRequestDTO();
        request.setGoal(WeightGoal.LOSE_WEIGHT);
        request.setDateOfBirth(java.time.LocalDate.now().minusYears(40));
        request.setWeight(BigDecimal.valueOf(70));
        request.setHeight(BigDecimal.valueOf(169));
        request.setGender(Gender.MALE);
        request.setTargetWeight(BigDecimal.valueOf(62));
        request.setActivityLevel(ActivityLevel.LIGHT);
        request.setConfirmed(true);
        request.setStableType2Only(true);
        mapper.update(entity, request);
        assertEquals(1806, WeightEnergy.estimate(mapper.toResponse(entity)).targetKcal());
        assertNull(entity.getEnergyReviewStartedOn());
        request.setAcceptPercentageFormula(true);
        mapper.update(entity, request);
        assertEquals(1875, WeightEnergy.estimate(mapper.toResponse(entity)).targetKcal());
        assertNotNull(entity.getEnergyReviewStartedOn());
        var earlier = java.time.LocalDate.of(2025, 1, 1);
        entity.setEnergyReviewStartedOn(earlier);
        request.setAcceptPercentageFormula(false);
        request.setWeight(new BigDecimal("70.00"));
        request.setPreferences(java.util.Set.of("fruit"));
        mapper.update(entity, request);
        assertEquals(earlier, entity.getEnergyReviewStartedOn());
        assertEquals(EnergyFormula.PERCENT_V2, entity.getEnergyFormula());
        request.setWeightPace(WeightPace.STRONG);
        mapper.update(entity, request);
        assertTrue(entity.getEnergyReviewStartedOn().isAfter(earlier));
        entity.setEnergyReviewStartedOn(earlier);
        request.setRestartEnergyReview(true);
        mapper.update(entity, request);
        assertTrue(entity.getEnergyReviewStartedOn().isAfter(earlier));
    }

    @Test void existingAccountsMustOptInAndCanWithdrawConfirmation() {
        var mapper = new com.menufood.userservice.mapper.NutritionProfileMapper();
        var request = new com.menufood.userservice.dto.request.NutritionProfileRequestDTO();
        request.setDateOfBirth(java.time.LocalDate.now().minusYears(40));
        request.setGender("male");
        request.setHeight(BigDecimal.valueOf(169));
        request.setWeight(BigDecimal.valueOf(70));
        request.setTargetWeight(BigDecimal.valueOf(62));
        request.setActivityLevel("light");
        request.setGoal("lose");
        request.setConfirmed(true);
        var entity = new UserProfile();
        var profiles = new com.menufood.userservice.mapper.UserProfileMapper();
        assertFalse(request.isStableType2Only());
        assertFalse(mapper.toResponse("A", null).stableType2Only());
        for (boolean consent : new boolean[]{false, true, false}) {
            request.setStableType2Only(consent);
            profiles.update(entity, mapper.toUserProfile(request));
            entity.setVersion(1L);
            var reply = mapper.toResponse("A", profiles.toResponse(entity));
            assertEquals(consent, reply.stableType2Only());
            assertEquals(consent ? new WeightEnergy(1604, 2206, 1875) : null, reply.weightEnergy());
        }
    }

    @Test void omitsUnsupportedEstimatesWithoutInvalidatingTheProfile() {
        assertNull(WeightEnergy.estimate(profile().confirmed(false).build()));
        assertNull(WeightEnergy.estimate(profile().stableType2Only(false).build()));
        assertNull(WeightEnergy.estimate(profile().specialDiet(true).build()));
        assertNull(WeightEnergy.estimate(profile().targetWeight(null).build()));
        assertNull(WeightEnergy.estimate(profile().gender(Gender.OTHER).build()));
        assertNull(WeightEnergy.estimate(profile().age(17).build()));
        assertNull(WeightEnergy.estimate(profile().pregnant(true).build()));
        assertNull(WeightEnergy.estimate(profile().targetWeight(new BigDecimal("45")).build()));
    }
}
