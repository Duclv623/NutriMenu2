import type { Plan, UserData, PantryItem } from "../../types";
import { addDays, dateLabel, number, shoppingDetails } from "../../utils";
import {
  fingerprint,
  groupOf,
  groupSection,
  pantryKey,
  parseAmount,
  sections,
  type Section,
} from "./rules";

type LegacyRow = ReturnType<typeof shoppingDetails>["ingredients"][number];
export function shoppingKey(planId: string, version: number, row: LegacyRow) {
  const base = [planId, row.id, row.grams ?? "?"].join(":");
  if (!row.details.length) return base;
  const key = base + ":" + JSON.stringify([...row.details].sort());
  return key.length <= 200 ? key : base + "@v" + version;
}

type Part = {
  key: string;
  date: string;
  dish: string;
  amount: number | null;
  description: string;
  bought: boolean;
  estimated: boolean;
};
export type Row = {
  id: string;
  pantryKey: string;
  name: string;
  section: Section;
  unit: string;
  basis: string;
  parts: Part[];
  bought?: boolean;
  totalAmount?: number;
  purchaseAmount?: number | null;
  rounded?: boolean;
};
export const shortDate = (day: string) =>
  dateLabel(day, { day: "2-digit", month: "2-digit", year: "numeric" });
export function validDate(value: string | null): value is string {
  return (
    !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value
  );
}
const usablePlan = (p: Plan) =>
  !["INFEASIBLE", "UNKNOWN", "MODEL_INVALID"].includes(p.solverStatus);

export function selectDates(
  plans: Plan[],
  date: string,
  days: number,
  selected?: string | null,
) {
  const dates = Array.from({ length: days }, (_, index) =>
    addDays(date, index),
  );
  const missing: string[] = [];
  const included: Plan[] = [];
  for (const day of dates) {
    const options = plans.filter(
      (plan) => plan.date === day && usablePlan(plan),
    );
    const plan = options.find((p) => p.id === selected) ?? options[0];
    if (plan) included.push(plan);
    else missing.push(day);
  }
  const label =
    days === 1
      ? shortDate(date)
      : shortDate(date) + " – " + shortDate(dates[days - 1]);
  return { included, missing, label };
}

export const bought = (row: Row) => row.bought ?? row.parts.every((part) => part.bought);
const needed = (row: Row) =>
  bought(row) ? row.parts : row.parts.filter((part) => !part.bought);
export function amountText(value: number, unit: string) {
  return number(value, 3) + " " + unit;
}
export function purchaseAmount(row: Row) {
  if (row.section === "seasoning") return "";
  const parts = needed(row);
  if (!row.unit) return parts.map((part) => part.description).join(" + ");
  if (row.purchaseAmount !== undefined) {
    return row.purchaseAmount === null ? "" : (row.rounded ? "≈ " : "") + amountText(row.purchaseAmount, row.unit);
  }
  // Demo rows only. Avoid pushing exact multiples up by one step due to floating-point residue.
  const total = Number(
    parts.reduce((sum, part) => sum + (part.amount ?? 0), 0).toFixed(6),
  );
  const step =
    row.unit === "g"
      ? total < 50
        ? 5
        : sections[row.section].step
      : row.unit === "ml"
        ? 10
        : ["quả", "củ", "chiếc"].includes(row.unit)
          ? 1
          : 0;
  const rounded = step ? Math.ceil(total / step) * step : total;
  return (rounded !== total ? "≈ " : "") + amountText(rounded, row.unit);
}
export type ShoppingResponse = {
  included: Pick<Plan, "id" | "date">[];
  missing: string[];
  groups: { section: Section; label: string; rows: (Required<Omit<Row, "parts">> & {
    parts: (Omit<Part, "description"> & { description: string | null })[];
  })[] }[];
  total: number;
  done: number;
  remaining: number;
  mealCount: number;
  warnings: string[];
  estimated: boolean;
  hasSource: boolean;
  checked: string[];
  originalChecked: string[];
  pantry: PantryItem[];
};

export function displayShopping(result: ShoppingResponse, date: string, days: number) {
  const label = days === 1 ? shortDate(date) : shortDate(date) + " – " + shortDate(addDays(date, days - 1));
  const groups = result.groups.map(group => ({
    ...group,
    rows: group.rows.map(row => ({
      ...row,
      parts: row.parts.map(part => ({
        ...part,
        description: part.amount == null ? (part.description ?? "Chưa có định lượng") : amountText(part.amount, row.unit),
      })),
    })),
  }));
  return { ...result, groups, label, ...shoppingNotes(result.missing, result.warnings, result.estimated, result.hasSource, false) };
}

// Offline demo only. API pages always render the server summary.
export function buildShoppingList(
  data: UserData,
  date: string,
  days: number,
  selected: string | null,
  includeCompleted: boolean,
) {
  const range = selectDates(data.plans, date, days, selected);
  const rows = new Map<string, Row>();
  const warnings = new Set<string>();
  const pantry = new Set(data.pantry.map((i) => i.key));
  const completed = new Set(data.completedMeals);
  const checked = new Set(data.checkedShopping);
  const migrated = new Set(checked);
  let mealCount = 0;
  let hasSource = false;
  let estimated = false;
  for (const plan of range.included) {
    const skipped = new Set(plan.skippedItems?.map((i) => i.id));
    const items = plan.items.filter((i) => !skipped.has(i.id));
    const visible = items.filter(
      (i) =>
        includeCompleted ||
        !(i.completed || completed.has(plan.id + ":" + i.id)),
    );
    mealCount += visible.length;
    const summary = shoppingDetails({ ...plan, items: visible }, data.foods);
    for (const name of summary.incompleteFoods) warnings.add(name);

    // Convert matching full-day checks on the next write, including hidden completed meals.
    const all =
      visible.length === items.length
        ? summary
        : shoppingDetails({ ...plan, items }, data.foods);
    const legacy = new Set<string>();
    for (const i of all.ingredients) {
      const keys = [shoppingKey(plan.id, plan.version, i)];
      if (plan.version === 1) keys.push(plan.id + ":" + i.id);
      if (keys.some((k) => checked.has(k))) {
        legacy.add(i.id);
        keys.forEach((k) => migrated.delete(k));
      }
    }
    const shown = new Set(visible.map((i) => i.id));
    const prefix = plan.id + ":buy2:";
    const current = new Set<string>();
    for (const {
      item,
      food,
      ingredient: i,
      multiplier,
      estimated: estimate,
    } of all.lines) {
      const source = parseAmount(i.sourceAmountText);
      const countEggs = groupOf(i) === "EGG" && source?.unit === "quả";
      const raw =
        !countEggs &&
        i.grams != null &&
        Number.isFinite(i.grams) &&
        i.grams >= 0
          ? { value: i.grams, unit: "g" }
          : source;
      if (raw?.value === 0) continue;
      const unit = raw?.unit ?? "";
      const amount = raw ? raw.value * multiplier : null;
      const description =
        amount != null
          ? amountText(amount, unit)
          : (i.sourceAmountText || "Chưa có định lượng") +
            (multiplier === 1 ? "" : " × " + number(multiplier, 3));
      const basis = estimate
        ? food.cookingIngredients!.basis
        : (food.ingredientBasis ?? "raw");
      const id = JSON.stringify([i.id, basis, unit]);
      const key =
        prefix +
        fingerprint(
          JSON.stringify([item.id, item.dishId, id, amount ?? description]),
        );
      current.add(key);
      if (legacy.has(i.id)) migrated.add(key);
      if (!shown.has(item.id)) continue;
      if (!raw || raw.value < 0) warnings.add(food.name);
      if (estimate) estimated = true;
      if (basis === "source" || basis === "image") hasSource = true;
      const stockKey = pantryKey(i);
      if (pantry.has(stockKey)) continue;
      const row = rows.get(id) ?? {
        id,
        pantryKey: stockKey,
        name: i.name,
        section: groupSection[groupOf(i)] ?? "other",
        unit,
        basis,
        parts: [] as Part[],
      };
      row.parts.push({
        key,
        dish: food.name,
        date: plan.date,
        amount,
        description,
        bought: migrated.has(key),
        estimated: estimate,
      });
      rows.set(id, row);
    }
    // Only discard obsolete per-item checks for plans actually loaded in this range.
    for (const key of migrated)
      if (key.startsWith(prefix) && !current.has(key)) migrated.delete(key);
  }
  const list = [...rows.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "vi"),
  );
  const groups = (Object.keys(sections) as Section[])
    .map((section) => ({
      section,
      label: sections[section].label,
      rows: list.filter((r) => r.section === section),
    }))
    .filter((g) => g.rows.length);
  const done = list.filter(bought).length;
  return {
    ...range, groups, done, total: list.length, remaining: list.length - done,
    checked: [...migrated], warnings: [...warnings], mealCount,
    ...shoppingNotes(range.missing, [...warnings], estimated, hasSource, range.included.some(p => p.dataMode === "demo")),
  };
}

function shoppingNotes(missing: string[], warnings: string[], estimated: boolean, hasSource: boolean, demo: boolean) {
  const notes: string[] = [];
  if (missing.length)
    notes.push(
      "Chưa có thực đơn ngày " + missing.map(shortDate).join(", ") + ".",
    );
  if (warnings.length)
    notes.push(
      "Cần kiểm tra thêm nguyên liệu và định lượng của " +
        [...warnings].join(", ") +
        ".",
    );
  const hints: string[] = [];
  if (estimated)
    hints.push("(*) Lượng ước tính theo hướng dẫn nấu cho từng khẩu phần.");
  if (hasSource)
    hints.push(
      "Kiểm tra trạng thái sống/chín của nguyên liệu theo ảnh nguồn trước khi mua.",
    );
  if (demo)
    hints.push(
      "Dữ liệu minh họa. Cơm chín được giữ nguyên, không quy đổi sang gạo sống.",
    );
  return { hints, notes: [...notes, ...hints] };
}

export function changeChecks(checked: string[], rows: Row[], value: boolean) {
  const next = new Set(checked);
  for (const row of rows)
    for (const part of row.parts) {
      if (value) next.add(part.key);
      else next.delete(part.key);
    }
  return [...next];
}

export function exportShopping(summary: ReturnType<typeof buildShoppingList> | ReturnType<typeof displayShopping>) {
  const lines = ["DANH SÁCH ĐI CHỢ", summary.label];
  for (const { section, label, rows } of summary.groups) {
    const open = rows.filter((row) => !bought(row));
    if (!open.length) continue;
    lines.push("", label.toLocaleUpperCase("vi"));
    for (const row of open) {
      const amount = purchaseAmount(row);
      const marker = needed(row).some((p) => p.estimated) ? " *" : "";
      const basis =
        row.basis === "cooked"
          ? " (đã nấu)"
          : row.basis === "source" || row.basis === "image"
            ? " (theo nguồn)"
            : "";
      lines.push(
        "☐ " +
          row.name +
          (section === "seasoning" ? "" : basis) +
          marker +
          (amount ? " — " + amount : ""),
      );
    }
  }
  return [
    ...lines,
    "",
    "Còn " + summary.remaining + " mục cần mua.",
    ...summary.notes,
  ].join("\n");
}
