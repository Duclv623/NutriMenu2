package com.example.mealoptimizerservice.controller;

import com.example.mealoptimizerservice.service.ShoppingListService;
import com.example.mealoptimizerservice.service.NutritionTrendService;
import com.example.mealoptimizerservice.service.ReplacementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/meal-plans")
public class MealInsightsController {
    private final ShoppingListService shopping;

    private final NutritionTrendService trends;

    private final ReplacementService replacements;

    @PostMapping("/{id}/replacement-options")
    public java.util.List<ReplacementService.Option> replacements(@RequestHeader("Authorization") String token,
            @PathVariable long id, @Valid @RequestBody ReplacementService.Request request) {
        return replacements.options(token, id, request);
    }

    @GetMapping("/trends")
    public NutritionTrendService.Trends trends(@RequestHeader("Authorization") String token,
            @RequestParam LocalDate toDate, @RequestParam int days) {
        return trends.trends(token, toDate, days);
    }

    @GetMapping(value = "/shopping-list", params = "includeCompleted")
    public ShoppingListService.Summary shopping(@RequestHeader("Authorization") String token,
            @RequestParam LocalDate fromDate, @RequestParam LocalDate toDate,
            @RequestParam(required = false) Long planId, @RequestParam boolean includeCompleted) {
        return shopping.shopping(token, fromDate, toDate, planId, includeCompleted);
    }
}
