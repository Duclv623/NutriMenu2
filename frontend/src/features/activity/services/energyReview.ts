import type { CheckIn } from "../../../types";
import { addDays } from "../../../utils";

export function reviewStage(start: string | null | undefined, today: string) {
  if (!start || today < addDays(start, 14)) return null;
  return today >= addDays(start, 28) ? "due" : "reminder";
}

// Average each day first so extra measurements on one date do not bias either week.
export function energyReview(entries: CheckIn[], start: string | null | undefined, today: string) {
  const stage = reviewStage(start, today);
  if (!start || !stage) return null;
  const firstEnd = addDays(start, 6);
  const recentStart = addDays(today, -6);
  const byDate = new Map<string, { sum: number; count: number }>();
  let latest: CheckIn | undefined;
  for (const entry of entries) {
    if (entry.date < start || entry.date > today || !(entry.weight >= 20 && entry.weight <= 400)) continue;
    const day = byDate.get(entry.date) ?? { sum: 0, count: 0 };
    day.sum += entry.weight;
    day.count++;
    byDate.set(entry.date, day);
    if (!latest || entry.date >= latest.date) latest = entry;
  }
  const first: number[] = [], recent: number[] = [];
  for (const [date, day] of byDate) {
    if (date <= firstEnd) first.push(day.sum / day.count);
    if (date >= recentStart) recent.push(day.sum / day.count);
  }
  const mean = (values: number[]) => values.length < 2 ? null : values.reduce((a, b) => a + b, 0) / values.length;
  return {
    overdue: stage === "due", first: mean(first), recent: mean(recent),
    latest: latest ?? null,
    firstEnd, recentStart,
  };
}
