package com.example.mealoptimizerservice.controller;

import com.example.mealoptimizerservice.dto.request.GenerateMealPlanRequestDTO;
import com.example.mealoptimizerservice.exception.GlobalExceptionHandler;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.service.MealOptimizerService;
import com.example.mealoptimizerservice.service.PersonalMealPlanService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MealPlanApiTest {
    private final PersonalMealPlanService personal = mock(PersonalMealPlanService.class);
    private final MealOptimizerService optimizer = mock(MealOptimizerService.class);
    private final MockMvc api = MockMvcBuilders.standaloneSetup(
            new MealPlanController(personal, null, optimizer),
            new MealPlanToolsController(optimizer, null),
            new AdminOptimizerController(optimizer, null))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @Test void defaultsToOneDayRejectsOverridesAndPropagatesMissingGroups() throws Exception {
        String valid = """
                {"date":"2030-01-01","profileVersion":2}
                """.trim();
        var request = new GenerateMealPlanRequestDTO(LocalDate.of(2030,1,1), 1, 2L, null);
        String reason = "Thiếu món đạm và món rau";
        when(personal.generate("Bearer sample", request))
                .thenThrow(new OptimizerBusinessException(HttpStatus.UNPROCESSABLE_CONTENT, reason));
        api.perform(post("/api/meal-plans/generate").header("Authorization", "Bearer sample")
                .contentType(MediaType.APPLICATION_JSON).content(valid))
                .andExpect(status().is(422)).andExpect(jsonPath("$.message").value(reason));
        for (String extra : List.of("target", "targetCaloriesKcal", "planningMode", "days", "targetProteinG")) {
            String invalid = valid.replace("}", ",\"" + extra + "\":1500}");
            api.perform(post("/api/meal-plans/generate").header("Authorization", "Bearer sample")
                    .contentType(MediaType.APPLICATION_JSON).content(invalid)).andExpect(status().isBadRequest());
        }
        verify(personal).generate("Bearer sample", request);
        verifyNoMoreInteractions(personal);
    }

    @Test void optionalGenerationDatePreservesListAndOffersConflictDetails() throws Exception {
        var date = LocalDate.of(2030, 1, 1);
        when(personal.generationOptions("Bearer token", 3, null)).thenReturn(
                new PersonalMealPlanService.GenerationOptions(List.of("5", "8"), java.util.Map.of(), java.util.Map.of()));
        when(personal.generationOptions("Bearer token", 3, date)).thenReturn(
                new PersonalMealPlanService.GenerationOptions(List.of("5"), java.util.Map.of("8", date.plusDays(2)), java.util.Map.of()));
        String url = "/api/meal-plans/generation-options?profileVersion=3";
        api.perform(get(url).header("Authorization", "Bearer token"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[1]").value("8"));
        api.perform(get(url + "&date=" + date).header("Authorization", "Bearer token"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0]").value("5"));
        api.perform(get(url + "&date=" + date + "&details=true").header("Authorization", "Bearer token"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ids[0]").value("5"))
                .andExpect(jsonPath("$.conflicts['8']").value("2030-01-03"));
    }

    @Test void removedControllersAndGenerationRoutesStayRemoved() throws Exception {
        for (String name : List.of("UserMealPlanController", "CheckedMealChangeController"))
            assertThrows(ClassNotFoundException.class, () -> Class.forName(getClass().getPackageName() + "." + name));
        for (String prefix : List.of("/api/v1/users/me/meal-plans/", "/api/meal-plans/tools/users/me/meal-plans/"))
            for (String action : List.of("generate-weekly", "generate-daily", "generate-from-profile", "1/swap-dish"))
                api.perform(post(prefix + action)).andExpect(status().is4xxClientError());
        verifyNoInteractions(personal, optimizer);
    }

    @Test void adminSimulationStillAcceptsCustomTargetsWithoutCreatingPersonalPlans() throws Exception {
        api.perform(post("/api/v1/admin/optimizer/dry-run").contentType(MediaType.APPLICATION_JSON).content("""
                {"planDate":"2030-01-01","targetCaloriesKcal":1800,"targetProteinG":80}
                """)).andExpect(status().isOk());
        verify(optimizer).executeDryRunSandbox(argThat(input -> input.getTargetCaloriesKcal().intValue() == 1800
                && input.getTargetProteinG().intValue() == 80 && !input.isCombinedType2()));
        verifyNoInteractions(personal);
    }
}
