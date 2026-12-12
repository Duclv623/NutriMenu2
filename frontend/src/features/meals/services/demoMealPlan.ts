import type { Plan, UserData } from "../../../types";
import { allowedFood, assertEligible, uid } from "../../../utils";
import { estimateWeightEnergy } from "../../profile/services/weightManagement";

export function generateDemo(date: string, state: UserData): Plan {
  assertEligible(state.profile);
  const target = estimateWeightEnergy(state.profile)?.targetKcal;
  if (!target || target > 3500)
    throw new Error("Hãy kiểm tra số đo và mục tiêu trong hồ sơ dinh dưỡng.");
  const meals = ["breakfast", "lunch", "dinner", "snack"] as const;
  const used = new Set<string>();
  const items = meals.map((meal) => {
    const candidates = state.foods.filter(
      (f) =>
        f.meals.includes(meal) &&
        allowedFood(f, state.profile) &&
        !used.has(f.id),
    );
    if (!candidates.length)
      throw new Error(
        `Không có món cho ${meal === "breakfast" ? "bữa sáng" : meal === "lunch" ? "bữa trưa" : meal === "dinner" ? "bữa tối" : "bữa phụ"} phù hợp với hồ sơ đã lưu.`,
      );
    const food = candidates[Math.floor(Math.random() * candidates.length)];
    used.add(food.id);
    const mealTarget = target * { breakfast: 0.3, lunch: 0.3, dinner: 0.3, snack: 0.1 }[meal];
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
