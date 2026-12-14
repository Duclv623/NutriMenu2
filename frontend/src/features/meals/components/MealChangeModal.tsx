import { API_MODE } from "../../../lib/config";
import { mealPlanService } from "../services/mealPlanService";
import { matchesMealChange } from "../services/mealChangeValidation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useApp } from "../../../store/UserDataProvider";
import type { MealChangeIntent, Plan, PlanItem, MealResult } from "../../../types";

import { MEALS } from "../../../data/seed";
import { assertEligible, number, planNutrition } from "../../../utils";
import { useReplacementOptions } from "../services/useReplacementOptions";
import { replacementFoods, replacementPortions } from "../services/mealChangeOptions";
import { dishChoices } from "../../catalog/utils/catalogSelection";
import { Alert, Button, FoodMark, Modal, Nutrition } from "../../../components/common/ui";
export function MealChangeModal({
  plan,
  item,
  onClose,
  onSaved,
  editor,
  initialDishId,
}: {
  plan: Plan;
  item: PlanItem;
  onClose: () => void;
  onSaved?: (next: Plan) => void;
  editor?: NonNullable<MealResult["editor"]>;
  initialDishId?: string;
}) {
  const { userData: w, update, toast } = useApp();
  const requested = editor?.requestedServings ??
    (API_MODE === "demo" && editor?.servingFactor !== undefined
      ? item.servingMultiplier * editor.servingFactor : undefined);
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
  const [dishId, setFoodId] = useState(initialDishId ?? item.dishId);
  const [selectedAmount, setServings] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const [checkedPreview, setCheckedPreview] = useState<Plan | null>(null);
  const currentFood = w.foods.find((f) => f.id === item.dishId);
  const remote = useReplacementOptions(plan, item.id, intent);
  const matchingOptions = remote.data?.filter(option => option.itemId === item.id);
  const availableFoods = API_MODE === "api"
    ? (matchingOptions ?? []).flatMap(option => w.foods.find(f => f.id === option.dishId) ?? [])
    : replacementFoods(w.foods, w.profile, plan, item, intent);
  const options = initialDishId ? availableFoods.filter(food => food.id === initialDishId) : availableFoods;
  const food = options.find((f) => f.id === dishId);
  const amountsFor = (id: string) => {
    if (API_MODE === "api") return matchingOptions?.find(row => row.dishId === id)?.portions ?? [];
    const choice = options.find(f => f.id === id);
    return choice ? replacementPortions(choice, item, intent, false) : [];
  };
  const chosen = matchingOptions?.find(row => row.dishId === dishId);
  const disliked = (id: string) => w.disliked?.includes(id) || matchingOptions?.some(row => row.dishId === id && row.disliked);
  const servingMultiplier = selectedAmount ??
    (API_MODE === "api" ? chosen?.amount : requested) ?? item.servingMultiplier;
  const portions = amountsFor(dishId);
  const validPortion = portions.some((s) => Math.abs(s - servingMultiplier) < 1e-8);
  const changed = dishId !== item.dishId || servingMultiplier !== item.servingMultiplier;
  const previewKcal = API_MODE === "api"
    ? chosen?.energyByPortion?.[servingMultiplier]
    : food?.nutrition.energyKcal == null ? null : food.nutrition.energyKcal * servingMultiplier;
  const items = API_MODE === "demo" ? plan.items.map((i) =>
    i.id === item.id ? { ...i, dishId, servingMultiplier, nutrition: undefined } : i,
  ) : plan.items;
  const after = preview && (checkedPreview || API_MODE === "demo")
    ? planNutrition(checkedPreview ?? { ...plan, items }, w.foods)
    : null;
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
        if (!matchesMealChange(plan, result, item.id, dishId, servingMultiplier, "preview"))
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
        if (!matchesMealChange(plan, next, item.id, dishId, servingMultiplier, "saved"))
          throw new Error("Chưa xác nhận được thay đổi đã chọn. Hãy tải lại thực đơn để kiểm tra.");
        if (next.profileVersion !== w.profile.version)
          throw new Error(
            "Phiên bản hồ sơ đã thay đổi. Hãy tải lại hồ sơ trước khi đổi món.",
          );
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
      setCheckedPreview(null);
      setPreview(false);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`Đổi món · ${MEALS[item.meal].name}`} onClose={() => { if (!busy) onClose(); }} wide>
      <div className="stack meal-change-body">
        {remote.error && <Alert error>{remote.error} <Button onClick={remote.retry}>Thử lại</Button></Alert>}
        {API_MODE === "api" && !remote.error && !remote.data && <p role="status">Đang tìm món thay thế…</p>}
        {!options.length && (API_MODE === "demo" || remote.data) && (
          <Alert>
            Chưa có món cùng nhóm phù hợp với yêu cầu và hồ sơ để thay thế. Bạn
            có thể điều chỉnh yêu cầu; thực đơn vẫn được giữ nguyên.
          </Alert>
        )}
        {options.length > 0 && <>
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
              const allowed = amountsFor(e.target.value);
              setServings(API_MODE === "api" ? undefined : allowed[0]);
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
                {label}{disliked(id) ? " · Không thích" : ""}
              </option>
            ))}
          </select>
        </label>
        {food && disliked(dishId) && <p className="fineprint">Bạn đã đánh dấu không thích món này.</p>}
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
                {food.grams != null && `${number(food.grams * servingMultiplier)} g · `}
                {number(previewKcal, 1)} kcal
              </span>
            </div>
          </div>
        )}
        {preview && food && after && (
          <>
            <h3>Thay đổi dự kiến</h3>
            <p>{item.name || currentFood?.name} · {number(item.servingMultiplier, 2)} suất → {food.name} · {number(servingMultiplier, 2)} suất</p>
            <p>Tổng năng lượng cả ngày {number(planNutrition(plan, w.foods)?.energyKcal, 2)} → {number(after.energyKcal, 2)} kcal</p>
            {plan.energyTolerancePct != null && <p className="fineprint">
              Khoảng cho phép (±{plan.energyTolerancePct}%) · {number(plan.minEnergyKcal, 2)}–{number(plan.maxEnergyKcal, 2)} kcal
            </p>}
            <h3>Tổng dinh dưỡng sau thay đổi</h3>
            <Nutrition
              value={after}
            />
            <Alert>
              {API_MODE === "demo"
                ? "Đây là xem trước phép cộng dữ liệu mẫu; chưa xác nhận ràng buộc của thực đơn."
                : "Khi bạn đổi món, hệ thống sẽ kiểm tra lại khẩu phần và mục tiêu dinh dưỡng trước khi lưu."}
            </Alert>
          </>
        )}
        </>}
        {error && <Alert error>{error}</Alert>}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            <ArrowLeft size={15} />
            Hủy
          </Button>
          {options.length > 0 && (preview ? (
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
          ))}
        </div>
      </div>
    </Modal>
  );
}
