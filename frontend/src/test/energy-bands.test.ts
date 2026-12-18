import { describe, expect, it } from "vitest";
import { createDemoData, MEALS } from "../data/seed";
import { catalogMeal, energyBand } from "../features/meals/services/energyBands";
import { generateDemo } from "../features/meals/services/demoMealPlan";
import { matchesGeneration } from "../features/meals/services/mealChangeValidation";

describe("meal schedules by target kcal", () => {
  it.each([[1200, 4], [1800, 4], [1801, 5], [2500, 5], [2501, 6], [3500, 6]])(
    "accepts exactly the scheduled meals at %i kcal",
    (target, count) => {
      const band = energyBand(target)!;
      const state = createDemoData();
      const source = state.plans[0];
      const items = band.meals.map(([meal], index) => ({
        ...source.items[0], id: String(index), dishId: String(index), meal,
      }));
      const plan = {
        ...source, target, items,
        summary: { planned: state.foods[0].nutrition, recorded: null, byMeal: {}, recordedCount: 0, itemCount: items.length },
      };
      expect(items).toHaveLength(count);
      expect(band.meals.reduce((sum, [, percent]) => sum + percent, 0)).toBe(100);
      const draft = { date: plan.date, days: 1 as const };
      expect(matchesGeneration([plan], draft, plan.profileVersion)).toBe(true);
      expect(matchesGeneration([{ ...plan, items: items.filter(row => row.meal !== "afternoon_snack") }],
        draft, plan.profileVersion)).toBe(false);
    },
  );

  it("keeps all snack times distinct while looking up the same catalog group", () => {
    expect(energyBand(1199)).toBeUndefined();
    expect(energyBand(3501)).toBeUndefined();
    const snacks = energyBand(3000)!.meals.map(([meal]) => meal).filter(meal => catalogMeal(meal) === "snack");
    expect(snacks.map(slot => MEALS[slot].name)).toEqual(["Bữa phụ sáng", "Bữa phụ chiều", "Bữa phụ tối"]);
    const state = createDemoData();
    state.profile = { ...state.profile, age: 35, gender: "male", height: 178, weight: 80, activityLevel: "active" };
    const demo = generateDemo("2030-02-01", state);
    expect(demo.items.map(item => item.meal)).toEqual(energyBand(3000)!.meals.map(([meal]) => meal));
    expect(new Set(demo.items.map(item => item.dishId)).size).toBe(6);
  });
});
