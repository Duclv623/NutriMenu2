package com.example.mealoptimizerservice.controller;

import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.dao.repository.MealSlotTemplateRepository;
import com.example.mealoptimizerservice.dao.repository.SolverWeightProfileRepository;
import com.example.mealoptimizerservice.entity.SolverWeightProfile;
import com.example.mealoptimizerservice.entity.MealSlotTemplate;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.exception.GlobalExceptionHandler;
import com.example.mealoptimizerservice.service.MealOptimizerService;
import com.example.mealoptimizerservice.service.SolverConfigurationService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class OptimizerConnectionsTest {
    private final MealSlotTemplateRepository templates = mock(MealSlotTemplateRepository.class);
    private final SolverWeightProfileRepository profiles = mock(SolverWeightProfileRepository.class);
    private final MealPlanRepository plans = mock(MealPlanRepository.class);
    private final MealAccountClient accounts = mock(MealAccountClient.class);
    private final MealOptimizerService optimizer = new MealOptimizerService(null, null, plans, null, null, null, null, null);
    private final MockMvc api = MockMvcBuilders.standaloneSetup(
            new MealPlanController(null, accounts, optimizer),
            new AdminOptimizerController(optimizer, new SolverConfigurationService(profiles, templates)))
            .setControllerAdvice(new GlobalExceptionHandler()).build();
    private static final String TEMPLATE = "/api/v1/admin/optimizer/meal-templates/42";

    @Test void newWeightProfileIsInactiveUntilExplicitlyActivated() throws Exception {
        when(profiles.save(any(SolverWeightProfile.class))).thenAnswer(call -> call.getArgument(0));
        for (String extra : new String[]{"", ",\"isDefault\":true"}) {
            api.perform(post("/api/v1/admin/optimizer/profiles").contentType(MediaType.APPLICATION_JSON).content("""
                    {"code":"QA","nameVi":"Kiểm thử","weightCarbDeviation":180,"weightGlycemicLoad":35,
                    "weightCalorieDeviation":30,"weightProteinFatDeviation":45,"weightFiberBonus":30,
                    "weightPreferenceBonus":50,"maxTimeSeconds":1.5,"numSearchWorkers":2%s}
                    """.formatted(extra)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.isDefault").value(false));
        }
    }

    @Test void savesAllFieldsIncludingFalseAndZeroAndKeepsTheSlotIdentity() throws Exception {
        var slot = MealSlotTemplate.builder().id(42L).templateCode("STANDARD_4_MEALS")
                .mealSlot(MealSlot.LUNCH).allowCompositeDish(true).reqSoup(1).build();
        when(templates.findById(42L)).thenReturn(Optional.of(slot));
        when(templates.save(slot)).thenReturn(slot);
        api.perform(put(TEMPLATE).contentType(MediaType.APPLICATION_JSON).content("""
                {"calorieRatioPct":30.25,"minNetCarbG":20,"maxNetCarbG":55,"maxGl":17,
                 "allowCompositeDish":false,"reqMainStarch":1,"reqProteinDish":2,
                 "reqVeggieDish":3,"reqSoup":0,"reqSnack":1}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.mealSlot").value("LUNCH"))
                .andExpect(jsonPath("$.templateCode").value("STANDARD_4_MEALS"))
                .andExpect(jsonPath("$.calorieRatioPct").value(30.25))
                .andExpect(jsonPath("$.minNetCarbG").value(20))
                .andExpect(jsonPath("$.maxNetCarbG").value(55))
                .andExpect(jsonPath("$.maxGl").value(17))
                .andExpect(jsonPath("$.allowCompositeDish").value(false))
                .andExpect(jsonPath("$.reqMainStarch").value(1))
                .andExpect(jsonPath("$.reqProteinDish").value(2))
                .andExpect(jsonPath("$.reqVeggieDish").value(3))
                .andExpect(jsonPath("$.reqSoup").value(0))
                .andExpect(jsonPath("$.reqSnack").value(1));
        verify(templates).save(slot);
    }

    @Test void nutritionOnlyUpdatePreservesPreviouslySavedStructure() throws Exception {
        var slot = MealSlotTemplate.builder().id(42L).allowCompositeDish(true).reqSnack(1).build();
        when(templates.findById(42L)).thenReturn(Optional.of(slot));
        when(templates.save(slot)).thenReturn(slot);
        api.perform(put(TEMPLATE).contentType(MediaType.APPLICATION_JSON).content("""
                {"calorieRatioPct":10,"minNetCarbG":8,"maxNetCarbG":25,"maxGl":8}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allowCompositeDish").value(true))
                .andExpect(jsonPath("$.reqSnack").value(1));
    }

    @Test void rejectsInvalidStructureBeforeSaving() throws Exception {
        for (String fields : new String[] {
                "\"minNetCarbG\":25,\"maxNetCarbG\":8",
                "\"minNetCarbG\":8,\"maxNetCarbG\":25,\"reqSnack\":-1",
                "\"maxNetCarbG\":25"
        }) {
            api.perform(put(TEMPLATE).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"calorieRatioPct\":10,\"maxGl\":8," + fields + "}"))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(templates);
    }

    @Test void historyUsesExactlyTheRequestedDaysIncludingTodayForTheSignedInUser() throws Exception {
        when(accounts.account("Bearer sample")).thenReturn(new MealAccountClient.MealAccount(19L, null, Map.of()));
        var today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        for (int days : new int[]{1, 7, 90}) {
            for (String path : new String[]{"recent-dishes", "analytics"}) {
                api.perform(get("/api/meal-plans/" + path).header("Authorization", "Bearer sample")
                        .param("days", String.valueOf(days))).andExpect(status().isOk());
            }
            var start = today.minusDays(days - 1);
            verify(plans).findRecentDishIdsByUserId(19L, start, today.plusDays(1));
            verify(plans).findByUserIdAndPlanDateBetweenOrderByPlanDateAsc(19L, start, today);
        }
    }

    @Test void rejectsOutOfRangeHistoryQueries() throws Exception {
        for (String path : new String[]{"recent-dishes", "analytics"}) {
            for (String days : new String[]{"0", "91", "365"}) {
                api.perform(get("/api/meal-plans/" + path).header("Authorization", "Bearer sample")
                        .param("days", days)).andExpect(status().isBadRequest());
            }
        }
        verifyNoInteractions(accounts, plans);
    }
}
