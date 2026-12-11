import { useState } from "react";
import {
  ArrowRight,
  Check,
  MessageSquare,
  Plus,
  UtensilsCrossed,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Alert,
  Button,
  FoodMark,
  PageTitle,
} from "../../../components/common/ui";
import { MEALS } from "../../../data/seed";
import { dailySummaries, noRecordedNutrition } from "../../../insights";
import { API_MODE } from "../../../lib/config";
import { useApp } from "../../../store/UserDataProvider";
import type { PlanItem } from "../../../types";
import {
  dateLabel,
  localDate,
  mealProfileIssue,
  number,
  planCarbohydrateLabel,
  planUsesHistoricalData,
  scaleAmount,
  servingLabel,
} from "../../../utils";
import { mealPlanService } from "../../meals/services/mealPlanService";

export function DashboardPage() {
  const { userData: w, update, reload, toast } = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const today = localDate();
  const day = dailySummaries(w, today, 1)[0];
  const { plan, planned: totals, target: calorieGoal } = day;
  const occupied = w.plans.some((p) => p.date === today);
  const plannerUrl = `/thuc-don?date=${today}${plan ? "&plan=" + encodeURIComponent(plan.id) : ""}`;
  const title = <PageTitle title="Hôm nay" eyebrow={dateLabel(today)} />;
  if (!plan || !totals) {
    const issue = mealProfileIssue(w.profile);
    return (
      <div className="dashboard stack-lg">
        {title}
        <section className="panel today-start">
          <UtensilsCrossed size={28} aria-hidden="true" />
          <h2>
            {occupied
              ? "Thực đơn hôm nay chưa có món để ghi nhận"
              : "Hôm nay bạn chưa có thực đơn"}
          </h2>
          <p>
            {occupied
              ? "Mở thực đơn để xem tình trạng các bữa trong ngày."
              : issue ||
                "Chọn thực đơn cho hôm nay để bắt đầu ghi nhận từng món đã ăn."}
          </p>
          <div className="actions">
            {occupied ? (
              <Link className="button primary" to={plannerUrl}>
                Xem thực đơn hôm nay
              </Link>
            ) : issue ? (
              <Link className="button primary" to="/ho-so">
                Kiểm tra hồ sơ
              </Link>
            ) : (
              <Link className="button primary" to={plannerUrl + "&create=1"}>
                <Plus size={17} />
                Tạo thực đơn hôm nay
              </Link>
            )}
            <Link className="text-link" to="/tro-ly">
              <MessageSquare size={16} />
              Hỏi trợ lý
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const consumed = day.recorded || noRecordedNutrition();
  const planId = plan.id;
  const stale = plan.profileVersion !== w.profile.version;
  const recorded = new Set(w.completedMeals);
  const items = [...plan.items].sort((a, b) =>
    MEALS[a.meal].time.localeCompare(MEALS[b.meal].time),
  );
  const next = items.find((item) => !recorded.has(`${plan.id}:${item.id}`));
  const remaining = items.filter((item) => item !== next);

  async function toggle(key: string, completed: boolean) {
    if (pending || stale) return;
    setPending(key);
    try {
      if (API_MODE === "api")
        await mealPlanService.completeMeal(key, completed);
      update((s) => ({
        ...s,
        completedMeals: completed
          ? [...new Set([...s.completedMeals, key])]
          : s.completedMeals.filter((x) => x !== key),
      }));
      if (API_MODE === "api") {
        try {
          await reload(true);
        } catch {
          toast("Đã cập nhật ghi nhận. Hãy tải lại để đồng bộ thực đơn.");
        }
      }
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  function mealRow(item: PlanItem, featured = false) {
    const key = `${planId}:${item.id}`;
    const checked = recorded.has(key);
    const food = w.foods.find((f) => f.id === item.dishId);
    const name = food?.name || item.name || "Món trong thực đơn";
    const kcal = item.nutrition
      ? item.nutrition.energyKcal
      : scaleAmount(food?.nutrition.energyKcal, item.servingMultiplier);
    return (
      <div className="today-meal" key={key}>
        {food && <FoodMark food={food} small={!featured} />}
        <div className="meal-copy">
          <small>{MEALS[item.meal].name}</small>
          <Link to={plannerUrl}>{name}</Link>
          <p>
            {food
              ? servingLabel(food, item.servingMultiplier)
              : item.householdUnitDisplay}
            {kcal != null && ` · ${number(kcal)} kcal`}
          </p>
        </div>
        <Button
          type="button"
          variant={featured ? "primary" : "secondary"}
          aria-label={`${checked ? "Bỏ ghi nhận" : "Ghi nhận đã ăn"} ${name}`}
          aria-pressed={checked}
          disabled={stale || pending !== null}
          busy={pending === key}
          onClick={() => void toggle(key, !checked)}
        >
          {checked ? <Check size={16} /> : <Plus size={16} />}
          {checked ? "Đã ghi nhận" : "Ghi nhận đã ăn"}
        </Button>
      </div>
    );
  }

  return (
    <div className="dashboard stack-lg">
      {title}
      {stale && (
        <Alert>
          Hồ sơ đã thay đổi.{" "}
          <Link to={plannerUrl}>Xem lại thực đơn hôm nay</Link> trước khi ghi
          nhận.
        </Alert>
      )}
      <section className="panel today-next">
        <div className="section-title">
          <h2>{next ? "Món tiếp theo" : "Đã ghi nhận đủ các món hôm nay"}</h2>
          <span aria-live="polite">
            {day.recordedCount}/{day.itemCount} món
          </span>
        </div>
        {next && mealRow(next, true)}
      </section>
      {planUsesHistoricalData(plan, w.foods) && (
        <Alert>Thực đơn này sử dụng dữ liệu dinh dưỡng cũ.</Alert>
      )}
      <section
        className="panel daily-nutrition"
        aria-labelledby="today-nutrition"
      >
        <div className="section-title">
          <h2 id="today-nutrition">Dinh dưỡng hôm nay</h2>
        </div>
        <div className="daily-body">
          <div
            className={`energy-ring${calorieGoal === null ? " no-goal" : ""}`}
            style={
              {
                "--progress":
                  calorieGoal && consumed.energyKcal !== null
                    ? `${Math.min(100, (consumed.energyKcal / calorieGoal) * 100)}%`
                    : "0%",
              } as React.CSSProperties
            }
          >
            <div>
              <strong>
                {consumed.energyKcal == null
                  ? "—"
                  : number(consumed.energyKcal)}
              </strong>
              <span>
                {day.recordedCount ? "kcal đã ghi nhận" : "Chưa ghi nhận"}
              </span>
            </div>
          </div>
          <div className="daily-details">
            <div className="energy-target">
              <span>Mục tiêu năng lượng</span>
              <strong>
                {calorieGoal === null ? (
                  "Chưa có"
                ) : (
                  <>
                    {number(calorieGoal)} <small>kcal</small>
                  </>
                )}
              </strong>
            </div>
            <p className="macro-caption">Đã ghi nhận / theo thực đơn</p>
            <div className="macro-bars">
              {(
                [
                  [
                    planCarbohydrateLabel(plan.items, w.foods),
                    consumed.netCarbG,
                    totals.netCarbG,
                    "carb",
                  ],
                  ["Chất đạm", consumed.proteinG, totals.proteinG, "protein"],
                  ["Chất béo", consumed.fatG, totals.fatG, "fat"],
                ] as const
              ).map(([label, value, target, tone]) => (
                <div key={label}>
                  <div>
                    <span>{label}</span>
                    <strong>
                      {number(value, 1)} <small>/ {number(target, 1)} g</small>
                    </strong>
                  </div>
                  {target !== null && value !== null && target > 0 && (
                    <div className="track" aria-hidden="true">
                      <span
                        className={tone}
                        style={{
                          width: `${Math.min(100, (value / target) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel-bottom">
          <Link to="/theo-doi">
            Xem xu hướng dinh dưỡng <ArrowRight size={15} />
          </Link>
        </div>
      </section>
      {!!remaining.length && (
        <section className="panel today-list">
          <div className="section-title">
            <h2>
              {next ? "Các món còn lại trong ngày" : "Các món đã ghi nhận"}
            </h2>
          </div>
          {remaining.map((item) => mealRow(item))}
        </section>
      )}
      <div className="actions">
        <Link className="text-link" to={plannerUrl}>
          Xem thực đơn hôm nay <ArrowRight size={15} />
        </Link>
        <Link
          className="text-link"
          to={`/tro-ly?plan=${encodeURIComponent(plan.id)}&date=${today}`}
        >
          <MessageSquare size={16} />
          Hỏi trợ lý về thực đơn
        </Link>
      </div>
    </div>
  );
}
