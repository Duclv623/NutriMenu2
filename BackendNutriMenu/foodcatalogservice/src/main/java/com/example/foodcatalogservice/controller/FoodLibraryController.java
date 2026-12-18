package com.example.foodcatalogservice.controller;

import com.example.foodcatalogservice.client.UserIdentityClient;
import com.example.foodcatalogservice.entity.enums.PreferenceType;
import com.example.foodcatalogservice.service.FoodCatalogService;
import com.example.foodcatalogservice.service.CatalogSearch;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;
import java.math.BigDecimal;
import com.example.foodcatalogservice.dto.request.*;
import com.example.foodcatalogservice.dto.response.*;
import com.example.foodcatalogservice.service.IngredientService;
import com.example.foodcatalogservice.service.PersonalRecipeService;
import jakarta.validation.Valid;
import static org.springframework.http.HttpStatus.NO_CONTENT;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class FoodLibraryController {
    private final FoodCatalogService catalog;
    private final UserIdentityClient accounts;

    private final CatalogSearch search;
    private final IngredientService ingredients;
    private final PersonalRecipeService recipes;
    public record RecipeIngredient(Long id, String nameVi) {}

    @GetMapping("/foods/tools/ingredients")
    public Map<String, List<RecipeIngredient>> ingredients(@RequestParam(defaultValue = "") String keyword) {
        var page = ingredients.searchRecipeIngredients(keyword);
        return Map.of("content", page.stream().map(i -> new RecipeIngredient(i.getId(), i.getNameVi())).toList());
    }

    @GetMapping("/foods/preferences")
    public UserPreferenceResponse preferences(@RequestHeader("Authorization") String token) {
        return catalog.getUserPreferences(accounts.identity(token).serviceUserId());
    }

    @PostMapping("/foods/tools/users/me/dishes/{id}/dislike")
    @ResponseStatus(NO_CONTENT)
    public void dislike(@RequestHeader("Authorization") String token, @PathVariable long id) {
        catalog.setUserDishPreference(accounts.identity(token).serviceUserId(), id, PreferenceType.DISLIKE);
    }

    @DeleteMapping("/foods/tools/users/me/dishes/{id}/dislike")
    @ResponseStatus(NO_CONTENT)
    public void removeDislike(@RequestHeader("Authorization") String token, @PathVariable long id) {
        catalog.removeUserDishPreference(accounts.identity(token).serviceUserId(), id, PreferenceType.DISLIKE);
    }

    @PostMapping("/foods/tools/users/me/custom-dishes")
    public DishDetailResponse custom(@RequestHeader("Authorization") String token, @Valid @RequestBody PersonalRecipeRequest request) {
        return recipes.save(accounts.identity(token).serviceUserId(), null, request);
    }

    @PostMapping("/foods/tools/users/me/custom-dishes/preview")
    public DishDetailResponse preview(@RequestHeader("Authorization") String token, @Valid @RequestBody PersonalRecipeRequest request) {
        return recipes.preview(accounts.identity(token).serviceUserId(), request);
    }

    @PutMapping("/foods/tools/users/me/custom-dishes/{id}")
    public DishDetailResponse edit(@RequestHeader("Authorization") String token, @PathVariable long id,
                                   @Valid @RequestBody PersonalRecipeRequest request) {
        return recipes.save(accounts.identity(token).serviceUserId(), id, request);
    }

    @DeleteMapping("/foods/tools/users/me/custom-dishes/{id}")
    @ResponseStatus(NO_CONTENT)
    public void delete(@RequestHeader("Authorization") String token, @PathVariable long id) {
        recipes.delete(accounts.identity(token).serviceUserId(), id);
    }

    @GetMapping("/foods/tools/dishes/{id}/calculate-serving")
    public DynamicServingResponse serving(@RequestHeader("Authorization") String token, @PathVariable long id,
                                          @RequestParam(defaultValue = "1.0") BigDecimal multiplier) {
        food(token, id);
        return catalog.calculateDynamicServing(id, multiplier);
    }

    @GetMapping("/foods/tools/dishes/compare")
    public DishComparisonResponse compare(@RequestHeader("Authorization") String token, @RequestParam long dish1, @RequestParam long dish2) {
        var user = accounts.identity(token).serviceUserId();
        catalog.getVisibleDish(user, dish1);
        catalog.getVisibleDish(user, dish2);
        return catalog.compareTwoDishes(dish1, dish2);
    }

    @GetMapping("/foods/search")
    public CatalogSearch.Results search(@RequestHeader("Authorization") String token,
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "all") String role,
            @RequestParam(defaultValue = "all") String meal,
            @RequestParam(defaultValue = "all") String gi,
            @RequestParam(defaultValue = "all") String preference,
            @RequestParam(defaultValue = "false") boolean compatible,
            @RequestParam(defaultValue = "name") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        return search.search(accounts.identity(token).serviceUserId(),
                new CatalogSearch.Filters(keyword, role, meal, gi, preference, sort, page, size),
                compatible ? accounts.profile(token) : null);
    }

    @GetMapping("/foods")
    public List<DishDetailResponse> foods(@RequestHeader("Authorization") String token) {
        return catalog.getFoodLibrary(accounts.identity(token).serviceUserId());
    }

    @GetMapping("/foods/shopping-recipes")
    public List<FoodCatalogService.ShoppingRecipe> shoppingRecipes(@RequestHeader("Authorization") String token,
            @RequestParam List<Long> ids) {
        if (ids.isEmpty() || ids.size() > 100)
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST);
        return catalog.shoppingRecipes(accounts.identity(token).serviceUserId(), ids);
    }

    @GetMapping("/foods/{id}")
    public DishDetailResponse food(@RequestHeader("Authorization") String token, @PathVariable long id) {
        return catalog.getVisibleDish(accounts.identity(token).serviceUserId(), id);
    }

    @GetMapping(value = "/foods/{id}", params = "historical=true")
    public DishDetailResponse historicalFood(@RequestHeader("Authorization") String token, @PathVariable long id) {
        return catalog.getHistoricalDish(accounts.identity(token).serviceUserId(), id);
    }

    @PutMapping("/me/favorites/{id}")
    @ResponseStatus(NO_CONTENT)
    public void addFavorite(@RequestHeader("Authorization") String token, @PathVariable long id) {
        catalog.setUserDishPreference(accounts.identity(token).serviceUserId(), id, PreferenceType.FAVORITE);
    }

    @DeleteMapping("/me/favorites/{id}")
    @ResponseStatus(NO_CONTENT)
    public void removeFavorite(@RequestHeader("Authorization") String token, @PathVariable long id) {
        catalog.removeUserDishPreference(accounts.identity(token).serviceUserId(), id, PreferenceType.FAVORITE);
    }
}
