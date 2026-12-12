import { json, request } from "../../../lib/api";
import type { Profile, WeightPace, WeightEnergy } from "../../../types";

export type PaceOption = { pace: WeightPace; energy: WeightEnergy | null; days: number | null };
export const profileService = {
  preview: (body: string, signal: AbortSignal) =>
    request<{ bmi: number | null; options: PaceOption[] }>("/me/profile/preview", { method: "POST", body, signal }),
  get: () => request<Profile>("/me/profile"),
  save: (profile: Profile) => request<Profile>("/me/profile", { method: "PUT", body: json(profile) }),
};
