import type { Profile, WeightEnergy, WeightPace } from "../../../types";

export const GOALS: Record<string, string> = {
  maintain: "Duy trì cân nặng",
  lose: "Giảm cân",
  gain: "Tăng cân",
};
export const ACTIVITY_LEVELS: Record<string, string> = {
  sedentary: "Ít vận động",
  light: "Vận động nhẹ (1–3 ngày/tuần)",
  moderate: "Vận động vừa (3–5 ngày/tuần)",
  active: "Vận động nhiều",
  very_active: "Vận động rất nhiều",
};

export const weightPaces = {
  GRADUAL: { label: "Dần dần", kcal: 300 },
  MODERATE: { label: "Vừa phải", kcal: 400 },
  STRONG: { label: "Mạnh mẽ", kcal: 500 },
} satisfies Record<WeightPace, { label: string; kcal: number }>;

const activityFactors: Record<string, number> = {
  sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9,
};

// Preview unsaved edits and offline demo profiles. Saved API plans use the User Service estimate.
export function estimateWeightEnergy(profile: Profile): WeightEnergy | null {
  const { age, height, weight, gender, activityLevel, goal, targetWeight } = profile;
  const factor = activityFactors[activityLevel];
  if (age < 18 || !height || !weight || !factor || !["male", "female"].includes(gender)
    || !["lose", "gain", "maintain"].includes(goal) || profile.pregnant || profile.specialDiet) return null;
  const losing = goal === "lose" && weight > targetWeight;
  const gaining = goal === "gain" && weight < targetWeight;
  const heightSquared = (height / 100) ** 2;
  if ((goal !== "maintain" && !(targetWeight > 0)) || weight / heightSquared < 16
    || (losing && targetWeight / heightSquared < 18.5)) return null;
  const bmr = gender === "male"
    ? 66.47 + 13.75 * weight + 5.003 * height - 6.755 * age
    : 655.1 + 9.563 * weight + 1.85 * height - 4.676 * age;
  const maintenanceKcal = Math.round(bmr * factor);
  const offset = weightPaces[profile.weightPace ?? "MODERATE"].kcal;
  const targetKcal = maintenanceKcal + (gaining ? offset : losing ? -offset : 0);
  return targetKcal > 1200 && targetKcal <= 3500 ? { bmrKcal: Math.round(bmr), maintenanceKcal, targetKcal } : null;
}

// Initial planning estimate at the selected daily energy gap. Recompute from the current weight.
export function estimatedGoalDays(profile: Profile, energy: WeightEnergy | null): number | null {
  if (!energy || profile.goal === "maintain") return null;
  const remainingKg = profile.goal === "lose"
    ? profile.weight - profile.targetWeight
    : profile.targetWeight - profile.weight;
  if (remainingKg <= 0) return 0;
  const dailyGap = Math.abs(energy.targetKcal - energy.maintenanceKcal);
  if (dailyGap === 0) return null;
  const kcalPerKg = 7700;
  return remainingKg * kcalPerKg / dailyGap;
}
