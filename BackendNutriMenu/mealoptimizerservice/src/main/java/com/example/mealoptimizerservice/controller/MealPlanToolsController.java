package com.example.mealoptimizerservice.controller;

import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.dto.response.*;
import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.service.MealOptimizerService;
import lombok.RequiredArgsConstructor;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/meal-plans/tools")
@RequiredArgsConstructor
public class MealPlanToolsController {
    private static final String PLANS = "/users/me/meal-plans";
    private final MealOptimizerService optimizer;
    private final MealAccountClient accounts;

    @GetMapping(PLANS + "/{id}")
    public MealPlanResponse detail(@RequestHeader("Authorization") String token, @PathVariable long id) {
        return optimizer.getMealPlanDetail(accounts.account(token).serviceUserId(), id);
    }

    @PatchMapping(PLANS + "/{id}/items/{item}/status")
    public MealPlanResponse status(@RequestHeader("Authorization") String token, @PathVariable long id,
            @PathVariable long item, @Valid @RequestBody UpdateMealItemStatusRequest input) {
        return optimizer.updateMealItemStatus(accounts.account(token).serviceUserId(), id, item, input.getStatus());
    }

    @PostMapping(PLANS + "/{id}/rate")
    public MealPlanResponse rate(@RequestHeader("Authorization") String token, @PathVariable long id, @Valid @RequestBody RateMealPlanRequest input) {
        return optimizer.rateMealPlan(accounts.account(token).serviceUserId(), id, input);
    }
}
