import { MEAL_PLANS, serviceAction } from "../../../lib/serviceActions";
import type { Plan } from "../../../types";
import { CARBS_LABEL, dateLabel, number } from "../../../utils";
import { ServiceActionDialog, asObject } from "../../../components/common/ServiceAction";
import { Alert } from "../../../components/common/ui";

export type PlanTool =
  | { kind: "rate" }
  | { kind: "nutrition" };

export function PlanToolDialog({
  tool,
  plan,
  onClose,
}: {
  tool: PlanTool;
  plan?: Plan;
  onClose: () => void;
}) {
  if (!plan) return null;
  const fixed: Record<string, string> = { "{id}": plan.id };
  if (tool.kind === "nutrition") {
    const action = serviceAction("optimizer", "GET", MEAL_PLANS + "/{id}");
    return (
      <ServiceActionDialog
        action={{ ...action, label: "Chi tiết dinh dưỡng" }}
        fixed={fixed}
        onClose={onClose}
        submitLabel="Xem số liệu"
        description={<p>{dateLabel(plan.date)}</p>}
        renderResult={(value) => {
          if (!asObject(value))
            return <Alert error>Chưa có số liệu dinh dưỡng.</Alert>;
          const nutrients = [
            ["actualCaloriesKcal", "Năng lượng", "kcal"],
            ["actualNetCarbG", CARBS_LABEL, "g"],
            ["actualProteinG", "Đạm", "g"],
            ["actualFatG", "Chất béo", "g"],
            ["actualFiberG", "Chất xơ", "g"],
            ["actualSodiumMg", "Natri", "mg"],
            ["actualCholesterolMg", "Cholesterol", "mg"],
            ["actualTotalGl", "Tải lượng đường huyết", ""],
          ];
          return (
            <dl className="service-result-fields">
              {nutrients.map(([key, label, unit]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {typeof value[key] === "number"
                      ? [number(value[key], 1), unit].filter(Boolean).join(" ")
                      : "—"}
                  </dd>
                </div>
              ))}
            </dl>
          );
        }}
      />
    );
  }
  return (
      <ServiceActionDialog
        action={serviceAction("optimizer", "POST", MEAL_PLANS + "/{id}/rate")}
        onClose={onClose}
        fixed={fixed}
        initial={{
          rating: String(plan.rating ?? 5),
          feedback: plan.feedback || "",
        }}
        renderResult={() => <p>Đã lưu đánh giá.</p>}
      />
    );
}
