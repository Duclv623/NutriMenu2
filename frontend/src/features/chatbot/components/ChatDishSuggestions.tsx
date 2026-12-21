import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Alert, Badge, Button, FoodMark, Modal } from "../../../components/common/ui";
import { MEALS } from "../../../data/seed";
import { useReplacementOptions } from "../../meals/services/useReplacementOptions";
import { API_MODE } from "../../../lib/config";
import { ApiError } from "../../../lib/api";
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
  localDate,
  planOptionLabel,
  number,
  servingLabel,
  planNutrition,
  mealProfileIssue,
} from "../../../utils";
import { groupCatalogFoods, isListedFood } from "../../catalog/utils/catalogSelection";
import { mealPlanService, type RepeatConfirmation } from "../../meals/services/mealPlanService";
import { RepeatNotice, repeatLabel } from "../../meals/components/RepeatNotice";
import { OptimizerGenerateDialog } from "../../meals/components/OptimizerGenerateDialog";
import { canIncludePlanDish } from "../../meals/services/planDishSelection";
import { matchesMealChange } from "../../meals/services/mealChangeValidation";
import { catalogMeal } from "../../meals/services/energyBands";
import { RevealSequence } from "./ProgressiveResponse";
import {
  chatDishAllowed,
  chatDishRestrictionReasons,
  matchesDishTerm,
  matchesRequestedIngredients,
  rankedReplacements,
  replacementFoods,
  replacementPortions,
} from "../../meals/services/mealChangeOptions";

type Selection = { food: Food; item: PlanItem; amount: number; repeat?: RepeatConfirmation };

export function ChatDishSuggestions({
  plan,
  editor,
  query,
  busy,
  visible = true,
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
  visible?: boolean;
  onFood: (food: Food, referenceOnly?: boolean) => void;
  onSelectPlan: (id: string) => void;
  onBusy: (busy: boolean) => void;
  onSaved: (plan: Plan, itemId: string) => void;
  onEditor: (itemId: string) => void;
  onPrepare: (item: PlanItem, food: Food) => void;
}) {
  const { userData: w, update, toast, loadChatMeals } = useApp();
  const [itemId, setItemId] = useState(
    editor?.itemIds.length === 1 ? editor.itemIds[0] : "",
  );
  const [limit, setLimit] = useState(3);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [pending, setPending] = useState<Selection | null>(null);
  const [pinned, setPinned] = useState<Food | null>(null);
  const [choosing, setChoosing] = useState<Food | null>(null);
  useEffect(() => {
    if (!visible) {
      setChoosing(null);
      setPending(null);
      setPinned(null);
    }
  }, [visible]);
  const [checked, setChecked] = useState<Plan | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!checked || !previewRef.current) return;
    const panel = previewRef.current;
    panel.focus({ preventScroll: true });
    panel.scrollIntoView?.({ block: "nearest" });
  }, [checked]);
  useEffect(() => {
    setPending(null);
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
  const recordedAsEaten = (item: PlanItem) =>
    item.completed ||
    w.completedMeals.includes(`${plan?.id}:${item.id}`);
  const unavailable = (item: PlanItem) => item.locked || recordedAsEaten(item) ||
    plan?.skippedItems?.some(row => row.id === item.id);
  const stale =
    !!editor &&
    (!plan || editor.planId !== plan.id || editor.baseVersion !== plan.version);
  const disabled = busy || working || stale || w.capabilities?.swap === false;
  const targetMeal = editor?.targetMeal;
  const scopedItems = plan?.items.filter(item => !editor || (editor.itemIds.includes(item.id)
    && (!targetMeal || item.meal === targetMeal))) || [];
  const targets = scopedItems.filter(item => !unavailable(item));
  const blockedItems = source
    ? (unavailable(source) ? [source] : [])
    : (targets.length === 0 ? scopedItems : []);
  const suggestionTargets = targetMeal ? targets : targets.filter(item => item.id === source?.id);
  const optionsPlan = !stale && (query || suggestionTargets.length > 0) ? plan : undefined;
  const remote = useReplacementOptions(optionsPlan, query || suggestionTargets.length !== 1 ? undefined : suggestionTargets[0].id, intent);
  const sourceFood = w.foods.find(food => food.id === source?.dishId);
  const disliked = new Set(w.disliked);
  const favorites = new Set(w.favorites);
  const repeats = new Map<string, RepeatConfirmation>();
  for (const row of remote.data ?? []) {
    if (row.disliked) disliked.add(row.dishId);
    if (row.favorite) favorites.add(row.dishId);
    if (row.repeat) repeats.set(row.dishId, row.repeat);
  }
  const priority = (id: string) => (repeats.has(id) ? 3 : 0) +
    (disliked.has(id) ? 2 : favorites.has(id) ? 0 : 1);
  const showReferences = !query && !targetMeal && !!source && !!sourceFood?.role && !!optionsPlan
    && plan?.profileVersion === w.profile.version && !mealProfileIssue(w.profile)
    && intent.replaceDish && !intent.keepDish && intent.requestedServings == null
    && !intent.servingDirection && intent.servingFactor == null && !Object.keys(intent.nutrientDirections || {}).length
    && remote.data?.length === 0;
  const referenceFoods = showReferences ? groupCatalogFoods(w.foods.filter(food =>
    food.id !== source.dishId && food.name !== sourceFood.name && food.role === sourceFood.role
    && isListedFood(food) && food.meals.includes(sourceFood.role === "SNACK" ? "snack" : catalogMeal(source.meal))
    && chatDishAllowed(food, w.profile) && matchesRequestedIngredients(food, intent),
  )).map(group => group.find(food => !disliked.has(food.id)) ?? group[0])
    .sort((a, b) => priority(a.id) - priority(b.id))
    .slice(0, 3) : [];
  const scopedOptions = (remote.data ?? []).filter(option => suggestionTargets.some(item => item.id === option.itemId));
  const suggestions = API_MODE === "api"
    ? scopedOptions.flatMap(option => {
        const food = w.foods.find(row => row.id === option.dishId);
        const item = suggestionTargets.find(target => target.id === option.itemId);
        return food && item ? [{ food, item, amount: option.amount, nutrition: option.nutrition }] : [];
      })
    : plan
      ? suggestionTargets.flatMap(item => rankedReplacements(w.foods, w.profile, plan, item, intent, false)
          .map(option => ({ ...option, item })))
      : [];
  const catalogMatches = query
    ? w.foods.filter(
        (food) =>
          isListedFood(food) &&
          query.terms.every((term) => matchesDishTerm(food, term)),
      )
    : [];
  const catalog = catalogMatches.filter(food => chatDishAllowed(food, w.profile))
    .sort((a, b) => priority(a.id) - priority(b.id));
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
    else if (API_MODE === "api" && food.type2PlanEligible === false)
      reasons.push("Danh mục chưa duyệt món này để lập thực đơn típ 2.");
    if (!reasons.length && plan && (API_MODE === "demo" || remote.data) && !candidateTargets(food).length) {
      if (food.role && !targets.some(item => w.foods.find(row => row.id === item.dishId)?.role === food.role))
        reasons.push("Thực đơn này chưa có món cùng nhóm còn có thể đổi.");
      else
        reasons.push("Chưa có khẩu phần thay thế được xác nhận cho món này trong ngày đã chọn. Bạn có thể xem công thức hoặc chọn ngày khác.");
    }
    return reasons;
  };

  async function preview(selection: Selection) {
    if (!plan || disabled || inFlight.current || unavailable(selection.item))
      return;
    const repeat = remote.data?.find(row =>
      row.itemId === selection.item.id && row.dishId === selection.food.id)?.repeat;
    if (repeat && selection.repeat !== repeat) {
      setChecked(null);
      setSelected(null);
      setPending({ ...selection, repeat });
      return;
    }
    setPending(null);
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
        row.item.id === selection.item.id && row.food.id === selection.food.id && row.amount === selection.amount);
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
          undefined,
          selection.repeat,
        );
        if (!matchesMealChange(plan, next, selection.item.id, selection.food.id, selection.amount, "preview"))
          throw new Error(
            "Bản xem trước chưa khớp với thực đơn, món hoặc khẩu phần đã chọn. Hãy tải lại thực đơn.",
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

  async function reloadPlan() {
    if (inFlight.current || busy) return;
    inFlight.current = true;
    setWorking(true);
    onBusy(true);
    setChecked(null);
    setPending(null);
    setSelected(null);
    try {
      await loadChatMeals(true);
      remote.retry();
      setError("");
      toast("Đã tải lại thực đơn. Hãy kiểm tra món và xem trước lại.");
    } catch {
      setError("Chưa tải được thực đơn. Kiểm tra kết nối và thử lại.");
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
              selected.repeat,
            )
          : { ...checked, version: plan.version + 1 };
      if (
        API_MODE === "api" &&
        !matchesMealChange(plan, next, selected.item.id, selected.food.id, selected.amount, "saved")
      )
        throw new Error(
          "Máy chủ chưa xác nhận đúng thay đổi đã chọn.",
        );
      update((state) => ({
        ...state,
        plans: state.plans.map((row) => (row.id === next.id ? next : row)),
      }));
      saved = next;
    } catch (e) {
      setChecked(null);
      setSelected(null);
      setError(e instanceof ApiError && e.status === 409
        ? "Thực đơn đã thay đổi. Tải lại để xem phiên bản mới trước khi đổi món."
        : (e as Error).message + " Hãy tải lại thực đơn để kiểm tra trước khi xem trước lại.");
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

  const applicableIds = new Set(remote.data?.map(option => option.dishId));
  const rows = query
    ? [
        ...catalog.filter(food => applicableIds.has(food.id)),
        ...catalog.filter(food => !applicableIds.has(food.id)),
        ...catalogMatches.filter((food) => !chatDishAllowed(food, w.profile)),
      ]
        .slice(0, limit)
        .map((food) => ({ food, item: undefined, amount: 1, nutrition: food.nutrition }))
    : suggestions.slice(0, limit);
  const total = query ? catalogMatches.length : suggestions.length;
  const preferred = editor?.preferredTerms?.join(", ");
  const fishNeedsClarification =
    w.profile.allergies.some((label) =>
      ["Hải sản", "ALLERGEN_SEAFOOD"].includes(label),
    ) &&
    [...(query?.terms || []), ...(editor?.preferredTerms || [])].some((term) =>
      /^(?:cá|ca)$/.test(term),
    );
  const before = plan && checked && planNutrition(plan, w.foods);
  const after = checked && planNutrition(checked, w.foods);
  const choosingReasons = choosing ? applicationReasons(choosing) : [];
  const optionsStatus = <>
    {!!plan?.skippedItems?.length && <Alert>
      Khi đổi món, hệ thống chỉ tính các món còn lại trong ngày.
    </Alert>}
    {remote.error && <Alert error>{remote.error} <Button onClick={remote.retry}>Thử lại</Button></Alert>}
    {API_MODE === "api" && optionsPlan && !remote.data && !remote.error &&
      <p role="status">Đang kiểm tra món thay thế…</p>}
  </>;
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
            ? `${catalogMatches.length} món khớp với “${query.terms.join(", ")}”. Món chưa thể áp dụng có ghi lý do bên dưới.`
            : `Kết quả tìm món theo “${query.terms.join(", ")}” trong danh mục hiện tại.`}
          {catalogMatches.length > 0 && w.profile.allergies.length > 0 && (
            <> Đã lọc theo thành phần được ghi. Hãy kiểm tra nhãn sản phẩm và nguy cơ tiếp xúc chéo trước khi dùng.</>
          )}
        </p>
      ) : (
        <>
          {stale ? (
            <Alert>
              Thực đơn đã thay đổi. Hãy yêu cầu đề xuất mới trước khi áp dụng.
            </Alert>
          ) : (
            <>
              {source && !targetMeal ? (
                <p>
                  Thay{" "}
                  <strong>
                    {source.name ||
                      w.foods.find((food) => food.id === source.dishId)?.name}
                  </strong>{" "}
                  · {MEALS[source.meal].name.toLocaleLowerCase("vi")} ·{" "}
                  {number(source.servingMultiplier, 2)} suất.
                </p>
              ) : null}
              {!targetMeal && targets.some(item => item.id !== source?.id) && (
                <label>
                  {source ? "Chọn lại món muốn thay" : "Món muốn thay"}
                  <select
                    value={itemId}
                    disabled={disabled}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      setPending(null);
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
              {plan && blockedItems.length > 0 && (
                <Alert>
                  {blockedItems.map(item => (
                    <p key={item.id}>
                      <strong>{item.name || w.foods.find(food => food.id === item.dishId)?.name} · {MEALS[item.meal].name}.</strong>{" "}
                      {item.locked && "Bạn không thể thay món này hoặc chỉnh khẩu phần. "}
                      {recordedAsEaten(item) && "Món đã được ghi nhận là đã ăn. Nếu ghi nhầm, nhấn lại “Đã ăn” để bỏ ghi nhận."}
                    </p>
                  ))}
                  <Link to={`/thuc-don?${new URLSearchParams({ date: plan.date, plan: plan.id })}`}>Mở thực đơn ngày này</Link>
                </Alert>
              )}
            </>
          )}
        </>
      )}
      {!choosing && optionsStatus}
      {fishNeedsClarification && (
        <Alert>
          Hồ sơ đang ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không. Cần
          làm rõ thông tin dị ứng trong hồ sơ trước khi đề xuất món cá.{" "}
          <Link to="/ho-so">Xem hồ sơ</Link>
        </Alert>
      )}
      {(!editor || source || targetMeal) && !stale && (
        <div className="chat-suggestion-list">
          <RevealSequence>
            {rows.map(({ food, item, amount, nutrition }) => {
              const restrictions = query ? applicationReasons(food) : [];
              return (
                <article className="chat-suggestion-dish" key={JSON.stringify([item?.id, food.id])}>
                  <FoodMark food={food} small />
                  <div>
                    <strong>{food.name}</strong>
                    {disliked.has(food.id) && <small>Bạn đã đánh dấu không thích món này.</small>}
                    {favorites.has(food.id) && <small>Yêu thích</small>}
                    {repeats.has(food.id) && <small>{repeatLabel(repeats.get(food.id)!)}</small>}
                    {targetMeal && item && <small>Thay {item.name || w.foods.find(row => row.id === item.dishId)?.name} · {MEALS[item.meal].name}</small>}
                    {w.foods.some(other => other.id !== food.id && other.name === food.name) && (
                      <small>{food.category} · {food.recipeSource || food.id}
                        {food.sourceRecordId && ` · Bản ghi ${food.sourceRecordId}`}</small>
                    )}
                    <small>
                      {servingLabel(food, amount)} ·{" "}
                      {number(nutrition.energyKcal, 1)} kcal ·{" "}
                      {number(nutrition.proteinG, 1)} g đạm
                    </small>
                  </div>
                  {!!restrictions.length && (
                    <div className="chat-dish-restrictions">
                      <Badge tone="neutral">
                        {food.catalogUse === "lookup" ? "Chỉ tra cứu" : "Chưa thể áp dụng"}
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
                    {query && API_MODE === "api" && canIncludePlanDish(food, w.profile) &&
                      <Button variant="secondary" disabled={busy || working}
                        onClick={() => setPinned(food)}>Tạo thực đơn với món này</Button>}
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
                        disabled={disabled || !item || unavailable(item)}
                        onClick={event => {
                          triggerRef.current = event.currentTarget;
                          if (item) void preview({ food, amount, item });
                        }}
                        aria-label={`Xem trước ${food.name}`}
                      >
                        Chọn món này
                      </Button>
                    )}
                  </div>
                  {pending?.repeat && pending.food.id === food.id && pending.item.id === item?.id &&
                    <RepeatNotice repeat={pending.repeat} name={food.name} disabled={disabled}
                      onAccept={() => void preview(pending)} onCancel={() => setPending(null)} />}
                </article>
              );
            })}
          </RevealSequence>
        </div>
      )}
      {!rows.length && (!editor || suggestionTargets.length > 0) && !stale && (query || API_MODE === "demo" || remote.data) && (
        <p role="status">
          {query
            ? "Danh mục hiện tại chưa có món khớp với từ khóa này. Bạn có thể thử tên nguyên liệu hoặc tên món khác."
            : scopedOptions.length
              ? "Danh mục hiện tại chưa tải được món gợi ý. Hãy tải lại trang để cập nhật."
              : preferred && !editor?.keepDish
                ? targetMeal
                  ? `Chưa có món nào khớp với “${preferred}” có thể đổi vào ${MEALS[targetMeal].name.toLocaleLowerCase("vi")} của thực đơn này.`
                  : `Chưa có phương án đổi được xác nhận cho ${source?.name || "món đã chọn"} với nguyên liệu “${preferred}”. Bạn có thể chọn nguyên liệu khác.`
              : editor?.keepDish
                ? "Không có khẩu phần của món này đáp ứng đồng thời yêu cầu, mức suất được hỗ trợ và giới hạn của cả ngày. Bạn có thể thử số suất khác."
                : "Chưa có phương án đổi được xác nhận cho món này trong thực đơn đã chọn."}
        </p>
      )}
      {referenceFoods.length > 0 && (
        <section aria-label="Món cùng nhóm để tham khảo">
          <h4>Món cùng nhóm để tham khảo</h4>
          <div className="chat-suggestion-list">
            {referenceFoods.map(food => (
              <article className="chat-suggestion-dish" key={food.id}>
                <FoodMark food={food} small />
                <div><strong>{food.name}</strong><small>{servingLabel(food)}</small>
                  {disliked.has(food.id) && <small>Bạn đã đánh dấu không thích món này.</small>}
                </div>
                <div className="chat-suggestion-actions">
                  <Button variant="secondary" disabled={busy || working} onClick={() => onFood(food, true)}
                    aria-label={`Xem món ${food.name}`}>Xem món</Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {editor && !stale && !scopedItems.length && (
        <Alert>Thực đơn hiện tại chưa có món khớp với yêu cầu này. Hãy chọn lại món hoặc bữa ăn.</Alert>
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
      {editor && source && !stale && suggestions.length > 0 && (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => onEditor(source.id)}
        >
          Tự chọn món / khẩu phần
        </Button>
      )}
      {visible && pinned && <OptimizerGenerateDialog localOnly date={localDate()} initialDishId={pinned.id}
        onClose={() => setPinned(null)} />}
      {visible && choosing && (
        <Modal title={`Đưa ${choosing.name} vào thực đơn`} onClose={() => setChoosing(null)}>
          <div className="stack">
            <label>
              Ngày áp dụng
              <select
                value={plan?.id || ""}
                disabled={busy || working}
                onChange={(e) => onSelectPlan(e.target.value)}
              >
                <option value="">Chọn thực đơn đã lưu</option>
                {w.plans.map((row) => (
                  <option key={row.id} value={row.id}>
                    {planOptionLabel(row, w.plans)}
                  </option>
                ))}
              </select>
            </label>
            {!w.plans.length && (
              <Link to="/thuc-don" onClick={() => setChoosing(null)}>Tạo thực đơn để chọn món cần thay</Link>
            )}
            {optionsStatus}
            {plan && (API_MODE !== "api" || remote.data) && (choosingReasons.length ? (
              <Alert>{choosingReasons.join(" ")}</Alert>
            ) : (
              <>
                <p>Chọn món bạn muốn thay bằng {choosing.name}.</p>
                {candidateTargets(choosing).map((item) => (
                  <Button
                    variant="secondary"
                    disabled={disabled}
                    key={item.id}
                    onClick={() => {
                      setChoosing(null);
                      onPrepare(item, choosing);
                    }}
                  >
                    {MEALS[item.meal].name} ·{" "}
                    {item.name ||
                      w.foods.find((food) => food.id === item.dishId)?.name}
                  </Button>
                ))}
              </>
            ))}
          </div>
        </Modal>
      )}
      {selected && checked && before && after && !stale && targets.some(item => item.id === selected.item.id) && (
        <div ref={previewRef} tabIndex={-1} role="group" className="chat-swap-preview" aria-label="Xem trước đổi món">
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
              {disliked.has(selected.food.id) && <small>Bạn đã đánh dấu không thích món này.</small>}
              <span>{servingLabel(selected.food, selected.amount)}</span>
            </div>
          </div>
          <dl>
            {(
              [
                ["fatG", "Chất béo cả ngày", "g"],
                ["proteinG", "Chất đạm cả ngày", "g"],
                ["netCarbG", "Carbs (theo nguồn) cả ngày", "g"],
                ["energyKcal", "Năng lượng cả ngày", "kcal"],
              ] as const
            ).map(([key, label, unit]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {number(before[key], 1)} → {number(after[key], 1)} {unit}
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
                triggerRef.current?.focus();
              }}
            >
              Xem phương án khác
            </Button>
            <Button variant="ghost" disabled={disabled} onClick={() => {
              setChecked(null);
              setSelected(null);
              triggerRef.current?.focus();
              toast("Đã hủy xem trước. Thực đơn vẫn giữ nguyên.");
            }}>
              Hủy xem trước
            </Button>
          </div>
        </div>
      )}
      {working && (
        <p role="status">
          {checked ? "Đang lưu thay đổi…" : "Đang kiểm tra phương án…"}
        </p>
      )}
      {error && <Alert error>{error} {plan && <>
        {API_MODE === "api" && <Button variant="secondary" disabled={busy || working} onClick={() => void reloadPlan()}>Tải lại thực đơn</Button>}
        <Link to={`/thuc-don?date=${plan.date}&plan=${plan.id}`}>Xem thực đơn</Link>
      </>}</Alert>}
    </section>
  );
}
