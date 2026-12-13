import { describe, expect, it } from "vitest";
import { energyReview } from "../features/activity/services/energyReview";
import { addDays } from "../utils";

const start = "2026-01-26";
const entry = (day: number, weight: number) => ({
  id: String(day) + "-" + weight, date: addDays(start, day), weight, note: "",
});

describe("weight review", () => {
  it("waits for 14 full days, highlights day 28 and skips legacy profiles", () => {
    const review = (day: number) => energyReview([], start, addDays(start, day));
    expect(energyReview([], null, addDays(start, 40))).toBeNull();
    expect(review(13)).toBeNull();
    expect(review(14)?.overdue).toBe(false);
    expect(review(27)?.overdue).toBe(false);
    expect(review(28)?.overdue).toBe(true);
  });

  it("averages days equally, excludes gap and future dates and picks the last entry on the latest date", () => {
    const latest = entry(28, 66);
    const entries = [entry(-1, 80), entry(0, 70), entry(0, 74), entry(6, 70), entry(7, 99),
      entry(21, 90), entry(28, 68), latest, entry(22, 69), entry(29, 81)];
    expect(energyReview(entries, start, addDays(start, 28))).toMatchObject({
      first: 71, recent: 68, latest, firstEnd: "2026-02-01", recentStart: "2026-02-17",
    });
  });

  it("requires two distinct dates per week but still lets the user preview their last measurement this cycle", () => {
    const entries = [entry(2, 70), entry(2, 71), entry(8, 69), entry(8, 68)];
    expect(energyReview(entries, start, addDays(start, 14))).toMatchObject({ first: null, recent: null });
    expect(energyReview(entries, start, addDays(start, 15))?.latest).toEqual(entry(8, 68));
    expect(energyReview([entry(-1, 70)], start, addDays(start, 15))?.latest).toBeNull();
  });
});
