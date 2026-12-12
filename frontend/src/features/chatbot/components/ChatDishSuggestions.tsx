import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Alert, Badge, Button, FoodMark } from "../../../components/common/ui";
import { MEALS } from "../../../data/seed";
import { useReplacementOptions } from "../../meals/services/useReplacementOptions";
import { API_MODE } from "../../../lib/config";
import { useApp } from "../../../store/UserDataProvider";
import type {
  Food,
  MealChangeIntent,
  MealResult,
  Plan,
  PlanItem,
} from "../../../types";
import {
  assertEligible,
  dateLabel,
  number,
  servingLabel,
  planNutrition,
  mealProfileIssue,
} from "../../../utils";
import { isListedFood } from "../../catalog/utils/catalogSelection";
import { mealPlanService } from "../../meals/services/mealPlanService";
import { RevealSequence } from "./ProgressiveResponse";
import {
  chatDishAllowed,
  chatDishRestrictionReasons,
  matchesDishTerm,
  rankedReplacements,
  replacementFoods,
  replacementPortions,
} from "../../meals/services/mealChangeOptions";

type Selection = { food: Food; item: PlanItem; amount: number };

export function ChatDishSuggestions({
  plan,
  editor,
  query,
  busy,
  onFood,
  onSelectPlan,
  onBusy,
  onSaved,
  onEditor,
  onPrepare,
}: {
  plan?: Plan;
  editor?: NonNullable<MealResult["editor"]>;
  query?: { terms: string[] };
  busy: boolean;
  onFood: (food: Food) => void;
  onSelectPlan: (id: string) => void;
  onBusy: (busy: boolean) => void;
  onSaved: (plan: Plan, itemId: string) => void;
  onEditor: (itemId: string) => void;
  onPrepare: (item: PlanItem, food: Food) => void;
}) {
  const { userData: w, update, toast } = useApp();
  const [itemId, setItemId] = useState(
    editor?.itemIds.length === 1 ? editor.itemIds[0] : "",
  );
  const [limit, setLimit] = useState(3);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [choosing, setChoosing] = useState<Food | null>(null);
  const [checked, setChecked] = useState<Plan | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    setSelected(null);
    setChecked(null);
    setError("");
  }, [plan?.id, plan?.version, w.profile.version]);
  const source = plan?.items.find((item) => item.id === itemId);
  const intent: MealChangeIntent = editor
    ? {
        excludedTerms: editor.excludedTerms,
        preferredTerms: editor.preferredTerms,
        requestedServings: editor.requestedServings,
        keepDish: editor.keepDish,
        replaceDish: editor.replaceDish,
        servingDirection: editor.servingDirection,
        servingFactor: editor.servingFactor,
        nutrientDirections: editor.nutrientDirections,
        wholeDay: editor.wholeDay,
      }
    : { replaceDish: true };
  const unavailable = (item: PlanItem) =>
    item.locked ||
    item.completed ||
    w.completedMeals.includes(`${plan?.id}:${item.id}`);
  const stale =
    !!editor &&
    (!plan || editor.planId !== plan.id || editor.baseVersion !== plan.version);
  const disabled = busy || working || stale || w.capabilities?.swap === false;
  const targets =
    plan?.items.filter(
      (item) =>
        !unavailable(item) && (!editor || editor.itemIds.includes(item.id)),
    ) || [];
  const optionsPlan = !stale && (query || (source && !unavailable(source))) ? plan : undefined;
  const remote = useReplacementOptions(optionsPlan, query ? undefined : source?.id, intent);
  const suggestions = API_MODE === "api"
    ? (remote.data ?? []).flatMap(option => {
        const food = w.foods.find(row => row.id === option.dishId);
        return food ? [{ food, amount: option.amount, nutrition: option.nutrition }] : [];
      })
    : plan && source && !unavailable(source)
      ? rankedReplacements(w.foods, w.profile, plan, source, intent, false)
      : [];
  const catalogMatches = query
    ? w.foods.filter(
        (food) =>
          isListedFood(food) &&
          query.terms.every((term) => matchesDishTerm(food, term)),
      )
    : [];
  const catalog = catalogMatches.filter((food) =>
    chatDishAllowed(food, w.profile),
  );
  const candidateTargets = (food: Food) => API_MODE === "api"
    ? targets.filter(item => remote.data?.some(option => option.itemId === item.id && option.dishId === food.id))
    : targets.filter(
      (item) =>
        replacementFoods(
          [food, ...w.foods.filter((row) => row.id !== food.id)],
          w.profile,
          plan!,
          item,
          { replaceDish: true },
        ).some((row) => row.id === food.id) &&
        food.id !== item.dishId &&
        replacementPortions(food, item, undefined, false).length >
          0,
    );
  const applicationReasons = (food: Food) => {
    const reasons = chatDishRestrictionReasons(food, w.profile);
    const profileIssue = mealProfileIssue(w.profile);
    if (profileIssue) reasons.push(profileIssue);
    if (food.catalogUse === "lookup")
      reasons.push(
        "Món này thuộc danh mục chỉ tra cứu, chưa hỗ trợ đưa vào thực đơn.",
      );
    if (!reasons.length && plan && (API_MODE === "demo" || remote.data) && !candidateTargets(food).length)
      reasons.push(
        "Chưa có món cùng nhóm có thể thay trong thực đơn này, hoặc món chưa được hỗ trợ ở chế độ thực đơn đang chọn.",
      );
    return reasons;
  };

  async function preview(selection: Selection) {
    if (!plan || disabled || inFlight.current || unavailable(selection.item))
      return;
    inFlight.current = true;
    setWorking(true);
    onBusy(true);
    setError("");
    setChecked(null);
    setChoosing(null);
    setSelected(selection);
    try {
      assertEligible(w.profile);
      const valid = suggestions.some(row =>
        row.food.id === selection.food.id && row.amount === selection.amount);
      if (!valid)
        throw new Error(
          "Món hoặc khẩu phần không còn phù hợp. Hãy chọn lại phương án.",
        );
      if (API_MODE === "api") {
        const next = await mealPlanService.previewSwap(
          plan,
          selection.item.id,
          selection.food.id,
          selection.amount,
          intent,
        );
        if (
          !next.summary?.planned ||
          !next.validationPassed ||
          !next.changeSignature ||
          !["OPTIMAL", "FEASIBLE"].includes(next.solverStatus)
        )
          throw new Error(
            next.notes.join(" ") || "Chưa có phương án đổi món hợp lệ.",
          );
        setChecked(next);
      } else {
        setChecked({
          ...plan,
          items: plan.items.map((item) =>
            item.id === selection.item.id
              ? {
                  ...item,
                  name: selection.food.name,
                  dishId: selection.food.id,
                  servingMultiplier: selection.amount,
                  nutrition: undefined,
                }
              : item,
          ),
          solverStatus: "NOT_RUN",
          notes: ["Xem trước dữ liệu minh họa."],
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setWorking(false);
      onBusy(false);
    }
  }

  async function apply() {
    if (
      !plan ||
      !selected ||
      !checked ||
      disabled ||
      inFlight.current ||
      unavailable(selected.item)
    )
      return;
    inFlight.current = true;
    setWorking(true);
    onBusy(true);
    setError("");
    let saved: Plan | undefined;
    try {
      assertEligible(w.profile);
      if (plan.profileVersion !== w.profile.version)
        throw new Error(
          "Hồ sơ đã thay đổi. Hãy tải lại thực đơn trước khi đổi món.",
        );
      const next =
        API_MODE === "api"
          ? await mealPlanService.swap(
              plan,
              selected.item.id,
              selected.food.id,
              selected.amount,
              checked.changeSignature,
              intent,
            )
          : { ...checked, version: plan.version + 1 };
      if (
        API_MODE === "api" &&
        (!next.validationPassed ||
          next.profileVersion !== w.profile.version ||
          !["OPTIMAL", "FEASIBLE"].includes(next.solverStatus))
      )
        throw new Error(
          "Máy chủ chưa xác nhận thay đổi hợp lệ. Hãy tải lại thực đơn để kiểm tra.",
        );
      update((state) => ({
        ...state,
        plans: state.plans.map((row) => (row.id === next.id ? next : row)),
      }));
      saved = next;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setWorking(false);
      onBusy(false);
    }
    if (saved) {
      toast("Đã lưu thay đổi thực đơn.");
      onSaved(saved, selected.item.id);
    }
  }

  const rows = query
    ? [
        ...catalog,
        ...catalogMatches.filter((food) => !chatDishAllowed(food, w.profile)),
      ]
        .slice(0, limit)
        .map((food) => ({ food, amount: 1, nutrition: food.nutrition }))
    : suggestions.slice(0, limit);
  const total = query ? catalogMatches.length : suggestions.length;
  const fishNeedsClarification =
    w.profile.allergies.some((label) =>
      ["Hải sản", "ALLERGEN_SEAFOOD"].includes(label),
    ) &&
    [...(query?.terms || []), ...(editor?.preferredTerms || [])].some((term) =>
      /^(?:cá|ca)$/.test(term),
    );
  const before = plan && checked && planNutrition(plan, w.foods);
  const after = checked && planNutrition(checked, w.foods);
  return (
    <section
      className="chat-edit-card chat-suggestions"
      aria-label={query ? "Món trong hệ thống" : "Đề xuất đổi món"}
    >
      <div className="chat-suggestions-heading">
        <RefreshCw size={17} />
        <strong>{query ? "Món trong hệ thống" : "Đề xuất đổi món"}</strong>
        {!query && <Badge tone="neutral">Chưa áp dụng</Badge>}
      </div>
      {query ? (
        <p>
          {catalogMatches.length
            ? `${catalogMatches.length} món khớp với “${query.terms.join(", ")}”. Bạn có thể xem nguyên liệu; món chưa đủ điều kiện áp dụng có ghi lý do bên dưới.`
            : `Kết quả tìm món theo “${query.terms.join(", ")}” trong danh mục hiện tại.`}
        </p>
      ) : (
        <>
          {stale ? (
            <Alert>
              Thực đơn đã thay đổi. Hãy yêu cầu đề xuất mới trước khi áp dụng.
            </Alert>
          ) : (
            <>
              {source ? (
                <p>
                  Thay{" "}
                  <strong>
                    {source.name ||
                      w.foods.find((food) => food.id === source.dishId)?.name}
                  </strong>{" "}
                  · {MEALS[source.meal].name.toLocaleLowerCase("vi")} ·{" "}
                  {number(source.servingMultiplier, 2)} suất.
                </p>
              ) : (
                <label>
                  Món muốn thay
                  <select
                    value={itemId}
                    disabled={disabled}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      setSelected(null);
                      setChecked(null);
                      setLimit(3);
                      setError("");
                    }}
                  >
                    <option value="">Chọn món trong thực đơn</option>
                    {targets.map((item) => (
                      <option value={item.id} key={item.id}>
                        {MEALS[item.meal].name} ·{" "}
                        {item.name ||
                          w.foods.find((food) => food.id === item.dishId)?.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {source && unavailable(source) && (
                <Alert>
                  Món này đã ăn hoặc đang khóa. Hãy chọn món khác để thay.
                </Alert>
              )}
            </>
          )}
        </>
      )}
      {remote.error && <Alert error>{remote.error} <Button onClick={remote.retry}>Thử lại</Button></Alert>}
      {API_MODE === "api" && optionsPlan && !remote.data && !remote.error &&
        <p role="status">Đang kiểm tra món thay thế…</p>}
      {fishNeedsClarification && (
        <Alert>
          Hồ sơ đang ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không. Cần
          làm rõ thông tin dị ứng trong hồ sơ trước khi đề xuất món cá.{" "}
          <Link to="/ho-so">Xem hồ sơ</Link>
        </Alert>
      )}
      {(!editor || source) && !stale && (
        <div className="chat-suggestion-list">
          <RevealSequence>
            {rows.map(({ food, amount, nutrition }) => {
              const restrictions = query ? applicationReasons(food) : [];
              return (
                <article className="chat-suggestion-dish" key={food.id}>
                  <FoodMark food={food} small />
                  <div>
                    <strong>{food.name}</strong>
                    <small>
                      {servingLabel(food, amount)} ·{" "}
                      {number(nutrition.energyKcal)} kcal ·{" "}
                      {number(nutrition.proteinG)} g đạm
                    </small>
                  </div>
                  {!!restrictions.length && (
                    <div className="chat-dish-restrictions">
                      <Badge tone="neutral">
                        Chỉ tra cứu · Chưa thể áp dụng
                      </Badge>
                      <ul aria-label={`Lý do chưa thể áp dụng ${food.name}`}>
                        {restrictions.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="chat-suggestion-actions">
                    <Button
                      variant="secondary"
                      disabled={busy || working}
                      onClick={() => onFood(food)}
                      aria-label={`Xem món ${food.name}`}
                    >
                      Xem món
                    </Button>
                    {query ? (
                      <Button
                        disabled={
                          disabled ||
                          restrictions.length > 0 ||
                          (!!plan && candidateTargets(food).length === 0)
                        }
                        onClick={() => {
                          setChoosing(food);
                          setSelected(null);
                          setChecked(null);
                          setError("");
                        }}
                        aria-label={`Áp dụng ${food.name} vào thực đơn`}
                      >
                        Áp dụng vào thực đơn
                      </Button>
                    ) : (
                      <Button
                        disabled={disabled || !source || unavailable(source)}
                        onClick={() =>
                          void preview({ food, amount, item: source! })
                        }
                        aria-label={`Xem trước ${food.name}`}
                      >
                        Chọn món này
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </RevealSequence>
        </div>
      )}
      {!rows.length && (!editor || source) && !stale && (query || API_MODE === "demo" || remote.data) && (
        <p>
          {query
            ? "Danh mục hiện tại chưa có món khớp với từ khóa này. Bạn có thể thử tên nguyên liệu hoặc tên món khác."
            : "Chưa có món thay thế phù hợp với yêu cầu, nhóm món và hồ sơ. Bạn có thể điều chỉnh yêu cầu."}
        </p>
      )}
      {total > limit && (
        <Button
          variant="secondary"
          disabled={busy || working}
          onClick={() => setLimit(limit + 3)}
        >
          Xem thêm món ({total - limit})
        </Button>
      )}
      {editor && source && !stale && (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onEditor(source.id)}
        >
          Tự chọn món / khẩu phần
        </Button>
      )}
      {choosing && (
        <div className="chat-dish-target">
          <strong>Đưa {choosing.name} vào thực đơn</strong>
          <label>
            Ngày áp dụng
            <select
              value={plan?.id || ""}
              disabled={disabled}
              onChange={(e) => onSelectPlan(e.target.value)}
            >
              <option value="">Chọn thực đơn đã lưu</option>
              {w.plans.map((row) => (
                <option key={row.id} value={row.id}>
                  {dateLabel(row.date)}
                </option>
              ))}
            </select>
          </label>
          {!w.plans.length && (
            <Link to="/thuc-don">Tạo thực đơn để chọn món cần thay</Link>
          )}
          {plan && (
            <>
              <p>Chọn món sẽ được thay bằng {choosing.name}:</p>
              {candidateTargets(choosing).map((item) => (
                <Button
                  variant="secondary"
                  disabled={disabled}
                  key={item.id}
                  onClick={() => {
                    onPrepare(item, choosing);
                  }}
                >
                  {MEALS[item.meal].name} ·{" "}
                  {item.name ||
                    w.foods.find((food) => food.id === item.dishId)?.name}
                </Button>
              ))}
              {!candidateTargets(choosing).length && (
                <p>
                  Không có món cùng nhóm có thể thay trong thực đơn này. Bạn có
                  thể chọn ngày khác.
                </p>
              )}
            </>
          )}
        </div>
      )}
      {selected && checked && before && after && (
        <div className="chat-swap-preview" aria-label="Xem trước đổi món">
          <div className="chat-suggestions-heading">
            <strong>Đề xuất đổi món · {MEALS[selected.item.meal].name}</strong>
            <Badge tone="neutral">Chưa áp dụng</Badge>
          </div>
          <div className="chat-swap-dishes">
            <div>
              <small>Hiện tại</small>
              <strong>
                {selected.item.name ||
                  w.foods.find((food) => food.id === selected.item.dishId)
                    ?.name}
              </strong>
              <span>{number(selected.item.servingMultiplier, 2)} suất</span>
            </div>
            <ArrowRight size={20} />
            <div>
              <small>Đề xuất</small>
              <strong>{selected.food.name}</strong>
              <span>{servingLabel(selected.food, selected.amount)}</span>
            </div>
          </div>
          <dl>
            {(
              [
                ["fatG", "Chất béo cả ngày", "g"],
                ["netCarbG", "Carbohydrate (theo nguồn) cả ngày", "g"],
                ["energyKcal", "Năng lượng cả ngày", "kcal"],
              ] as const
            ).map(([key, label, unit]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {number(before[key])} → {number(after[key])} {unit}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            {API_MODE === "api"
              ? "Phương án đã được kiểm tra theo hồ sơ và điều kiện của thực đơn."
              : "Dữ liệu minh họa; chưa kiểm tra ràng buộc dinh dưỡng."}
          </p>
          <div className="chat-suggestion-actions">
            <Button
              busy={working}
              disabled={disabled}
              onClick={() => void apply()}
            >
              Áp dụng vào thực đơn
            </Button>
            <Button
              variant="secondary"
              disabled={disabled}
              onClick={() => {
                setChecked(null);
                setSelected(null);
                setLimit(limit + 3);
              }}
            >
              Xem phương án khác
            </Button>
          </div>
        </div>
      )}
      {working && (
        <p role="status">
          {checked ? "Đang lưu thay đổi…" : "Đang kiểm tra phương án…"}
        </p>
      )}
      {error && <Alert error>{error}</Alert>}
    </section>
  );
}
