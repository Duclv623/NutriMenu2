import { describe, expect, it } from "vitest";
import { initialProfile } from "../data/seed";
import { estimateWeightEnergy, estimatedGoalDays } from "../features/profile/services/weightManagement";

const profile = { ...initialProfile, age: 40, gender: "male", height: 169, weight: 70, activityLevel: "light", goal: "lose", targetWeight: 62 };

describe("Harris–Benedict weight-management preview", () => {
  it.each([
    ["GRADUAL", 1906, 2506], ["MODERATE", 1806, 2606], ["STRONG", 1706, 2706],
  ] as const)("applies %s once to estimated maintenance", (weightPace, loss, gain) => {
    expect(estimateWeightEnergy({ ...profile, weightPace })).toEqual({ bmrKcal: 1604, maintenanceKcal: 2206, targetKcal: loss });
    expect(estimateWeightEnergy({ ...profile, weightPace, goal: "gain", targetWeight: 75 })?.targetKcal).toBe(gain);
  });
  it("uses the latest profile weight, with maintenance once the goal is reached", () => {
    expect(estimateWeightEnergy({ ...profile, weight: 68.8 })?.targetKcal).toBe(1783);
    expect(estimateWeightEnergy({ ...profile, targetWeight: 70 })?.targetKcal).toBe(2206);
    expect(estimateWeightEnergy({ ...profile, gender: "female" })?.maintenanceKcal).toBe(1994);
    expect(estimateWeightEnergy({ ...profile, goal: "maintain" })?.targetKcal).toBe(2206);
    expect(estimateWeightEnergy({ ...profile, gender: "other" })).toBeNull();
  });
  it("estimates remaining time from the daily energy gap for gain and loss", () => {
    const gain = { ...profile, goal: "gain", targetWeight: 72 };
    expect(estimatedGoalDays(gain, estimateWeightEnergy(gain))).toBe(38.5);
    expect(estimatedGoalDays(profile, estimateWeightEnergy(profile))).toBe(154);
    const updated = { ...profile, weight: 68.8 };
    expect(estimatedGoalDays(updated, estimateWeightEnergy(updated))).toBeCloseTo(130.9);
  });
  it("ends the estimate at the goal and omits it for maintenance or an unavailable target", () => {
    const reached = { ...profile, weight: 62 };
    const maintained = { ...profile, goal: "maintain" };
    expect(estimatedGoalDays(reached, estimateWeightEnergy(reached))).toBe(0);
    expect(estimatedGoalDays(maintained, estimateWeightEnergy(maintained))).toBeNull();
    expect(estimatedGoalDays(profile, null)).toBeNull();
  });
});
