import type { Plan, UserData } from "../../../types";
import { MEALS } from "../../../data/seed";
import { allowedFood, assertEligible, uid } from "../../../utils";
import { estimateWeightEnergy } from "../../profile/services/weightManagement";
import { catalogMeal, energyBand } from "./energyBands";

export function generateDemo(date: string, state: UserData): Plan {
  assertEligible(state.profile);
  const target = estimateWeightEnergy(state.profile)?.targetKcal;
  const band = target && energyBand(target);
  if (!target || !band)
    throw new Error("Hãy kiểm tra số đo và mục tiêu trong hồ sơ dinh dưỡng.");
  const used = new Set<string>();
  const items = band.meals.map(([meal, share]) => {
    const candidates = state.foods.filter(
      (f) =>
        f.meals.includes(catalogMeal(meal)) &&
        allowedFood(f, state.profile) &&
        !used.has(f.id),
    );
    if (!candidates.length)
      throw new Error(
        `Không có món cho ${MEALS[meal].name.toLocaleLowerCase("vi")} phù hợp với hồ sơ đã lưu.`,
      );
    const preferred = candidates.filter(food => !state.disliked?.includes(food.id));
    const favorites = preferred.filter(food => state.favorites.includes(food.id));
    const pool = favorites.length ? favorites : preferred.length ? preferred : candidates;
    const food = pool[Math.floor(Math.random() * pool.length)];
    used.add(food.id);
    const mealTarget = target * share / 100;
    const rawServings =
      food.nutrition.energyKcal != null && Number.isFinite(food.nutrition.energyKcal) && food.nutrition.energyKcal > 0
        ? mealTarget / food.nutrition.energyKcal
        : 1;
    const servingMultiplier = Math.max(
      0.5,
      Math.min(3.0, Math.round(rawServings * 2) / 2),
    );
    return { id: uid(), dishId: food.id, meal, servingMultiplier, locked: false };
  });
  return {
    id: uid(),
    date,
    profileVersion: state.profile.version,
    version: 1,
    items,
    solverStatus: "NOT_RUN",
    dataMode: "demo",
    target,
    createdAt: new Date().toISOString(),
    notes: [
      "Thực đơn minh họa ước tính khẩu phần theo hồ sơ. Chế độ mẫu chưa kiểm tra GI và GL.",
    ],
  };
}
