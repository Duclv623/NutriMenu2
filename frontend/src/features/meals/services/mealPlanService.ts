import { json, request } from "../../../lib/api";
import type { MealChangeIntent, MealGeneration, Plan, UserData } from "../../../types";

export type RepeatConfirmation = {
  date: string;
  dishId: string;
  occurrences: { date: string; completed: boolean }[];
};

export const mealPlanService = {
  list: () => request<Plan[]>("/meal-plans"),
  generationOptions: (profileVersion: number, date: string, signal: AbortSignal) =>
    request<{ ids: string[]; conflicts: Record<string, string>; repeats?: Record<string, RepeatConfirmation> }>(
      "/meal-plans/generation-options?" + new URLSearchParams({ profileVersion: String(profileVersion), date, details: "true" }),
      { signal },
    ),
  capabilities: () => request<NonNullable<UserData["capabilities"]>>("/meal-plans/capabilities"),
  generate: ({ date, days }: MealGeneration, profileVersion: number, includeDishId?: string, signal?: AbortSignal,
             repeatConfirmation?: RepeatConfirmation) =>
    request<Plan[]>("/meal-plans/generate", {
      method: "POST",
      body: json({ date, days, profileVersion, includeDishId, repeatConfirmation }),
      signal,
    }),
  previewSwap: (plan: Plan, itemId: string, dishId: string, servingMultiplier: number, intent?: MealChangeIntent,
                signal?: AbortSignal, repeatConfirmation?: RepeatConfirmation) =>
    request<Plan>(`/meal-plans/${encodeURIComponent(plan.id)}/swap-preview`, {
      method: "POST",
      signal,
      body: json({
        baseVersion: plan.version,
        profileVersion: plan.profileVersion,
        itemId,
        dishId,
        servingMultiplier,
        intent,
        repeatConfirmation,
      }),
    }),
  swap: (
    plan: Plan,
    itemId: string,
    dishId: string,
    servingMultiplier: number,
    previewSignature?: string,
    intent?: MealChangeIntent,
    repeatConfirmation?: RepeatConfirmation,
  ) =>
    request<Plan>(`/meal-plans/${encodeURIComponent(plan.id)}/swap`, {
      method: "POST",
      body: json({
        baseVersion: plan.version,
        itemId,
        dishId,
        servingMultiplier,
        previewSignature,
        intent,
        repeatConfirmation,
        profileVersion: plan.profileVersion,
      }),
    }),
  lock: (plan: Plan, itemId: string, locked: boolean) =>
    request<Plan>(
      `/meal-plans/${encodeURIComponent(plan.id)}/items/${encodeURIComponent(itemId)}/lock`,
      {
        method: "PATCH",
        body: json({ baseVersion: plan.version, locked }),
      },
    ),
  deletePlan: (id: string) =>
    request<void>(`/meal-plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  completeMeal: (key: string, completed: boolean) =>
    request<void>("/me/meal-logs", {
      method: "PUT",
      body: json({ key, completed }),
    }),
};
