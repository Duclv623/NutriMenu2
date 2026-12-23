import { usePageQuery } from "../../../lib/usePageQuery";
import { OptimizerGenerateDialog, clearGeneration } from "../../meals/components/OptimizerGenerateDialog";
import { API_MODE, RAG_ENABLED } from "../../../lib/config";
import { canRegenerate, demoReply, lookupChoices, loadConversation, rag, ragDocumentUrl, type ChatStage, type MealReceipt } from "../services/chatService";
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
  ArrowDown,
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
  Trash2,
  RefreshCw,
  HelpCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import type {
  AnswerFeedback,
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
import { matchesGeneration } from "../../meals/services/mealChangeValidation";
import { FoodDetail, clearDishView } from "../../catalog/components/FoodDetail";
import { profileService } from "../../profile/services/profileService";
import { ChatItemStatus, ChatMealDishes, ChatMealPlan, mealPlanIntroduction } from "../components/ChatMealPlan";
import { ChatDishSuggestions } from "../components/ChatDishSuggestions";
import { ProgressiveResponse } from "../components/ProgressiveResponse";
import { AnswerActions } from "../components/AnswerActions";
import { ApiError } from "../../../lib/api";

import {
  dateLabel,
  addDays,
  localDate,
  mealProfileIssue,
  safeUrl,
  uid,
  planNutrition,
  planOptionLabel,
  number,
  carbsText,
  validDate,
} from "../../../utils";
import {
  Alert,
  Badge,
  Button,
  Confirm,
  IconButton,
  Modal,
} from "../../../components/common/ui";

const stageLabels: Record<ChatStage, string> = {
  retrieving: "Đang tìm tài liệu…",
  drafting: "Đang soạn câu trả lời…",
  checking: "Đang đối chiếu với nguồn…",
  revising: "Đang chỉnh lại câu trả lời…",
};

const fresh = (planId?: string): Conversation => ({
  id: uid(),
  title: "Cuộc trò chuyện mới",
  messages: [],
  updatedAt: new Date().toISOString(),
  loaded: true,
  planId,
});

function matchingPlanDays(plans: Plan[], draft: MealGeneration): GeneratedMealDay[] {
  const last = addDays(draft.date, draft.days - 1);
  const matches = plans.filter(plan => plan.date >= draft.date && plan.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date) || b.createdAt.localeCompare(a.createdAt))
    .filter((plan, index, sorted) => plan.date !== sorted[index - 1]?.date)
    .map(plan => ({ date: plan.date, planId: plan.id, version: plan.version }));
  if (draft.days === 1 || !matches.length) return matches;
  return Array.from({ length: draft.days }, (_, i) => {
    const date = addDays(draft.date, i);
    return matches.find(day => day.date === date) ?? { date };
  });
}

function generationDate(draft: MealGeneration, weekday = false) {
  const start = weekday
    ? dateLabel(draft.date, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })
    : `${draft.date.slice(8, 10)}/${draft.date.slice(5, 7)}`;
  return draft.days === 1 ? start : `${draft.days} ngày từ ${start}`;
}

function conversationTime(chat: Conversation) {
  const time = new Date(chat.updatedAt);
  return Number.isNaN(time.getTime()) ? "Chưa rõ thời gian" : time.toLocaleString("vi-VN", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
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
  const view = usePageQuery(mode !== "full");
  const linkedChat = mode === "full" ? params.get("conversation") : null;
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
  const [stage, setStage] = useState<ChatStage>();
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [contextValid, setContextValid] = useState(false);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [deleteChat, setDeleteChat] = useState<Conversation | null>(null);
  const [applying, setApplying] = useState("");
  const helpOpen = mode === "full" && params.get("help") === "1";
  const setHelpOpen = (open: boolean) => view.change({ help: open ? 1 : null }, open ? "push" : "close");
  const generation = view.params.get("create");
  const setGeneration = (date: string) => view.change({ create: date });
  const [creating, setCreating] = useState("");
  const generationRequest = useRef<AbortController | null>(null);
  const [creationErrors, setCreationErrors] = useState<Record<string, {
    text: string; retry?: boolean; profile?: boolean; existing?: GeneratedMealDay[];
  }>>({});
  type Detail = { food: Food; item?: PlanItem; referenceOnly?: boolean };
  const [lastDetail, rememberDetail] = useState<Detail>();
  function setFoodDetail(detail: Detail) {
    rememberDetail(detail);
    view.change({ dish: detail.food.id, item: detail.item?.id ?? null, reference: detail.referenceOnly ? 1 : null });
  }
  const dishId = view.params.get("dish");
  const itemId = view.params.get("item");
  const dish = w.foods.find(food => food.id === dishId);
  const foodDetail = lastDetail?.food.id === dishId && (lastDetail.item?.id ?? null) === itemId
    ? lastDetail : dish && {
      food: dish, referenceOnly: view.params.get("reference") === "1",
      item: w.plans.flatMap(plan => plan.items).find(item => item.id === itemId && item.dishId === dishId),
    };
  const [pendingReceipts, setPendingReceipts] = useState<Record<string, {
    session: string; message: string; receipt: MealReceipt;
  }>>({});
  const [contextRetry, setContextRetry] = useState(0);
  const [editing, setEditing] = useState<{
    message: Message;
    itemId: string;
    initialDishId?: string;
    editor: NonNullable<MealResult["editor"]>;
  } | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [liveText, setLiveText] = useState("");
  const [replyId, setReplyId] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const [interrupted, setInterrupted] = useState<{ question: string; text: string; stopped?: boolean }>();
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
  function reflectPlan(planId?: string, conversation?: string | null, replace = true) {
    waitingForInitialPlan.current = false;
    if (!active.current || route.current.mode !== "full" || pendingLink.current !== null) return;
    route.current.setParams(previous => {
      const next = new URLSearchParams(previous);
      if (next.get("plan") !== planId) next.delete("date");
      next.set("plan", planId || "");
      if (conversation === null) next.delete("conversation");
      else if (conversation) next.set("conversation", conversation);
      return next;
    }, { replace });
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
    rememberDetail(undefined);
    view.change({ dish: null, item: null, reference: null, create: null });
    setCitation(null);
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
      const top = panel.getBoundingClientRect().top - (window.visualViewport?.offsetTop || 0);
      const available = Math.floor(vh - top - 12);
      setPanelHeight(Math.max(220, available));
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
      generationRequest.current?.abort();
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
                updatedAt: item.updated_at || item.created_at,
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
      if (!chatMealsReady) return;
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
          (snapshot.dataMode !== "http" || snapshot.plan.id !== chat.planId ||
            (selectedPlan && (snapshot.plan.date !== selectedPlan.date ||
              (snapshot.plan.version !== undefined && snapshot.plan.version !== selectedPlan.version))))
        ) {
          setContextNote(
            "Thực đơn đã thay đổi hoặc chưa khớp. Bấm Thử lại để tải lịch mới.",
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
  }, [chat.planId, selectedPlan?.version, contextRetry, chatMealsReady]);
  // A rating can finish while a chat reply or an earlier page of history is in flight.
  const feedbackEdits = useRef(new Map<string, AnswerFeedback>());
  function withRatings(conversation: Conversation): Conversation {
    const edits = feedbackEdits.current;
    if (!edits.size) return conversation;
    return { ...conversation, messages: conversation.messages.map(m => {
      const feedback = m.remoteId && edits.get(m.remoteId);
      return feedback && feedback !== m.feedback ? { ...m, feedback } : m;
    }) };
  }
  async function rate(session: string, message: string, value: AnswerFeedback) {
    await rag.feedback(session, message, value);
    if (!active.current) return;
    feedbackEdits.current.set(message, value);
    const patch = (current: Conversation) => current.sessionId === session ? withRatings(current) : current;
    setChat(patch);
    update(s => ({ ...s, conversations: s.conversations.map(patch) }));
  }
  function keep(conversation: Conversation, saved: boolean) {
    if (!active.current) return;
    const next = withRatings(conversation);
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
  const restoredChat = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedChat) {
      restoredChat.current = null;
      return;
    }
    if (busy || applying || restoredChat.current === linkedChat) return;
    const saved = w.conversations.find(c => (c.sessionId || c.id) === linkedChat);
    if (!saved) return;
    restoredChat.current = linkedChat;
    if (chat.id !== saved.id) void open(saved, false, true);
  }, [linkedChat, w.conversations, busy, applying, chat.id]);

  async function open(saved: Conversation, earlier = false, fromLink = false) {
    if (!earlier) setInterrupted(undefined);
    setShowLatest(false);
    setBusy(true);
    setReplyId("");
    setLiveText("");
    followLatest.current = !earlier;
    setError("");
    try {
      const next = withRatings(RAG_ENABLED && saved.sessionId && (!saved.loaded || earlier)
          ? await loadConversation(saved.sessionId, saved)
          : saved);
      if (!active.current) return;
      setChat(fromLink && linkedPlan !== null ? { ...next, planId: linkedPlan || undefined } : next);
      update(s => ({ ...s, conversations: s.conversations.map(c => c.id === saved.id ? next : c) }));
      if (!earlier) {
        if (!fromLink) reflectPlan(next.planId, next.sessionId || next.id, false);
        setInput("");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function newChat(planId?: string) {
    setInterrupted(undefined);
    setShowLatest(false);
    setReplyId("");
    setLiveText("");
    followLatest.current = true;
    setChat(fresh(planId));
    setInput("");
    setError("");
    reflectPlan(planId, null);
    setEditing(null);
  }
  function selectPlan(planId?: string) {
    if (planId === chat.planId) return;
    setContextValid(false);
    setContextNote("");
    setError("");
    setEditing(null);
    keep({ ...chat, planId }, chat.messages.some((message) => message.historySaved));
    reflectPlan(planId, undefined, false);
  }
  async function send(
    e?: FormEvent,
    suggestion?: string,
    choice?: { itemId: string; action: string },
    regenerateOf?: string,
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
        compact
          ? "Chưa xác nhận được thực đơn đã chọn. Hãy mở trang trợ lý để chọn lại hoặc hỏi kiến thức chung."
          : "Chưa xác nhận được thực đơn đã chọn. Bạn có thể chuyển sang hỏi kiến thức chung.",
      );
      return;
    }
    setBusy(true);
    setStage(undefined);
    setLiveText("");
    setInterrupted(undefined);
    setShowLatest(false);
    let received = "";
    const responseId = uid();
    setReplyId(responseId);
    mealIntroAnchor.current = null;
    followLatest.current = true;
    setError("");
    if (!regenerateOf && (!suggestion || input.trim() === message)) setInput("");
    const before = chat;
    const controller = new AbortController();
    requestRef.current = controller;
    const ticket = ++requestNumber.current;
    beforeRequest.current = before;
    sentText.current = regenerateOf ? "" : message;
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
            true,
            next.planId,
            selectedPlan?.version,
            choice,
            controller.signal,
            (delta) => {
              if (active.current && ticket === requestNumber.current) {
                received += delta;
                setLiveText(received);
              }
            },
            () => {
              if (active.current && ticket === requestNumber.current) {
                received = "";
                setLiveText("");
              }
            },
            regenerateOf,
            (currentStage) => {
              if (active.current && ticket === requestNumber.current) setStage(currentStage);
            },
          )
        : demoReply(message, next, w.profile);
      if (!active.current || ticket !== requestNumber.current) return;
      if (regenerateOf && (result.meal_result || result.dish_query))
        throw new Error("Không thể trả lời lại thao tác thực đơn. Bạn hãy gửi yêu cầu mới.");
      const saved = RAG_ENABLED ? result.history_saved === true : true;
      const assistant: Message = {
        id: responseId,
        remoteId: RAG_ENABLED ? result.message_id : undefined,
        role: "assistant",
        text: result.answer,
        canRegenerate: canRegenerate(result),
        citations: result.citations,
        warnings: result.warnings,
        clarificationQuestion: result.clarification_question,
        historySaved: saved,
        mealResult: result.meal_result || undefined,
        lookupChoices: lookupChoices(result),
        dishQuery: result.dish_query || undefined,
      };
      const meal = assistant.mealResult;
      const answeredPlanId = meal?.dataMode === "http" && meal.plan ? meal.context?.plan_id : undefined;
      const replied = {
          ...next,
          planId: answeredPlanId ?? next.planId,
          sessionId: RAG_ENABLED ? result.session_id : undefined,
          olderEditsCancelled: next.olderEditsCancelled || result.meal_edit_cancelled,
          messages: [
            ...next.messages.map((m) =>
              result.meal_edit_cancelled
                ? {
                    ...m,
                    dishQuery: undefined,
                    mealResult: m.mealResult
                      ? { ...m.mealResult, editor: undefined, proposal: null, choices: undefined }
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
      if (!regenerateOf && API_MODE === "api" && assistant.mealResult?.autoCreate && draft)
        await createMeal(replied, assistant, draft);
      return assistant;
    } catch (e) {
      if (!active.current || ticket !== requestNumber.current) return;
      setLiveText("");
      keep(before, false);
      if (!regenerateOf) setInterrupted({ question: message, text: received });
      setError((e as Error).message);
      if (!regenerateOf) setInput((current) => current || message);
      if (e instanceof ApiError && e.status === 429) {
        setClock(Date.now());
        setRetryAt(Date.now() + (e.retryAfter || 60) * 1000);
      }
    } finally {
      if (active.current && ticket === requestNumber.current) {
        requestRef.current = null;
        beforeRequest.current = null;
        setStage(undefined);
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
    setStage(undefined);
    setBusy(false);
    setLiveText("");
    setReplyId("");
    setError("");
    if (sentText.current) {
      setInterrupted({ question: sentText.current, text: liveText, stopped: true });
      setInput((current) => current || sentText.current);
    }
    toast("Đã dừng chờ. Bạn có thể chỉnh câu hỏi hoặc gửi tiếp.");
  }
  function openEditor(
    itemId: string,
    editor: NonNullable<MealResult["editor"]>,
    message: Message,
    initialDishId?: string,
  ) {
    if (
      !selectedPlan ||
      editor.planId !== selectedPlan.id ||
      editor.baseVersion !== selectedPlan.version || !editor.itemIds.includes(itemId)
    ) {
      toast("Thực đơn đã thay đổi. Hãy yêu cầu đổi món lại để lấy bản mới.");
      return;
    }
    setEditing({ itemId, editor, message, initialDishId });
  }
  async function prepareCatalogSwap(item: PlanItem, food: Food) {
    const name = item.name || w.foods.find(row => row.id === item.dishId)?.name;
    const reply = await send(undefined, `Đổi ${name} sang ${food.name}`, { itemId: item.id, action: "swap" });
    const editor = reply?.mealResult?.editor;
    if (reply && editor && route.current.mode !== "hidden") openEditor(item.id, editor, reply, food.id);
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
    const controller = new AbortController();
    generationRequest.current = controller;
    setCreating(message.id);
    const failed = `Chưa tạo được thực đơn cho ${generationDate(draft, true)}.`;
    try {
      // Chat can open before the workspace finishes loading the catalog and profile.
      const profile = await profileService.get();
      if (controller.signal.aborted) throw new ApiError("Đã dừng chờ.", 0);
      const issue = mealProfileIssue(profile);
      if (issue) {
        setCreationErrors(current => ({ ...current, [message.id]: { text: `${failed} ${issue}`, profile: true } }));
        return;
      }
      const created = [...await mealPlanService.generate(draft, profile.version, undefined, controller.signal)]
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!matchesGeneration(created, draft, profile.version)) {
        throw new ApiError("Chưa xác nhận đủ ngày trong khoảng đã yêu cầu.", 502);
      }
      const days = created.map(plan => ({ date: plan.date, planId: plan.id, version: plan.version }));
      if (chatMealsReady) {
        update(state => ({
          ...state,
          plans: [...created, ...state.plans.filter(plan => !created.some(row => row.id === plan.id))],
        }));
      } else {
        await refreshPlans().catch(() => undefined);
      }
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
          : controller.signal.aborted || (e instanceof ApiError && [0, 408].includes(e.status))
            ? `Chưa xác nhận được kết quả cho ${generationDate(draft, true)}. Máy chủ có thể đang xử lý. Hãy kiểm tra lịch đã lưu trước khi tạo lại.`
            : e instanceof ApiError && (e.status < 500 || e.status === 503) ? `${failed} ${e.message}` : failed,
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
      generationRequest.current = null;
      if (active.current) setCreating("");
    }
  }
  async function retryMeal(message: Message, draft: MealGeneration) {
    if (busy || applying) return;
    followLatest.current = true;
    setApplying(message.id);
    setError("");
    try {
      if ((await checkGeneration(message, draft)).length || !active.current) return;
      setApplying("");
      setBusy(true);
      await createMeal(chat, message, draft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (active.current) {
        setApplying("");
        setBusy(false);
      }
    }
  }
  async function checkGeneration(message: Message, draft: MealGeneration) {
    const existing = matchingPlanDays(await refreshPlans(), draft);
    if (active.current) setCreationErrors(current => ({ ...current, [message.id]: {
      text: existing.length
        ? "Đã tìm thấy thực đơn trong lịch đã lưu."
        : `Hiện chưa có lịch đã lưu cho ${generationDate(draft, true)}. Bạn có thể kiểm tra lại nếu máy chủ còn xử lý.`,
      existing, retry: !existing.length,
    } }));
    return existing;
  }
  function finishMeal(message: Message, answer: string, receipt: MealReceipt, days?: GeneratedMealDay[], source = chat) {
    setReplyId(message.id);
    keep({
      ...source,
      planId: receipt.planId,
      messages: source.messages.map(m => {
        if (m.id === message.id) return {
          ...m,
          text: answer,
          dishQuery: undefined,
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
        RAG_ENABLED ? chat.messages.some(m => m.historySaved) : true,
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
  const toolsVisible = toolsOpen || (!compact && !!chat.planId && chatMealsReady && !contextValid &&
    !!contextNote && !contextNote.startsWith("Đang"));
  const chatTools = (
      <div id="quick-chat-tools" className="chat-tools" hidden={!toolsVisible}>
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
                <option value={chat.planId}>
                  {chatMealsReady ? "Thực đơn không còn sẵn sàng" : "Đang tải thực đơn…"}
                </option>
              )}
              {w.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {planOptionLabel(p, w.plans)}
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
            {chat.planId && !contextValid && chatMealsReady && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setContextNote("Đang tải lại thực đơn…");
                  void loadChatMeals(true).then(() => setContextRetry(n => n + 1))
                    .catch(() => setContextNote("Chưa tải được danh sách thực đơn. Hãy thử lại."));
                }}
              >
                <RefreshCw size={14} />
                Thử lại
              </Button>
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
              {c.title} · {conversationTime(c)}
            </option>
          ))}
        </select>
        {w.conversations.some(c => c.id === chat.id) && (
          <IconButton label="Xóa hội thoại này" disabled={busy || !!applying} onClick={() => setDeleteChat(chat)}>
            <Trash2 size={16} />
          </IconButton>
        )}
      </div>
      {API_MODE === "api" && <Button variant="secondary" disabled={busy || !!applying} onClick={() => setGeneration(localDate())}>Tạo thực đơn</Button>}
      <Button variant="secondary" onClick={() => setHelpOpen(true)}><HelpCircle size={15} />Cách thử</Button>
      </div>
  );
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
          <IconButton label="Tạo hội thoại mới" type="button" className="chat-quick-new"
            disabled={busy || !!applying} onClick={() => {
              newChat(chat.planId);
              composer.current?.focus({ preventScroll: true });
            }}><Plus size={20} /></IconButton>
          <Link className="icon-button" to="/tro-ly" title="Mở trang trợ lý" aria-label="Mở trang trợ lý"><Maximize2 size={17} /></Link>
          <IconButton label="Thu nhỏ hội thoại" onClick={onMinimize}><Minus size={18} /></IconButton>
        </header>
      ) : null}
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
                    title={c.title}
                    disabled={busy || !!applying}
                    onClick={() => void open(c)}
                  >
                    <MessageSquare size={15} />
                    <span>{c.title}
                      <small>{conversationTime(c)}</small>
                    </span>
                  </button>
                  <IconButton
                    label={`Xóa ${c.title} · ${conversationTime(c)}`}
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
          {!compact && <header className="chat-full-header"><div className="chat-topline">
            <span className="message-avatar">
              <Leaf size={18} />
            </span>
            <div>
              <strong>NutriGuide</strong>
              <span>
                {selectedPlan
                  ? `${dateLabel(selectedPlan.date)} · ${selectedPlan.items.length} món · ${number(planNutrition(selectedPlan, w.foods)?.energyKcal, 1)} kcal`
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
            <IconButton label="Tùy chọn hội thoại" aria-expanded={toolsVisible} aria-controls="quick-chat-tools"
              onClick={() => setToolsOpen(value => !value)}><SlidersHorizontal size={17} /></IconButton>
          </div>{chatTools}</header>}
          <div
            className="messages chat-messages"
            ref={messagesRef}
            role="log"
            aria-label="Tin nhắn hội thoại"
            aria-live="polite"
            onScroll={(event) => {
              const element = event.currentTarget;
              followLatest.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
              setShowLatest(!followLatest.current);
            }}
          >
            {chat.beforeTurn && <button type="button" disabled={busy} onClick={() => void open(chat, true)}>Xem các lượt trước</button>}
            {chat.messages.length ? (
              [...chat.messages, ...(liveText && replyId && !chat.messages.some(m => m.id === replyId)
                ? [{ id: replyId, role: "assistant" as const, text: liveText }]
                : [])].map((m: Message, index) => {
                if (creating === m.id) return null;
                const issue = creationErrors[m.id];
                const result = m.mealResult;
                const currentPlan = API_MODE !== "api" || (contextValid && !!selectedPlan &&
                  result?.context?.plan_id === selectedPlan.id &&
                  (result.context.plan_version === undefined || result.context.plan_version === selectedPlan.version));
                const currentProposal = API_MODE !== "api" || (contextValid && !!selectedPlan &&
                  result?.proposal?.planId === selectedPlan.id && result.proposal.baseVersion === selectedPlan.version);
                const pendingDraft = API_MODE === "api" ? result?.pendingGeneration : undefined;
                const confirmCommand = pendingDraft?.days === 7 ? "Xác nhận tạo tuần" : "Xác nhận tạo ngày";
                const englishConfirmCommand = pendingDraft?.days === 7 ? "Confirm week" : "Confirm day";
                const confirmLabel = m.text.includes(`“${englishConfirmCommand}”`) ? englishConfirmCommand : confirmCommand;
                const draft = API_MODE === "api" && result?.autoCreate ? result.generation : undefined;
                const pastRequest = m.id === m.remoteId ? draft : undefined;
                const lookup = pastRequest ?? (issue?.existing?.length ? draft : undefined);
                const days = result?.generatedPlans ?? (lookup && chatMealsReady
                  ? matchingPlanDays(w.plans, lookup) : issue?.existing);
                const introduction = days?.length ? mealPlanIntroduction(days, w.plans, w.foods, !result?.generatedPlans) : undefined;
                const unconfirmed = pastRequest && !days?.length && chatMealsReady;
                let text = introduction ?? issue?.text ?? (unconfirmed
                  ? `Chưa xác nhận được thực đơn cho ${generationDate(pastRequest, true)}.` : m.text);
                if (pendingDraft) {
                  text = text.replace(`Nhắn “${confirmCommand}”`, `Bấm “${confirmCommand}”`)
                    .replace(`Reply “${englishConfirmCommand}”`, `Click “${englishConfirmCommand}”`);
                }
                if (result?.generation && !result.autoCreate) {
                  text = text.replace("Bạn mở phần thiết lập bên dưới để kiểm tra và xác nhận tạo thực đơn.",
                    "Để tạo và lưu ngay, hãy nhắn lại yêu cầu, bắt đầu bằng “Tạo thực đơn”.");
                  text = text.replace(/^Open the setup below to choose a start date and review your .* before creating it\.$/,
                    "To create and save the plan, begin your request with “Create a meal plan”.");
                }
                if (m.clarificationQuestion && !text.includes(m.clarificationQuestion)) text += `\n\n${m.clarificationQuestion}`;
                const answerText = m.role === "assistant" ? carbsText(text) : text;
                const question = chat.messages[index - 1];
                const session = chat.sessionId;
                const remoteId = RAG_ENABLED && m.historySaved && session ? m.remoteId : undefined;
                return (
                <article className={`chat-message ${m.role}${m.role === "assistant" && m.id === replyId ? " response-progressive" : ""}`} key={m.id} data-message-id={m.id}>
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
                    <ProgressiveResponse text={answerText}
                      assistant={m.role === "assistant"}
                      animate={m.role === "assistant" && m.id === replyId && mode !== "hidden"}
                      streaming={m.id === replyId && !chat.messages.some(message => message.id === replyId)}
                      onProgress={scrollToLatest}>
                    {RAG_ENABLED && m.role === "assistant" && m.historySaved === false &&
                      <small>Chưa lưu được câu trả lời này vào lịch sử.</small>}
                    {pendingDraft && m.id === chat.messages.at(-1)?.id && (
                      <div className="chat-generation-action">
                        <Button type="button" disabled={busy || !!applying || retryRemaining > 0}
                          onClick={() => void send(undefined, confirmLabel)}>
                          <CheckCircle2 size={17} aria-hidden="true" />
                          {confirmLabel}
                        </Button>
                      </div>
                    )}
                    {!!days?.length && (
                      <ChatMealPlan days={days} plans={w.plans} foods={w.foods}
                        activePlanId={chat.planId} busy={busy || !!applying}
                        onCreate={draft?.days === 7 ? setGeneration : undefined}
                        onSelect={selectPlan} onFood={(food, item) => setFoodDetail({ food, item })} />
                    )}
                    {result?.view === "item_status" && <ChatItemStatus result={result}
                      plans={w.plans} completed={w.completedMeals} foods={w.foods} />}
                    {result && (result.view === "show" || result.showDishes) && <ChatMealDishes result={result} foods={w.foods}
                      onFood={(food, item) => setFoodDetail({ food, item })} />}
                    {issue?.profile && <Link to="/ho-so">Mở hồ sơ dinh dưỡng</Link>}
                    {draft && (issue?.retry || pastRequest) && (!days?.length || days.some(day => !day.planId)) && (
                      <Button variant="secondary" disabled={busy || !!applying}
                        onClick={() => {
                          setApplying(m.id);
                          setError("");
                          void checkGeneration(m, draft).catch(e => setError((e as Error).message))
                            .finally(() => { if (active.current) setApplying(""); });
                        }}>
                        Kiểm tra lịch đã lưu
                      </Button>
                    )}
                    {draft && m.id === chat.messages.at(-1)?.id && !days?.length && (issue ? issue.retry : unconfirmed) && (
                      <Button variant="secondary" disabled={busy || !!applying} onClick={() => void retryMeal(m, draft)}>
                        Thử lại cho {generationDate(draft)}
                      </Button>
                    )}
                    {!!m.lookupChoices?.length && (
                      <div className="citations" role="group" aria-label="Lựa chọn tra cứu">
                        {m.lookupChoices.map((choice, index) => (
                          <button key={choice.id + index}
                            disabled={busy || !!applying || m.id !== chat.messages.at(-1)?.id}
                            onClick={() => void send(undefined, choice.name)}>
                            {choice.name}
                            <ChevronRight size={13} />
                          </button>
                        ))}
                      </div>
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
                          <p key={warning}>{carbsText(warning)}</p>
                        ))}
                      </details>
                    )}
                    {pendingReceipts[m.id] && (
                      <Button variant="secondary" disabled={busy || !!applying} onClick={() => void syncReceipt(m.id, pendingReceipts[m.id])}>
                        Đồng bộ lại biên nhận
                      </Button>
                    )}
                    {((m.mealResult?.editor?.planId === chat.planId && m.mealResult?.editor) || m.dishQuery) && (
                      <ChatDishSuggestions
                        key={`${m.id}:${w.profile.version}:${m.mealResult?.editor?.baseVersion ?? "catalog"}`}
                        plan={selectedPlan} editor={m.mealResult?.editor} query={m.dishQuery}
                        visible={mode !== "hidden"}
                        busy={busy || !!applying && applying !== m.id || API_MODE === "api" && !!chat.planId && !contextValid}
                        onFood={(food, referenceOnly) => setFoodDetail({ food, referenceOnly })} onSelectPlan={selectPlan}
                        onBusy={working => setApplying(working ? m.id : "")}
                        onEditor={itemId => openEditor(itemId, m.mealResult!.editor!, m)}
                        onPrepare={prepareCatalogSwap}
                        onSaved={(next, itemId) => {
                          const changed = next.items.find(item => item.id === itemId)!;
                          const name = changed.name || w.foods.find(food => food.id === changed.dishId)?.name || "món đã chọn";
                          finishMeal(m, `Đã lưu ${name}, ${number(changed.servingMultiplier, 2)} suất.`,
                            { planId: next.id, version: next.version, itemId });
                        }}
                      />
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
                    {currentPlan && m.id === chat.messages.at(-1)?.id && result?.choices?.map((choice) => (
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
                    {currentProposal && result?.proposal && (
                      <Button
                        disabled={
                          busy || !!applying || w.capabilities?.swap === false
                        }
                        onClick={() => void apply(m.mealResult!.proposal!)}
                      >
                        Xác nhận áp dụng thay đổi
                      </Button>
                    )}
                    {m.role === "assistant" && index < chat.messages.length && (
                      <AnswerActions
                        text={answerText}
                        feedback={m.feedback}
                        onRate={session && remoteId ? value => rate(session, remoteId, value) : undefined}
                        onRegenerate={remoteId && m.canRegenerate && question?.role === "user"
                          ? () => void send(undefined, question.text, undefined, remoteId) : undefined}
                        busy={busy || !!applying || retryRemaining > 0}
                      />
                    )}
                    </ProgressiveResponse>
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
            {busy && !liveText && (
              <div className="typing">
                <span />
                <span />
                <span />
                <small role="status">
                  {creating ? "Đang tạo thực đơn…" : stage ? stageLabels[stage] : "Đang xử lý yêu cầu…"}
                </small>
              </div>
            )}
            {interrupted && (interrupted.text || input.trim() !== interrupted.question) && <div className="message-text" role="status">
              <strong>{interrupted.stopped ? "Đã dừng chờ phản hồi" : "Phản hồi bị ngắt, chưa được xác nhận"}</strong>
              {input.trim() !== interrupted.question && <p>{interrupted.question}</p>}
              {interrupted.text && <p>{interrupted.text}</p>}
            </div>}
          </div>
          <div className="chat-composer">
            {showLatest && <button type="button" className="chat-latest" aria-label="Về tin mới nhất" title="Về tin mới nhất" onClick={() => {
              followLatest.current = true;
              mealIntroAnchor.current = null;
              setShowLatest(false);
              scrollToLatest();
            }}><ArrowDown size={19} aria-hidden="true" /></button>}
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
              {busy && (requestRef.current || creating) ? (
                <IconButton
                  label="Dừng chờ phản hồi"
                  type="button"
                  className="send-button stop-button"
                  onClick={creating ? () => generationRequest.current?.abort() : stopWaiting}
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
              <span>Hội thoại được tự động lưu</span>
              <span>{input.length}/2000 · Enter để gửi</span>
            </div>
            <p className="fineprint">
              Thông tin tham khảo không thay thế tư vấn bác sĩ.
            </p>
          </div>
        </section>
      </div>
    </div>
      {editing && editPlan && editItem && editPlan.version === editing.editor.baseVersion && (
        <MealChangeModal
          key={`${editPlan.id}:${editPlan.version}:${editItem.id}`}
          plan={editPlan}
          item={editItem}
          editor={editing.editor}
          initialDishId={editing.initialDishId}
          onClose={() => setEditing(null)}
          onSaved={changeSaved}
        />
      )}
      {foodDetail && <FoodDetail food={foodDetail.food} plannedItem={foodDetail.item}
        localOnly={compact} referenceOnly={foodDetail.referenceOnly}
        onClose={() => view.change({ dish: null, item: null, reference: null, ...clearDishView }, "close")} />}
      {helpOpen && (
        <Modal
          title="Cách hỏi và đổi thực đơn"
          onClose={() => setHelpOpen(false)}
        >
          <ol className="chat-help-steps">
            <li>
              <strong>Chọn thực đơn muốn hỏi</strong>
              <p>
                Mở Tùy chọn hội thoại, chọn thực đơn rồi kiểm tra ngày hiển thị ở đầu khung chat.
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
      {validDate(generation) && <OptimizerGenerateDialog
        localOnly={compact}
        date={generation}
        onClose={() => view.change({ create: null, ...clearGeneration }, "close")}
      />}
      {deleteChat && (
        <Confirm
          title="Xóa cuộc trò chuyện?"
          description={`Bạn sẽ xóa “${deleteChat.title}” · ${conversationTime(deleteChat)} khỏi tài khoản.`}
          onClose={() => setDeleteChat(null)}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
