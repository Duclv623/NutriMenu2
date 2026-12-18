import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShoppingBasket,
  UnlockKeyhole,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import type { Food, PlanItem } from "../../../types";
import {
  addDays,
  CARBS_LABEL,
  carbsText,
  dateLabel,
  downloadFile,
  localDate,
  number,
  planNutrition,
  itemNutrition,
  servingLabel,
} from "../../../utils";
import { API_MODE } from "../../../lib/config";
import { mealPlanService } from "../services/mealPlanService";
import { MEAL_PLANS, callService } from "../../../lib/serviceActions";
import { catalogMeal } from "../services/energyBands";
import { MEALS, MEAL_ORDER } from "../../../data/seed";
import {
  Alert,
  Badge,
  Button,
  Empty,
  IconButton,
  Nutrition,
  PageTitle,
} from "../../../components/common/ui";
import { FoodDetail } from "../../catalog/components/FoodDetail";
import { FoodPhoto } from "../../catalog/components/FoodPhoto";
import { workbookGiLabel } from "../../catalog/utils/catalogSelection";
import { MealChangeModal } from "../components/MealChangeModal";
import { PlanToolDialog, type PlanTool } from "../components/PlanTools";
import { OptimizerGenerateDialog } from "../components/OptimizerGenerateDialog";
const solverLabels = {
  OPTIMAL: "Tối ưu",
  FEASIBLE: "Có phương án",
  INFEASIBLE: "Chưa có thực đơn phù hợp",
  UNKNOWN: "Chưa tìm được phương án",
  MODEL_INVALID: "Cấu hình không hợp lệ",
  NOT_RUN: "Thực đơn mẫu",
};
export function MealPlannerPage() {
  const { userData: w, update, reload, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") &&
    !Number.isNaN(new Date(params.get("date") + "T12:00:00").valueOf());
  const date = validDate ? params.get("date")! : localDate();
  const plan =
    (params.get("plan")
      ? w.plans.find((p) => p.id === params.get("plan") && p.date === date)
      : undefined) || w.plans.find((p) => p.date === date);
  const generateOpen = params.get("create") === "1";
  function setGenerateOpen(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set("create", "1");
    else next.delete("create");
    setParams(next, { replace: true });
  }
  const [tool, setTool] = useState<PlanTool | null>(null);
  const [swap, setSwap] = useState<PlanItem | null>(null);
  const [detail, setDetail] = useState<{ food: Food; item: PlanItem } | null>(null);
  const [busy, setBusy] = useState("");
  const setDate = (value: string) => {
    setParams({ date: value });
  };
  const totals = plan && planNutrition(plan, w.foods);
  const kcal = totals?.energyKcal;
  const deltaPct = kcal != null && plan && plan.target > 0 ? (kcal - plan.target) * 100 / plan.target : null;
  const teamRecipe = plan?.planningMode === "TEAM_TYPE2_REFERENCE";
  const type2Reference = teamRecipe || plan?.planningMode === "TYPE2_REFERENCE" || plan?.planningMode === "COMBINED_TYPE2";
  const usesSourcePortions = type2Reference || plan?.planningMode === "GENERAL_REFERENCE";
  const carbsLabel = teamRecipe
    ? `${CARBS_LABEL} khả dụng ước tính`
    : usesSourcePortions ? `${CARBS_LABEL} theo nguồn` : CARBS_LABEL;
  const stale = plan && plan.profileVersion !== w.profile.version;
  const hasSkipped = !!plan?.skippedItems?.length;
  const rejected =
    plan &&
    ["INFEASIBLE", "UNKNOWN", "MODEL_INVALID"].includes(plan.solverStatus);
  async function lock(item: PlanItem) {
    if (!plan) return;
    setBusy(item.id);
    try {
      let next = {
        ...plan,
        version: plan.version + 1,
        items: plan.items.map((i) =>
          i.id === item.id ? { ...i, locked: !i.locked } : i,
        ),
      };
      if (API_MODE === "api")
        next = await mealPlanService.lock(plan, item.id, !item.locked);
      update((s) => ({
        ...s,
        plans: s.plans.map((p) => (p.id === next.id ? next : p)),
      }));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function complete(item: PlanItem) {
    if (!plan) return;
    const key = `${plan.id}:${item.id}`;
    const selected = !w.completedMeals.includes(key);
    if (API_MODE === "api") {
      await setItemStatus(item, selected ? "COMPLETED" : "PLANNED");
      return;
    }
    setBusy(item.id);
    try {
      update((s) => ({
        ...s,
        completedMeals: selected
          ? [...s.completedMeals, key]
          : s.completedMeals.filter((k) => k !== key),
      }));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function setItemStatus(
    item: PlanItem,
    status: "PLANNED" | "COMPLETED" | "SKIPPED",
  ) {
    if (!plan) return;
    setBusy(item.id);
    try {
      await callService(
        "optimizer",
        "PATCH",
        MEAL_PLANS + "/{id}/items/{itemId}/status",
        {
          ids: { id: plan.id, itemId: item.id },
          body: { status },
        },
      );
      try {
        await reload(true);
      } catch {
        toast(
          "Đã cập nhật trạng thái. Tải lại trang để xem thực đơn mới nhất.",
        );
      }
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setBusy("");
    }
  }
  function exportPlan() {
    if (!plan || !totals) return;
    const lines = [
      `NutriGuide — Thực đơn ${dateLabel(date)}`,
      `Trạng thái: ${solverLabels[plan.solverStatus]}`,
      ...plan.items.map((i) => {
        const food = w.foods.find((f) => f.id === i.dishId);
        const heading = `\n${MEALS[i.meal].name}: ${food?.name || i.name || "Món trong thực đơn"}\nKhẩu phần: ${i.householdUnitDisplay || (food ? servingLabel(food, i.servingMultiplier) : number(i.servingMultiplier, 2) + " phần")}`;
        return food
          ? heading +
              (food.grams == null ? "\n" : ` · ${number(food.grams * i.servingMultiplier)} g\n`) +
              food.ingredients
                .map(
                  (ingredient) =>
                    `${ingredient.name}: ${number(ingredient.grams == null ? null : ingredient.grams * i.servingMultiplier)} g`,
                )
                .join("\n")
          : heading;
      }),
      `\nTổng: ${number(totals.energyKcal)} kcal; ${carbsLabel} ${number(totals.netCarbG, 1)} g; Đạm ${number(totals.proteinG, 1)} g; Béo ${number(totals.fatG, 1)} g; Xơ ${number(totals.fiberG, 1)} g; Natri ${number(totals.sodiumMg)} mg.`,
      ...plan.notes.map(carbsText),
    ];
    downloadFile(`thuc-don-${date}.txt`, lines.join("\n"));
  }
  return (
    <div className="stack-lg">
      <PageTitle
        title="Thực đơn của tôi"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={exportPlan}
              disabled={!plan || !!rejected}
            >
              <Download size={16} />
              Xuất thực đơn
            </Button>
            {plan && !rejected && (
              <Link className="button secondary"
                to={"/mua-sam?" + new URLSearchParams({ date, days: "1", plan: plan.id })}>
                <ShoppingBasket size={17} />
                Tạo danh sách đi chợ
              </Link>
            )}
            <Button onClick={() => setGenerateOpen(true)}>
              <Plus size={17} />
              Tạo thực đơn
            </Button>
          </>
        }
      />
      <div className="calendar-strip panel">
        <IconButton
          label="Tuần trước"
          onClick={() => setDate(addDays(date, -7))}
        >
          <ChevronLeft size={20} />
        </IconButton>
        <div className="calendar-days">
          {Array.from({ length: 7 }, (_, i) => addDays(date, i - 3)).map(
            (d) => (
              <button
                key={d}
                className={d === date ? "active" : ""}
                aria-pressed={d === date}
                aria-label={dateLabel(d)}
                onClick={() => setDate(d)}
              >
                <span>{dateLabel(d, { weekday: "short" })}</span>
                <strong>{new Date(d + "T12:00:00").getDate()}</strong>
                <i
                  className={
                    w.plans.some((p) => p.date === d) ? "has-plan" : ""
                  }
                />
              </button>
            ),
          )}
        </div>
        <IconButton label="Tuần sau" onClick={() => setDate(addDays(date, 7))}>
          <ChevronRight size={20} />
        </IconButton>
      </div>
      <div className="date-heading">
        <div>
          <h2>{dateLabel(date)}</h2>
          {plan && (
            <Badge
              tone={
                plan.dataMode === "demo" ? "amber" : rejected ? "red" : "green"
              }
            >
              {solverLabels[plan.solverStatus]}
            </Badge>
          )}
        </div>
        <div className="actions">
          <input
            type="date"
            aria-label="Chọn ngày thực đơn"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          <Button variant="ghost" onClick={() => setDate(localDate())}>
            Hôm nay
          </Button>
        </div>
      </div>
      {stale && (
        <Alert error>
          Hồ sơ đã đổi từ lúc tạo thực đơn. Chọn một ngày trống để tạo thực đơn
          theo hồ sơ mới.
        </Alert>
      )}
      {plan && w.capabilities?.swap === false && (
        <Alert>
          Máy chủ chưa bật chức năng đổi món có kiểm tra. Cần cập nhật và khởi
          động lại Meal Optimizer rồi tải lại trang.
        </Alert>
      )}
      {!plan ? (
        <Empty
          title="Chưa có thực đơn"
          action={
            <Button onClick={() => setGenerateOpen(true)}>
              <Plus size={17} />
              Tạo thực đơn cho ngày này
            </Button>
          }
        >
          Bạn chưa có thực đơn cho ngày đã chọn.
        </Empty>
      ) : rejected ? (
        <Alert error>
          {solverLabels[plan.solverStatus]}. {plan.notes.map(carbsText).join(" ")} Hệ thống giữ
          nguyên các giới hạn bắt buộc. Bạn có thể thay đổi sở thích và thử lại.
        </Alert>
      ) : (
        <>
          <div className="planner-layout">
            <div className="stack">
              {MEAL_ORDER.map(
                (meal) => {
                  const items = plan.items.filter((i) => i.meal === meal);
                  if (!items.length) return null;
                  const mealTotal = planNutrition(plan, w.foods, meal);
                  const carbsLimit = catalogMeal(meal) === "snack" ? plan.snackCarbsLimitG : plan.mainMealCarbsLimitG;
                  return (
                    <section className="panel meal-panel" key={meal}>
                      <div className="meal-panel-heading">
                        <div>
                          <div>
                            <h3>{MEALS[meal].name}</h3>
                            {type2Reference && carbsLimit != null && (
                              <span>
                                {number(mealTotal?.netCarbG, 2)} g {CARBS_LABEL} · Giới hạn{" "}
                                {number(carbsLimit)} g
                              </span>
                            )}
                            {API_MODE === "demo" && (
                              <span>{MEALS[meal].time}</span>
                            )}
                          </div>
                        </div>
                        <strong>
                          {number(mealTotal?.energyKcal, 2)}{" "}
                          <small>kcal</small>
                          {kcal != null && kcal > 0 && mealTotal?.energyKcal != null && (
                            <small> · {number(100 * mealTotal.energyKcal / kcal, 1)}%</small>
                          )}
                        </strong>
                      </div>
                      {items.map((item) => {
                        const food = w.foods.find((f) => f.id === item.dishId);
                        const nutrients = itemNutrition(item, food);
                        const completed = w.completedMeals.includes(
                          `${plan.id}:${item.id}`,
                        );
                        return (
                          <div key={item.id}>
                            <div className="planned-food">
                              {food && <FoodPhoto food={food} />}
                              <div className="planned-food-copy">
                                {food ? (
                                  <button
                                    className="food-name"
                                    onClick={() => setDetail({ food, item })}
                                  >
                                    {food.name}
                                  </button>
                                ) : (
                                  <strong>
                                    {item.name || "Món trong thực đơn"}
                                  </strong>
                                )}
                                {w.disliked?.includes(item.dishId) && <p className="fineprint">Bạn đã đánh dấu không thích món này.</p>}
                                <p>
                                  {meal === "breakfast" && food?.role === "SNACK" && "Món ăn kèm · "}
                                  {item.householdUnitDisplay || (food?.householdUnitLabel ? servingLabel(food, item.servingMultiplier) : number(item.servingMultiplier, 2) + " khẩu phần")}
                                  {food && food.grams != null && (
                                    <>
                                      {" "}
                                      · {number(food.grams * item.servingMultiplier)} g
                                    </>
                                  )}
                                  {food && food.minutes !== null && (
                                    <>
                                      {" "}
                                      · <Clock3 size={13} />
                                      {food.minutes} phút
                                    </>
                                  )}
                                </p>
                                <div className="mini-macros">
                                  <span>
                                    {CARBS_LABEL}{" "}
                                    <strong>
                                      {number(nutrients?.netCarbG, 1)}{" "}
                                      g
                                    </strong>
                                  </span>
                                  <span>
                                    Đạm{" "}
                                    <strong>
                                      {number(nutrients?.proteinG, 1)}{" "}
                                      g
                                    </strong>
                                  </span>
                                  <span>
                                    Béo{" "}
                                    <strong>
                                      {number(nutrients?.fatG, 1)}{" "}
                                      g
                                    </strong>
                                  </span>
                                </div>
                                {type2Reference && food?.catalogUse === "estimate" && food.estimatedGi != null && food.estimatedGi >= 0 && (
                                  <small className="fineprint">
                                    {workbookGiLabel(food.estimatedGi, 1)}
                                    {item.glycemicLoad != null && <> · GL ước tính {number(item.glycemicLoad, 2)}</>}
                                  </small>
                                )}
                                {type2Reference && food?.type2GiReference && (
                                  <small className="fineprint">
                                    GI tham chiếu {number(food.type2GiReference.gi, 1)}
                                    {item.glycemicLoad != null && (
                                      <> · GL ước tính {number(item.glycemicLoad, 2)}</>
                                    )}
                                  </small>
                                )}
                              </div>
                            </div>
                            <div className="planned-actions">
                              <Button
                                variant="ghost"
                                disabled={
                                  !!stale ||
                                  !!busy ||
                                  !food ||
                                  (API_MODE === "api" && plan.planningMode !== "COMBINED_TYPE2") ||
                                  hasSkipped ||
                                  item.locked ||
                                  w.completedMeals.includes(
                                    `${plan.id}:${item.id}`,
                                  ) ||
                                  w.capabilities?.swap === false
                                }
                                onClick={() => setSwap(item)}
                              >
                                <RefreshCw size={14} />
                                Đổi món / khẩu phần
                              </Button>
                              <div className="actions">
                                <IconButton
                                  aria-pressed={item.locked}
                                  label={
                                    item.locked
                                      ? `Bỏ giữ ${food?.name ?? item.name ?? "món"}`
                                      : `Giữ ${food?.name ?? item.name ?? "món"}`
                                  }
                                  disabled={!!busy}
                                  onClick={() => void lock(item)}
                                >
                                  {item.locked ? (
                                    <LockKeyhole size={16} />
                                  ) : (
                                    <UnlockKeyhole size={16} />
                                  )}
                                </IconButton>
                                <Button
                                  aria-pressed={completed}
                                  variant={completed ? "primary" : "secondary"}
                                  disabled={!!busy}
                                  onClick={() => void complete(item)}
                                >
                                  <Check size={14} />
                                  {completed ? "Đã ăn" : "Ghi nhận đã ăn"}
                                </Button>
                              </div>
                            </div>
                            {API_MODE === "api" && (
                              <details className="workflow-details planned-more">
                                <summary>Tùy chọn món</summary>
                                <div className="actions">
                                  <Button
                                    variant="ghost"
                                    disabled={
                                      !!busy || item.locked || completed
                                    }
                                    onClick={() =>
                                      void setItemStatus(item, "SKIPPED")
                                    }
                                  >
                                    Bỏ qua món
                                  </Button>
                                </div>
                              </details>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  );
                },
              )}
              {!!plan.skippedItems?.length && (
                <section className="panel workflow-panel stack">
                  <h3>Món đã bỏ qua</h3>
                  <p className="fineprint">
                    Khôi phục các món đã bỏ qua trước khi đổi món hoặc khẩu
                    phần.
                  </p>
                  {plan.skippedItems.map((item) => (
                    <div key={item.id} className="workflow-result-row">
                      <span>
                        {item.name ||
                          w.foods.find((food) => food.id === item.dishId)
                            ?.name ||
                          "Món đã bỏ"}{" "}
                        · {MEALS[item.meal].name}
                      </span>
                      <Button
                        variant="secondary"
                        disabled={!!busy}
                        onClick={() => void setItemStatus(item, "PLANNED")}
                      >
                        Khôi phục
                      </Button>
                    </div>
                  ))}
                </section>
              )}
            </div>
            <aside className="stack planner-summary">
              <section className="panel">
                <span className="eyebrow">TỔNG DINH DƯỠNG</span>
                <h2>Cả ngày của bạn</h2>
                {totals && <Nutrition value={totals} compact
                  carbLabel={carbsLabel} />}
                <div className="summary-target">
                  <span>Mục tiêu năng lượng</span>
                  <strong>{number(plan.target)} kcal</strong>
                </div>
                {deltaPct != null && <div className="summary-target">
                  <span>Tổng dự kiến</span>
                  <strong>{number(kcal, 2)} kcal ({deltaPct > 0 ? "+" : ""}{number(deltaPct, 2)}%)</strong>
                </div>}
                {plan.energyTolerancePct != null && plan.minEnergyKcal != null && plan.maxEnergyKcal != null && (
                  <p className="fineprint">
                    Khoảng khi tạo thực đơn (±{plan.energyTolerancePct}%) · {number(plan.minEnergyKcal, 2)}–{number(plan.maxEnergyKcal, 2)} kcal
                    {!!plan.skippedItems?.length && ". Tổng dự kiến đã trừ các món bỏ qua."}
                  </p>
                )}
                {API_MODE === "api" && (
                  <div className="actions workflow-plan-actions">
                    <Button
                      variant="secondary"
                      onClick={() => setTool({ kind: "nutrition" })}
                    >
                      Chi tiết dinh dưỡng
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setTool({ kind: "rate" })}
                    >
                      {plan.rating
                        ? `Sửa đánh giá (${plan.rating}/5)`
                        : "Đánh giá thực đơn"}
                    </Button>
                  </div>
                )}
              </section>
              <Link
                className="panel shopping-shortcut"
                to={`/mua-sam?plan=${plan.id}`}
              >
                <ShoppingBasket size={24} />
                <h3>Danh sách mua sắm</h3>
                <span>
                  Xem danh sách <ArrowRight size={16} />
                </span>
              </Link>
              <Link
                to={`/tro-ly?plan=${encodeURIComponent(plan.id)}&date=${plan.date}`}
                className="text-link"
              >
                Hỏi trợ lý về thực đơn <ArrowRight size={16} />
              </Link>
            </aside>
          </div>
          {plan.notes.map((note) => (
            <Alert key={note}>{carbsText(note)}</Alert>
          ))}
        </>
      )}
      {generateOpen && (
        <OptimizerGenerateDialog date={date} onClose={() => setGenerateOpen(false)} />
      )}
      {tool && (
        <PlanToolDialog
          tool={tool}
          plan={plan}
          onClose={() => setTool(null)}
        />
      )}
      {swap && plan && (
        <MealChangeModal
          plan={plan}
          item={swap}
          onClose={() => setSwap(null)}
        />
      )}
      {detail && <FoodDetail food={detail.food} plannedItem={detail.item} onClose={() => setDetail(null)} />}
    </div>
  );
}
