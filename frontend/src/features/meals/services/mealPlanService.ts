import { json, request } from "../../../lib/api";
import { callService, generationMacroTargets, MEAL_PLANS } from "../../../lib/serviceActions";
import type { GenerateInput, GeneratedMealDay, MealChangeIntent, MealGeneration, Plan, UserData } from "../../../types";

type GeneratedRow = { planDate: string; planId: number | string | null; version: number | null; solverStatus: string };

export function generatedDays(result: GeneratedRow | GeneratedRow[]): GeneratedMealDay[] {
  const rows = Array.isArray(result) ? result : [result];
  return rows.map(row => ({
    date: row.planDate,
    ...(row.planId != null && row.version != null && ["OPTIMAL", "FEASIBLE"].includes(row.solverStatus)
      ? { planId: String(row.planId), version: row.version + 1 }
      : {}),
  }));
}

export const mealPlanService = {
  list: () => request<Plan[]>("/meal-plans"),
  capabilities: () => request<NonNullable<UserData["capabilities"]>>("/meal-plans/capabilities"),
  generateFromChat: async (draft: MealGeneration, profileVersion: number) => {
    const weekly = draft.days === 7;
    const body = { planDate: draft.date, ...(draft.target === undefined ? {} : {
      targetCaloriesKcal: draft.target,
      ...Object.fromEntries(Object.entries(generationMacroTargets(draft.target)).map(([key, amount]) =>
        [key, Number(amount.toFixed(1))])),
    }) };
    const result = await callService<GeneratedRow | GeneratedRow[]>(
      "optimizer", "POST", MEAL_PLANS + (weekly ? "/generate-weekly" : "/generate-daily"), {
        query: {
          profileVersion: String(profileVersion),
          planningMode: draft.planningMode === "GENERAL_REFERENCE" ? "GENERAL_REFERENCE" : "COMBINED_TYPE2",
        },
        body: weekly ? { startDate: draft.date, dailyTargetTemplate: body } : body,
      },
    );
    return generatedDays(result);
  },
  generate: (input: GenerateInput, profileVersion: number) =>
    request<Plan>("/meal-plans/generate", {
      method: "POST",
      body: json({ ...input, profileVersion }),
    }),
  previewSwap: (plan: Plan, itemId: string, dishId: string, servingMultiplier: number, intent?: MealChangeIntent) =>
    request<Plan>(`/meal-plans/${encodeURIComponent(plan.id)}/swap-preview`, {
      method: "POST",
      body: json({
        baseVersion: plan.version,
        profileVersion: plan.profileVersion,
        itemId,
        dishId,
        servingMultiplier,
          intent,
      }),
    }),
  swap: (
    plan: Plan,
    itemId: string,
    dishId: string,
    servingMultiplier: number,
    previewSignature?: string,
    intent?: MealChangeIntent,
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
