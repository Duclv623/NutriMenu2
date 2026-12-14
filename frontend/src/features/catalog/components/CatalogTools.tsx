import { foodService } from "../services/foodService";
import { formatDishGi, isListedFood, supportsFoodPreferences } from "../utils/catalogSelection";
import { useState } from "react";
import type { Food } from "../../../types";
import { API_MODE } from "../../../lib/config";
import { callService } from "../../../lib/serviceActions";
import { useApp } from "../../../store/UserDataProvider";
import { number } from "../../../utils";
import { Alert, Button, Empty } from "../../../components/common/ui";
import { asObject, serviceLabel } from "../../../components/common/ServiceAction";

export function useFoodPreference() {
  const { userData, update, toast } = useApp();
  const [pending, setPending] = useState<string[]>([]);
  async function toggle(food: Food, preference: "favorite" | "dislike") {
    if (!supportsFoodPreferences(food) || pending.includes(food.id)) return;
    const selected = preference === "favorite"
      ? userData.favorites.includes(food.id)
      : !!userData.disliked?.includes(food.id);
    setPending((list) => [...list, food.id]);
    try {
      if (API_MODE === "api") {
        if (preference === "dislike") {
          await callService("catalog", selected ? "DELETE" : "POST", "users/me/dishes/{id}/dislike", { ids: { id: food.id } });
        } else {
          await foodService.favorite(food.id, !selected);
        }
      }
      update((state) => {
        const favorites = state.favorites.filter((id) => id !== food.id);
        const disliked = (state.disliked || []).filter((id) => id !== food.id);
        return {
          ...state,
          favorites:
            preference === "favorite" && !selected ? [...favorites, food.id] : favorites,
          disliked:
            preference === "dislike" && !selected ? [...disliked, food.id] : disliked,
        };
      });
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setPending((list) => list.filter((id) => id !== food.id));
    }
  }
  return { pending, toggle };
}

const formatted = (value: unknown, unit = "") =>
  typeof value === "number" ? number(value, 1) + (unit ? " " + unit : "") : "—";
const nutritionFields = [
  ["netCarbG", "Carbs thuần", "g"],
  ["proteinG", "Đạm", "g"],
  ["fatG", "Chất béo", "g"],
  ["fiberG", "Chất xơ", "g"],
  ["sodiumMg", "Natri", "mg"],
] as const;

export function ServingResult({ value }: { value: unknown }) {
  if (!asObject(value)) return <Alert error>Chưa có dữ liệu khẩu phần.</Alert>;
  const ingredients = Array.isArray(value.adjustedIngredients)
    ? value.adjustedIngredients.filter(asObject)
    : [];
  return (
    <>
      <h3>{formatted(value.adjustedCookedWeightG, "g")} sau chế biến</h3>
      {typeof value.adjustedHouseholdLabel === "string" && (
        <p>{value.adjustedHouseholdLabel}</p>
      )}
      <dl className="service-result-fields">
        {[
          ["caloriesKcal", "Năng lượng", "kcal"] as const,
          ...nutritionFields,
          ["adjustedGlycemicLoad", "GL", ""] as const,
        ].map(([key, label, unit]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{formatted(value[key], unit)}</dd>
          </div>
        ))}
      </dl>
      {typeof value.medicalWarningMessage === "string" &&
        value.medicalWarningMessage && (
          <Alert>{value.medicalWarningMessage}</Alert>
        )}
      {!!ingredients.length && (
        <div className="ingredient-list">
          {ingredients.map((item, index) => (
            <div key={String(item.ingredientId ?? index)}>
              <span>{String(item.ingredientNameVi)}</span>
              <strong>{formatted(item.rawWeightG, "g sống")}</strong>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function SafetyResult({ value }: { value: unknown }) {
  if (!asObject(value)) return <Alert error>Chưa có kết quả đối chiếu.</Alert>;
  const passed = (value.isSafeForPatient ?? value.safeForPatient) === true;
  return (
    <Alert error={!passed}>
      <strong>
        {passed
          ? "Chưa thấy xung đột theo dữ liệu hiện có."
          : "Có điểm cần kiểm tra với hồ sơ của bạn."}
      </strong>
      {Array.isArray(value.detailedWarnings) &&
        value.detailedWarnings.map((warning) => (
          <p key={String(warning)}>{String(warning)}</p>
        ))}
      {Array.isArray(value.conflictingTags) &&
        !!value.conflictingTags.length && (
          <p>
            Nhãn xung đột{" "}
            {value.conflictingTags
              .map((tag) => serviceLabel(String(tag)))
              .join(", ")}
          </p>
        )}
      {Array.isArray(value.cookingAdjustmentTips) &&
        value.cookingAdjustmentTips.map((tip) => (
          <p key={String(tip)}>{String(tip)}</p>
        ))}
    </Alert>
  );
}

export function AlternativesResult({
  value,
  onSelect,
}: {
  value: unknown;
  onSelect: (id: string) => void;
}) {
  const { userData } = useApp();
  const listed = new Set(userData.foods.filter(isListedFood).map(food => food.id));
  const rows = Array.isArray(value) ? value.filter(asObject).filter(row => listed.has(String(row.id))) : [];
  if (!rows.length) return <Empty title="Chưa có món tương đương" />;
  return (
    <div className="workflow-result-list">
      {rows.map((row) => (
        <Button
          key={String(row.id)}
          variant="secondary"
          onClick={() => onSelect(String(row.id))}
        >
          {String(row.nameVi)}
        </Button>
      ))}
    </div>
  );
}

export function ComparisonResult({ value }: { value: unknown }) {
  if (!asObject(value) || !asObject(value.dish1) || !asObject(value.dish2))
    return <Alert error>Chưa có kết quả so sánh.</Alert>;
  const dishes = [value.dish1, value.dish2];
  return (
    <>
      <div className="workflow-comparison">
        {dishes.map((dish) => (
          <section className="workflow-panel panel stack" key={String(dish.id)}>
            <h3>{String(dish.nameVi)}</h3>
            <dl className="service-result-fields">
              {[
                ["energyKcal", "Năng lượng", "kcal"] as const,
                ...nutritionFields,
                ["estimatedGi", "GI", ""] as const,
                ["glycemicLoad", "GL", ""] as const,
              ].map(([key, label, unit]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{key === "estimatedGi"
                    ? formatDishGi(dish[key], dish.giModeled === true)
                    : formatted(dish[key], unit)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      {typeof value.comparisonSummaryVi === "string" && (
        <p>{value.comparisonSummaryVi}</p>
      )}
    </>
  );
}
