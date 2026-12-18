import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Modal } from "../../../components/common/ui";
import { API_MODE } from "../../../lib/config";
import { useApp } from "../../../store/UserDataProvider";
import type { Plan } from "../../../types";
import { usePageQuery } from "../../../lib/usePageQuery";
import { validDate, addDays, dateLabel, mealProfileIssue, number } from "../../../utils";
import { dishChoices } from "../../catalog/utils/catalogSelection";
import { ACTIVITY_LEVELS, estimateWeightEnergy, GOALS } from "../../profile/services/weightManagement";
import { energyBand } from "../services/energyBands";
import { generateDemo } from "../services/demoMealPlan";
import { mealPlanService } from "../services/mealPlanService";
import { matchesGeneration } from "../services/mealChangeValidation";
import { useApiResource } from "../../../lib/useApiResource";

function availableStart(plans: Plan[], date: string, days: number) {
  const occupied = new Set(plans.map(plan => plan.date));
  let start = date;
  for (let offset = 0; offset < days; offset++) {
    const day = addDays(start, offset);
    if (occupied.has(day)) {
      start = addDays(day, 1);
      offset = -1;
    }
  }
  return start;
}

export const clearGeneration = { start: null, duration: null, include: null };

type GenerateDialogProps = {
  localOnly?: boolean;
  date: string;
  initialDishId?: string;
  onClose: () => void;
};

export function OptimizerGenerateDialog(props: GenerateDialogProps) {
  const { chatMealsReady, loadChatMeals } = useApp();
  const [loadError, setLoadError] = useState("");
  const ready = API_MODE === "demo" || chatMealsReady;
  useEffect(() => {
    if (ready) return;
    let active = true;
    void loadChatMeals().catch((error: Error) => {
      if (active) setLoadError(error.message);
    });
    return () => { active = false; };
  }, [ready, loadChatMeals]);

  // The catalog and chat can open before the profile and occupied dates are known.
  if (!ready) return (
    <Modal title="Tạo thực đơn" onClose={props.onClose}>
      {loadError ? <Alert error>{loadError}</Alert> : <p role="status">Đang tải hồ sơ và lịch thực đơn…</p>}
    </Modal>
  );
  return <GeneratePlanForm {...props} />;
}

function GeneratePlanForm({ date, initialDishId, onClose, localOnly }: GenerateDialogProps) {
  const { userData, update } = useApp();
  const { profile, plans, foods } = userData;
  const { params, change } = usePageQuery(localOnly);
  const days = params.get("duration") === "7" ? 7 : 1;
  const requested = params.get("start");
  const start = validDate(requested) ? requested : availableStart(plans, date, 1);
  const include = params.get("include");
  const dishId = include === "none" ? "" : include ?? initialDishId ?? "";
  const setDishId = (id: string) => change({ include: id || "none" }, "replace");
  const setStart = (value: string) => change({ start: value }, "replace");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Plan[]>([]);
  const demo = API_MODE === "demo";
  const energy = demo ? estimateWeightEnergy(profile) : profile.weightEnergy;
  const band = energy && energyBand(energy.targetKcal);
  const issue = mealProfileIssue(profile) ||
    (!band
      ? "Chưa có mức năng lượng phù hợp để tạo thực đơn. Hãy kiểm tra số đo, mức vận động và mục tiêu cân nặng."
      : "");
  const nextStart = start && availableStart(plans, start, days);
  const conflict = nextStart !== start;
  const load = useCallback((signal: AbortSignal) =>
    mealPlanService.generationOptions(profile.version, start, signal), [profile.version, start]);
  const options = useApiResource(!demo && !issue && start ? load : null);
  const ids = new Set(options.data?.ids);
  const repeatedOn = options.data?.conflicts[dishId];
  const choices = dishChoices(foods.filter(food => ids.has(food.id)));
  const selectedDish = choices.some(([id]) => id === dishId) ? dishId : "";

  const unavailable = !!dishId && !selectedDish;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || issue || conflict || !start || unavailable) return;
    setBusy(true);
    setError("");
    try {
      const created = demo
        ? Array.from({ length: days }, (_, i) => generateDemo(addDays(start, i), userData))
        : await mealPlanService.generate({ date: start, days }, profile.version, selectedDish || undefined);
      if (!demo && !matchesGeneration(created, { date: start, days }, profile.version))
        throw new Error("Chưa xác nhận được đủ ngày và phiên bản hồ sơ. Hãy tải lại thực đơn trước khi tạo lại.");
      setSaved(created);
      update(state => ({
        ...state,
        plans: [...created, ...state.plans.filter(plan => !created.some(row => row.id === plan.id))],
      }));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Tạo thực đơn" onClose={() => { if (!busy) onClose(); }}>
      {saved.length ? (
        <section className="stack" aria-live="polite">
          <h3>Đã lưu thực đơn cho {saved.length} ngày</h3>
          {saved.map(plan => (
            <div key={plan.id} className="workflow-result-row">
              <span>{dateLabel(plan.date)}
                {plan.summary?.planned?.energyKcal != null && <> · {number(plan.summary.planned.energyKcal, 2)} kcal</>}
              </span>
              <Link className="text-link" replace
                to={"/thuc-don?" + new URLSearchParams({ date: plan.date, plan: plan.id })}>
                Xem thực đơn
              </Link>
            </div>
          ))}
        </section>
      ) : issue ? (
        <Alert error>
          {issue}{" "}
          <Link className="text-link" to="/ho-so">Mở hồ sơ dinh dưỡng</Link>
        </Alert>
      ) : (
        <form className="stack meal-generation" onSubmit={submit}>
          <div className="workflow-tabs" role="group" aria-label="Thời lượng thực đơn">
            {([1, 7] as const).map(value => (
              <Button key={value} type="button" disabled={busy} aria-pressed={days === value}
                variant={days === value ? "primary" : "secondary"}
                onClick={() => { change({ duration: value }, "replace"); setError(""); }}>
                {value} ngày
              </Button>
            ))}
          </div>
          <label>
            {days === 7 ? "Ngày bắt đầu" : "Ngày thực đơn"}
            <input type="date" required disabled={busy} value={start}
              onChange={event => { setStart(event.target.value); setError(""); }} />
          </label>
          {conflict ? (
            <Alert error>
              Đã có thực đơn trong khoảng này.{" "}
              {days === 7 && <>Ngày đã có lịch gồm {plans.filter(plan => plan.date >= start && plan.date <= addDays(start, 6))
                .map(plan => dateLabel(plan.date)).join(", ")}. Hãy chọn ngày trống hoặc đổi cả tuần. </>}
              <button type="button" className="text-link" onClick={() => { setStart(nextStart); setError(""); }}>
                Bắt đầu từ {dateLabel(nextStart)}
              </button>
            </Alert>
          ) : days === 7 && start && (
            <span className="fineprint">7 ngày liên tiếp đến hết {dateLabel(addDays(start, 6))}.</span>
          )}
          {options.error && <Alert error>{options.error} <Button type="button" onClick={options.retry}>Thử lại</Button></Alert>}
          {!demo && start && !options.error && !options.data && <p role="status">Đang tải món có thể chọn…</p>}
          {unavailable && options.data && (
            <Alert error>
              {repeatedOn
                ? "Món đã chọn đã có trong thực đơn ngày " + dateLabel(repeatedOn) + ". Hãy chọn ngày cách ít nhất 3 ngày hoặc bỏ lựa chọn."
                : "Món đã chọn không còn phù hợp với hồ sơ hiện tại."}{" "}
              <Button type="button" onClick={() => setDishId("")}>Bỏ lựa chọn</Button>
            </Alert>
          )}
          {choices.length > 0 && (
            <label>
              {days === 7 ? "Món muốn có trong ngày đầu tiên" : "Món muốn có trong ngày"}
              <select value={selectedDish} disabled={busy} onChange={event => { setDishId(event.target.value); setError(""); }}>
                <option value="">Để hệ thống chọn</option>
                {choices.map(([id, label]) => <option key={id} value={id}>{label}{userData.disliked?.includes(id) ? " · Không thích" : ""}</option>)}
              </select>
            </label>
          )}
          {selectedDish && userData.disliked?.includes(selectedDish) && (
            <p className="fineprint">Bạn đã đánh dấu không thích món này. Lựa chọn lần này sẽ giữ nguyên sở thích của bạn.</p>
          )}
          <div className="profile-mini">
            <div>
              <strong>{demo ? "Thực đơn minh họa" : "Tham khảo cho đái tháo đường típ 2"}</strong>
              <span>{GOALS[profile.goal]} · {ACTIVITY_LEVELS[profile.activityLevel]}</span>
              <span>{number(energy?.targetKcal)} kcal/ngày theo hồ sơ</span>
              {band && <span>{band.meals.length} bữa/ngày · {band.macros}</span>}
              {!demo && <span>Mỗi ngày trong khoảng ±3% mục tiêu. Năng lượng từng bữa có thể thay đổi.</span>}
              {!!profile.allergies.length && <span>Dị ứng với {profile.allergies.join(", ")}</span>}
              {!!profile.excludedFoods.length && <span>Không ăn {profile.excludedFoods.join(", ")}</span>}
            </div>
            {!busy && <Link to="/ho-so">Sửa hồ sơ</Link>}
          </div>
          {error && <Alert error>{error}</Alert>}
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Hủy</Button>
            <Button type="submit" busy={busy} disabled={conflict || !start || unavailable}>
              {busy ? "Đang tạo thực đơn…" : "Tạo thực đơn " + days + " ngày"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
