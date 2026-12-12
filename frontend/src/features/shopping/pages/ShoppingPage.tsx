import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Apple,
  Beef,
  Carrot,
  CheckCheck,
  ChevronDown,
  CookingPot,
  Droplets,
  Egg,
  Fish,
  Milk,
  Nut,
  PackageCheck,
  Salad,
  ShoppingBasket,
  Undo2,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Empty,
  PageTitle,
} from "../../../components/common/ui";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import { activityService } from "../../activity/services/activityService";
import type { PantryItem } from "../../../types";
import { useApiResource } from "../../../lib/useApiResource";
import { mealInsightsService } from "../../meals/services/mealInsightsService";
import { addDays, localDate, number } from "../../../utils";
import { ShoppingActions } from "../ShoppingActions";
import type { Section } from "../rules";
import {
  amountText,
  bought,
  buildShoppingList,
  changeChecks,
  displayShopping,
  exportShopping,
  purchaseAmount,
  shortDate,
  validDate,
  type Row,
} from "../shoppingList";
import "../shopping.css";

const icons: Record<Section, LucideIcon> = {
  meat: Beef,
  fish: Fish,
  vegetables: Carrot,
  fruit: Apple,
  starch: Wheat,
  eggs: Egg,
  dairy: Milk,
  nuts: Nut,
  seasoning: CookingPot,
  oil: Droplets,
  other: Salad,
};
type Change = { checks: string[] } | { item: PantryItem; stocked: boolean };

function IngredientRow({
  row,
  busy,
  onCheck,
  onStock,
}: {
  row: Row;
  busy: boolean;
  onCheck: (value: boolean) => void;
  onStock: () => void;
}) {
  const done = bought(row);
  const [open, setOpen] = useState(false);
  const someBought = !done && row.parts.some((p) => p.bought);
  const estimate = row.parts.some((p) => p.estimated);
  const amount = purchaseAmount(row);
  const total = row.totalAmount ?? row.parts.reduce((sum, p) => sum + (p.amount ?? 0), 0);
  return (
    <div className={"market-row" + (done ? " purchased" : "")}>
      <div className="market-line">
        <Checkbox checked={done} disabled={busy} onChange={onCheck}>
          {row.name}
        </Checkbox>
        <button
          className="market-amount"
          aria-expanded={open}
          aria-label={"Chi tiết " + row.name}
          onClick={() => setOpen(!open)}
        >
          {someBought && "Còn "}
          {amount || "Chi tiết"}
          {estimate && " *"} <ChevronDown size={15} />
        </button>
        <button
          type="button"
          disabled={busy}
          className="market-stock"
          aria-label={"Tôi đã có sẵn " + row.name}
          title="Tôi đã có sẵn"
          onClick={onStock}
        >
          <PackageCheck size={16} />
          Có sẵn
        </button>
      </div>
      {open && (
        <div className="market-details">
          {row.unit && (
            <strong>
              Lượng theo công thức · {amountText(total, row.unit)}
            </strong>
          )}
          {row.parts.map((part, index) => (
            <div key={part.key + index}>
              <span>
                {shortDate(part.date)} · {part.dish}
                {part.bought && " · Đã mua"}
              </span>
              <span>
                {part.description}
                {part.estimated && " *"}
              </span>
            </div>
          ))}
          {estimate && <small>* Ước tính theo hướng dẫn nấu.</small>}
        </div>
      )}
    </div>
  );
}

function MarketGroup({
  section,
  rows,
  label,
  busy,
  check,
  stock,
}: {
  section: Section;
  rows: Row[];
  label: string;
  busy: boolean;
  check: (rows: Row[], value: boolean) => void;
  stock: (row: Row) => void;
}) {
  const Icon = icons[section];
  const done = rows.filter(bought).length;
  const seasoning = section === "seasoning";
  const [open, setOpen] = useState(!seasoning);
  return (
    <section className="panel market-group">
      <div className="market-group-heading">
        {seasoning && (
          <Checkbox
            disabled={busy}
            checked={done === rows.length}
            onChange={(value) => check(rows, value)}
          >
            <span className="sr-only">Đã mua tất cả gia vị</span>
          </Checkbox>
        )}
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon size={20} />
          <strong>{label}</strong>
          <span>
            {done}/{rows.length}
          </span>
          <ChevronDown size={17} />
        </button>
      </div>
      {!open && seasoning && (
        <p className="market-spices">
          {rows
            .filter((r) => !bought(r))
            .map((r) => r.name)
            .join(", ") || "Đã mua đủ gia vị"}
        </p>
      )}
      {open &&
        rows.map((row) => (
          <IngredientRow
            key={row.id}
            row={row}
            busy={busy}
            onCheck={(value) => check([row], value)}
            onStock={() => stock(row)}
          />
        ))}
    </section>
  );
}

export function ShoppingPage() {
  const { user, userData: data, update } = useApp();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Change | null>(null);
  const [error, setError] = useState("");
  const requested = params.get("date");
  const selected = params.get("plan");
  const linked = data.plans.find((plan) => plan.id === selected);
  const date = validDate(requested) ? requested : (linked?.date ?? localDate());
  const days =
    params.get("days") === "7" ? 7 : params.get("days") === "3" ? 3 : 1;
  const includeCompleted = params.get("completed") === "1";
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await mealInsightsService.shopping({
      fromDate: date, toDate: addDays(date, days - 1), includeCompleted: String(includeCompleted),
      ...(selected && linked?.date === date ? { planId: selected } : {}),
    }, signal);
    return displayShopping(result, date, days);
  }, [date, days, selected, linked?.date, includeCompleted, user?.id, data.plans]);
  const remote = useApiResource(API_MODE === "api" ? load : null);
  const summary = useMemo(
    () => API_MODE === "demo" ? buildShoppingList(data, date, days, selected, includeCompleted) : remote.data,
    [data, date, days, selected, includeCompleted, remote.data],
  );
  if (remote.error) return <Alert error>{remote.error} <Button onClick={remote.retry}>Thử lại</Button></Alert>;
  if (!summary) return <p role="status">Đang tổng hợp danh sách đi chợ…</p>;
  const pantry = remote.data?.pantry ?? data.pantry;
  const text = exportShopping(summary);
  const pct = summary.total
    ? Math.round((100 * summary.done) / summary.total)
    : 0;
  const complete =
    !summary.warnings.length &&
    !summary.missing.length &&
    !summary.remaining &&
    summary.mealCount > 0;
  const sameDate = data.plans.filter((p) => p.date === date);
  const current = summary.included.find((p) => p.date === date);
  function select(
    start: string,
    length: number,
    plan?: string,
    completed = includeCompleted,
  ) {
    if (!validDate(start)) return;
    const query = new URLSearchParams({ date: start, days: String(length) });
    if (plan) query.set("plan", plan);
    if (completed) query.set("completed", "1");
    setParams(query);
  }

  // Commit only acknowledged writes so a failed request never removes items from the list.
  async function save(change: Change, reverting = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if ("checks" in change) {
        if (API_MODE === "api") await activityService.shopping(change.checks);
        else update((s) => ({ ...s, checkedShopping: change.checks }), {
          requireDemoSave: true,
        });
        setUndo(reverting ? null : { checks: remote.data?.originalChecked ?? data.checkedShopping });
      } else {
        const { item, stocked } = change;
        if (API_MODE === "api") await activityService.setPantry(item, stocked);
        else update(
          (s) => {
            const pantry = s.pantry.filter((p) => p.key !== item.key);
            return { ...s, pantry: stocked ? [...pantry, item] : pantry };
          },
          { requireDemoSave: true },
        );
        setUndo(reverting ? null : { item, stocked: !stocked });
      }
      if (API_MODE === "api") remote.retry();
    } catch (e) {
      setError("Chưa lưu thay đổi. " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="market-screen stack-lg">
        <PageTitle
          title="Danh sách đi chợ"
          description="Tổng hợp nguyên liệu theo khẩu phần trong thực đơn của bạn."
          actions={
            current && (
              <Link
                className="button secondary"
                to={
                  "/thuc-don?" + new URLSearchParams({ date, plan: current.id })
                }
              >
                Xem lại thực đơn
              </Link>
            )
          }
        />
        <section className="panel market-period">
          <div className="workflow-tabs" role="group" aria-label="Khoảng ngày">
            {[1, 3, 7].map((n) => (
              <Button
                key={n}
                variant={n === days ? "primary" : "secondary"}
                aria-pressed={n === days}
                onClick={() => select(date, n, current?.id)}
              >
                {n === 1
                  ? date === localDate()
                    ? "Hôm nay"
                    : "Ngày đã chọn"
                  : n === 3
                    ? "3 ngày"
                    : "Cả tuần"}
              </Button>
            ))}
          </div>
          <label>
            Ngày bắt đầu
            <input
              type="date"
              value={date}
              onChange={(e) => select(e.target.value, days)}
            />
          </label>
          {sameDate.length > 1 && (
            <label>
              Thực đơn ngày đầu
              <select
                value={current?.id}
                onChange={(e) => select(date, days, e.target.value)}
              >
                {sameDate.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.items.length} món · {p.id.slice(-5)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Checkbox
            checked={includeCompleted}
            onChange={(value) => select(date, days, current?.id, value)}
          >
            Tính cả bữa đã ăn
          </Checkbox>
        </section>
        {!!summary.missing.length && (
          <Alert>
            Có thực đơn cho {summary.included.length}/{days} ngày. Tạo thực đơn
            cho ngày còn thiếu
            {summary.missing.map((day) => (
              <Link
                className="text-link market-missing"
                key={day}
                to={"/thuc-don?date=" + day + "&create=1"}
              >
                {shortDate(day)}
              </Link>
            ))}
          </Alert>
        )}
        {error && <Alert error>{error}</Alert>}
        <div className="market-layout">
          <aside className="stack market-aside">
            <section className="panel market-status" aria-live="polite">
              <div className="market-date">
                <ShoppingBasket size={20} />
                {summary.label}
              </div>
              <div className="market-counts">
                <span>
                  <strong>{summary.remaining}</strong>Cần mua
                </span>
                <span>
                  <strong>{summary.done}</strong>Đã mua
                </span>
                <span>
                  <strong>{pantry.length}</strong>Có sẵn
                </span>
              </div>
              <progress aria-label="Tiến độ mua sắm" value={pct} max={100} />
              <div className="market-status-footer">
                <span>{number(pct)}% đã mua</span>
                {undo && (
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => save(undo, true)}
                  >
                    <Undo2 size={15} /> Hoàn tác
                  </button>
                )}
              </div>
            </section>
            {!!pantry.length && (
              <details className="panel market-pantry">
                <summary>
                  <PackageCheck size={18} />
                  Trong bếp đã có{" "}
                  <Badge tone="neutral">{pantry.length}</Badge>
                  <ChevronDown size={17} />
                </summary>
                <p>Được ghi nhớ cho những lần đi chợ sau.</p>
                {pantry.map((item) => (
                  <div key={item.key}>
                    <span>{item.name}</span>
                    <button
                      disabled={busy}
                      className="text-link"
                      onClick={() => save({ item, stocked: false })}
                    >
                      Đã hết
                    </button>
                  </div>
                ))}
              </details>
            )}
          </aside>
          <div className="stack market-list" aria-busy={busy}>
            {!!summary.warnings.length && (
              <Alert>
                <strong>Cần kiểm tra thêm</strong>
                <p>Danh sách chưa đủ định lượng cho các món sau.</p>
                {summary.warnings.join(", ")}
              </Alert>
            )}
            {complete && (
              <div className="market-complete">
                <CheckCheck size={20} />
                Bạn đã chuẩn bị đủ nguyên liệu!
              </div>
            )}
            {!summary.mealCount && (
              <Empty
                title={
                  summary.included.length
                    ? "Không còn bữa cần chuẩn bị"
                    : "Chưa có thực đơn trong khoảng này"
                }
                action={
                  !summary.included.length && (
                    <Link
                      className="button primary"
                      to={"/thuc-don?date=" + date + "&create=1"}
                    >
                      Tạo thực đơn
                    </Link>
                  )
                }
              >
                {summary.included.length && !includeCompleted
                  ? "Bật “Tính cả bữa đã ăn” để xem lại các bữa đã hoàn thành."
                  : "Chọn ngày khác hoặc tạo thực đơn để bắt đầu."}
              </Empty>
            )}
            {summary.groups.map((group) => (
              <MarketGroup
                key={group.section}
                {...group}
                busy={busy}
                check={(rows, value) =>
                  save({ checks: changeChecks(summary.checked, rows, value) })
                }
                stock={(row) =>
                  save({
                    item: { key: row.pantryKey, name: row.name },
                    stocked: true,
                  })
                }
              />
            ))}
            {summary.total > 0 && (
              <p className="fineprint">
                Dấu ≈ là lượng gợi ý mua đã làm tròn. Chọn số lượng để xem định
                lượng gốc theo từng món.
              </p>
            )}
            {summary.hints.map((note) => (
              <p className="fineprint" key={note}>
                {note}
              </p>
            ))}
          </div>
          <ShoppingActions
            text={text}
            fileName={"di-cho-" + date + "-" + days + "-ngay.txt"}
            disabled={!summary.remaining || busy}
          />
        </div>
      </div>
      <div className="market-print">{text}</div>
    </>
  );
}
