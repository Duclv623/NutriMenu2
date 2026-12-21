import { useCallback, useEffect, useState } from "react";
import { usePageQuery, queryChoice, queryNumber } from "../../../lib/usePageQuery";
import { useApiResource } from "../../../lib/useApiResource";
import { Alert, Button, Loading } from "../../../components/common/ui";
import { useApp } from "../../../store/UserDataProvider";
import { number } from "../../../utils";
import { mealInsightsService } from "../services/mealInsightsService";

export function OptimizerHistoryTools() {
  const { userData } = useApp();
  const { params, change } = usePageQuery();
  const days = queryChoice(params.get("days"), ["7", "14", "30", "90"], "7");
  const recentQuery = queryNumber(params.get("recent"), 90, 0);
  const [recentDays, setRecentDays] = useState(String(recentQuery || 3));
  useEffect(() => {
    if (recentQuery) setRecentDays(String(recentQuery));
  }, [recentQuery]);
  const loadAnalytics = useCallback((signal: AbortSignal) =>
    mealInsightsService.analytics(days, signal), [days]);
  const loadRecent = useCallback((signal: AbortSignal) =>
    mealInsightsService.recent(recentQuery, signal), [recentQuery]);
  const { data: analytics, error } = useApiResource(loadAnalytics);
  const { data: recent, error: recentError, retry } = useApiResource(recentQuery ? loadRecent : null);
  const recentLoading = !!recentQuery && !recent && !recentError;
  return (
    <div className="workflow-comparison">
      <section className="panel workflow-panel stack">
        <h2>Thống kê dinh dưỡng</h2>
        <label>
          Khoảng thống kê
          <select
            value={days}
            onChange={(event) => change({ days: event.target.value })}
          >
            {["7", "14", "30", "90"].map((value) => (
              <option key={value} value={value}>
                {value} ngày
              </option>
            ))}
          </select>
        </label>
        {!analytics && !error && <Loading />}
        {error && <Alert error>{error}</Alert>}
        {analytics &&
          (analytics.completedItemsCount ? (
            <dl className="service-result-fields meal-history-stats">
              {[
                ["Món đã ăn", String(analytics.completedItemsCount)],
                ["Tỷ lệ ghi nhận", number(analytics.adherenceRatePct, 1) + "%"],
                [
                  "Năng lượng/ngày",
                  number(analytics.avgDailyCaloriesKcal, 1) + " kcal",
                ],
                [
                  "Carbs thuần/ngày",
                  number(analytics.avgDailyNetCarbG, 1) + " g",
                ],
                ["Chất xơ/ngày", analytics.avgDailyFiberG == null ? "Chưa có" : number(analytics.avgDailyFiberG, 1) + " g"],
                ["GL/ngày", number(analytics.avgDailyGl, 1)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>Chưa có món đã ăn được ghi nhận trong giai đoạn này.</p>
          ))}
      </section>
      <section className="panel workflow-panel stack">
        <h2>Món trong thực đơn gần đây</h2>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (recentQuery === Number(recentDays)) retry();
            else change({ recent: recentDays });
          }}
        >
          <label>
            Số ngày (1–90)
            <input
              type="number"
              min={1}
              max={90}
              disabled={recentLoading}
              required
              value={recentDays}
              onChange={(event) => {
                setRecentDays(event.target.value);
                if (recentQuery) change({ recent: null }, "replace");
              }}
            />
          </label>
          <div>
            <Button type="submit" variant="secondary" busy={recentLoading}>
              Xem món gần đây
            </Button>
          </div>
        </form>
        {recentError && <Alert error>{recentError}</Alert>}
        {recent &&
          (recent.length ? (
            <ul>
              {recent.map((id) => (
                <li key={id}>
                  {userData.foods.find((food) => food.id === String(id))
                    ?.name ?? "Món #" + id}
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có món trong các thực đơn của khoảng ngày này.</p>
          ))}
      </section>
    </div>
  );
}
