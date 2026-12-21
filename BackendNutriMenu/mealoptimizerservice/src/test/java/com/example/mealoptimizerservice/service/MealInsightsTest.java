package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.*;
import com.example.mealoptimizerservice.controller.*;
import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.dto.response.MealPlanItemResponse;
import com.example.mealoptimizerservice.dto.response.MealPlanResponse;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO.*;
import com.example.mealoptimizerservice.entity.MealPlanItem;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import static java.math.BigDecimal.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MealInsightsTest {
    @Test void servingMultiplierFollowsTheStoredHalfPortionsInEveryResponse() {
        var item = MealPlanItem.builder().servingScaledX2(1).build();
        assertEquals(new BigDecimal("0.5"), MealPlanItemResponse.fromEntity(item).getServingMultiplier());
        item.setServingScaledX2(2);
        assertEquals(ONE, item.getServingMultiplier());
        item.setServingScaledX2(3);
        var response = MealPlanItemResponse.fromEntity(item);
        assertEquals(3, response.getServingScaledX2());
        assertEquals(new BigDecimal("1.5"), response.getServingMultiplier());
    }

    private final ObjectMapper json = new ObjectMapper();
    private final MealAccountClient accounts = mock(MealAccountClient.class);
    private final PersonalMealPlanService meals = mock(PersonalMealPlanService.class);
    private final FoodCatalogIntegrationClient catalog = mock(FoodCatalogIntegrationClient.class);
    private final ShoppingListService shopping = new ShoppingListService(accounts, meals, catalog, json);
    private static final LocalDate DATE = LocalDate.of(2026, 12, 31);
    private static final String TOKEN = "Bearer test";
    private static final Nutrition NUTRIENTS = new Nutrition(valueOf(320), TEN, TEN, TEN, null, TEN);
    private static final String FISH = """
            {"id":42,"nameVi":"Cá kho","recipeBreakdown":[{"ingredientId":45,
             "ingredientNameVi":"Cá thu","ingredientGroup":"FISH_SEAFOOD","rawWeightG":55}]}
            """;

    private PersonalMealPlanResponseDTO plan(int offset, boolean eaten) {
        return plan(offset, eaten, "Cá kho");
    }

    private PersonalMealPlanResponseDTO plan(int offset, boolean eaten, String savedName) {
        var item = new Item(savedName, "20", "42", "lunch", ONE, false, eaten, NUTRIENTS, TEN, null);
        return new PersonalMealPlanResponseDTO(Integer.toString(101 + offset), DATE.plusDays(offset).toString(),
                2, 1, List.of(item), "FEASIBLE", "api", valueOf(300), List.of(), List.of(), null, null,
                "", true, "", "COMBINED_TYPE2", null, null, 2, 3, valueOf(291), valueOf(309), null, TEN);
    }

    @Test void chatSnapshotKeepsSavedNameAndNutritionAfterCatalogRename() {
        var mapper = new com.example.mealoptimizerservice.mapper.MealPlanMapper(json);
        var catalogDish = json.createObjectNode().put("nameVi", "Tên danh mục mới").put("active", false);
        var profile = mock(MealAccountClient.Profile.class);
        var snapshot = mapper.snapshot(profile, plan(0, false), Map.of("42", catalogDish), new MealPlanResponse());
        var item = snapshot.at("/plan/items/0");
        assertEquals("Cá kho", item.path("name").asText());
        assertEquals(320, item.at("/nutrients/energyKcal").asInt());
        assertEquals("unversioned", item.path("recipeVersion").asText());
        assertTrue(snapshot.at("/plan/limitations/0").asText().contains("danh mục hiện tại"));
        var legacy = mapper.snapshot(profile, plan(0, false, null), Map.of("42", catalogDish), new MealPlanResponse());
        assertEquals("Tên danh mục mới", legacy.at("/plan/items/0/name").asText());
    }

    @Test void authenticatedRouteCombinesOwnedPlansAndChecksAndRejectsOverlongRange() throws Exception {
        var account = new MealAccountClient.MealAccount(9, null, Map.of());
        when(accounts.account(TOKEN)).thenReturn(account);
        when(meals.inRange(account, DATE, DATE.plusDays(2))).thenReturn(List.of(plan(0, false), plan(1, false)));
        when(catalog.shoppingRecipes(TOKEN, Set.of("42"))).thenReturn(List.of(json.readTree(FISH)));
        var api = MockMvcBuilders.standaloneSetup(new MealPlanController(meals, accounts, null),
                new MealInsightsController(shopping, null, null)).setControllerAdvice(new GlobalExceptionHandler()).build();
        String path = "/api/meal-plans/shopping-list?fromDate=2026-12-31&includeCompleted=false&toDate=";
        api.perform(get(path + "2027-01-02").header("Authorization", TOKEN)).andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].section").value("fish"))
                .andExpect(jsonPath("$.groups[0].rows[0].purchaseAmount").value(120))
                .andExpect(jsonPath("$.groups[0].rows[0].parts[0].key").value("101:buy2:kbxpxr-322pv3"))
                .andExpect(jsonPath("$.missing[0]").value("2027-01-02"));
        verify(accounts).checkedShopping(TOKEN);
        verify(accounts).pantry(TOKEN);
        api.perform(get(path + "2027-01-07").header("Authorization", TOKEN)).andExpect(status().isBadRequest());
        verify(accounts).account(TOKEN);
    }

    @Test void shoppingRequiresCompletionFilterAndAlwaysReturnsGroupedRows() throws Exception {
        var api = MockMvcBuilders.standaloneSetup(new MealPlanController(meals, accounts, null),
                new MealInsightsController(shopping, null, null)).setControllerAdvice(new GlobalExceptionHandler()).build();
        String path = "/api/meal-plans/shopping-list?fromDate=2026-12-31&toDate=2026-12-31";
        api.perform(get(path).header("Authorization", TOKEN)).andExpect(status().isBadRequest());
        verifyNoInteractions(accounts, meals, catalog);

        var account = new MealAccountClient.MealAccount(9, null, Map.of());
        when(accounts.account(TOKEN)).thenReturn(account);
        when(meals.inRange(account, DATE, DATE)).thenReturn(List.of(plan(0, true)));
        when(catalog.shoppingRecipes(TOKEN, Set.of("42"))).thenReturn(List.of(json.readTree(FISH)));
        api.perform(get(path).param("includeCompleted", "false").header("Authorization", TOKEN))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mealCount").value(0))
                .andExpect(jsonPath("$.groups").isEmpty()).andExpect(jsonPath("$.items").doesNotExist());
        api.perform(get(path).param("includeCompleted", "true").header("Authorization", TOKEN))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mealCount").value(1))
                .andExpect(jsonPath("$.groups[0].rows[0].totalAmount").value(55))
                .andExpect(jsonPath("$.items").doesNotExist());
    }

    @Test void preservesOtherDaysAndMigratesCompletedChecksWithoutBuyingThemTwice() {
        var plans = List.of(plan(0, true), plan(1, false));
        var foods = Map.of("42", json.readTree(FISH));
        var checked = List.of("101:45:55", "other:1");
        var result = shopping.summarize(plans, List.of(), foods, checked, List.of(), false);
        assertEquals(1, result.mealCount());
        assertEquals(Set.of("101:buy2:kbxpxr-322pv3", "other:1"), result.checked());
        assertEquals(checked, result.originalChecked());
        var all = shopping.summarize(plans, List.of(), foods, checked, List.of(), true);
        var row = all.groups().getFirst().rows().getFirst();
        assertEquals(110, row.totalAmount().intValueExact());
        assertEquals(60, row.purchaseAmount().intValueExact());
        assertTrue(row.parts().getFirst().bought());
        assertFalse(row.bought());
        assertEquals(0, shopping.summarize(plans, List.of(), foods, checked,
                List.of(new MealAccountClient.PantryItem("i-45", "Cá thu")), true).total());
    }

    @Test void onlyUsesGuidesWithPortionBasisAndKeepsDifferentUnits() {
        var recipe = json.readTree("""
            {"nameVi":"Món thử","recipeBreakdown":[],"cookingIngredients":{"basis":"image","portionDivisor":2,
            "items":[{"name":"Trứng gà","amount":"3 quả"},{"name":"Dầu ăn","amount":"0,125 l"},
                     {"name":"Dầu ăn","amount":"25 g"},{"name":"Muối","amount":"1 nhúm"}]}}
            """);
        var result = shopping.summarize(List.of(plan(0,false)), List.of(), Map.of("42",recipe), List.of(), List.of(), false);
        assertTrue(result.estimated());
        assertTrue(result.hasSource());
        assertTrue(result.warnings().isEmpty());
        assertEquals(4, result.total());
        assertEquals(2, result.groups().getFirst().rows().getFirst().purchaseAmount().intValueExact());
        assertNull(result.groups().get(1).rows().getFirst().purchaseAmount());
        assertEquals(List.of(70, 15), result.groups().getLast().rows().stream()
                .map(row -> row.purchaseAmount().intValueExact()).toList());
        var noRecipe = shopping.summarize(List.of(plan(0,false)), List.of(), Map.of(), List.of(), List.of(), false);
        assertEquals(Set.of("Cá kho"), noRecipe.warnings());
    }

    @Test void countsDistinctLoggedDaysAndDoesNotConvertMissingNutritionToZero() {
        var profile = mock(MealAccountClient.Profile.class);
        when(profile.confirmed()).thenReturn(true);
        when(profile.version()).thenReturn(2L);
        var rows = List.of(plan(-3,false), plan(-2,true), plan(-1,true), plan(0,true), plan(0,true));
        var result = NutritionTrendService.summarize(rows, profile, DATE, 7);
        assertEquals(7, result.days().size());
        assertEquals(3, result.recordedDays());
        assertEquals(3, result.completeDays());
        assertEquals(320, result.average().intValueExact());
        assertEquals(3, result.repeatedDays());
        assertNull(result.days().getLast().planned().fiberG());
        assertEquals(List.of("above-target", "all-recorded", "unknown", "repeat"), result.signals());
        assertEquals(1, json.valueToTree(plan(0,true)).path("summary").path("recordedCount").asInt());
    }

    @Test void generationOptionsUseTheAuthenticatedProfileAndRejectStaleVersions() {
        var profile = new MealAccountClient.Profile(40, "male", null, null, "light", "maintain",
                Set.of("Hải sản"), Set.of(), true, false, false, true, 3, new MealAccountClient.WeightEnergy(1800));
        when(accounts.account(TOKEN)).thenReturn(new MealAccountClient.MealAccount(7, profile, Map.of()));
        var service = new PersonalMealPlanService(accounts, catalog, null, null, null, null, null, null);
        assertThrows(OptimizerBusinessException.class, () -> service.generationOptions(TOKEN, 2, null));
        verifyNoInteractions(catalog);
        when(catalog.combinedType2Candidates(eq(7L), any(), eq(Set.of(MedicalTag.ALLERGEN_SEAFOOD, MedicalTag.ALLERGEN_FISH)),
                eq(Set.of()), eq(EnergyBand.LOW.slots()), eq(false)))
                .thenReturn(List.of(DishSolverDto.builder().dishId(41L).build()));
        assertEquals(List.of("41"), service.generationOptions(TOKEN, 3, null).ids());
    }

    @Test void optionsRespectCalendarDaysAndSkipLegacyAndSkippedItems() {
        var profile = new MealAccountClient.Profile(40, "male", null, null, "light", "maintain",
                Set.of(), Set.of(), true, false, false, true, 3, new MealAccountClient.WeightEnergy(1800));
        when(accounts.account(TOKEN)).thenReturn(new MealAccountClient.MealAccount(7, profile, Map.of()));
        var plans = mock(com.example.mealoptimizerservice.dao.repository.MealPlanRepository.class);
        var service = new PersonalMealPlanService(accounts, catalog, null, null, plans, null, null, null);
        var items = new ArrayList<MealPlanItem>();
        for (var role : DishRole.values()) {
            items.add(MealPlanItem.builder().dishId(1L + items.size()).catalogDish(true)
                    .dishRole(role).status(MealItemStatus.MODIFIED).build());
        }
        items.add(MealPlanItem.builder().dishId(80L).catalogDish(true).dishRole(DishRole.SOUP).status(MealItemStatus.SKIPPED).build());
        items.add(MealPlanItem.builder().dishId(81L).catalogDish(false).dishRole(DishRole.PROTEIN_DISH).build());
        items.add(MealPlanItem.builder().dishId(82L).catalogDish(true).dishRole(DishRole.SOUP).status(MealItemStatus.COMPLETED).build());
        var future = com.example.mealoptimizerservice.entity.MealPlan.builder().planDate(DATE.plusDays(2)).items(items).build();
        when(plans.findScheduleWithItems(7L, DATE.minusDays(2), DATE.plusDays(2))).thenReturn(List.of(future));
        when(catalog.combinedType2Candidates(eq(7L), any(), anySet(), anySet(), anySet(), eq(false)))
                .thenReturn(items.stream().map(i -> DishSolverDto.builder().dishId(i.getDishId()).role(i.getDishRole()).build()).toList());
        var result = service.generationOptions(TOKEN, 3, DATE);
        for (var item : items) {
            boolean blocked = item.getCatalogDish() && item.getStatus() != MealItemStatus.SKIPPED &&
                    Set.of(DishRole.SOUP, DishRole.PROTEIN_DISH, DishRole.COMPOSITE_DISH).contains(item.getDishRole());
            assertEquals(!blocked, result.ids().contains(item.getDishId().toString()));
            assertEquals(blocked ? DATE.plusDays(2) : null, result.conflicts().get(item.getDishId().toString()));
        }
        var history = MealRepetitionPolicy.load(plans, 7, DATE, 1);
        assertTrue(history.around(DATE.minusDays(1)).ids().isEmpty());
        assertTrue(history.around(DATE).permits(82L, 82L));
        assertFalse(history.around(DATE).permits(80L, 82L));
        assertTrue(result.repeats().get("82").occurrences().getFirst().completed());
        assertFalse(result.repeats().containsKey("80"));
    }

    @Test void explicitRepeatIsBoundToDishDayAndAllMatchingStatuses() {
        var plans = mock(com.example.mealoptimizerservice.dao.repository.MealPlanRepository.class);
        var eaten = MealPlanItem.builder().dishId(11L).catalogDish(true).dishRole(DishRole.SOUP)
                .status(MealItemStatus.COMPLETED).build();
        var planned = MealPlanItem.builder().dishId(11L).catalogDish(true).dishRole(DishRole.SOUP)
                .status(MealItemStatus.PLANNED).build();
        var other = MealPlanItem.builder().dishId(22L).catalogDish(true).dishRole(DishRole.PROTEIN_DISH)
                .status(MealItemStatus.MODIFIED).build();
        var past = com.example.mealoptimizerservice.entity.MealPlan.builder()
                .planDate(DATE.minusDays(1)).items(List.of(eaten, other)).build();
        var future = com.example.mealoptimizerservice.entity.MealPlan.builder()
                .planDate(DATE.plusDays(2)).items(List.of(planned)).build();
        when(plans.findScheduleWithItems(7L, DATE.minusDays(2), DATE.plusDays(2))).thenReturn(List.of(future, past));
        var near = MealRepetitionPolicy.load(plans, 7, DATE, 1).around(DATE);
        var consent = near.repeat(null, 11L);
        assertEquals(2, consent.occurrences().size());
        assertTrue(consent.occurrences().getFirst().completed());
        assertFalse(consent.occurrences().getLast().completed());
        assertNull(near.repeat(11L, 11L));
        assertThrows(com.example.mealoptimizerservice.exception.OptimizerBusinessException.class,
                () -> near.checkSelection(33L, 11L, null, false));
        near.checkSelection(33L, 11L, consent, true);
        for (Long id : List.of(33L, 22L)) {
            assertThrows(com.example.mealoptimizerservice.exception.OptimizerBusinessException.class,
                    () -> near.checkSelection(null, id, consent, false));
        }
        var history = MealRepetitionPolicy.forGeneration(plans, 7, DATE, 1, 11L, consent).copy();
        assertTrue(history.around(DATE).permits(null, 11L));
        assertFalse(history.around(DATE).permits(null, 22L));
        assertFalse(history.around(DATE.plusDays(1)).permits(null, 11L));
        assertThrows(com.example.mealoptimizerservice.exception.OptimizerBusinessException.class,
                () -> history.around(DATE.plusDays(1)).checkSelection(null, 11L, consent, false));
        eaten.setStatus(MealItemStatus.PLANNED);
        assertThrows(com.example.mealoptimizerservice.exception.OptimizerBusinessException.class,
                () -> MealRepetitionPolicy.forGeneration(plans, 7, DATE, 1, 11L, consent));
    }

    @Test void acceptsTheEditorsPartialIntentAndFiltersExactServingFactors() {
        var request = json.readValue("""
                {"baseVersion":3,"profileVersion":1,"itemId":"1","intent":{"keepDish":true,"servingFactor":0.5}}
                """, ReplacementService.Request.class);
        var item = MealPlanItem.builder().id(1L).dishId(2L).dishRole(DishRole.PROTEIN_DISH)
                .mealSlot(MealSlot.LUNCH).servingScaledX2(2).snapshotCaloriesKcal(valueOf(310)).build();
        var dish = DishSolverDto.builder().dishId(2L).role(DishRole.PROTEIN_DISH).nameVi("Gà luộc")
                .validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH)).minServingX2(1).maxServingX2(6).stepServingX2(1)
                .caloriesX10(3000L).proteinX10(200L).fatX10(60L).fiberX10(5L).glX10(10L)
                .sodiumX10(20L).cholesterolX10(5L).build();
        var options = ReplacementService.rank(item, List.of(dish), request.intent(), List.of(item), false);
        assertEquals(List.of(new BigDecimal("0.5")), options.getFirst().portions());
        assertEquals(new BigDecimal("0.5"), options.getFirst().amount());
    }

    @Test void ranksOnlyMatchingRolesAndAllowedServings() {
        var target = MealPlanItem.builder().id(1L).dishId(2L).dishRole(DishRole.PROTEIN_DISH)
                .mealSlot(MealSlot.LUNCH).servingScaledX2(2).snapshotCaloriesKcal(valueOf(310))
                .snapshotFatG(TEN).build();
        var chicken = DishSolverDto.builder().dishId(3L).role(DishRole.PROTEIN_DISH).nameVi("Gà luộc")
                .validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH)).minServingX2(1).maxServingX2(6).stepServingX2(1)
                .caloriesX10(3000L).proteinX10(200L).fatX10(60L).fiberX10(5L).glX10(10L)
                .sodiumX10(20L).cholesterolX10(5L).build();
        var rules = new ReplacementService.Intent(false,true,false,null,null,null,
                Map.of("fatG",-1), List.of("ga"), List.of());
        var options = ReplacementService.rank(target,List.of(chicken),rules,List.of(target),false);
        assertEquals(1, options.size());
        assertEquals(ONE,options.getFirst().amount());
        assertEquals(150, options.getFirst().energyByPortion().get("0.5").intValueExact());
        assertEquals(450, options.getFirst().energyByPortion().get("1.5").intValueExact());
        assertEquals(List.of(new BigDecimal("0.5"), ONE, new BigDecimal("1.5")),options.getFirst().portions());
        var disliked = DishSolverDto.builder().dishId(4L).role(DishRole.PROTEIN_DISH).nameVi("Gà hấp")
                .validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH)).minServingX2(2).maxServingX2(2).stepServingX2(2)
                .caloriesX10(3100L).proteinX10(200L).fatX10(60L).fiberX10(5L).glX10(10L)
                .sodiumX10(20L).cholesterolX10(5L).preference(DishSolverDto.Preference.DISLIKE).build();
        var ranked = ReplacementService.rank(target, List.of(disliked, chicken), rules, List.of(target), false);
        assertEquals(List.of("3", "4"), ranked.stream().map(ReplacementService.Option::dishId).toList());
        assertTrue(ranked.getLast().disliked());
        chicken.setRole(DishRole.MAIN_STARCH);
        assertTrue(ReplacementService.rank(target,List.of(chicken),rules,List.of(target),false).isEmpty());
    }

    @Test void replacementPortionsDependOnWhichMealContainsTheSnack() {
        var target = MealPlanItem.builder().id(1L).dishId(2L).dishRole(DishRole.SNACK)
                .mealSlot(MealSlot.BREAKFAST).servingScaledX2(2).snapshotCaloriesKcal(valueOf(100)).build();
        var snack = checkedDish(3, DishRole.SNACK, 100, 2);
        snack.setValidMealSlots(Set.of(MealSlot.CatalogSlot.SNACK));
        snack.setMaxServingX2(3);
        var intent = new ReplacementService.Intent(false, true, false, null, null, null, null, null, null);
        var side = ReplacementService.rank(target, List.of(snack), intent, List.of(target), false);
        assertEquals(List.of(new BigDecimal("0.5"), ONE), side.getFirst().portions());
        target.setMealSlot(MealSlot.AFTERNOON_SNACK);
        var separate = ReplacementService.rank(target, List.of(snack), intent, List.of(target), false);
        assertEquals(List.of(new BigDecimal("0.5"), ONE, new BigDecimal("1.5")), separate.getFirst().portions());
    }

    @Test void omitsADishAlreadyUsedElsewhereInTheDay() {
        var target = MealPlanItem.builder().id(1L).dishId(2L).dishRole(DishRole.PROTEIN_DISH)
                .mealSlot(MealSlot.LUNCH).servingScaledX2(2).snapshotCaloriesKcal(valueOf(310)).build();
        var used = MealPlanItem.builder().id(3L).dishId(4L).mealSlot(MealSlot.DINNER).build();
        var dish = DishSolverDto.builder().dishId(4L).role(DishRole.PROTEIN_DISH).nameVi("Gà luộc")
                .validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH)).minServingX2(1).maxServingX2(6).stepServingX2(1).build();
        var intent = new ReplacementService.Intent(false, true, false, null, null, null, null, null, null);
        assertTrue(ReplacementService.rank(target, List.of(dish), intent, List.of(target, used), false).isEmpty());
    }

    @Test void choosesAFeasibleSmallerPortionWhenClosestEnergyExceedsTheDailyLoad() {
        var original = checkedDish(2, DishRole.VEGGIE_DISH, 100, 2);
        var other = checkedDish(3, DishRole.COMPOSITE_DISH, 1700, 77.5);
        var replacement = checkedDish(4, DishRole.VEGGIE_DISH, 100, 3);
        replacement.setReferenceGi(valueOf(55));
        var target = MealPlanItem.builder().id(1L).mealSlot(MealSlot.DINNER).build();
        CheckedMealChangeService.writeItem(target, original, 2);
        var breakfast = MealPlanItem.builder().id(2L).mealSlot(MealSlot.BREAKFAST).build();
        CheckedMealChangeService.writeItem(breakfast, other, 2);
        var plan = com.example.mealoptimizerservice.entity.MealPlan.builder()
                .targetCaloriesKcal(valueOf(1800)).items(List.of(target, breakfast)).build();
        var candidates = List.of(original, other, replacement);
        var intent = new ReplacementService.Intent(false, true, false, null, null, null, null, null, null);
        var byId = Map.of(2L, original, 3L, other, 4L, replacement);
        var options = ReplacementService.rank(target, candidates, intent, plan.getItems(), false,
                (dish, half) -> ReplacementService.dayAllows(plan, target, dish, half, byId));
        assertEquals(1, options.size());
        assertEquals(List.of(new BigDecimal("0.5")), options.getFirst().portions());
        assertEquals(new BigDecimal("0.5"), options.getFirst().amount());
        replacement.setReferenceGi(new BigDecimal("55.01"));
        assertFalse(ReplacementService.dayAllows(plan, target, replacement, 1, byId));
        replacement.setReferenceGi(valueOf(55));
        other.setStepServingX2(3);
        assertFalse(ReplacementService.dayAllows(plan, target, replacement, 1, byId));
    }

    private DishSolverDto checkedDish(long id, DishRole role, double kcal, double gl) {
        return DishSolverDto.builder().dishId(id).nameVi("Dish " + id).role(role).ingredientGroup(IngredientGroup.MIXED)
                .validMealSlots(EnumSet.allOf(MealSlot.CatalogSlot.class)).minServingX2(1).maxServingX2(6).stepServingX2(1)
                .referenceGi(valueOf(40)).sourceCarbsX100(100L).referenceGlX100(Math.round(gl * 100))
                .energyX100(Math.round(kcal * 100)).caloriesX10(Math.round(kcal * 10))
                .sodiumX100(0L).cholesterolX100(0L).proteinX10(0L).fatX10(0L).fiberX10(0L).build();
    }
}
