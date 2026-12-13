import { describe, expect, it } from "vitest";
import { initialProfile } from "../data/seed";
import { demoPaceOption, estimateWeightEnergy, estimatedGoalDays } from "../features/profile/services/weightManagement";
import { demoReply } from "../features/chatbot/services/chatService";

const profile = { ...initialProfile, age: 40, gender: "male", height: 169, weight: 70, unintentionalWeightLoss: false, activityLevel: "light", goal: "lose", targetWeight: 62 };

describe("Harris–Benedict weight-management preview", () => {
  it("preserves the fixed formula in demo and shows the saved energy in chat", () => {
    expect(estimateWeightEnergy({ ...profile, energyFormula: "FIXED_V1" })?.targetKcal).toBe(1806);
    const chat = { id: "demo", title: "", messages: [], updatedAt: "" };
    const question = "Mỗi ngày nên ăn bao nhiêu kcal?";
    expect(demoReply(question, chat, profile).answer).toContain("1875 kcal/ngày");
    expect(demoReply(question, chat, { ...profile, stableType2Only: false }).answer).not.toContain("1875");
    expect(demoReply("Tổng calo cả ngày trong thực đơn bao nhiêu?", chat, profile).answer).not.toContain("1875");
  });
  it("uses the capped gap for time and withholds unreviewed gain", () => {
    const option = demoPaceOption({ ...profile, weight: 100, activityLevel: "active" }, "STRONG");
    expect(option).toMatchObject({ adjustmentKcal: -500, nominalPercent: 20, capped: true, days: 38 * 7700 / 500 });
    const gain = { ...profile, goal: "gain", targetWeight: 75, unintentionalWeightLoss: true };
    expect(estimateWeightEnergy(gain)).toBeNull();
    expect(estimateWeightEnergy({ ...gain, gainReviewConfirmed: true })?.targetKcal).toBe(2427);
    expect(estimateWeightEnergy({ ...gain, gainReviewConfirmed: true, weight: 45 })).toBeNull();
  });
  it.each([
    ["GRADUAL", 1985, 2316], ["MODERATE", 1875, 2427], ["STRONG", 1765, 2537],
  ] as const)("applies %s once to estimated maintenance", (weightPace, loss, gain) => {
    expect(estimateWeightEnergy({ ...profile, weightPace })).toEqual({ bmrKcal: 1604, maintenanceKcal: 2206, targetKcal: loss });
    expect(estimateWeightEnergy({ ...profile, weightPace, goal: "gain", targetWeight: 75 })?.targetKcal).toBe(gain);
  });
  it("uses the latest profile weight, with maintenance once the goal is reached", () => {
    expect(estimateWeightEnergy({ ...profile, weight: 68.8 })?.targetKcal).toBe(1856);
    expect(estimateWeightEnergy({ ...profile, targetWeight: 70 })?.targetKcal).toBe(2206);
    expect(estimateWeightEnergy({ ...profile, gender: "female" })?.maintenanceKcal).toBe(1994);
    expect(estimateWeightEnergy({ ...profile, goal: "maintain" })?.targetKcal).toBe(2206);
    expect(estimateWeightEnergy({ ...profile, gender: "other" })).toBeNull();
  });
  it("estimates remaining time from the daily energy gap for gain and loss", () => {
    const gain = { ...profile, goal: "gain", targetWeight: 72 };
    expect(estimatedGoalDays(gain, estimateWeightEnergy(gain))).toBeCloseTo(15400 / 221);
    expect(estimatedGoalDays(profile, estimateWeightEnergy(profile))).toBeCloseTo(61600 / 331);
    const updated = { ...profile, weight: 68.8 };
    expect(estimatedGoalDays(updated, estimateWeightEnergy(updated))).toBeCloseTo(6.8 * 7700 / 327);
  });
  it("ends the estimate at the goal and omits it for maintenance or an unavailable target", () => {
    const reached = { ...profile, weight: 62 };
    const maintained = { ...profile, goal: "maintain" };
    expect(estimatedGoalDays(reached, estimateWeightEnergy(reached))).toBe(0);
    expect(estimatedGoalDays(maintained, estimateWeightEnergy(maintained))).toBeNull();
    expect(estimatedGoalDays(profile, null)).toBeNull();
  });
});
