import type { Profile, WeightEnergy, WeightPace } from "../../../types";
import type { PaceOption } from "./profileService";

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
  GRADUAL: { label: "Dần dần", lose: 10, gain: 5, limit: 300 },
  MODERATE: { label: "Vừa phải", lose: 15, gain: 10, limit: 400 },
  STRONG: { label: "Nhanh hơn", lose: 20, gain: 15, limit: 500 },
} satisfies Record<WeightPace, { label: string; lose: number; gain: number; limit: number }>;

const activityFactors: Record<string, number> = {
  sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9,
};

// Offline demo only. User Service supplies both draft and saved estimates in API mode.
export function estimateWeightEnergy(profile: Profile): WeightEnergy | null {
  if (!profile.confirmed || !profile.stableType2Only) return null;
  return demoPaceOption(profile, profile.weightPace ?? "MODERATE").energy;
}

export function demoPaceOption(profile: Profile, pace: WeightPace): PaceOption {
  const { age, height, weight, gender, activityLevel, goal, targetWeight } = profile;
  const factor = activityFactors[activityLevel];
  const settings = weightPaces[pace];
  const unavailable = (unavailableReason: string): PaceOption => ({
    pace, energy: null, days: null, nominalPercent: 0, adjustmentKcal: 0, limitKcal: 0, capped: false, unavailableReason,
  });
  if (age < 18 || age > 120 || height < 80 || height > 250 || weight < 20 || weight > 400 || !factor || !["male", "female"].includes(gender)
    || !["lose", "gain", "maintain"].includes(goal) || profile.pregnant || profile.specialDiet)
    return unavailable("Hồ sơ chưa đủ thông tin hoặc ngoài phạm vi hỗ trợ.");
  const losing = goal === "lose" && weight > targetWeight;
  const gaining = goal === "gain" && weight < targetWeight;
  const legacy = profile.energyFormula === "FIXED_V1";
  const bmi = weight * 10000 / (height * height);
  if (goal !== "maintain" && !(targetWeight >= 20 && targetWeight <= 400)) return unavailable("Hãy nhập cân nặng mục tiêu.");
  if (bmi < 16) return unavailable("Với BMI dưới 16, hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng.");
  if (losing && targetWeight * 10000 / (height * height) < 18.5)
    return unavailable("Mục tiêu giảm cân dẫn đến BMI dưới 18,5.");
  if (gaining && (!legacy || bmi < 18.5) && profile.unintentionalWeightLoss == null)
    return unavailable("Hãy cho biết bạn có sụt cân ngoài ý muốn hay không.");
  if (gaining && (bmi < 18.5 || profile.unintentionalWeightLoss) && !profile.gainReviewConfirmed)
    return unavailable("Hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng và xác nhận trước khi lập kế hoạch tăng cân.");
  const bmr = gender === "male"
    ? 66.47 + 13.75 * weight + 5.003 * height - 6.755 * age
    : 655.1 + 9.563 * weight + 1.85 * height - 4.676 * age;
  const maintenanceKcal = Math.round(bmr * factor);
  const nominalPercent = legacy ? 0 : gaining ? settings.gain : losing ? settings.lose : 0;
  const raw = legacy ? settings.limit : Math.round(maintenanceKcal * nominalPercent / 100);
  const adjustmentKcal = (gaining ? 1 : losing ? -1 : 0) * Math.min(raw, settings.limit);
  const targetKcal = maintenanceKcal + adjustmentKcal;
  const energy = targetKcal > 1200 && targetKcal <= 3500 ? { bmrKcal: Math.round(bmr), maintenanceKcal, targetKcal } : null;
  return {
    pace, energy, days: estimatedGoalDays(profile, energy), nominalPercent, adjustmentKcal, limitKcal: settings.limit,
    capped: !legacy && raw >= settings.limit,
    unavailableReason: energy ? null : "Mức năng lượng ngoài phạm vi hỗ trợ (trên 1.200 đến 3.500 kcal/ngày).",
  };
}

export function demoReviewChanged(previous: Profile, next: Profile) {
  const fields: (keyof Profile)[] = ["age", "gender", "height", "weight", "targetWeight", "goal", "activityLevel",
    "weightPace", "pregnant", "specialDiet", "stableType2Only", "confirmed", "unintentionalWeightLoss", "gainReviewConfirmed"];
  return fields.some(key => previous[key] !== next[key]);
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
