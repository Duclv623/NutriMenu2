import { useCallback } from "react";
import { request } from "../../../lib/api";
import { API_MODE } from "../../../lib/config";
import { useApiResource } from "../../../lib/useApiResource";
import type { RepeatConfirmation } from "./mealPlanService";
import type { CatalogNutrients, MealChangeIntent, Plan } from "../../../types";

export type ReplacementOption = {
  itemId: string;
  dishId: string;
  disliked?: boolean;
  favorite?: boolean;
  repeat?: RepeatConfirmation | null;
  amount: number;
  portions: number[];
  energyByPortion: Record<string, number | null>;
  nutrition: CatalogNutrients;
};

export function useReplacementOptions(plan: Plan | undefined, itemId: string | undefined, intent?: MealChangeIntent) {
  const id = plan?.id;
  const body = JSON.stringify({
    baseVersion: plan?.version, profileVersion: plan?.profileVersion, itemId, intent: intent ?? {},
  });
  const load = useCallback((signal: AbortSignal) =>
    request<ReplacementOption[]>("/meal-plans/" + encodeURIComponent(id!) + "/replacement-options",
      { method: "POST", body, signal }), [id, body]);
  return useApiResource(API_MODE === "api" && id ? load : null);
}
