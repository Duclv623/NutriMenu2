import { request } from "../../../lib/api";
import type { ShoppingResponse } from "../../shopping/shoppingList";

import type { DaySummary } from "../../../insights";

export type Trends = {
  days: (Omit<DaySummary, "plan"> & { planId: string | null })[];
  recordedDays: number;
  completeDays: number;
  average: number | null;
  signals: string[];
  repeatedDish: string | null;
  repeatedDays: number;
};
export type Analytics = {
  analyzedDays: number;
  completedItemsCount: number;
  adherenceRatePct: number;
  avgDailyCaloriesKcal: number;
  avgDailyNetCarbG: number;
  avgDailyFiberG: number | null;
  avgDailyGl: number | null;
};

export const mealInsightsService = {
  shopping: (range: { fromDate: string; toDate: string; includeCompleted: string; planId?: string }, signal: AbortSignal) =>
    request<ShoppingResponse>("/meal-plans/shopping-list?" + new URLSearchParams(range), { signal }),
  trends: (toDate: string, days: number, signal: AbortSignal) =>
    request<Trends>("/meal-plans/trends?" + new URLSearchParams({ toDate, days: String(days) }), { signal }),
  analytics: (days: string, signal: AbortSignal) =>
    request<Analytics>("/meal-plans/analytics?" + new URLSearchParams({ days }), { signal }),
  recent: (days: number, signal?: AbortSignal) =>
    request<number[]>("/meal-plans/recent-dishes?" + new URLSearchParams({ days: String(days) }), { signal }),
};
