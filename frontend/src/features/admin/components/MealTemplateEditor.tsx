import { useCallback, useEffect, useState } from "react";
import { usePageQuery } from "../../../lib/usePageQuery";
import { ENERGY_BANDS } from "../../meals/services/energyBands";
import { ActionForm, asObject, serviceLabel } from "../../../components/common/ServiceAction";
import { Alert, Button, Loading } from "../../../components/common/ui";
import { callService, type Action } from "../../../lib/serviceActions";
import { useApiResource } from "../../../lib/useApiResource";

type Template = Record<string, unknown> & {
  id: number; mealSlot: string;
  preferredEnergyShare?: { minPct: number; maxPct: number };
};

export function MealTemplateEditor({ action }: { action: Action }) {
  const { params, change } = usePageQuery();
  const code = params.get("template")?.trim().slice(0, 100) || "STANDARD_4_MEALS";
  const [draft, setDraft] = useState(code);
  useEffect(() => setDraft(code), [code]);
  const band = ENERGY_BANDS.find(b => b.template === code);
  const load = useCallback((signal: AbortSignal) =>
    callService<Template[]>("optimizer", "GET", "admin/optimizer/meal-templates", {
      query: { templateCode: code }, signal,
    }), [code]);
  const { data, error, retry } = useApiResource(load);

  return (
    <div className="stack">
      <form className="actions" onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() === code) retry();
        else change({ template: draft.trim(), slot: null });
      }}>
        <label>
          Mã mẫu thực đơn
          <input required list="meal-template-codes" value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <datalist id="meal-template-codes">
          {ENERGY_BANDS.map(b => (
            <option key={b.template} value={b.template}>{b.meals.length} bữa · {b.min}–{b.max} kcal</option>
          ))}
        </datalist>
        <Button type="submit" variant="secondary" disabled={!draft.trim()}>Tải mẫu</Button>
      </form>
      <div hidden={draft.trim() !== code}>
        {band && <p>{band.min}–{band.max} kcal · {band.meals.length} bữa/ngày · {band.macros}</p>}
        {error ? <Alert error>{error}</Alert> :
        !data ? <Loading /> :
        !data.length ? <Alert>Không tìm thấy bữa ăn trong mẫu này.</Alert> :
        <TemplateFields key={code} action={action} templates={data} />}
      </div>
    </div>
  );
}

function TemplateFields({ action, templates }: { action: Action; templates: Template[] }) {
  const [rows, setRows] = useState(templates);
  const { params, change } = usePageQuery();
  const id = params.get("slot") ?? "";
  const row = rows.find((entry) => String(entry.id) === id);
  return (
    <div className="stack">
      <section aria-label="Khoảng năng lượng ưu tiên">
        <h3>Phân bổ năng lượng thực đơn cá nhân</h3>
        <p>Khoảng ưu tiên tính theo tổng năng lượng thực tế của ngày. Mỗi bữa có thể lệch khoảng này.</p>
        <ul>
          {rows.map(({ id, mealSlot, preferredEnergyShare: range }) => range && (
            <li key={id}>{serviceLabel(mealSlot)} · <strong>{range.minPct}–{range.maxPct}%</strong></li>
          ))}
        </ul>
      </section>
      <label>
        Bữa cần sửa
        <select value={id} onChange={(event) => change({ slot: event.target.value })}>
          <option value="">Chọn bữa ăn</option>
          {rows.map((entry) => (
            <option key={entry.id} value={entry.id}>{serviceLabel(entry.mealSlot)} (ID {entry.id})</option>
          ))}
        </select>
      </label>
      {row && (
        <ActionForm
          key={id}
          action={action}
          fixed={{ "{id}": id }}
          initial={Object.fromEntries(action.fields.filter(field => field.name !== "{id}")
            .map(({ name }) => [name, String(row[name] ?? "")]))}
          description={<p>Trường “Tỷ lệ năng lượng (%)” được giữ để tương thích với mẫu cũ. Thay đổi trường này không ảnh hưởng đến các khoảng ưu tiên của thực đơn cá nhân mới.</p>}
          submitLabel="Lưu cấu trúc bữa ăn"
          onSuccess={(saved) => {
            if (asObject(saved) && saved.id === row.id) {
              setRows(current => current.map(entry => entry.id === row.id ? { ...entry, ...saved } : entry));
            }
          }}
          renderResult={() => <p>Đã lưu cấu trúc bữa ăn.</p>}
        />
      )}
    </div>
  );
}
