import { OptimizerGenerateDialog } from "../../meals/components/PlanTools";
import { API_MODE, RAG_ENABLED } from "../../../lib/config";
import { demoReply, loadConversation, rag, ragDocumentUrl, type MealReceipt } from "../services/chatService";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  Leaf,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  Send,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  RefreshCw,
  HelpCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import type {
  Citation,
  Conversation,
  Food,
  GeneratedMealDay,
  MealGeneration,
  MealResult,
  Message,
  Plan,
  PlanItem,
} from "../../../types";
import { MealChangeModal } from "../../meals/components/MealChangeModal";
import { mealPlanService } from "../../meals/services/mealPlanService";
import { FoodDetail } from "../../catalog/components/FoodDetail";
import { profileService } from "../../profile/services/profileService";
import { ChatMealDishes, ChatMealPlan, mealPlanIntroduction } from "../components/ChatMealPlan";
import { ApiError } from "../../../lib/api";
import { MEALS } from "../../../data/seed";

import {
  dateLabel,
  addDays,
  localDate,
  mealProfileIssue,
  safeUrl,
  uid,
  sumNutrition,
  number,
} from "../../../utils";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Confirm,
  IconButton,
  Modal,
  PageTitle,
} from "../../../components/common/ui";

const fresh = (planId?: string): Conversation => ({
  id: uid(),
  title: "Cuộc trò chuyện mới",
  messages: [],
  updatedAt: new Date().toISOString(),
  loaded: true,
  planId,
});

function matchingPlanDays(plans: Plan[], draft: MealGeneration) {
  const last = addDays(draft.date, draft.days - 1);
  return plans.filter(plan => plan.date >= draft.date && plan.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date) || b.createdAt.localeCompare(a.createdAt))
    .filter((plan, index, sorted) => plan.date !== sorted[index - 1]?.date)
    .map(plan => ({ date: plan.date, planId: plan.id, version: plan.version }));
}

function generationDate(draft: MealGeneration, weekday = false) {
  const start = weekday
    ? dateLabel(draft.date, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })
    : `${draft.date.slice(8, 10)}/${draft.date.slice(5, 7)}`;
  return draft.days === 1 ? start : `${draft.days} ngày từ ${start}`;
}

type ChatMode = "full" | "compact" | "hidden";

export function ChatPage({ mode = "full", onMinimize }: { mode?: ChatMode; onMinimize?: () => void }) {
  const { userData: w, update, toast, user, loadChatMeals, chatMealsReady } = useApp();
  const compact = mode === "compact";
  const [toolsOpen, setToolsOpen] = useState(false);
  const [mealLoadError, setMealLoadError] = useState("");
  const [mealLoadAttempt, setMealLoadAttempt] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const previousMode = useRef(mode);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const linkedPlan = mode === "full" ? params.get("plan") : null;
  const initialPlan = linkedPlan !== null
    ? linkedPlan || undefined
    : API_MODE === "api"
      ? w.plans.find((p) => p.date === localDate())?.id
      : undefined;
  const [chat, setChat] = useState<Conversation>(() => fresh(initialPlan));
  const waitingForInitialPlan = useRef(API_MODE === "api" && linkedPlan === null && !chatMealsReady && !initialPlan);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [contextValid, setContextValid] = useState(false);
  const [saveHistory, setSaveHistory] = useState(true);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [deleteChat, setDeleteChat] = useState<Conversation | null>(null);
  const [applying, setApplying] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [generation, setGeneration] = useState(false);
  const [creating, setCreating] = useState("");
  const [creationErrors, setCreationErrors] = useState<Record<string, {
    text: string; retry?: boolean; profile?: boolean; existing?: GeneratedMealDay[];
  }>>({});
  const [foodDetail, setFoodDetail] = useState<{ food: Food; item: PlanItem } | null>(null);
  const [pendingReceipts, setPendingReceipts] = useState<Record<string, {
    session: string; message: string; receipt: MealReceipt;
  }>>({});
  const [contextRetry, setContextRetry] = useState(0);
  const [editing, setEditing] = useState<{
    message: Message;
    itemId: string;
    editor: NonNullable<MealResult["editor"]>;
  } | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [liveText, setLiveText] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const mealIntroAnchor = useRef<string | null>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = useState<number>();
  const requestRef = useRef<AbortController | null>(null);
  const requestNumber = useRef(0);
  const beforeRequest = useRef<Conversation | null>(null);
  const sentText = useRef("");
  const active = useRef(true);
  const selectedPlan = w.plans.find((p) => p.id === chat.planId);
  const editPlan = w.plans.find((p) => p.id === editing?.editor.planId);
  const editItem = editPlan?.items.find((item) => item.id === editing?.itemId);
  const retryRemaining = Math.max(0, Math.ceil((retryAt - clock) / 1000));
  const pendingLink = useRef<string | null>(null);
  const route = useRef({ mode, setParams });
  useLayoutEffect(() => {
    route.current = { mode, setParams };
    pendingLink.current = linkedPlan;
  }, [mode, location.key, linkedPlan, setParams]);
  // A link opened during a reply takes effect once that reply has finished.
  useLayoutEffect(() => {
    if (busy || applying || pendingLink.current === null) return;
    const planId = pendingLink.current || undefined;
    pendingLink.current = null;
    setChat(current => current.planId === planId ? current : { ...current, planId });
  }, [busy, applying, mode, location.key, linkedPlan]);
  function reflectPlan(planId?: string) {
    waitingForInitialPlan.current = false;
    if (!active.current || route.current.mode !== "full" || pendingLink.current !== null) return;
    route.current.setParams({ plan: planId || "" }, { replace: true });
  }
  useEffect(() => {
    const expandedFromPanel = previousMode.current === "compact" && mode === "full";
    previousMode.current = mode;
    if (compact || expandedFromPanel) composer.current?.focus({ preventScroll: true });
    if (!compact) {
      setToolsOpen(false);
    }
  }, [mode, compact]);
  useEffect(() => {
    if (!waitingForInitialPlan.current) return;
    if (linkedPlan !== null || chat.messages.length || busy) {
      waitingForInitialPlan.current = false;
    } else if (chatMealsReady) {
      waitingForInitialPlan.current = false;
      const today = w.plans.find(plan => plan.date === localDate());
      if (today) setChat(current => ({ ...current, planId: today.id }));
    }
  }, [linkedPlan, chat.messages.length, busy, chatMealsReady, w.plans]);
  useEffect(() => {
    if (mode !== "hidden") return;
    setEditing(null);
    setFoodDetail(null);
    setHelpOpen(false);
    setCitation(null);
    setGeneration(false);
    setDeleteChat(null);
  }, [mode]);
  useEffect(() => {
    if (!compact || API_MODE !== "api") return;
    let cancelled = false;
    setMealLoadError("");
    void loadChatMeals().catch(() => {
      if (!cancelled) setMealLoadError("Chưa tải được dữ liệu thực đơn.");
    });
    return () => { cancelled = true; };
  }, [compact, loadChatMeals, mealLoadAttempt]);
  useLayoutEffect(() => {
    const panel = layoutRef.current;
    if (!panel || mode !== "full") return;
    const measure = () => {
      const vh = window.visualViewport?.height || window.innerHeight;
      const top = panel.getBoundingClientRect().top;
      const available = Math.floor(vh - top - 12);
      setPanelHeight(Math.max(520, available));
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    panel.parentElement
      ?.querySelectorAll(".page-title, .chat-context-bar, .mobile-chat-tools")
      .forEach((element) => observer?.observe(element));
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [chat.planId, contextNote, historyError, mode]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      requestRef.current?.abort();
    };
  }, []);
  const scrollToLatest = useCallback(() => {
    const container = messagesRef.current;
    if (!container || !container.clientHeight || !followLatest.current) return;
    const id = mealIntroAnchor.current;
    if (id) {
      const anchor = container.querySelector(`[data-message-id="${id}"]`);
      if (anchor) {
        mealIntroAnchor.current = null;
        container.scrollTop += anchor.getBoundingClientRect().top - container.getBoundingClientRect().top - 8;
      }
    }
    else container.scrollTop = container.scrollHeight;
  }, []);
  useLayoutEffect(scrollToLatest, [chat.messages, busy, liveText, mode, toolsOpen, scrollToLatest]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => {
      setClock(Date.now());
      if (Date.now() >= retryAt) setRetryAt(0);
    }, 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  useEffect(() => {
    if (!RAG_ENABLED || API_MODE !== "api") return;
    let cancelled = false;
    const initialIds = new Set(w.conversations.map(c => c.sessionId));
    void rag
      .sessions()
      .then((sessions) => {
        if (cancelled) return;
        update((s) => {
          const current = new Map(s.conversations.map(c => [c.sessionId, c]));
          const added = s.conversations.filter(c => !initialIds.has(c.sessionId));
          const addedIds = new Set(added.map(c => c.sessionId));
          return { ...s, conversations: [
            ...added,
            ...sessions.filter(item => !addedIds.has(item.id) && (!initialIds.has(item.id) || current.has(item.id)))
              .map(item => current.get(item.id) || {
                id: item.id,
                sessionId: item.id,
                title: item.title || `Hội thoại ${new Date(item.created_at).toLocaleString("vi-VN")}`,
                messages: [],
                loaded: false,
                updatedAt: item.created_at,
              }),
          ] };
        });
        setHistoryError("");
      })
      .catch((e) => {
        if (!cancelled) setHistoryError((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  useEffect(() => {
    let cancelled = false;
    setContextValid(false);
    setContextNote("");
    if (!RAG_ENABLED || !chat.planId) return;
    if (API_MODE === "api" && !selectedPlan) {
      setContextNote(
        "Thực đơn đã chọn không còn trong tài khoản. Hãy chọn lại hoặc hỏi kiến thức chung.",
      );
      return;
    }
    setContextNote("Đang kiểm tra thực đơn đã chọn…");
    void rag
      .context(chat.planId)
      .then((snapshot) => {
        if (cancelled) return;
        if (
          API_MODE === "api" &&
          (snapshot.dataMode !== "http" || snapshot.plan.id !== chat.planId)
        ) {
          setContextNote(
            "Chatbot chưa đọc được đúng thực đơn thật đã chọn. Vui lòng kiểm tra kết nối.",
          );
          return;
        }
        setContextValid(true);
        setContextNote(
          `Đang hỏi về thực đơn ${dateLabel(snapshot.plan.date)}.`,
        );
      })
      .catch((e) => {
        if (!cancelled) setContextNote((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [chat.planId, selectedPlan?.version, contextRetry]);
  function keep(next: Conversation, saved: boolean) {
    if (!active.current) return;
    setChat(next);
    if (saved)
      update((s) => ({
        ...s,
        conversations: [
          next,
          ...s.conversations.filter(
            (c) =>
              c.id !== next.id &&
              (!next.sessionId || c.sessionId !== next.sessionId),
          ),
        ],
      }));
  }
  async function open(saved: Conversation) {
    setBusy(true);
    setLiveText("");
    followLatest.current = true;
    setError("");
    try {
      const next = RAG_ENABLED && saved.sessionId && !saved.loaded
          ? await loadConversation(saved.sessionId)
          : saved;
      keep(next, true);
      reflectPlan(next.planId);
      setSaveHistory(true);
      setInput("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function newChat(planId?: string) {
    setLiveText("");
    followLatest.current = true;
    setChat(fresh(planId));
    setInput("");
    setError("");
    reflectPlan(planId);
    setEditing(null);
  }
  function selectPlan(planId?: string) {
    if (planId === chat.planId) return;
    setContextValid(false);
    setContextNote("");
    setError("");
    setEditing(null);
    keep({ ...chat, planId }, chat.messages.some((message) => message.historySaved));
    reflectPlan(planId);
  }
  async function send(
    e?: FormEvent,
    suggestion?: string,
    choice?: { itemId: string; action: string },
  ) {
    e?.preventDefault();
    const message = (suggestion || input).trim();
    if (
      !message ||
      busy ||
      applying ||
      requestRef.current ||
      Date.now() < retryAt
    )
      return;
    if (chat.planId && API_MODE === "api" && !contextValid) {
      setError(
        "Chưa xác nhận được thực đơn đã chọn. Bạn có thể chuyển sang hỏi kiến thức chung.",
      );
      return;
    }
    setBusy(true);
    setLiveText("");
    mealIntroAnchor.current = null;
    followLatest.current = true;
    setError("");
    setInput("");
    const before = chat;
    const controller = new AbortController();
    requestRef.current = controller;
    const ticket = ++requestNumber.current;
    beforeRequest.current = before;
    sentText.current = message;
    const pending: Message = { id: uid(), role: "user", text: message };
    const next = {
      ...before,
      messages: [...before.messages, pending],
      title: before.messages.length ? before.title : message.slice(0, 50),
      updatedAt: new Date().toISOString(),
      loaded: true,
    };
    keep(next, false);
    try {
      const result = RAG_ENABLED
        ? await rag.chat(
            message,
            next.sessionId,
            saveHistory,
            next.planId,
            selectedPlan?.version,
            choice,
            controller.signal,
            (delta) => {
              if (active.current && ticket === requestNumber.current) setLiveText(text => text + delta);
            },
          )
        : demoReply(message, next);
      if (!active.current || ticket !== requestNumber.current) return;
      const saved = RAG_ENABLED ? result.history_saved === true : saveHistory;
      const assistant: Message = {
        id: uid(),
        remoteId: RAG_ENABLED ? result.message_id : undefined,
        role: "assistant",
        text: result.answer,
        citations: result.citations,
        warnings: result.warnings,
        clarificationQuestion: result.clarification_question,
        historySaved: saved,
        mealResult: result.meal_result || undefined,
      };
      const meal = assistant.mealResult;
      const answeredPlanId = meal?.dataMode === "http" && meal.plan ? meal.context?.plan_id : undefined;
      const replied = {
          ...next,
          planId: answeredPlanId ?? next.planId,
          sessionId: RAG_ENABLED ? result.session_id : undefined,
          messages: [
            ...next.messages.map((m) =>
              result.meal_edit_cancelled
                ? {
                    ...m,
                    mealResult: m.mealResult
                      ? { ...m.mealResult, editor: undefined, proposal: null }
                      : undefined,
                  }
                : m,
            ),
            assistant,
          ],
      };
      setLiveText("");
      if ((assistant.mealResult?.view === "show" || assistant.mealResult?.showDishes) && assistant.mealResult.selectedItemIds?.length) {
        mealIntroAnchor.current = assistant.id;
      }
      keep(replied, saved);
      if (answeredPlanId && answeredPlanId !== next.planId) {
        setContextValid(false);
        setContextNote("");
        setEditing(null);
        reflectPlan(answeredPlanId);
        if (!w.plans.some(plan => plan.id === answeredPlanId)) await refreshPlans().catch(() => undefined);
      }
      const draft = assistant.mealResult?.generation;
      if (API_MODE === "api" && assistant.mealResult?.autoCreate && draft)
        await createMeal(replied, assistant, draft);
    } catch (e) {
      if (!active.current || ticket !== requestNumber.current) return;
      setLiveText("");
      keep(before, false);
      setError((e as Error).message);
      setInput((current) => current || message);
      if (e instanceof ApiError && e.status === 429) {
        setClock(Date.now());
        setRetryAt(Date.now() + (e.retryAfter || 60) * 1000);
      }
    } finally {
      if (active.current && ticket === requestNumber.current) {
        requestRef.current = null;
        beforeRequest.current = null;
        setBusy(false);
      }
    }
  }
  function stopWaiting() {
    requestNumber.current++;
    requestRef.current?.abort();
    requestRef.current = null;
    if (beforeRequest.current) keep(beforeRequest.current, false);
    beforeRequest.current = null;
    setBusy(false);
    setLiveText("");
    setError("");
    setInput((current) => current || sentText.current);
    toast("Đã dừng chờ. Bạn có thể chỉnh câu hỏi hoặc gửi tiếp.");
  }
  function openEditor(
    itemId: string,
    editor: NonNullable<MealResult["editor"]>,
    message: Message,
  ) {
    if (
      !selectedPlan ||
      editor.planId !== selectedPlan.id ||
      editor.baseVersion !== selectedPlan.version
    ) {
      toast("Thực đơn đã thay đổi. Hãy yêu cầu đổi món lại để lấy bản mới.");
      return;
    }
    setEditing({ itemId, editor, message });
  }
  function changeSaved(next: Plan) {
    if (!editing) return;
    setEditing(null);
    const changed = next.items.find((item) => item.id === editing.itemId);
    if (!changed) return;
    const name = changed.name || w.foods.find((food) => food.id === changed.dishId)?.name || "món thay thế";
    finishMeal(
      editing.message, `Đã lưu ${name}, ${number(changed.servingMultiplier, 2)} suất.`,
      { planId: next.id, version: next.version, itemId: changed.id },
    );
  }
  function generationSaved(message: Message, days: GeneratedMealDay[], source = chat) {
    const saved = days.flatMap(day => day.planId && day.version !== undefined
      ? [{ planId: day.planId, version: day.version }] : []);
    const [first, ...additionalPlans] = saved;
    if (!first) return;
    if (active.current) {
      mealIntroAnchor.current = message.id;
      setContextValid(false);
      setContextNote("");
      reflectPlan(first.planId);
    }
    const answer = days.length === 1
      ? `Đã tạo thực đơn ngày ${dateLabel(days[0].date, { day: "2-digit", month: "2-digit", year: "numeric" })}.`
      : `Đã lưu thực đơn cho ${saved.length}/${days.length} ngày.`;
    finishMeal(message, answer,
      { ...first, additionalPlans, failedDates: days.filter(day => !day.planId).map(day => day.date) }, days, source);
  }
  async function refreshPlans() {
    const plans = await mealPlanService.list();
    if (active.current) update(state => ({ ...state, plans }));
    return plans;
  }
  async function createMeal(source: Conversation, message: Message, draft: MealGeneration) {
    setCreating(message.id);
    const failed = `Chưa tạo được thực đơn cho ${generationDate(draft, true)}.`;
    try {
      // Chat can open before the workspace finishes loading the catalog and profile.
      const profile = chatMealsReady ? w.profile : await profileService.get();
      const issue = mealProfileIssue(profile);
      if (issue) {
        setCreationErrors(current => ({ ...current, [message.id]: { text: `${failed} ${issue}`, profile: true } }));
        return;
      }
      const days = await mealPlanService.generateFromChat(draft, profile.version);
      if (!days.some(day => day.planId)) {
        setCreationErrors(current => ({ ...current, [message.id]: {
          text: `${failed} Chưa tìm được phương án phù hợp. Bạn có thể đổi ngày hoặc mục tiêu năng lượng.`,
        } }));
        return;
      }
      await refreshPlans().catch(() => undefined);
      generationSaved(message, days, source);
    } catch (e) {
      if (!active.current) return;
      // A failed or interrupted HTTP response may still follow a saved plan.
      const retry = e instanceof ApiError && ([0, 408].includes(e.status) || e.status >= 500);
      const reconcile = retry || (e instanceof ApiError && e.status === 409);
      const plans = reconcile ? await refreshPlans().catch(() => []) : [];
      const existing = matchingPlanDays(plans, draft);
      setCreationErrors(current => ({ ...current, [message.id]: {
        text: existing.length
          ? draft.days === 1 ? "Ngày này đã có thực đơn. Bạn có thể xem các món ngay bên dưới." : "Khoảng ngày này có ngày đã có thực đơn. Bạn có thể xem các ngày hiện có hoặc chọn khoảng mới."
          : e instanceof ApiError && e.status < 500 ? `${failed} ${e.message}` : failed,
        retry,
        existing,
      } }));
      if (existing.length && draft.days === 1) {
        mealIntroAnchor.current = message.id;
        const plan = existing[0];
        keep({ ...source, planId: plan.planId }, source.messages.some(turn => turn.historySaved));
        reflectPlan(plan.planId);
      }
    } finally {
      if (active.current) setCreating("");
    }
  }
  async function retryMeal(message: Message, draft: MealGeneration) {
    if (busy || applying) return;
    followLatest.current = true;
    setBusy(true);
    try {
      await createMeal(chat, message, draft);
    } finally {
      if (active.current) setBusy(false);
    }
  }
  function finishMeal(message: Message, answer: string, receipt: MealReceipt, days?: GeneratedMealDay[], source = chat) {
    keep({
      ...source,
      planId: receipt.planId,
      messages: source.messages.map(m => {
        if (m.id === message.id) return {
          ...m,
          text: answer,
          mealResult: {
            view: "applied", generatedPlans: days,
            context: { plan_id: receipt.planId, plan_version: receipt.version, item_id: receipt.itemId },
          },
        };
        if (m.mealResult?.context?.plan_id === receipt.planId && (m.mealResult.editor || m.mealResult.proposal))
          return { ...m, mealResult: { ...m.mealResult, editor: undefined, proposal: null } };
        return m;
      }),
    }, source.messages.some(m => m.historySaved));
    if (RAG_ENABLED && source.sessionId && message.remoteId) {
      void syncReceipt(message.id, { session: source.sessionId, message: message.remoteId, receipt });
    }
  }
  async function syncReceipt(id: string, task: (typeof pendingReceipts)[string]) {
    setApplying(id);
    setError("");
    try {
      await rag.confirmMeal(task.session, task.message, task.receipt);
      setPendingReceipts(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
    } catch {
      setPendingReceipts(current => ({ ...current, [id]: task }));
      setError("Đã lưu thực đơn. Chưa đồng bộ được biên nhận vào cuộc trò chuyện.");
    } finally {
      setApplying("");
    }
  }
  async function feedback(message: Message, rating: "helpful" | "not_helpful") {
    try {
      if (RAG_ENABLED) {
        if (!message.historySaved || !message.remoteId)
          throw new Error("Chỉ gửi đánh giá cho câu trả lời đã được lưu.");
        await rag.feedback(message.remoteId, rating);
      }
      keep(
        {
          ...chat,
          messages: chat.messages.map((m) =>
            m.id === message.id ? { ...m, feedback: rating } : m,
          ),
        },
        RAG_ENABLED ? message.historySaved === true : saveHistory,
      );
      toast("Đã ghi nhận phản hồi.");
    } catch (e) {
      toast((e as Error).message);
    }
  }
  async function apply(proposal: NonNullable<MealResult["proposal"]>) {
    setApplying(proposal.id);
    setError("");
    try {
      if (proposal.expiresAt * 1000 <= Date.now())
        throw new Error("Đề xuất đã hết hạn. Hãy yêu cầu phương án mới.");
      await rag.applySwap(proposal);
      keep(
        {
          ...chat,
          messages: chat.messages.map((m) =>
            m.mealResult?.proposal?.id === proposal.id
              ? { ...m, mealResult: { ...m.mealResult, proposal: null } }
              : m,
          ),
        },
        RAG_ENABLED ? chat.messages.some(m => m.historySaved) : saveHistory,
      );
      await loadChatMeals(true);
      toast("Đã áp dụng thay đổi. Thực đơn đã được tải lại.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setApplying("");
    }
  }
  async function remove() {
    if (!deleteChat) return;
    if (RAG_ENABLED && deleteChat.sessionId)
      await rag.deleteSession(deleteChat.sessionId);
    update((s) => ({
      ...s,
      conversations: s.conversations.filter((c) => c.id !== deleteChat.id),
    }));
    if (chat.id === deleteChat.id) newChat(chat.planId);
    setDeleteChat(null);
    toast("Đã xóa cuộc trò chuyện.");
  }
  return (
    <div id="nutrition-chat" hidden={mode === "hidden"}>
    <div className={`chat-page stack${compact ? " chat-quick-panel" : mode === "full" ? " chat-full-page" : ""}`}
      role={compact ? "region" : undefined}
      aria-label={compact ? "Chat nhanh với NutriGuide" : undefined}
      onKeyDown={event => {
        if (compact && event.key === "Escape") {
          event.stopPropagation();
          onMinimize?.();
        }
      }}>
      {compact ? (
        <header className="chat-quick-header">
          <span className="message-avatar"><Leaf size={18} /></span>
          <div><strong>NutriGuide</strong><small>{selectedPlan ? `Thực đơn ${dateLabel(selectedPlan.date)}` : "Trợ lý dinh dưỡng"}</small></div>
          <IconButton label="Tùy chọn hội thoại" aria-expanded={toolsOpen} aria-controls="quick-chat-tools"
            onClick={() => setToolsOpen(value => !value)}><SlidersHorizontal size={17} /></IconButton>
          <Link className="icon-button" to="/tro-ly" title="Mở trang trợ lý" aria-label="Mở trang trợ lý"><Maximize2 size={17} /></Link>
          <IconButton label="Thu nhỏ hội thoại" onClick={onMinimize}><Minus size={18} /></IconButton>
        </header>
      ) : <PageTitle
        title="Trợ lý dinh dưỡng"
        description="Hỏi đáp bữa ăn, thực đơn và dinh dưỡng tiểu đường"
        actions={
          <div className="actions">
            {API_MODE === "api" && <Button disabled={busy || !!applying} onClick={() => setGeneration(true)}>Tạo thực đơn</Button>}
            <Button variant="secondary" onClick={() => setHelpOpen(true)}>
              <HelpCircle size={15} />
              Cách thử
            </Button>
            <Badge tone={RAG_ENABLED ? "green" : "amber"}>
              {RAG_ENABLED ? "Tra cứu tài liệu" : "Hội thoại mẫu"}
            </Badge>
          </div>
        }
      />}
      <div id="quick-chat-tools" className="chat-tools" hidden={compact && !toolsOpen}>
      {API_MODE === "api" && (
        <div className="chat-context-bar panel">
          <div className="chat-context-select-group">
            <label className="chat-context-label" htmlFor="chat-plan-select">
              Thực đơn:
            </label>
            <select
              id="chat-plan-select"
              aria-label="Thực đơn muốn hỏi"
              value={chat.planId || ""}
              disabled={busy || !!applying}
              onChange={(e) => selectPlan(e.target.value || undefined)}
            >
              <option value="">Kiến thức chung</option>
              {chat.planId && !selectedPlan && (
                <option value={chat.planId}>Thực đơn không còn sẵn sàng</option>
              )}
              {w.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {dateLabel(p.date)}
                </option>
              ))}
            </select>
            <span
              className={`chat-context-status ${contextValid ? "ready" : ""}`}
              role="status"
            >
              {chat.planId
                ? contextNote || "Đang kiểm tra thực đơn…"
                : "Kiến thức chung"}
            </span>
          </div>
          <div className="actions">
            {chat.planId && !contextValid && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setContextRetry((n) => n + 1)}
              >
                <RefreshCw size={14} />
                Thử lại
              </Button>
            )}
            {selectedPlan && (
              <>
                <Link
                  className="button secondary"
                  to={`/thuc-don?date=${selectedPlan.date}&plan=${selectedPlan.id}`}
                >
                  Xem thực đơn
                </Link>
                <Button
                  disabled={
                    busy ||
                    !contextValid ||
                    w.capabilities?.swap === false ||
                    !!applying
                  }
                  onClick={() =>
                    void send(
                      undefined,
                      "Tôi muốn đổi món trong thực đơn đang chọn.",
                    )
                  }
                >
                  Đổi món / khẩu phần
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="mobile-chat-tools">
        <Button
          variant="secondary"
          disabled={busy || !!applying}
          onClick={() => newChat(chat.planId)}
        >
          <Plus size={16} />
          Chat mới
        </Button>
        <select
          aria-label="Chọn hội thoại đã lưu"
          value={w.conversations.some((c) => c.id === chat.id) ? chat.id : ""}
          disabled={busy || !!applying}
          onChange={(e) => {
            const saved = w.conversations.find((c) => c.id === e.target.value);
            if (saved) void open(saved);
            else newChat(chat.planId);
          }}
        >
          <option value="">Cuộc trò chuyện mới</option>
          {w.conversations.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        {compact && w.conversations.some(c => c.id === chat.id) && (
          <IconButton label="Xóa hội thoại này" disabled={busy || !!applying} onClick={() => setDeleteChat(chat)}>
            <Trash2 size={16} />
          </IconButton>
        )}
      </div>
      {compact && API_MODE === "api" && <Button variant="secondary" disabled={busy || !!applying} onClick={() => setGeneration(true)}>Tạo thực đơn</Button>}
      </div>
      {historyError && <Alert error>{historyError}</Alert>}
      {compact && mealLoadError && <Alert error>{mealLoadError} <button onClick={() => setMealLoadAttempt(n => n + 1)}>Thử lại</button></Alert>}
      <div
        className="chat-layout panel"
        ref={layoutRef}
        style={mode === "full" && panelHeight ? { height: panelHeight } : undefined}
      >
        <aside className="chat-history">
          <Button
            variant="secondary"
            disabled={busy || !!applying}
            onClick={() => newChat(chat.planId)}
          >
            <Plus size={17} />
            Cuộc trò chuyện mới
          </Button>
          <span className="nav-label">HỘI THOẠI ĐÃ LƯU</span>
          <div className="history-chats">
            {w.conversations.length ? (
              w.conversations.map((c) => (
                <div key={c.id} className={chat.id === c.id ? "active" : ""}>
                  <button
                    disabled={busy || !!applying}
                    onClick={() => void open(c)}
                  >
                    <MessageSquare size={15} />
                    <span>{c.title}</span>
                  </button>
                  <IconButton
                    label={`Xóa ${c.title}`}
                    disabled={busy || !!applying}
                    onClick={() => setDeleteChat(c)}
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              ))
            ) : (
              <p>Chưa có hội thoại đã lưu.</p>
            )}
          </div>
          <div className="chat-privacy">
            <BookOpen size={18} />
            <p>
              {RAG_ENABLED
                ? "Câu hỏi được gửi tới dịch vụ chatbot và nhà cung cấp AI đã cấu hình."
                : "Bản xem trước chưa tạo câu trả lời tư vấn."}
            </p>
          </div>
        </aside>
        <section className="chat-main">
          {!compact && <div className="chat-topline">
            <span className="message-avatar">
              <Leaf size={18} />
            </span>
            <div>
              <strong>NutriGuide</strong>
              <span>
                {selectedPlan
                  ? `Cùng xem ${selectedPlan.items.length} món · ${number(sumNutrition(selectedPlan.items, w.foods).energyKcal)} kcal`
                  : "Cùng bạn hiểu hơn về bữa ăn mỗi ngày"}
              </span>
            </div>
            <span className="chat-connection">
              <i
                style={
                  chat.planId && !contextValid
                    ? { background: "#ae8b41" }
                    : undefined
                }
              />
              {chat.planId
                ? contextValid
                  ? "Đã đọc thực đơn"
                  : "Chưa xác nhận"
                : "Kiến thức chung"}
            </span>
          </div>}
          <div
            className="messages chat-messages"
            ref={messagesRef}
            role="log"
            aria-label="Tin nhắn hội thoại"
            aria-live="polite"
            onScroll={(event) => {
              const element = event.currentTarget;
              followLatest.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
            }}
          >
            {chat.messages.length ? (
              chat.messages.map((m) => {
                if (creating === m.id) return null;
                const issue = creationErrors[m.id];
                const result = m.mealResult;
                const draft = API_MODE === "api" && result?.autoCreate ? result.generation : undefined;
                const pastRequest = m.id === m.remoteId ? draft : undefined;
                const days = result?.generatedPlans ?? issue?.existing ?? (pastRequest && matchingPlanDays(w.plans, pastRequest));
                const introduction = days?.length ? mealPlanIntroduction(days, w.plans, w.foods, !result?.generatedPlans) : undefined;
                const unconfirmed = pastRequest && !days?.length && chatMealsReady;
                let text = introduction ?? issue?.text ?? (unconfirmed
                  ? `Chưa xác nhận được thực đơn cho ${generationDate(pastRequest, true)}.` : m.text);
                if (result?.generation && !result.autoCreate) {
                  text = text.replace("Bạn mở phần thiết lập bên dưới để kiểm tra và xác nhận tạo thực đơn.",
                    "Để tạo và lưu ngay, hãy nhắn lại yêu cầu, bắt đầu bằng “Tạo thực đơn”.");
                  text = text.replace(/^Open the setup below to choose a start date and review your .* before creating it\.$/,
                    "To create and save the plan, begin your request with “Create a meal plan”.");
                }
                if (m.clarificationQuestion && !text.includes(m.clarificationQuestion)) text += `\n\n${m.clarificationQuestion}`;
                return (
                <article className={`chat-message ${m.role}`} key={m.id} data-message-id={m.id}>
                  <span className="message-avatar">
                    {m.role === "assistant" ? (
                      <Leaf size={18} />
                    ) : (
                      w.profile.name[0] || "B"
                    )}
                  </span>
                  <div>
                    <small>
                      {m.role === "assistant" ? "NutriGuide" : "Bạn"}
                    </small>
                    <div className="message-text">{text}</div>
                    {RAG_ENABLED && saveHistory && m.role === "assistant" && m.historySaved === false &&
                      <small>Chưa lưu được câu trả lời này vào lịch sử.</small>}
                    {!!days?.length && (
                      <ChatMealPlan days={days} plans={w.plans} foods={w.foods}
                        activePlanId={chat.planId} busy={busy || !!applying}
                        onSelect={selectPlan} onFood={(food, item) => setFoodDetail({ food, item })} />
                    )}
                    {result && (result.view === "show" || result.showDishes) && <ChatMealDishes result={result} foods={w.foods}
                      onFood={(food, item) => setFoodDetail({ food, item })} />}
                    {issue?.profile && <Link to="/ho-so">Mở hồ sơ dinh dưỡng</Link>}
                    {draft && !days?.length && (issue ? issue.retry : unconfirmed) && (
                      <Button variant="secondary" disabled={busy || !!applying} onClick={() => void retryMeal(m, draft)}>
                        Thử lại cho {generationDate(draft)}
                      </Button>
                    )}
                    {!!m.citations?.length && (
                      <div className="citations">
                        <span>
                          <BookOpen size={13} />
                          Nguồn tham khảo
                        </span>
                        {m.citations.map((c) => (
                          <button key={c.id} onClick={() => setCitation(c)}>
                            <span>{c.id}</span>
                            {c.title}
                            <ChevronRight size={13} />
                          </button>
                        ))}
                      </div>
                    )}
                    {!!m.warnings?.length && (
                      <details className="message-notes">
                        <summary>
                          Lưu ý về thông tin và dữ liệu ({m.warnings.length})
                        </summary>
                        {m.warnings.map((warning) => (
                          <p key={warning}>{warning}</p>
                        ))}
                      </details>
                    )}
                    {pendingReceipts[m.id] && (
                      <Button variant="secondary" disabled={busy || !!applying} onClick={() => void syncReceipt(m.id, pendingReceipts[m.id])}>
                        Đồng bộ lại biên nhận
                      </Button>
                    )}
                    {m.mealResult?.editor?.planId === chat.planId && m.mealResult?.editor && (
                      <div className="chat-edit-card">
                        <div>
                          <RefreshCw size={17} />
                          <strong>Chọn món muốn thay đổi</strong>
                          <Badge tone="neutral">Chưa lưu thay đổi</Badge>
                        </div>
                        <p>
                          Chọn món → chọn phương án → xem trước → áp dụng. Các
                          món khác được giữ nguyên.
                        </p>
                        <div className="chat-edit-options">
                          {m.mealResult.editor.itemIds.map((id) => {
                            const item = selectedPlan?.items.find(
                              (i) => i.id === id,
                            );
                            if (!item) return null;
                            const food = w.foods.find(
                              (f) => f.id === item.dishId,
                            );
                            const unavailable =
                              item.locked ||
                              w.completedMeals.includes(
                                `${selectedPlan!.id}:${id}`,
                              );
                            return (
                              <Button
                                key={id}
                                variant="secondary"
                                disabled={
                                  busy ||
                                  !!applying ||
                                  unavailable ||
                                  w.capabilities?.swap === false ||
                                  m.mealResult!.editor!.baseVersion !==
                                    selectedPlan!.version
                                }
                                onClick={() =>
                                  openEditor(id, m.mealResult!.editor!, m)
                                }
                              >
                                <span>
                                  <small>
                                    {MEALS[item.meal].name}
                                    {item.locked
                                      ? " · đang giữ món"
                                      : unavailable
                                        ? " · đã ăn"
                                        : ""}
                                  </small>
                                  {food?.name || "Món trong thực đơn"}
                                </span>
                                <ChevronRight size={16} />
                              </Button>
                            );
                          })}
                        </div>
                        {w.capabilities?.swap === false && (
                          <p>
                            Chức năng đổi món trên máy chủ chưa sẵn sàng. Bạn
                            vẫn có thể hỏi thông tin thực đơn.
                          </p>
                        )}
                      </div>
                    )}
                    {m.mealResult?.view === "shopping_location" && m.mealResult.context?.plan_id && (
                      <Link
                        className="button secondary"
                        to={"/mua-sam?" + new URLSearchParams({ plan: m.mealResult.context.plan_id })}
                      >
                        Danh sách mua sắm
                        <ChevronRight size={16} />
                      </Link>
                    )}
                    {m.mealResult?.choices?.map((choice) => (
                      <Button
                        key={choice.itemId}
                        variant="secondary"
                        disabled={busy || !!applying}
                        onClick={() =>
                          void send(undefined, choice.label, choice)
                        }
                      >
                        {choice.label}
                      </Button>
                    ))}
                    {m.mealResult?.proposal && (
                      <Button
                        disabled={
                          busy || !!applying || w.capabilities?.swap === false
                        }
                        onClick={() => void apply(m.mealResult!.proposal!)}
                      >
                        Xác nhận áp dụng thay đổi
                      </Button>
                    )}
                    {m.role === "assistant" && (
                      <div className="feedback-actions">
                        <IconButton
                          label="Câu trả lời hữu ích"
                          disabled={busy || (RAG_ENABLED && !m.historySaved)}
                          className={m.feedback === "helpful" ? "active" : ""}
                          onClick={() => void feedback(m, "helpful")}
                        >
                          <ThumbsUp size={14} />
                        </IconButton>
                        <IconButton
                          label="Câu trả lời chưa hữu ích"
                          disabled={busy || (RAG_ENABLED && !m.historySaved)}
                          className={
                            m.feedback === "not_helpful" ? "active" : ""
                          }
                          onClick={() => void feedback(m, "not_helpful")}
                        >
                          <ThumbsDown size={14} />
                        </IconButton>
                      </div>
                    )}
                  </div>
                </article>
                );
              })
            ) : (
              <div className="chat-welcome">
                <span className="welcome-leaf">
                  <Leaf size={32} />
                </span>
                <h2>Bạn muốn tìm hiểu điều gì hôm nay?</h2>
                <div className="suggestions">
                  {(chat.planId
                    ? [
                        "Bữa trưa của tôi có những món gì?",
                        "Thực đơn này có bao nhiêu calo?",
                        "Tôi muốn đổi món bữa tối.",
                        "Nguyên liệu bữa trưa gồm những gì?",
                      ]
                    : [
                        "Tôi nên đọc nhãn dinh dưỡng như thế nào?",
                        "Gợi ý chuẩn bị rau củ cho đầu tuần.",
                      ]
                  ).map((s) => (
                    <button
                      key={s}
                      disabled={busy}
                      onClick={() => void send(undefined, s)}
                    >
                      {s}
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {liveText && <article className="chat-message assistant" aria-hidden="true">
              <span className="message-avatar"><Leaf size={18} /></span>
              <div><small>NutriGuide</small><div className="message-text message-revealing">{liveText}</div></div>
            </article>}
            {busy && !liveText && (
              <div className="typing">
                <span />
                <span />
                <span />
                <small>{creating ? "Đang tạo thực đơn…" : "Đang xử lý yêu cầu…"}</small>
              </div>
            )}
          </div>
          <div className="chat-composer">
            {error && <Alert error>{error}</Alert>}
            {retryRemaining > 0 && (
              <p className="chat-retry" role="status">
                Bạn có thể gửi tiếp sau {retryRemaining} giây.
              </p>
            )}
            {!!chat.messages.length && (
              <div className="chat-followups">
                {(chat.planId
                  ? [
                      "Bữa tối có những món gì?",
                      "Thực đơn này có bao nhiêu calo?",
                      "Tôi muốn đổi món bữa tối.",
                    ]
                  : ["Cách đọc nhãn dinh dưỡng", "Gợi ý chuẩn bị rau củ"]
                ).map((prompt) => (
                  <button
                    key={prompt}
                    disabled={busy || !!applying || retryRemaining > 0}
                    onClick={() => setInput(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={send}>
              <textarea
                ref={composer}
                aria-label="Nhập câu hỏi"
                placeholder="Nhập câu hỏi của bạn…"
                value={input}
                maxLength={2000}
                disabled={!!applying}
                onChange={(e) => setInput(e.target.value)}
                rows={1}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              {busy && requestRef.current && !creating ? (
                <IconButton
                  label="Dừng chờ phản hồi"
                  type="button"
                  className="send-button stop-button"
                  onClick={stopWaiting}
                >
                  <X size={18} />
                </IconButton>
              ) : (
                <IconButton
                  label="Gửi câu hỏi"
                  type="submit"
                  className="send-button"
                  disabled={
                    !input.trim() || busy || !!applying || retryRemaining > 0
                  }
                >
                  <Send size={18} />
                </IconButton>
              )}
            </form>
            <div className="composer-bottom">
              <Checkbox
                checked={saveHistory}
                disabled={busy || (RAG_ENABLED && chat.messages.length > 0)}
                onChange={(value) => {
                  setSaveHistory(value);
                  if (!RAG_ENABLED && value && chat.messages.length)
                    keep(chat, true);
                }}
              >
                Lưu hội thoại
              </Checkbox>
              <span>{input.length}/2000 · Enter để gửi</span>
            </div>
            <p className="fineprint">
              Chọn lưu trước câu hỏi đầu tiên. Thông tin tham khảo không thay
              thế tư vấn bác sĩ.
            </p>
          </div>
        </section>
      </div>
    </div>
      {editing && editPlan && editItem && (
        <MealChangeModal
          key={`${editPlan.id}:${editPlan.version}:${editItem.id}`}
          plan={editPlan}
          item={editItem}
          editor={editing.editor}
          onClose={() => setEditing(null)}
          onSaved={changeSaved}
        />
      )}
      {foodDetail && <FoodDetail food={foodDetail.food} plannedItem={foodDetail.item} onClose={() => setFoodDetail(null)} />}
      {helpOpen && (
        <Modal
          title="Cách hỏi và đổi thực đơn"
          onClose={() => setHelpOpen(false)}
        >
          <ol className="chat-help-steps">
            <li>
              <strong>Chọn thực đơn muốn hỏi</strong>
              <p>
                Chọn ngày ở đầu trang. Bấm Xem thực đơn để đối chiếu đúng ngày
                và các món đang lưu.
              </p>
            </li>
            <li>
              <strong>Hỏi về bữa ăn</strong>
              <p>
                Ví dụ: “Bữa trưa có những món gì?”, “Cả ngày có bao nhiêu
                calo?”, “Nguyên liệu bữa tối gồm những gì?”.
              </p>
            </li>
            <li>
              <strong>Đổi món hoặc khẩu phần</strong>
              <p>
                Thử: “Tôi không muốn ăn cá buổi tối” hoặc “Tôi muốn đổi món bữa
                trưa”. Chat hiện danh sách món để bạn chọn, sau đó mở bảng xem
                trước và xác nhận lưu.
              </p>
            </li>
          </ol>
          <Alert>
            Thay đổi chỉ được lưu sau khi bạn bấm Áp dụng thay đổi và máy chủ
            kiểm tra thành công. Nhắn “Tạo thực đơn ngày mai” để tạo ngay trong chat. Hệ thống chưa hỗ
            trợ thêm/bớt bữa qua chat. Dị ứng mới cần cập nhật trong Hồ sơ.
          </Alert>
          <Button onClick={() => setHelpOpen(false)}>
            <CheckCircle2 size={16} />
            Đã hiểu, bắt đầu thử
          </Button>
        </Modal>
      )}
      {citation && (
        <Modal title="Nguồn tham khảo" onClose={() => setCitation(null)}>
          <Badge tone="neutral">{citation.id}</Badge>
          <h3>{citation.title}</h3>
          <p>{citation.section}</p>
          <blockquote>{citation.quote}</blockquote>
          <div className="actions">
            {safeUrl(ragDocumentUrl(citation.source_url)) && (
              <a
                className="button secondary"
                target="_blank"
                rel="noreferrer"
                href={safeUrl(ragDocumentUrl(citation.source_url))}
              >
                Mở nguồn gốc
                <ExternalLink size={15} />
              </a>
            )}
            {safeUrl(ragDocumentUrl(citation.document_url)) && (
              <a
                className="button secondary"
                target="_blank"
                rel="noreferrer"
                href={safeUrl(ragDocumentUrl(citation.document_url))}
              >
                Xem tài liệu
                <ExternalLink size={15} />
              </a>
            )}
          </div>
        </Modal>
      )}
      {generation && <OptimizerGenerateDialog
        date={localDate()}
        onGenerated={compact ? days => {
          if (days.some(day => day.planId)) void refreshPlans().catch(() => {
            if (active.current) setMealLoadError("Đã tạo thực đơn. Chưa tải lại được danh sách thực đơn.");
          });
        } : undefined}
        onClose={() => setGeneration(false)}
      />}
      {deleteChat && (
        <Confirm
          title="Xóa cuộc trò chuyện?"
          description="Hội thoại đã lưu sẽ được xóa khỏi tài khoản."
          onClose={() => setDeleteChat(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
