package com.example.mealoptimizerservice.controller;

import com.example.mealoptimizerservice.service.MealOptimizerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.Set;

// --- FILE: InternalOptimizerController.java ---
@RestController
@RequestMapping("/api/v1/internal/optimizer")
@RequiredArgsConstructor
public class InternalOptimizerController {

    private final MealOptimizerService optimizerService;

    @GetMapping("/capabilities")
    public Map<String, Object> capabilities() {
        return Map.of("excludedDishIds", true, "contractVersion", 2, "validatedSwap", true, "planVersions", true);
    }

    @GetMapping("/users/{userId}/recent-dishes")
    public ResponseEntity<Set<Long>> getRecentDishes(
            @PathVariable Long userId,
            @RequestParam(defaultValue = "3") int days) {
        return ResponseEntity.ok(optimizerService.getRecentEatenDishIds(userId, days));
    }
}
