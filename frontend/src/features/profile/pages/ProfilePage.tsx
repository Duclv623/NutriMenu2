import { API_MODE } from "../../../lib/config";
import { profileService, type PaceOption } from "../services/profileService";
import { ACTIVITY_LEVELS, GOALS, estimateWeightEnergy, estimatedGoalDays, weightPaces } from "../services/weightManagement";
import { isListedFood } from "../../catalog/utils/catalogSelection";
import { useApiResource } from "../../../lib/useApiResource";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useSceneTransition } from "../../../lib/useSceneTransition";
import {
  ArrowRight,
  Check,
  Footprints,
  HeartPulse,
  Info,
  Scale,
  Save,
  ShieldCheck,
  Target,
  UserRound,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import type { Profile, WeightPace } from "../../../types";

import {
  Alert,
  Badge,
  Button,
  Checkbox,
  PageTitle,
} from "../../../components/common/ui";
const GOAL_HINTS: Record<string, string> = {
  maintain: "Giữ cân nặng hiện tại",
  lose: "Hướng tới cân nặng thấp hơn",
  gain: "Hướng tới cân nặng cao hơn",
};
const ACTIVITY_HINTS = [
  "Làm việc bàn giấy",
  "1–3 ngày / tuần",
  "3–5 ngày / tuần",
  "Vận động mỗi ngày",
  "Cường độ cao mỗi ngày",
];
const ALLERGIES = [
  "Cá",
  "Hải sản",
  "Trứng",
  "Sữa",
  "Đậu nành",
  "Hạt",
  "Đậu phộng",
  "Lúa mì",
];

function goalDuration(days: number) {
  if (days < 7) return `khoảng ${Math.max(1, Math.round(days))} ngày`;
  return `khoảng ${Math.round(days / 7)} tuần`;
}

function WeightPaceChoices({ profile, onChange, options }: {
  profile: Profile; onChange: (pace: WeightPace) => void; options: PaceOption[];
}) {
  if (profile.goal !== "lose" && profile.goal !== "gain") return null;
  if (!options.some(({ days }) => days !== null && days > 0)) return null;
  return (
    <fieldset>
      <legend>Tốc độ {profile.goal === "lose" ? "giảm" : "tăng"} cân</legend>
      <div className="profile-choices pace-choices">
        {options.map(({ pace, energy, days }) => (
          <label key={pace} className="profile-choice">
            <input type="radio" name="weightPace" value={pace} disabled={!energy}
              checked={(profile.weightPace ?? "MODERATE") === pace}
              onChange={() => onChange(pace)} />
            <span className="choice-content">
              <strong>{weightPaces[pace].label}</strong>
              {energy && days !== null ? <>
                <span className="pace-kcal">{energy.targetKcal.toLocaleString("vi-VN")} kcal/ngày</span>
                <small>Đạt {profile.targetWeight.toLocaleString("vi-VN")} kg sau {goalDuration(days)}</small>
              </> : <small>Chưa có mức ăn phù hợp cho tốc độ này.</small>}
            </span>
            <Check size={15} className="choice-check" />
          </label>
        ))}
      </div>
      <small>Thời gian là ước tính ban đầu theo cân nặng hiện tại và tốc độ đã chọn. Tiến độ thực tế có thể thay đổi.</small>
    </fieldset>
  );
}

export function ProfilePage() {
  const { userData: w, update, toast } = useApp();
  const navigate = useNavigate();
  const setup = API_MODE === "api" && !w.profile.dateOfBirth;
  const [step, setStep] = useState(1);
  const { ref: sceneRef, transition, moving } = useSceneTransition(step, setup);
  const progress = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (setup && !moving) progress.current?.focus({ preventScroll: true });
  }, [setup, step, moving]);
  useEffect(() => {
    if (setup && step > 1)
      progress.current?.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
          .matches
          ? "instant"
          : "smooth",
      });
  }, [setup, step]);
  const [draft, setDraft] = useState<Profile>(() => ({ ...w.profile }));
  const [excluded, setExcluded] = useState(w.profile.excludedFoods.join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const measurements = JSON.stringify({
    dateOfBirth: draft.dateOfBirth, gender: draft.gender, height: draft.height, weight: draft.weight,
    targetWeight: draft.targetWeight, goal: draft.goal, activityLevel: draft.activityLevel,
    pregnant: draft.pregnant, specialDiet: draft.specialDiet,
  });
  const load = useCallback(async (signal: AbortSignal) => {
    await new Promise<void>(resolve => setTimeout(resolve, 200));
    if (signal.aborted) throw new Error("Đã thay đổi hồ sơ.");
    return profileService.preview(measurements, signal);
  }, [measurements]);
  const ready = draft.dateOfBirth && draft.gender && draft.height && draft.weight && draft.goal && draft.activityLevel;
  const preview = useApiResource(API_MODE === "api" && ready ? load : null);
  const options = API_MODE === "demo" ? (Object.keys(weightPaces) as WeightPace[]).map(pace => {
    const energy = estimateWeightEnergy({ ...draft, weightPace: pace });
    return { pace, energy, days: estimatedGoalDays(draft, energy) };
  }) : preview.data?.options ?? [];
  const selected = options.find(option => option.pace === (draft.weightPace ?? "MODERATE"));
  const bmi = API_MODE === "api" ? preview.data?.bmi ?? null :
    draft.height >= 80 && draft.weight >= 20 ? draft.weight / (draft.height / 100) ** 2 : null;
  const field = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setDraft((p) => ({ ...p, [key]: value }));
  const dirty =
    JSON.stringify({
      ...draft,
      excludedFoods: excluded
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    }) !== JSON.stringify(w.profile);
  const energy = API_MODE === "api" && !dirty ? draft.weightEnergy ?? null : selected?.energy;
  const goalDays = selected?.days ?? null;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || moving) return;
    setError("");
    if (setup && step === 2 && (draft.age < 18 || draft.age > 120)) {
      setError(
        "Vui lòng kiểm tra ngày sinh. Hồ sơ áp dụng cho người từ đủ 18 đến 120 tuổi.",
      );
      return;
    }
    if (setup && step < 3) {
      await transition(() => setStep(step + 1));
      return;
    }
    if (setup && !draft.confirmed) {
      setError("Hãy kiểm tra và xác nhận thông tin trước khi lưu hồ sơ.");
      return;
    }
    const targetWeight = draft.goal === "maintain" ? draft.weight : draft.targetWeight;
    setBusy(true);
    try {
      if (
        !draft.name.trim() ||
        draft.age < 1 ||
        draft.age > 120 ||
        draft.height < 80 ||
        draft.height > 250 ||
        draft.weight < 20 ||
        draft.weight > 400 ||
        targetWeight < 20 ||
        targetWeight > 400
      )
        throw new Error("Vui lòng kiểm tra lại thông tin hồ sơ.");
      let next = {
        ...draft,
        name: draft.name.trim(),
        targetWeight,
        excludedFoods: excluded
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        version: API_MODE === "api" ? draft.version : w.profile.version + 1,
      };
      if (API_MODE === "api") next = await profileService.save(next);
      else next.weightEnergy = estimateWeightEnergy(next);
      if (setup) {
        await transition(() => {
          update((s) => ({ ...s, profile: next }));
          toast("Đã lưu hồ sơ dinh dưỡng.");
          navigate("/", { replace: true });
        });
      } else {
        update((s) => ({ ...s, profile: next }));
        setDraft(next);
        toast("Đã lưu hồ sơ. Thực đơn mới sẽ dùng thông tin vừa cập nhật.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      ref={sceneRef}
      inert={moving || busy}
      aria-busy={busy || moving}
      className={`stack-lg profile-page ${setup ? "is-setup" : ""}`}
    >
      <PageTitle
        title={setup ? "Thiết lập hồ sơ dinh dưỡng" : "Hồ sơ dinh dưỡng"}
        actions={
          !setup && <Badge tone="neutral">Phiên bản {w.profile.version}</Badge>
        }
      />
      <form
        onSubmit={save}
        className={setup ? "profile-setup" : "profile-layout"}
      >
        <div className="stack">
          {setup && (
            <div className="setup-progress-wrap">
              <div className="setup-progress">
                <h2 ref={progress} tabIndex={-1}>
                  Bước {step} / 3
                </h2>
                <progress
                  aria-label="Tiến độ thiết lập hồ sơ"
                  max={3}
                  value={step}
                />
              </div>
              <ol className="setup-steps" aria-label="Các bước thiết lập">
                {["Mục tiêu", "Số đo", "Dị ứng & sức khỏe"].map(
                  (label, index) => (
                    <li
                      key={label}
                      className={index + 1 <= step ? "reached" : ""}
                      aria-current={index + 1 === step ? "step" : undefined}
                    >
                      <span>
                        {index + 1 < step ? <Check size={13} /> : index + 1}
                      </span>
                      {label}
                    </li>
                  ),
                )}
              </ol>
            </div>
          )}
          {(!setup || step === 1) && (
            <section className="panel form-panel">
              <div className="form-section-title">
                <Target size={20} />
                <h2>Mục tiêu và vận động</h2>
              </div>
              <div className="stack">
                <fieldset>
                  <legend>Mục tiêu của bạn</legend>
                  <div className="profile-choices goal-choices">
                    {Object.entries(GOALS).map(([value, label]) => (
                      <label key={value} className="profile-choice">
                        <input
                          type="radio"
                          name="goal"
                          required
                          value={value}
                          checked={draft.goal === value}
                          onChange={() => field("goal", value)}
                        />
                        <span className="choice-content">
                          <Scale size={21} />
                          <strong>{label}</strong>
                          <small>{GOAL_HINTS[value]}</small>
                        </span>
                        <Check size={15} className="choice-check" />
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Mức độ vận động</legend>
                  <div className="profile-choices activity-choices">
                    {Object.entries(ACTIVITY_LEVELS).map(
                      ([value, label], index) => (
                        <label key={value} className="profile-choice">
                          <input
                            type="radio"
                            name="activity"
                            required
                            value={value}
                            checked={draft.activityLevel === value}
                            onChange={() => field("activityLevel", value)}
                          />
                          <span className="choice-content">
                            <Footprints size={20} />
                            <strong>{label.replace(/ \(.+\)/, "")}</strong>
                            <small>{ACTIVITY_HINTS[index]}</small>
                          </span>
                          <Check size={15} className="choice-check" />
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
                <div className="profile-tip">
                  <Info size={16} />
                  Thông tin này giúp hệ thống cá nhân hóa thực đơn theo hồ sơ
                  của bạn.
                </div>
              </div>
            </section>
          )}
          {(!setup || step === 2) && (
            <section className="panel form-panel">
              <div className="form-section-title">
                <UserRound size={20} />
                <div>
                  <h2>Thông tin cá nhân và số đo</h2>
                </div>
              </div>
              <div className={setup ? "measurements-layout" : ""}>
                <div className="form-grid">
                  {!setup && (
                    <label className="span-2">
                      Họ và tên
                      <input
                        value={draft.name}
                        readOnly={API_MODE === "api"}
                        onChange={(e) => field("name", e.target.value)}
                        required
                        maxLength={80}
                        autoComplete="name"
                      />
                    </label>
                  )}
                  {API_MODE === "api" && (
                    <label>
                      Ngày sinh
                      <input
                        type="date"
                        required
                        value={draft.dateOfBirth || ""}
                        onChange={(e) => {
                          const born = new Date(e.target.value + "T12:00:00");
                          const today = new Date();
                          const age = !e.target.value
                            ? 0
                            : today.getFullYear() -
                              born.getFullYear() -
                              (today.getMonth() < born.getMonth() ||
                              (today.getMonth() === born.getMonth() &&
                                today.getDate() < born.getDate())
                                ? 1
                                : 0);
                          setDraft((p) => ({
                            ...p,
                            dateOfBirth: e.target.value,
                            age,
                          }));
                        }}
                      />
                    </label>
                  )}
                  {!setup && (
                    <label>
                      Tuổi
                      <input
                        type="number"
                        min={1}
                        max={120}
                        required
                        readOnly={API_MODE === "api"}
                        value={draft.age || ""}
                        onChange={(e) => field("age", Number(e.target.value))}
                      />
                    </label>
                  )}
                  <label>
                    Giới tính
                    <select
                      required
                      value={draft.gender}
                      onChange={(e) => field("gender", e.target.value)}
                    >
                      <option value="" disabled>
                        Chọn giới tính
                      </option>
                      <option value="female">Nữ</option>
                      <option value="male">Nam</option>
                      <option value="other">Khác / Không cung cấp</option>
                    </select>
                  </label>
                  <label>
                    Chiều cao (cm)
                    <input
                      type="number"
                      min={80}
                      max={250}
                      step={0.1}
                      required
                      value={draft.height || ""}
                      onChange={(e) => field("height", Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Cân nặng hiện tại (kg)
                    <input
                      type="number"
                      min={20}
                      max={400}
                      step={0.1}
                      required
                      value={draft.weight || ""}
                      onChange={(e) => field("weight", Number(e.target.value))}
                    />
                  </label>
                  {draft.goal !== "maintain" && (
                    <label>
                      Cân nặng mục tiêu (kg)
                      <input
                        type="number"
                        min={20}
                        max={400}
                        step={0.1}
                        required
                        value={draft.targetWeight || ""}
                        onChange={(e) =>
                          field("targetWeight", Number(e.target.value))
                        }
                      />
                    </label>
                  )}
                </div>
                {setup && (
                  <aside className="measurement-preview" aria-live="polite">
                    <span className="preview-icon">
                      <HeartPulse size={22} />
                    </span>
                    <h3>Hồ sơ của bạn</h3>
                    <dl>
                      <div>
                        <dt>BMI hiện tại</dt>
                        <dd>
                          {bmi
                            ? bmi.toLocaleString("vi-VN", {
                                maximumFractionDigits: 1,
                              })
                            : "Chờ số đo"}
                        </dd>
                      </div>
                      <div>
                        <dt>Mục tiêu</dt>
                        <dd>{GOALS[draft.goal] || "Chưa chọn"}</dd>
                      </div>
                      <div>
                        <dt>Vận động</dt>
                        <dd>
                          {ACTIVITY_LEVELS[draft.activityLevel] || "Chưa chọn"}
                        </dd>
                      </div>
                    </dl>
                  </aside>
                )}
              </div>
            </section>
          )}
          {(!setup || step >= 2) && (
            <section className="panel form-panel">
              <div className="form-section-title"><Scale size={20} /><h2>Năng lượng quản lý cân nặng</h2></div>
              {preview.error && <Alert error>{preview.error} <Button type="button" onClick={preview.retry}>Thử lại</Button></Alert>}
              {(!setup || step === 2) && <WeightPaceChoices options={options} profile={draft} onChange={pace => field("weightPace", pace)} />}
              {energy ? <div className="stack" aria-live="polite">
                <strong>{energy.targetKcal.toLocaleString("vi-VN")} kcal/ngày theo mục tiêu</strong>
                {goalDays === 0 && <span>Đã đạt mốc {draft.targetWeight.toLocaleString("vi-VN")} kg. Mức ăn hiện tại dùng để giữ cân.</span>}
                {setup && step === 3 && goalDays !== null && goalDays > 0 && (
                  <span>Dự kiến đạt {draft.targetWeight.toLocaleString("vi-VN")} kg sau {goalDuration(goalDays)}.</span>
                )}
                <span>Mức duy trì ước tính {energy.maintenanceKcal.toLocaleString("vi-VN")} kcal/ngày</span>
                <small>Chuyển hóa cơ bản theo Harris–Benedict: {energy.bmrKcal.toLocaleString("vi-VN")} kcal/ngày.</small>
              </div> : <p>{bmi !== null && bmi < 16
                ? "Với BMI dưới 16, bạn nên trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng để lập kế hoạch cân nặng."
                : "Chưa có ước tính phù hợp. Hãy kiểm tra số đo, tuổi, giới tính dùng cho công thức và mục tiêu cân nặng."}</p>}
            </section>
          )}
          {(!setup || step === 3) && (
            <>
              <section className="panel form-panel">
                <div className="form-section-title">
                  <HeartPulse size={20} />
                  <div>
                    <h2>Dị ứng & thực phẩm không ăn</h2>
                    <p>Thông tin này được dùng khi lọc món cho thực đơn.</p>
                  </div>
                </div>
                <div className="stack">
                  <fieldset>
                    <legend>Nhóm thực phẩm gây dị ứng</legend>
                    <div className="allergy-options">
                      {ALLERGIES.map((a) => (
                        <Checkbox
                          key={a}
                          checked={draft.allergies.includes(a)}
                          onChange={(v) =>
                            field(
                              "allergies",
                              v
                                ? [...draft.allergies, a]
                                : draft.allergies.filter((x) => x !== a),
                            )
                          }
                        >
                          {a}
                        </Checkbox>
                      ))}
                    </div>
                    <small>
                      Bỏ trống nếu bạn đã xác nhận không có dị ứng trong các
                      nhóm trên.
                    </small>
                  </fieldset>
                  <label>
                    Thực phẩm / nguyên liệu không ăn
                    <input
                      value={excluded}
                      list="excluded-food-options"
                      onChange={(e) => setExcluded(e.target.value)}
                      maxLength={500}
                      placeholder="Ví dụ: thịt bò, nấm hương"
                    />
                    <datalist id="excluded-food-options">
                      {[
                        ...new Set(
                          w.foods
                            .filter(isListedFood)
                            .flatMap((food) => [
                              food.name,
                              ...food.ingredients.map((i) => i.name),
                            ]),
                        ),
                      ].map((name) => (
                        <option
                          key={name}
                          value={
                            (excluded.includes(",")
                              ? excluded.slice(
                                  0,
                                  excluded.lastIndexOf(",") + 1,
                                ) + " "
                              : "") + name
                          }
                        />
                      ))}
                    </datalist>
                    <small>
                      Phân cách bằng dấu phẩy. Tên được đối chiếu với món và
                      nguyên liệu.
                    </small>
                  </label>
                </div>
              </section>
              <section className="panel form-panel">
                <div className="form-section-title">
                  <ShieldCheck size={20} />
                  <div>
                    <h2>Xác nhận thông tin</h2>
                  </div>
                </div>
                <div className="stack">
                  {((draft.age > 0 && draft.age < 18) ||
                    draft.pregnant ||
                    draft.specialDiet) && (
                    <Alert error>
                      Hồ sơ này nằm ngoài phạm vi tạo thực đơn. Vui lòng tham
                      khảo bác sĩ hoặc chuyên gia dinh dưỡng.
                    </Alert>
                  )}
                  {setup && (
                    <div className="setup-review">
                      <strong>{draft.name}</strong>
                      <br />
                      {draft.age} tuổi · {draft.height} cm · {draft.weight} kg
                      <br />
                      {GOALS[draft.goal]}
                      {draft.goal !== "maintain" &&
                        ` đến ${draft.targetWeight} kg`}{" "}
                      · {ACTIVITY_LEVELS[draft.activityLevel]}
                    </div>
                  )}
                  <Checkbox checked={draft.pregnant} onChange={(v) => field("pregnant", v)}>
                    Tôi đang mang thai.
                  </Checkbox>
                  <Checkbox checked={draft.specialDiet} onChange={(v) => field("specialDiet", v)}>
                    Tôi cần chế độ ăn đặc biệt.
                  </Checkbox>
                  <Checkbox checked={draft.stableType2Only ?? false} onChange={(v) => field("stableType2Only", v)}>
                    Tôi mắc đái tháo đường típ 2, sức khỏe ổn định và không có bệnh lý kèm theo.
                  </Checkbox>
                  {!draft.stableType2Only && (
                    <small>Bạn vẫn có thể lưu hồ sơ. Chỉ xác nhận nếu đúng với tình trạng của bạn.
                      Nếu có bệnh kèm hoặc chưa rõ, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng trước khi lập thực đơn.</small>
                  )}
                  <Checkbox
                    checked={draft.confirmed}
                    onChange={(v) => field("confirmed", v)}
                  >
                    Tôi đã kiểm tra thông tin sức khỏe, dị ứng và món không sử
                    dụng.
                  </Checkbox>
                </div>
              </section>
            </>
          )}
          {error && <Alert error>{error}</Alert>}
          <div className="form-save">
            {setup ? (
              <>
                {step > 1 && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || moving}
                    onClick={() => {
                      setError("");
                      void transition(() => setStep(step - 1), -1);
                    }}
                  >
                    Quay lại
                  </Button>
                )}
                <Button type="submit" busy={busy} disabled={moving}>
                  {step < 3 ? "Tiếp tục" : "Lưu và xem Hôm nay"}
                  <ArrowRight size={16} />
                </Button>
              </>
            ) : (
              <>
                <span>
                  {dirty ? "Có thay đổi chưa lưu" : "Hồ sơ đã được lưu"}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!dirty || busy}
                  onClick={() => {
                    setDraft({ ...w.profile });
                    setExcluded(w.profile.excludedFoods.join(", "));
                    setError("");
                  }}
                >
                  Hủy thay đổi
                </Button>
                <Button type="submit" disabled={!dirty} busy={busy}>
                  <Save size={16} />
                  Lưu hồ sơ
                </Button>
              </>
            )}
          </div>
        </div>
        {!setup && (
          <aside className="stack profile-aside">
            <div className="panel profile-summary">
              <span className="avatar large">
                {draft.name
                  .split(" ")
                  .slice(-2)
                  .map((s) => s[0])
                  .join("")}
              </span>
              <h2>{draft.name}</h2>
              <p>
                {draft.age} tuổi ·{" "}
                {draft.gender === "female"
                  ? "Nữ"
                  : draft.gender === "male"
                    ? "Nam"
                    : "Khác"}
              </p>
              <div>
                <span>
                  Chiều cao<strong>{draft.height} cm</strong>
                </span>
                <span>
                  Cân nặng<strong>{draft.weight} kg</strong>
                </span>
              </div>
            </div>
            <div className="profile-help">
              <ShieldCheck size={25} />
              <h3>Bạn chủ động với thông tin của mình.</h3>
              <p>
                Khi thay đổi hồ sơ, thực đơn cũ được giữ để xem lại. Bạn cần tạo
                thực đơn mới để áp dụng các điều kiện mới.
              </p>
              <span>
                <Check size={15} />
                Theo dõi phiên bản hồ sơ
              </span>
              <span>
                <Check size={15} />
                Không bỏ qua dị ứng đã khai báo
              </span>
            </div>
          </aside>
        )}
      </form>
    </div>
  );
}
