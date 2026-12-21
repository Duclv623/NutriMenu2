package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.client.MealAccountClient.*;
import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.dto.response.MealPlanItemResponse;
import com.example.mealoptimizerservice.dto.response.MealPlanResponse;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.mapper.MealPlanMapper;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.http.HttpStatus.*;

class ProfileEnergyRoutingTest {
    private final MealAccountClient accounts = mock(MealAccountClient.class);
    private final MealOptimizerService optimizer = mock(MealOptimizerService.class);
    private final MealPlanRepository plans = mock(MealPlanRepository.class);
    private final LocalDate date = LocalDate.of(2026, 12, 12);
    private final PersonalMealPlanService service = new PersonalMealPlanService(
            accounts, null, optimizer, null, plans, mock(MealPlanMapper.class), mock(JdbcTemplate.class),
            Validation.buildDefaultValidatorFactory().getValidator());

    private MealAccount account(WeightEnergy energy, long version) {
        var profile = new Profile(40, "male", new BigDecimal("169"), new BigDecimal("70"), "light", "lose",
                Set.of("Cá"), Set.of(), true, false, false, true, version, energy);
        return new MealAccount(7L, profile, Map.of());
    }

    @Test void requiresExplicitStableType2ConfirmationForEveryEdit() {
        for (int i=0; i<5; i++) {
            var profile = new Profile(i==0 ? 17 : 40, "male", BigDecimal.valueOf(169), BigDecimal.valueOf(70),
                    "light", "maintain", Set.of(), Set.of(), i!=1, i==2, i==3, i!=4, 1L, new WeightEnergy(1800));
            var error = assertThrows(OptimizerBusinessException.class, () -> service.eligible(profile, 1L));
            assertEquals(UNPROCESSABLE_CONTENT, error.getStatus());
        }
        verifyNoInteractions(optimizer);
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {1199, 3501})
    void rejectsTargetsOutsideSupportedEnergyBands(int target) {
        var error = assertThrows(OptimizerBusinessException.class,
                () -> service.eligible(account(new WeightEnergy(target), 3).profile(), 3));
        assertEquals(UNPROCESSABLE_CONTENT, error.getStatus());
        verifyNoInteractions(optimizer);
    }

    @ParameterizedTest
    @CsvSource({"1200,165.0,52.5,36.7",
            "1800,247.5,78.8,55.0",
            "1801,202.6,101.3,65.0",
            "1806,203.2,101.6,65.2",
            "1875,210.9,105.5,67.7",
            "2427,273.0,136.5,87.6",
            "2500,281.3,140.6,90.3",
            "2501,218.8,140.7,118.1",
            "3500,306.3,196.9,165.3"})
    void dailyAndWeeklyUseTheSameSavedTargetAndType2Filters(int target, BigDecimal carbs, BigDecimal protein, BigDecimal fat) {
        when(accounts.account("token")).thenReturn(account(new WeightEnergy(target), 3));
        var result = new MealPlanResponse();
        when(optimizer.generateOptimalDailyMealPlan(eq(7L), any(), any(MealRepetitionPolicy.class))).thenReturn(result);
        when(optimizer.generateWeeklyMealPlans(eq(7L), any(), any(MealRepetitionPolicy.class))).thenReturn(Collections.nCopies(7, result));
        assertEquals(1, service.generate("token", new GenerateMealPlanRequestDTO(date, null, 3L, 42L)).size());
        assertEquals(7, service.generate("token", new GenerateMealPlanRequestDTO(date, 7, 3L, null)).size());
        var inputs = ArgumentCaptor.forClass(GenerateDailyMealRequest.class);
        verify(optimizer).generateOptimalDailyMealPlan(eq(7L), inputs.capture(), any(MealRepetitionPolicy.class));
        verify(optimizer).generateWeeklyMealPlans(eq(7L), inputs.capture(), any(MealRepetitionPolicy.class));
        assertEquals(42L, inputs.getAllValues().getFirst().getIncludeDishId());
        for (var input : inputs.getAllValues()) {
            assertEquals(date, input.getPlanDate());
            assertEquals(3L, input.getSourceProfileVersion());
            assertTrue(input.isGeneralReference() && input.isCombinedType2());
            assertEquals(target, input.getTargetCaloriesKcal().intValueExact());
            assertEquals("STANDARD_" + (target <= 1800 ? 4 : target <= 2500 ? 5 : 6) + "_MEALS", input.getTemplateCode());
            assertEquals(carbs, input.getTargetNetCarbG());
            assertEquals(protein, input.getTargetProteinG());
            assertEquals(fat, input.getTargetFatG());
            assertEquals(Set.of(MedicalTag.ALLERGEN_FISH, MedicalTag.HIGH_GI, MedicalTag.HIGH_GL),
                    input.getPatientContraindications());
        }
        verify(accounts, times(4)).account("token");
    }

    @Test void rejectsStaleProfilesAndMissingEstimatesBeforeSolving() {
        var week = new GenerateMealPlanRequestDTO(date, 7, 3L, null);
        when(accounts.account("token")).thenReturn(account(null, 3), account(new WeightEnergy(1806), 4),
                account(new WeightEnergy(1806), 3));
        when(plans.findScheduleWithItems(7L, date.minusDays(2), date.plusDays(8)))
                .thenReturn(List.of(com.example.mealoptimizerservice.entity.MealPlan.builder()
                        .planDate(date.plusDays(6)).items(List.of()).build()));
        for (var status : List.of(UNPROCESSABLE_CONTENT, CONFLICT, CONFLICT)) {
            var error = assertThrows(OptimizerBusinessException.class, () -> service.generate("token", week));
            assertEquals(status, error.getStatus());
        }
        verifyNoInteractions(optimizer);
    }

    @Test void rejectsProfileChangeDuringGeneration() {
        when(accounts.account("token")).thenReturn(account(new WeightEnergy(1806), 3), account(new WeightEnergy(2206), 4));
        when(optimizer.generateOptimalDailyMealPlan(eq(7L), any(), any(MealRepetitionPolicy.class))).thenReturn(new MealPlanResponse());
        var error = assertThrows(OptimizerBusinessException.class,
                () -> service.generate("token", new GenerateMealPlanRequestDTO(date, 1, 3L, null)));
        assertEquals(CONFLICT, error.getStatus());
    }

    @Test void oldPlansRemainReadableWithoutEligibilityOrNewProfileFields() {
        var legacy = com.example.mealoptimizerservice.entity.MealPlan.builder()
                .id(19L).version(0L).userId(7L).planDate(date)
                .solverStatus(com.example.mealoptimizerservice.entity.enums.SolverRunStatus.FEASIBLE)
                .targetCaloriesKcal(BigDecimal.valueOf(1650)).generalReference(true).build();
        when(accounts.account("token")).thenReturn(new MealAccount(7L, account(null, 3).profile(),
                Map.of("19", new PlanMetadata(2L, "2026-12-01T05:00:00Z"))));
        when(plans.findByUserIdOrderByPlanDateDesc(eq(7L), any()))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(legacy)));
        var history = new PersonalMealPlanService(accounts, null, optimizer, null, plans,
                new MealPlanMapper(JsonMapper.builder().build()), null, null).list("token");
        var result = history.getFirst();
        assertEquals("19", result.id());
        assertEquals("GENERAL_REFERENCE", result.planningMode());
        assertEquals(2, result.profileVersion());
        assertEquals(1650, result.target().intValueExact());
        verifyNoInteractions(optimizer);
    }

    @Test void swapPreviewExposesOptimizerTotalsAndPreservesUnknownCholesterol() {
        var json = JsonMapper.builder().build();
        var mapper = new MealPlanMapper(json);
        var portion = MealPlanItemResponse.builder().itemId(1L).dishId(42L)
                .servingMultiplier(new BigDecimal("0.5"))
                .cholesterolMg(new BigDecimal("39.5")).glycemicLoad(new BigDecimal("6.2")).build();
        var preview = MealPlanResponse.builder()
                .planId(19L).version(0L).userId(7L).planDate(date).combinedType2(true)
                .solverStatus(com.example.mealoptimizerservice.entity.enums.SolverRunStatus.FEASIBLE)
                .medicalWarnings(List.of()).mealsBySlot(Map.of(MealSlot.LUNCH, List.of(portion))).validationPassed(true)
                .actualCholesterolMg(new BigDecimal("142.5")).actualTotalGl(new BigDecimal("68.4")).build();
        var result = json.valueToTree(mapper.toResponse(account(null, 3), preview));
        assertEquals(142.5, result.path("actualCholesterolMg").asDouble());
        assertEquals(68.4, result.path("actualTotalGl").asDouble());
        assertEquals(39.5, result.at("/items/0/cholesterolMg").asDouble());
        assertEquals(6.2, result.at("/items/0/glycemicLoad").asDouble());

        preview.setActualCholesterolMg(null);
        preview.setActualTotalGl(BigDecimal.ZERO);
        var partial = mapper.toResponse(account(null, 3), preview);
        assertNull(partial.actualCholesterolMg());
        assertEquals(BigDecimal.ZERO, partial.actualTotalGl());
    }

    @Test void historicalLimitsUseCarbsInPlanResponses() {
        var legacy = com.example.mealoptimizerservice.entity.MealPlan.builder()
                .id(19L).version(0L).userId(7L).planDate(date)
                .solverStatus(com.example.mealoptimizerservice.entity.enums.SolverRunStatus.FEASIBLE)
                .mainMealCarbsLimitG(60).snackCarbsLimitG(15).build();
        var json = JsonMapper.builder().build();
        var response = new MealPlanMapper(json).toResponse(account(null, 3),
                MealPlanResponse.fromEntity(legacy, null, List.of()));
        var result = json.valueToTree(response);
        assertEquals("TYPE2_REFERENCE", response.planningMode());
        assertEquals(60, result.path("mainMealCarbsLimitG").asInt());
        assertEquals(15, result.path("snackCarbsLimitG").asInt());
        assertTrue(response.notes().getFirst().contains("giới hạn Carbs"));
    }

    @Test void onlyOneOrSevenDaysAndNoManualTargets() {
        var mapper = JsonMapper.builder().build();
        String json = "{\"date\":\"2026-12-12\",\"profileVersion\":3";
        assertEquals(1, mapper.readValue(json + "}", GenerateMealPlanRequestDTO.class).days());
        for (var field : List.of("target", "targetCaloriesKcal", "targetFatG", "planningMode")) {
            assertThrows(JacksonException.class, () -> mapper.readValue(json + ",\"" + field + "\":1500}",
                    GenerateMealPlanRequestDTO.class));
        }
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            for (int days : List.of(-1, 0, 1, 2, 6, 7, 8)) {
                var input = new GenerateMealPlanRequestDTO(date, days, 3L, null);
                assertEquals(days == 1 || days == 7, validator.validate(input).isEmpty());
            }
            assertFalse(validator.validate(new GenerateMealPlanRequestDTO(date, 1, null, null)).isEmpty());
        }
    }
}
