import { API_MODE } from "../../../lib/config";
import { mealPlanService } from "../services/mealPlanService";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useApp } from "../../../store/UserDataProvider";
import type { MealChangeIntent, Plan, PlanItem, MealResult } from "../../../types";

import { MEALS } from "../../../data/seed";
import { assertEligible, number, sumNutrition } from "../../../utils";
import { canReplacePlanDish } from "../services/planDishSelection";
import { dishChoices } from "../../catalog/utils/catalogSelection";
import { Alert, Button, FoodMark, Modal, Nutrition } from "../../../components/common/ui";
function phrase(value: string, unaccented = false) {
  let text = value.normalize("NFC").toLocaleLowerCase("vi");
  if (unaccented)
    text = text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  return ` ${text
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}
export function MealChangeModal({
  plan,
  item,
  onClose,
  onSaved,
  editor,
}: {
  plan: Plan;
  item: PlanItem;
  onClose: () => void;
  onSaved?: (next: Plan) => void;
  editor?: NonNullable<MealResult["editor"]>;
}) {
  const { userData: w, update, toast } = useApp();
  const requested = editor?.requestedServings ??
    (editor?.servingFactor === undefined ? undefined : item.servingMultiplier * editor.servingFactor);
  const intent: MealChangeIntent | undefined = editor && {
    keepDish: editor.keepDish,
    replaceDish: editor.replaceDish,
    requestedServings: editor.requestedServings,
    servingFactor: editor.servingFactor,
    servingDirection: editor.servingDirection,
    nutrientDirections: editor.nutrientDirections,
    wholeDay: editor.wholeDay,
    preferredTerms: editor.preferredTerms,
    excludedTerms: editor.excludedTerms,
  };
  const [dishId, setFoodId] = useState(item.dishId);
  const [servingMultiplier, setServings] = useState(
    requested ?? item.servingMultiplier,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const [checkedPreview, setCheckedPreview] = useState<Plan | null>(null);
  const currentFood = w.foods.find((f) => f.id === item.dishId);
  const options = w.foods.filter(
    (f) =>
      canReplacePlanDish(f, plan.planningMode, item.meal, w.profile) &&
      (!editor?.keepDish || f.id === item.dishId) &&
      (!editor?.replaceDish || f.id !== item.dishId) &&
      (!currentFood?.role || f.role === currentFood.role) &&
      (!editor?.preferredTerms?.length ||
        editor.preferredTerms.every((term) =>
          phrase(f.name, /^[\x00-\x7F]*$/.test(term)).includes(
            phrase(term, /^[\x00-\x7F]*$/.test(term)),
          ),
        )) &&
      !(
        (editor?.excludedTerms?.length || 0) > 0 &&
        f.ingredientsComplete === false
      ) &&
      !(editor?.excludedTerms || []).some((term) =>
        [f.name, ...f.ingredients.map((i) => i.name)].some((name) =>
          phrase(name, /^[\x00-\x7F]*$/.test(term)).includes(
            phrase(term, /^[\x00-\x7F]*$/.test(term)),
          ),
        ),
      ),
  );
  const food = options.find((f) => f.id === dishId);
  const rules = food?.servingRules || { min: 0.5, max: 3, step: 0.5 };
  const firstPortion = Math.ceil(rules.min / rules.step) * rules.step;
  const portions = Array.from(
    {
      length: Math.max(
        0,
        Math.floor((rules.max - firstPortion) / rules.step) + 1,
      ),
    },
    (_, i) => firstPortion + i * rules.step,
  ).filter((s) =>
    (API_MODE !== "api" || Number.isInteger(s * 2) && s <= 3) &&
    (requested === undefined || Math.abs(requested - s) < 1e-8) &&
    (!editor?.servingDirection || Math.sign(s - item.servingMultiplier) === editor.servingDirection),
  );
  const validPortion = portions.some((s) => Math.abs(s - servingMultiplier) < 1e-8);
  const changed = dishId !== item.dishId || servingMultiplier !== item.servingMultiplier;
  const items = plan.items.map((i) =>
    i.id === item.id ? { ...i, dishId, servingMultiplier, nutrition: undefined } : i,
  );
  async function checkPreview() {
    setBusy(true);
    setError("");
    setCheckedPreview(null);
    try {
      assertEligible(w.profile);
      if (!changed || !food || !validPortion)
        throw new Error("Hãy chọn món hoặc khẩu phần hợp lệ khác.");
      if (API_MODE === "api") {
        const result = await mealPlanService.previewSwap(
          plan,
          item.id,
          dishId,
          servingMultiplier,
          intent,
        );
        if (
          !result.validationPassed ||
          !result.changeSignature ||
          !["OPTIMAL", "FEASIBLE"].includes(result.solverStatus)
        )
          throw new Error("Máy chủ chưa xác nhận phương án thay đổi.");
        setCheckedPreview(result);
      }
      setPreview(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setError("");
    try {
      assertEligible(w.profile);
      if (!food || !changed || !validPortion)
        throw new Error("Món thay thế hoặc khẩu phần chưa hợp lệ.");
      let next: Plan;
      if (API_MODE === "api") {
        if (!checkedPreview?.changeSignature)
          throw new Error("Cần xem trước phương án trước khi lưu.");
        next = await mealPlanService.swap(
          plan,
          item.id,
          dishId,
          servingMultiplier,
          checkedPreview.changeSignature,
          intent,
        );
        if (
          !next.validationPassed ||
          !["OPTIMAL", "FEASIBLE"].includes(next.solverStatus)
        )
          throw new Error(
            next.notes.join(" ") ||
              "Chưa có phương án hợp lệ. Thực đơn hiện tại được giữ nguyên.",
          );
        if (next.profileVersion !== w.profile.version)
          throw new Error(
            "Phiên bản hồ sơ đã thay đổi. Hãy tải lại hồ sơ trước khi đổi món.",
          );
        sumNutrition(next.items, w.foods);
      } else
        next = {
          ...plan,
          version: plan.version + 1,
          items,
          solverStatus: "NOT_RUN",
          notes: [
            "Thực đơn minh họa đã đổi món/khẩu phần; chưa chạy lại CP-SAT.",
          ],
        };
      update((s) => ({
        ...s,
        plans: s.plans.map((p) => (p.id === plan.id ? next : p)),
      }));
      toast("Đã lưu thay đổi thực đơn.");
      onSaved?.(next);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`Đổi món · ${MEALS[item.meal].name}`} onClose={() => { if (!busy) onClose(); }} wide>
      <div className="stack">
        {!options.length && (
          <Alert>
            Chưa có món cùng nhóm phù hợp với yêu cầu và hồ sơ để thay thế. Bạn
            có thể điều chỉnh yêu cầu; thực đơn vẫn được giữ nguyên.
          </Alert>
        )}
        {editor && (
          <Alert>
            Yêu cầu: {editor.instruction}. Chọn phương án phù hợp bên dưới; các
            điều kiện của hồ sơ vẫn được kiểm tra khi xem trước.
          </Alert>
        )}
        <p>Chọn món thay thế và xem tổng dinh dưỡng trước khi áp dụng.</p>
        <label>
          Món thay thế
          <select
            value={dishId}
            disabled={busy}
            onChange={(e) => {
              setFoodId(e.target.value);
              const nextFood = options.find((f) => f.id === e.target.value);
              const nextRules = nextFood?.servingRules || {
                min: 0.5,
                max: 3,
                step: 0.5,
              };
              if (requested !== undefined) setServings(requested);
              else if (!editor?.servingDirection)
                setServings(Math.ceil(nextRules.min / nextRules.step) * nextRules.step);
              setPreview(false);
              setCheckedPreview(null);
            }}
          >
            {!food && (
              <option value={item.dishId} disabled>
                Chọn món khác phù hợp yêu cầu
              </option>
            )}
            {dishChoices(options).map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Khẩu phần
          <select
            value={servingMultiplier}
            disabled={busy}
            onChange={(e) => {
              setServings(Number(e.target.value));
              setPreview(false);
              setCheckedPreview(null);
            }}
          >
            {!validPortion && (
              <option value={servingMultiplier} disabled>
                {number(servingMultiplier, 2)} phần — ngoài mức hỗ trợ của món
              </option>
            )}
            {portions.map((s) => (
              <option key={s} value={s}>
                {number(s, 2)} × {food?.householdUnitLabel || "khẩu phần"}
              </option>
            ))}
          </select>
        </label>
        {food && (
          <div className="profile-mini">
            <FoodMark food={food} small />
            <div>
              <strong>{food.name}</strong>
              <span>
                {number(food.grams == null ? null : food.grams * servingMultiplier)} g ·{" "}
                {number(food.nutrition.energyKcal == null ? null : food.nutrition.energyKcal * servingMultiplier)} kcal
              </span>
            </div>
          </div>
        )}
        {preview && food && (
          <>
            <h3>Thay đổi dự kiến</h3>
            <p>{item.name || currentFood?.name} · {number(item.servingMultiplier, 2)} suất → {food.name} · {number(servingMultiplier, 2)} suất</p>
            <p>Tổng năng lượng cả ngày {number(sumNutrition(plan.items, w.foods).energyKcal)} → {number(sumNutrition(checkedPreview?.items || items, w.foods).energyKcal)} kcal</p>
            <h3>Tổng dinh dưỡng sau thay đổi</h3>
            <Nutrition
              value={sumNutrition(checkedPreview?.items || items, w.foods)}
            />
            <Alert>
              {API_MODE === "demo"
                ? "Đây là xem trước phép cộng dữ liệu mẫu; chưa xác nhận ràng buộc của thực đơn."
                : "Khi bạn đổi món, hệ thống sẽ kiểm tra lại khẩu phần và mục tiêu dinh dưỡng trước khi lưu."}
            </Alert>
          </>
        )}
        {error && <Alert error>{error}</Alert>}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            <ArrowLeft size={15} />
            Hủy
          </Button>
          {preview ? (
            <Button busy={busy} disabled={!food} onClick={() => void apply()}>
              Áp dụng thay đổi
            </Button>
          ) : (
            <Button
              busy={busy}
              disabled={!food || !changed || !validPortion}
              onClick={() => void checkPreview()}
            >
              Xem trước thay đổi
              <ArrowRight size={16} />
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
