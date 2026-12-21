import { Button } from "../../../components/common/ui";
import { dateLabel } from "../../../utils";
import type { RepeatConfirmation } from "../services/mealPlanService";

const shortDate = (day: string) => dateLabel(day, { day: "2-digit", month: "2-digit", year: "numeric" });

export function repeatLabel(repeat: RepeatConfirmation) {
  return repeat.occurrences.map(row =>
    (row.completed ? "Đã ăn " : "Có trong thực đơn ") + shortDate(row.date),
  ).join(" · ");
}

export function RepeatNotice({ repeat, name, confirmed, disabled, onAccept, onCancel }: {
  repeat: RepeatConfirmation;
  name: string;
  confirmed?: boolean;
  disabled?: boolean;
  onAccept: () => void;
  onCancel: () => void;
}) {
  return (
    <section className="repeat-notice" aria-label="Xác nhận ăn lại" aria-live="polite">
      <strong>{name} · {shortDate(repeat.date)}</strong>
      <p>{repeatLabel(repeat)}</p>
      {confirmed ? (
        <p>Đã xác nhận ăn lại cho riêng ngày này.</p>
      ) : (
        <>
          <p>Bạn muốn chọn lại món này cho ngày {shortDate(repeat.date)}?</p>
          <div className="actions">
            <Button type="button" disabled={disabled} variant="secondary" onClick={onCancel}>Chọn món khác</Button>
            <Button type="button" disabled={disabled} onClick={onAccept}>Vẫn chọn món này</Button>
          </div>
        </>
      )}
    </section>
  );
}
