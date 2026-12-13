import { json, request } from "../../../lib/api";
import type { Profile, WeightPace, WeightEnergy } from "../../../types";

export type PaceOption = {
  pace: WeightPace;
  energy: WeightEnergy | null;
  days: number | null;
  nominalPercent: number;
  adjustmentKcal: number;
  limitKcal: number;
  capped: boolean;
  unavailableReason: string | null;
};
export type ProfileUpdate = Profile & { acceptPercentageFormula?: boolean; restartEnergyReview?: boolean };
export const profileService = {
  preview: (body: string, signal: AbortSignal) =>
    request<{ bmi: number | null; options: PaceOption[]; legacyOptions: PaceOption[] }>(
      "/me/profile/preview", { method: "POST", body, signal }),
  get: () => request<Profile>("/me/profile"),
  save: ({ weightEnergy, mealProfileIssue, energyFormula, energyReviewStartedOn, ...input }: ProfileUpdate) =>
    request<Profile>("/me/profile", { method: "PUT", body: json(input) }),
};
