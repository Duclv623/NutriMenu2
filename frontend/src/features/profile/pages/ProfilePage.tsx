import { API_MODE } from "../../../lib/config";
import { profileService, type PaceOption } from "../services/profileService";
import { ACTIVITY_LEVELS, GOALS, estimateWeightEnergy, demoPaceOption, demoReviewChanged, weightPaces } from "../services/weightManagement";
import { isListedFood } from "../../catalog/utils/catalogSelection";
import { useApiResource } from "../../../lib/useApiResource";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { localDate } from "../../../utils";
import { useLocation, useNavigate } from "react-router-dom";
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
  if (!options.length || !profile.targetWeight || !profile.weight ||
      (profile.goal === "lose" ? profile.weight <= profile.targetWeight : profile.weight >= profile.targetWeight)) return null;
  if (options.every(option => !option.energy && !option.limitKcal)) return null;
  return (
    <fieldset>
      <legend>Tốc độ {profile.goal === "lose" ? "giảm" : "tăng"} cân</legend>
      <div className="profile-choices pace-choices">
        {options.map(({ pace, energy, days, adjustmentKcal, limitKcal, capped, nominalPercent, unavailableReason }) => (
          <label key={pace} className="profile-choice">
            <input type="radio" name="weightPace" value={pace} disabled={!energy}
              checked={(profile.weightPace ?? "MODERATE") === pace}
              onChange={() => onChange(pace)} />
            <span className="choice-content">
              <strong>{weightPaces[pace].label}</strong>
              {energy && days !== null ? <>
                <span className="pace-kcal">{energy.targetKcal.toLocaleString("vi-VN")} kcal/ngày</span>
                <span className="pace-change">
                  {adjustmentKcal > 0 ? "+" : "−"}{Math.abs(adjustmentKcal)} kcal/ngày
                  {nominalPercent ? ` · ${nominalPercent}%` : " · mức cố định"}
                </span>
                {capped && <small className="pace-limit">
                  Đã áp dụng giới hạn {limitKcal} kcal. Thực tế {(
                    Math.abs(adjustmentKcal) * 100 / energy.maintenanceKcal
                  ).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% mức duy trì.
                </small>}
                <small>Dự kiến đạt {profile.targetWeight.toLocaleString("vi-VN")} kg sau {goalDuration(days)}</small>
              </> : <small>{unavailableReason || "Chưa có mức ăn phù hợp cho tốc độ này."}</small>}
            </span>
            <Check size={15} className="choice-check" />
          </label>
        ))}
      </div>
      <small>Thời gian chỉ là ước tính ban đầu và có thể thay đổi. Hãy đánh giá lại sau 2–4 tuần.</small>
    </fieldset>
  );
}

export function ProfilePage() {
  const { userData: w, update, toast, user } = useApp();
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
  const location = useLocation();
  const legacy = w.profile.energyFormula === "FIXED_V1";
  const [acceptFormula, setAcceptFormula] = useState(false);
  const [review, setReview] = useState(() => {
    const entry = location.state?.weightReview;
    return entry && entry.owner === user?.id && entry.version === w.profile.version && Number.isFinite(entry.weight)
      && entry.weight >= 20 && entry.weight <= 400 ? { weight: Number(entry.weight) } : null;
  });
  const [draft, setDraft] = useState<Profile>(() => review
    ? { ...w.profile, weight: review.weight, gainReviewConfirmed: false }
    : { ...w.profile });
  useEffect(() => {
    if (location.state?.weightReview) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  const [excluded, setExcluded] = useState(w.profile.excludedFoods.join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const measurements = JSON.stringify({
    compareLegacy: legacy,
    dateOfBirth: draft.dateOfBirth, gender: draft.gender, height: draft.height, weight: draft.weight,
    targetWeight: draft.targetWeight, goal: draft.goal, activityLevel: draft.activityLevel,
    pregnant: draft.pregnant, specialDiet: draft.specialDiet,
    unintentionalWeightLoss: draft.unintentionalWeightLoss, gainReviewConfirmed: draft.gainReviewConfirmed,
  });
  const load = useCallback(async (signal: AbortSignal) => {
    await new Promise<void>(resolve => setTimeout(resolve, 200));
    if (signal.aborted) throw new Error("Đã thay đổi hồ sơ.");
    return profileService.preview(measurements, signal);
  }, [measurements]);
  const ready = draft.dateOfBirth && draft.gender && draft.height && draft.weight && draft.goal && draft.activityLevel;
  const preview = useApiResource(API_MODE === "api" && ready ? load : null);
  const useFixed = legacy && !acceptFormula;
  const pace = draft.weightPace ?? "MODERATE";
  const demoOptions = (energyFormula: Profile["energyFormula"]) =>
    (Object.keys(weightPaces) as WeightPace[]).map(value => demoPaceOption({ ...draft, energyFormula }, value));
  const percentageOptions = API_MODE === "demo" ? demoOptions("PERCENT_V2") : preview.data?.options ?? [];
  const options = !useFixed ? percentageOptions :
    API_MODE === "demo" ? demoOptions("FIXED_V1") : preview.data?.legacyOptions ?? [];
  const selected = options.find(option => option.pace === pace);
  const proposed = percentageOptions.find(option => option.pace === pace);
  const bmi = API_MODE === "api" ? preview.data?.bmi ?? null :
    draft.height >= 80 && draft.weight >= 20 ? draft.weight * 10000 / (draft.height * draft.height) : null;
  const gaining = draft.goal === "gain" && draft.targetWeight > draft.weight;
  const needsReview = gaining && bmi !== null && bmi >= 16 && draft.unintentionalWeightLoss != null
    && (bmi < 18.5 || draft.unintentionalWeightLoss);
  const field = <K extends keyof Profile>(key: K, value: Profile[K]) => {
    setDraft((p) => ({
      ...p,
      ...(["goal", "weight", "height", "targetWeight", "unintentionalWeightLoss"].includes(key) ? { gainReviewConfirmed: false } : {}),
      ...(key === "goal" && value !== "gain" ? { unintentionalWeightLoss: null } : {}),
      [key]: value,
    }));
  };
  const dirty = acceptFormula || !!review ||
    JSON.stringify({
      ...draft,
      excludedFoods: excluded
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    }) !== JSON.stringify(w.profile);
  const savedEnergy = API_MODE === "api" ? w.profile.weightEnergy : estimateWeightEnergy(w.profile);
  const energy = !dirty && !setup ? savedEnergy : selected?.energy;
  const waiting = API_MODE === "api" && !!ready && !preview.data;
  const invalidPace = !!selected && !selected.energy && options.some(option => option.energy);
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
    if (waiting || invalidPace) {
      setError(invalidPace ? "Hãy chọn một tốc độ có mức năng lượng phù hợp." : "Hãy chờ kết quả xem trước hoặc thử lại.");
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
      if (API_MODE === "api") {
        next = await profileService.save({ ...next, acceptPercentageFormula: acceptFormula, restartEnergyReview: !!review });
      } else {
        next.energyFormula = legacy && !acceptFormula ? "FIXED_V1" : "PERCENT_V2";
        if (next.energyFormula === "PERCENT_V2" && (review || acceptFormula || !next.energyReviewStartedOn || demoReviewChanged(w.profile, next)))
          next.energyReviewStartedOn = localDate();
        next.weightEnergy = estimateWeightEnergy(next);
      }
      setAcceptFormula(false);
      setReview(null);
      if (setup) {
        await transition(() => {
          update((s) => ({ ...s, profile: next }));
          toast("Đã lưu hồ sơ dinh dưỡng.");
          navigate("/", { replace: true });
        });
      } else {
        update((s) => ({ ...s, profile: next }));
        setDraft(next);
        toast(next.weightEnergy && next.confirmed && next.stableType2Only
          ? "Đã lưu hồ sơ. Thực đơn mới sẽ dùng thông tin vừa cập nhật."
          : "Đã lưu hồ sơ. Chưa đủ điều kiện để tạo thực đơn.");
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
              {review && <Alert>
                Lần cân gần nhất là {review.weight.toLocaleString("vi-VN")} kg. Hãy kiểm tra mức năng lượng dự kiến rồi lưu hồ sơ để bắt đầu đợt theo dõi mới.
              </Alert>}
              {legacy && <div className="stack energy-legacy">
                <strong>Mức hiện tại theo cách tính cũ{savedEnergy ? " · " + savedEnergy.targetKcal.toLocaleString("vi-VN") + " kcal/ngày" : " · chưa có ước tính"}</strong>
                {proposed && <span>Theo tỷ lệ mới với lựa chọn hiện tại · {proposed.energy
                  ? proposed.energy.targetKcal.toLocaleString("vi-VN") + " kcal/ngày"
                  : proposed.unavailableReason}</span>}
                <span>{useFixed ? "Đang dùng mức điều chỉnh cố định." : "Đang xem trước cách tính theo tỷ lệ."} Thực đơn đã lưu sẽ giữ nguyên.</span>
                <Checkbox checked={acceptFormula} onChange={setAcceptFormula}>
                  Tôi đồng ý áp dụng cách tính theo tỷ lệ khi lưu hồ sơ.
                </Checkbox>
              </div>}
              {gaining && (!setup || step === 2) && <fieldset className="stack gain-screen">
                <legend>Gần đây bạn có sụt cân ngoài ý muốn không?</legend>
                <div className="gain-answers">
                  {[false, true].map(value => <label key={String(value)}>
                    <input type="radio" name="unintentionalWeightLoss" checked={draft.unintentionalWeightLoss === value}
                      onChange={() => field("unintentionalWeightLoss", value)} />
                    {value ? "Có" : "Không"}
                  </label>)}
                </div>
                {needsReview && <Checkbox checked={draft.gainReviewConfirmed ?? false} onChange={v => field("gainReviewConfirmed", v)}>
                  Tôi đã trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng về mục tiêu tăng cân này.
                </Checkbox>}
              </fieldset>}
              {preview.error && <Alert error>{preview.error} <Button type="button" onClick={preview.retry}>Thử lại</Button></Alert>}
              {(!setup || step === 2) && <WeightPaceChoices options={options} profile={draft} onChange={pace => field("weightPace", pace)} />}
              {waiting && !preview.error ? <p role="status">Đang cập nhật ước tính…</p> : energy ? <div className="stack" aria-live="polite">
                <strong>{energy.targetKcal.toLocaleString("vi-VN")} kcal/ngày theo mục tiêu</strong>
                {goalDays === 0 && <span>Đã đạt mốc {draft.targetWeight.toLocaleString("vi-VN")} kg. Mức ăn hiện tại dùng để giữ cân.</span>}
                {setup && step === 3 && goalDays !== null && goalDays > 0 && (
                  <span>Dự kiến đạt {draft.targetWeight.toLocaleString("vi-VN")} kg sau {goalDuration(goalDays)}.</span>
                )}
                <span>Mức duy trì ước tính {energy.maintenanceKcal.toLocaleString("vi-VN")} kcal/ngày</span>
                <small>Chuyển hóa cơ bản theo Harris–Benedict: {energy.bmrKcal.toLocaleString("vi-VN")} kcal/ngày.</small>
                {!useFixed && goalDays != null && goalDays > 0 && <small>Các tỷ lệ trên mức duy trì đang được thử nghiệm. Hãy trao đổi với chuyên gia trước khi áp dụng, đặc biệt nếu bạn dùng thuốc có nguy cơ gây hạ đường huyết.</small>}
              </div> : !preview.error && <p role="status">{selected?.unavailableReason || (!dirty && w.profile.mealProfileIssue) || "Chưa có ước tính phù hợp. Hãy kiểm tra số đo, tuổi, giới tính dùng cho công thức và mục tiêu cân nặng."}
                {gaining && !invalidPace && " Bạn có thể lưu hồ sơ và hoàn tất đánh giá trước khi tạo thực đơn."}</p>}
              {invalidPace && <Alert error>Hãy chọn tốc độ khác có mức năng lượng phù hợp.</Alert>}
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
                <Button type="submit" busy={busy} disabled={moving || (step === 3 && (waiting || invalidPace))}>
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
                    setReview(null);
                    setAcceptFormula(false);
                    setDraft({ ...w.profile });
                    setExcluded(w.profile.excludedFoods.join(", "));
                    setError("");
                  }}
                >
                  Hủy thay đổi
                </Button>
                <Button type="submit" disabled={!dirty || waiting || invalidPace} busy={busy}>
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
