import { useState } from "react";
import { Link } from "react-router-dom";
import { usePageQuery } from "../../../lib/usePageQuery";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Plus,
  RefreshCw,
  ShoppingBasket,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import type { PlanItem } from "../../../types";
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
  validDate,
} from "../../../utils";
import { API_MODE } from "../../../lib/config";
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
import { FoodDetail, clearDishView } from "../../catalog/components/FoodDetail";
import { FoodPhoto } from "../../catalog/components/FoodPhoto";
import { workbookGiLabel } from "../../catalog/utils/catalogSelection";
import { MealChangeModal } from "../components/MealChangeModal";
import { PlanNutritionDialog } from "../components/PlanNutritionDialog";
import { OptimizerGenerateDialog, clearGeneration } from "../components/OptimizerGenerateDialog";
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
  const { params, change } = usePageQuery();
  const requestedDate = params.get("date");
  const date = validDate(requestedDate) ? requestedDate : localDate();
  const plan =
    (params.get("plan")
      ? w.plans.find((p) => p.id === params.get("plan") && p.date === date)
      : undefined) || w.plans.find((p) => p.date === date);
  const generateOpen = params.get("create") === "1";
  const nutritionOpen = !generateOpen && params.get("nutrition") === "1" && API_MODE === "api";
  const viewItems = !generateOpen && !nutritionOpen ? plan?.items : undefined;
  const detail = viewItems?.find(item => item.id === params.get("item"));
  const detailFood = detail && w.foods.find(food => food.id === detail.dishId);
  const [busy, setBusy] = useState("");
  const setDate = (value: string) => {
    if (validDate(value)) change({ date: value, plan: null });
  };
  const totals = plan && planNutrition(plan, w.foods);
  const kcal = totals?.energyKcal;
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
  function canSwap(item: PlanItem) {
    return plan && !stale && !item.locked && !item.completed &&
      !plan.skippedItems?.some(row => row.id === item.id) &&
      !w.completedMeals.includes(`${plan.id}:${item.id}`) &&
      w.capabilities?.swap !== false &&
      (API_MODE !== "api" || plan.planningMode === "COMBINED_TYPE2");
  }
  const swap = !detail && viewItems?.find(item => item.id === params.get("swap") &&
    canSwap(item) && w.foods.some(food => food.id === item.dishId));

  async function complete(item: PlanItem) {
    if (!plan) return;
    const key = `${plan.id}:${item.id}`;
    const selected = !w.completedMeals.includes(key);
    setBusy(item.id);
    try {
      if (API_MODE !== "api") {
        update((s) => ({
          ...s,
          completedMeals: selected
            ? [...s.completedMeals, key]
            : s.completedMeals.filter((k) => k !== key),
        }));
        return;
      }
      await callService(
        "optimizer",
        "PATCH",
        MEAL_PLANS + "/{id}/items/{itemId}/status",
        {
          ids: { id: plan.id, itemId: item.id },
          body: { status: selected ? "COMPLETED" : "PLANNED" },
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
            <Button onClick={() => change({ create: 1 })}>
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
            <Button onClick={() => change({ create: 1 })}>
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
              {hasSkipped && (
                <Alert>Thực đơn cũ có món đã bỏ qua. Khi đổi món, hệ thống chỉ tính các món còn lại trong ngày.</Alert>
              )}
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
                                    onClick={() => change({ item: item.id })}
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
                                disabled={!!busy || !food || !canSwap(item)}
                                onClick={() => change({ swap: item.id })}
                              >
                                <RefreshCw size={14} />
                                Đổi món / khẩu phần
                              </Button>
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
                        );
                      })}
                    </section>
                  );
                },
              )}
            </div>
            <aside className="stack planner-summary">
              <section className="panel">
                <span className="eyebrow">TỔNG DINH DƯỠNG</span>
                <h2>Cả ngày của bạn</h2>
                {totals && <Nutrition value={totals} compact />}
                <div className="summary-target">
                  <span>Mục tiêu năng lượng</span>
                  <strong>{number(plan.target)} kcal</strong>
                </div>
                {API_MODE === "api" && (
                  <div className="actions workflow-plan-actions">
                    <Button
                      variant="secondary"
                      onClick={() => change({ nutrition: 1 })}
                    >
                      Chi tiết dinh dưỡng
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
        <OptimizerGenerateDialog date={date} onClose={() => change({ create: null, ...clearGeneration }, "close")} />
      )}
      {nutritionOpen && plan && !rejected && (
        <PlanNutritionDialog plan={plan} onClose={() => change({ nutrition: null }, "close")} />
      )}
      {swap && plan && !rejected && (
        <MealChangeModal
          key={swap.id}
          plan={plan}
          item={swap}
          onClose={() => change({ swap: null, target: null, portion: null, preview: null }, "close")}
        />
      )}
      {detail && detailFood && !rejected && <FoodDetail food={detailFood} plannedItem={detail} onClose={() => change({ item: null, ...clearDishView }, "close")} />}
    </div>
  );
}
