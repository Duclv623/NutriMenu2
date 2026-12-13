import { useState, type FormEvent } from "react";
import { Droplet } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, Button } from "../../../components/common/ui";
import { API_MODE } from "../../../lib/config";
import { useApp } from "../../../store/UserDataProvider";
import { localDate, number, uid } from "../../../utils";
import type { CheckIn } from "../../../types";
import { activityService } from "../../activity/services/activityService";
import { reviewStage } from "../../activity/services/energyReview";

export function TodayHealthCard() {
  const { userData: w, update, toast } = useApp();
  const stage = reviewStage(w.profile.energyReviewStartedOn, localDate());
  const [glucose, setGlucose] = useState("");
  const [context, setContext] = useState("Lúc đói");
  const [weight, setWeight] = useState(String(w.profile.weight || ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = w.checkIns
    .filter((entry) => entry.glucose != null)
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) => b.entry.date.localeCompare(a.entry.date) || b.index - a.index,
    )[0]?.entry;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const value = Number(glucose),
      kg = Number(weight);
    if (
      !Number.isFinite(value) ||
      value < 0.1 ||
      value > 60 ||
      !Number.isFinite(kg) ||
      kg < 20 ||
      kg > 400
    ) {
      setError("Kiểm tra đường huyết (0,1–60 mmol/L) và cân nặng (20–400 kg).");
      return;
    }
    setBusy(true);
    try {
      let entry: CheckIn = {
        id: uid(),
        date: localDate(),
        weight: kg,
        glucose: value,
        note: context,
      };
      if (API_MODE === "api") entry = await activityService.checkIn(entry);
      update((state) => ({ ...state, checkIns: [...state.checkIns, entry] }));
      setGlucose("");
      toast("Đã lưu ghi nhận sức khỏe hôm nay.");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="panel today-health"
      aria-labelledby="today-health-title"
    >
      <div className="section-title">
        <h2 id="today-health-title">
          <Droplet size={19} /> Đường huyết hôm nay
        </h2>
      </div>
      <p>Ghi lại số đo để theo dõi cùng các bữa ăn.</p>
      {stage && (
        <Link className={`text-link energy-review${stage === "due" ? " is-due" : ""}`} to="/theo-doi">
          {stage === "due" ? "Đã qua 4 tuần, cần xem lại mục tiêu cân nặng" : "Xem tiến trình cân nặng sau 2 tuần"} →
        </Link>
      )}
      <form onSubmit={save} className="stack">
        <div className="glucose-inputs">
          <label>
            Đường huyết (mmol/L)
            <input
              id="today-glucose"
              type="number"
              min={0.1}
              max={60}
              step={0.1}
              required
              value={glucose}
              placeholder="Ví dụ: 6,4"
              onChange={(e) => setGlucose(e.target.value)}
            />
          </label>
          <label>
            Thời điểm đo
            <select
              value={context}
              onChange={(e) => setContext(e.target.value)}
            >
              <option>Lúc đói</option>
              <option>Trước bữa ăn</option>
              <option>Sau ăn 2 giờ</option>
              <option>Trước khi ngủ</option>
              <option>Thời điểm khác</option>
            </select>
          </label>
        </div>
        <label className="health-weight">
          Cân nặng (kg)
          <input
            type="number"
            min={20}
            max={400}
            step={0.1}
            required
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </label>
        {error && <Alert error>{error}</Alert>}
        <Button type="submit" busy={busy}>
          Lưu ghi nhận
        </Button>
      </form>
      <div className="latest-health" aria-live="polite">
        {latest ? (
          <>
            <div>
              <small>
                Gần nhất ·{" "}
                {latest.date === localDate()
                  ? "Hôm nay"
                  : latest.date.split("-").reverse().join("/")}
              </small>
              <strong>
                {number(latest.glucose, 1)} <span>mmol/L</span>
              </strong>
              {latest.note && <small>{latest.note}</small>}
            </div>
            <Link className="text-link" to="/theo-doi">
              Xem nhật ký →
            </Link>
          </>
        ) : (
          <p>Chưa có số đo. Bắt đầu với ghi nhận đầu tiên của bạn.</p>
        )}
      </div>
    </section>
  );
}
