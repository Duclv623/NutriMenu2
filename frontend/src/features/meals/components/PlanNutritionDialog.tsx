import { useCallback } from "react";
import { asObject } from "../../../components/common/ServiceAction";
import { Alert, Button, Modal } from "../../../components/common/ui";
import { callService, MEAL_PLANS } from "../../../lib/serviceActions";
import { useApiResource } from "../../../lib/useApiResource";
import type { Plan } from "../../../types";
import { CARBS_LABEL, dateLabel, number } from "../../../utils";

const nutrients = [
  ["actualCaloriesKcal", "Năng lượng", "kcal"],
  ["actualNetCarbG", CARBS_LABEL, "g"],
  ["actualProteinG", "Đạm", "g"],
  ["actualFatG", "Chất béo", "g"],
  ["actualFiberG", "Chất xơ", "g"],
  ["actualSodiumMg", "Natri", "mg"],
  ["actualCholesterolMg", "Cholesterol", "mg"],
  ["actualTotalGl", "Tải lượng đường huyết", ""],
] as const;

export function PlanNutritionDialog({
  plan,
  onClose,
}: {
  plan: Plan;
  onClose: () => void;
}) {
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await callService("optimizer", "GET", MEAL_PLANS + "/{id}", {
      ids: { id: plan.id },
      signal,
    });
    if (!asObject(result)) throw new Error("Chưa có số liệu dinh dưỡng.");
    return result;
  }, [plan.id]);
  const { data, error, retry } = useApiResource(load);

  return (
    <Modal title="Chi tiết dinh dưỡng" onClose={onClose} wide>
      <p>{dateLabel(plan.date)}</p>
      {error ? (
        <Alert error>
          {error} <Button onClick={retry} variant="secondary">Thử lại</Button>
        </Alert>
      ) : data ? (
        <dl className="service-result-fields" aria-live="polite">
          {nutrients.map(([key, label, unit]) => {
            const amount = data[key];
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {typeof amount === "number"
                    ? [number(amount, 1), unit].filter(Boolean).join(" ")
                    : "—"}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p role="status">Đang tải số liệu dinh dưỡng…</p>
      )}
    </Modal>
  );
}
