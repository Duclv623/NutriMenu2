import type { MealGeneration, Plan } from "../../../types";
import { addDays } from "../../../utils";
import { energyBand } from "./energyBands";

// Preview and apply return the whole plan. Only the selected row may change,
// and the save must advance the version that was checked in the preview.
export function matchesMealChange(
  current: Plan, next: Plan, itemId: string, dishId: string, amount: number,
  phase: "preview" | "saved",
) {
  if (next.id !== current.id || next.date !== current.date ||
      next.profileVersion !== current.profileVersion ||
      next.version !== current.version + (phase === "saved" ? 1 : 0) ||
      !next.validationPassed || !next.summary?.planned ||
      !["OPTIMAL", "FEASIBLE"].includes(next.solverStatus) ||
      (phase === "preview" && !next.changeSignature) ||
      next.items?.length !== current.items.length || !current.items.some(row => row.id === itemId))
    return false;

  const rows = new Map(next.items.map(row => [row.id, row]));
  return current.items.every(row => {
    const returned = rows.get(row.id);
    const selected = row.id === itemId;
    return returned?.meal === row.meal &&
      returned.dishId === (selected ? dishId : row.dishId) &&
      returned.servingMultiplier === (selected ? amount : row.servingMultiplier);
  });
}

function hasExpectedMeals(plan: Plan) {
  const band = energyBand(plan.target);
  if (!band) return false;
  const actual = new Set(plan.items.map(row => row.meal));
  return actual.size === band.meals.length &&
    band.meals.every(([meal]) => actual.has(meal));
}

export function matchesGeneration(plans: Plan[], draft: MealGeneration, profileVersion: number) {
  if (plans.length !== draft.days || new Set(plans.map(plan => plan.id)).size !== draft.days)
    return false;
  const dates = new Set(plans.map(plan => plan.date));
  return plans.every((plan, offset) =>
    !!plan.id && Number.isInteger(plan.version) && plan.version > 0 &&
    plan.profileVersion === profileVersion && !!plan.summary?.planned && !!plan.items?.length &&
    plan.items.every(row => !!row.id && !!row.dishId && Number.isFinite(row.servingMultiplier) && row.servingMultiplier > 0) &&
    new Set(plan.items.map(row => row.id)).size === plan.items.length &&
    hasExpectedMeals(plan) &&
    dates.has(addDays(draft.date, offset)));
}
