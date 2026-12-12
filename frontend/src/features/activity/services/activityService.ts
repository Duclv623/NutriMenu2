import { json, request } from "../../../lib/api";
import type { CheckIn, PantryItem } from "../../../types";

export const activityService = {
  pantry: () => request<PantryItem[]>("/me/pantry"),
  setPantry: (item: PantryItem, stocked: boolean) =>
    request<void>("/me/pantry/" + encodeURIComponent(item.key), stocked
      ? { method: "PUT", body: json({ name: item.name }) }
      : { method: "DELETE" }),
  getShopping: () => request<string[]>("/me/shopping-list"),
  getCheckIns: () => request<CheckIn[]>("/me/check-ins"),
  checkIn: (entry: CheckIn) =>
    request<CheckIn>("/me/check-ins", { method: "POST", body: json(entry) }),
  deleteCheckIn: (id: string) =>
    request<void>(`/me/check-ins/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  shopping: (checkedIds: string[]) =>
    request<void>("/me/shopping-list", {
      method: "PUT",
      body: json({ checkedIds }),
    }),
};
