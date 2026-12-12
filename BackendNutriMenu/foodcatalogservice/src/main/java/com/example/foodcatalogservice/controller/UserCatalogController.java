package com.example.foodcatalogservice.controller;

import com.example.foodcatalogservice.client.UserIdentityClient;
import com.example.foodcatalogservice.dto.request.*;
import com.example.foodcatalogservice.dto.response.*;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.service.FoodCatalogService;
import com.example.foodcatalogservice.service.PersonalRecipeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class UserCatalogController {

    private final FoodCatalogService catalogService;
    private final UserIdentityClient accounts;
    private final PersonalRecipeService recipes;

    // Anonymous access to the public catalog must never imply ownership of a recipe.
    private Long viewer(String token) {
        return token == null ? null : accounts.identity(token).serviceUserId();
    }

    @GetMapping("/dishes")
    public ResponseEntity<Page<DishDetailResponse>> searchDishes(
            @RequestHeader(value = "Authorization", required = false) String token,
            @RequestParam(required = false) DishRole role,
            @RequestParam(required = false) MealSlot slot,
            @RequestParam(required = false) GiLevel giLevel,
            @RequestParam(required = false, defaultValue = "") String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(catalogService.searchDishesForUser(viewer(token), role, slot, giLevel, keyword, page, size));
    }

    @GetMapping("/dishes/{id}")
    public ResponseEntity<DishDetailResponse> getDishDetail(
            @RequestHeader(value = "Authorization", required = false) String token, @PathVariable Long id) {
        return ResponseEntity.ok(catalogService.getVisibleDish(viewer(token), id));
    }

    @PostMapping("/users/me/dishes/{dishId}/favorite")
    public ResponseEntity<Void> markFavorite(
            @RequestHeader("Authorization") String token,
            @PathVariable Long dishId) {
        catalogService.setUserDishPreference(accounts.identity(token).serviceUserId(), dishId, PreferenceType.FAVORITE);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/users/me/dishes/{dishId}/dislike")
    public ResponseEntity<Void> markDislike(
            @RequestHeader("Authorization") String token,
            @PathVariable Long dishId) {
        catalogService.setUserDishPreference(accounts.identity(token).serviceUserId(), dishId, PreferenceType.DISLIKE);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/users/me/dishes/{dishId}/favorite")
    public ResponseEntity<Void> removeFavorite(@RequestHeader("Authorization") String token, @PathVariable Long dishId) {
        catalogService.removeFavorite(accounts.identity(token).serviceUserId(), dishId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users/me/food-preferences")
    public ResponseEntity<UserPreferenceResponse> getUserPreferences(
            @RequestHeader("Authorization") String token) {
        return ResponseEntity.ok(catalogService.getUserPreferences(accounts.identity(token).serviceUserId()));
    }

    @GetMapping("/dishes/{id}/calculate-serving")
    public ResponseEntity<DynamicServingResponse> calculateDynamicServing(
            @RequestHeader(value = "Authorization", required = false) String token,
            @PathVariable Long id,
            @RequestParam(defaultValue = "1.0") BigDecimal multiplier) {
        catalogService.getVisibleDish(viewer(token), id);
        return ResponseEntity.ok(catalogService.calculateDynamicServing(id, multiplier));
    }

    @PostMapping("/dishes/{id}/safety-check")
    public ResponseEntity<SafetyCheckResponse> checkPersonalizedSafety(
            @RequestHeader(value = "Authorization", required = false) String token,
            @PathVariable Long id,
            @RequestBody @Valid SafetyCheckRequest req) {
        catalogService.getVisibleDish(viewer(token), id);
        return ResponseEntity.ok(catalogService.checkPersonalizedSafety(id, req));
    }

    @GetMapping("/dishes/{id}/alternatives")
    public ResponseEntity<List<DishDetailResponse>> getAlternatives(
            @RequestHeader(value = "Authorization", required = false) String token,
            @PathVariable Long id,
            @RequestParam(required = false) MealSlot mealSlot) {
        catalogService.getVisibleDish(viewer(token), id);
        return ResponseEntity.ok(catalogService.findAlternatives(id, mealSlot));
    }

    @GetMapping("/dishes/compare")
    public ResponseEntity<DishComparisonResponse> compareDishes(
            @RequestHeader(value = "Authorization", required = false) String token,
            @RequestParam Long dish1,
            @RequestParam Long dish2) {
        Long userId = viewer(token);
        catalogService.getVisibleDish(userId, dish1);
        catalogService.getVisibleDish(userId, dish2);
        return ResponseEntity.ok(catalogService.compareTwoDishes(dish1, dish2));
    }

    @PostMapping("/users/me/custom-dishes")
    public ResponseEntity<DishDetailResponse> createCustomFamilyDish(
            @RequestHeader("Authorization") String token,
            @RequestBody @Valid PersonalRecipeRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(recipes.save(accounts.identity(token).serviceUserId(), null, req));
    }
}
