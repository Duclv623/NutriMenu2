import { ApiError, json, request } from "../../../lib/api";
import type { AnswerFeedback, Conversation, MealResult, Profile } from "../../../types";
import { estimateWeightEnergy } from "../../profile/services/weightManagement";
import { localDate, uid } from "../../../utils";
type PlanReference = { planId: string; version: number };
export type MealReceipt = PlanReference & {
  itemId?: string;
  additionalPlans?: PlanReference[];
  failedDates?: string[];
};
type LookupResult = {
  unresolved?: { candidates?: { id: string; name: string }[] }[];
};
export type ChatResponse = {
  intent?: string;
  status?: string;
  response_strategy?: string;
  scope_restriction?: string | null;
  food_result?: LookupResult | null;
  reference_result?: LookupResult | null;
  catalog_result?: { candidates?: { id: number; name: string }[] } | null;
  session_id: string;
  message_id: string;
  answer: string;
  citations: import("../../../types").Citation[];
  warnings: string[];
  clarification_question?: string;
  history_saved?: boolean;
  meal_edit_cancelled?: boolean;
  meal_result?: MealResult | null;
  dish_query?: { terms: string[] } | null;
};
const ragBase = import.meta.env.VITE_RAG_BASE_URL || "/api/chatbot";

const chatStages = ["retrieving", "drafting", "checking", "revising"] as const;
export type ChatStage = (typeof chatStages)[number];
type ChatEvent =
  | { type: "progress"; stage: ChatStage }
  | { type: "start" | "heartbeat" | "reset_draft" }
  | { type: "delta"; text: string }
  | { type: "result"; response: ChatResponse }
  | { type: "error"; status: number; detail: string };

export async function readChatStream(
  response: Response,
  onDelta: (text: string) => void,
  onReset?: () => void,
  onProgress?: (stage: ChatStage) => void,
): Promise<ChatResponse> {
  const invalid = () =>
    new ApiError("Luồng phản hồi chưa hoàn thành. Vui lòng thử lại.", 502);
  if (
    !response.body ||
    !response.headers.get("content-type")?.includes("application/x-ndjson")
  )
    throw invalid();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let result: ChatResponse | undefined;
  let ended = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        ended = true;
        if (result) return result;
        throw invalid();
      }
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        let event: ChatEvent;
        try {
          event = JSON.parse(line);
        } catch {
          throw invalid();
        }
        if (event?.type === "reset_draft" && !result) onReset?.();
        if (event?.type === "progress" && !result && chatStages.includes(event.stage))
          onProgress?.(event.stage);
        if (
          event?.type === "delta" &&
          typeof event.text === "string" &&
          !result
        )
          onDelta(event.text);
        if (event?.type === "result" && event.response?.message_id)
          result = event.response;
        if (event?.type === "error") {
          if (event.status === 401)
            window.dispatchEvent(new Event("nutriguide:unauthorized"));
          throw new ApiError(event.detail, event.status, event);
        }
      }
    }
  } finally {
    if (!ended) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export const rag = {
  chat: async (
    message: string,
    sessionId?: string,
    saveHistory = true,
    planId?: string,
    planVersion?: number,
    action?: { itemId: string; action: string },
    signal?: AbortSignal,
    onDelta?: (text: string) => void,
    onReset?: () => void,
    regenerateOf?: string,
    onProgress?: (stage: ChatStage) => void,
  ) => {
    const options = {
      method: "POST",
      signal,
      body: json({
        message,
        session_id: sessionId || null,
        save_history: saveHistory,
        local_date: localDate(),
        inline_meal_generation: !regenerateOf,
        ...(regenerateOf ? { regenerate_of: regenerateOf } : {}),
        ...(planId
          ? {
              meal_context: {
                plan_id: planId,
                plan_version: planVersion,
                ...(action ? { item_id: action.itemId } : {}),
              },
            }
          : { meal_context: {} }),
        ...(action ? { meal_action: action.action } : {}),
      }),
    };
    if (onDelta) {
      try {
        return await request<ChatResponse>(
          "/chat/stream",
          {
            ...options,
            headers: { Accept: onProgress ? "application/x-ndjson; progress=1" : "application/x-ndjson" },
          },
          ragBase,
          (response) => readChatStream(response, onDelta, onReset, onProgress),
        );
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          ![404, 405].includes(error.status) ||
          (error.details as ChatEvent | undefined)?.type === "error"
        )
          throw error;
      }
    }
    return request<ChatResponse>("/chat", options, ragBase);
  },
  feedback: (sessionId: string, messageId: string, feedback: AnswerFeedback) =>
    request<void>(
      `/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}/feedback`,
      { method: "PUT", body: json(feedback) },
      ragBase,
    ),
  confirmMeal: (sessionId: string, messageId: string, receipt: MealReceipt) =>
    request<void>(
      `/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}/meal-confirmation`,
      { method: "PUT", body: json(receipt) },
      ragBase,
    ),
  deleteSession: (id: string) =>
    request<void>(
      `/sessions/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      ragBase,
    ),
  status: () => request<Record<string, unknown>>("/status", {}, ragBase),
  context: (planId?: string) =>
    request<{
      dataMode: string;
      profile: { weight?: number };
      plan: { id: string; date: string; version?: number };
    }>(
      `/meal-context${planId ? `?plan_id=${encodeURIComponent(planId)}` : ""}`,
      {},
      ragBase,
    ),
  sessions: () =>
    request<
      {
        id: string;
        created_at: string;
        updated_at?: string;
        message_count: number;
        title?: string;
      }[]
    >("/sessions", {}, ragBase),
  history: (id: string, before?: string) =>
    request<
      {
        id: string;
        question: string;
        response: ChatResponse;
        rating?: AnswerFeedback["rating"];
        rating_reason?: AnswerFeedback["reason"];
        created_at: string;
      }[]
    >(`/sessions/${encodeURIComponent(id)}${before ? `?before=${encodeURIComponent(before)}` : ""}`, {}, ragBase),
  applySwap: (proposal: NonNullable<MealResult["proposal"]>) =>
    request<unknown>(
      "/meal-plans/apply-swap",
      {
        method: "POST",
        body: json({
          planId: proposal.planId,
          proposalId: proposal.id,
          baseVersion: proposal.baseVersion,
        }),
      },
      ragBase,
    ),
};

export function canRegenerate(reply: ChatResponse) {
  return ["knowledge", "food_lookup", "greeting"].includes(reply.intent ?? "") &&
    !reply.meal_result && !reply.dish_query && !reply.scope_restriction &&
    reply.status !== "safety" && reply.response_strategy !== "safety";
}

export function lookupChoices(reply: ChatResponse) {
  if (reply.catalog_result) {
    return reply.catalog_result.candidates?.map(choice => ({ id: String(choice.id), name: choice.name }));
  }
  const result = reply.reference_result ?? reply.food_result;
  return result?.unresolved?.flatMap(row => row.candidates ?? []);
}

export async function loadConversation(id: string, saved?: Conversation): Promise<Conversation> {
  const before = saved?.beforeTurn;
  const turns = before ? await rag.history(id, before) : await rag.history(id);
  const last = turns.at(-1);
  const cancelledAt = before && saved.olderEditsCancelled ? turns.length : turns.reduce((latest, turn, i) =>
    turn.response.meal_edit_cancelled ? i : latest, -1);
  return {
    id,
    sessionId: id,
    loaded: true,
    title: saved?.title || turns[0]?.question.slice(0, 50) || "Hội thoại đã lưu",
    beforeTurn: turns.length === 50 ? turns[0].id : undefined,
    olderEditsCancelled: cancelledAt >= 0,
    updatedAt: before ? saved.updatedAt : last?.created_at || saved?.updatedAt || "",
    planId: (before && saved.planId) || [...turns]
      .reverse()
      .find((turn) => turn.response.meal_result?.context?.plan_id)?.response
      .meal_result?.context?.plan_id,
    messages: [...turns.flatMap((turn, index) => [
      { id: `${turn.id}:user`, role: "user" as const, text: turn.question },
      {
        id: turn.id,
        remoteId: turn.id,
        role: "assistant" as const,
        text: turn.response.answer,
        feedback: turn.rating ? { rating: turn.rating, reason: turn.rating_reason } : undefined,
        canRegenerate: canRegenerate(turn.response),
        lookupChoices: lookupChoices(turn.response),
        dishQuery: index < cancelledAt ? undefined : turn.response.dish_query || undefined,
        citations: turn.response.citations,
        warnings: turn.response.warnings,
        clarificationQuestion: turn.response.clarification_question,
        historySaved: true,
        mealResult: index < cancelledAt && turn.response.meal_result
          ? { ...turn.response.meal_result, editor: undefined, proposal: null, choices: undefined }
          : turn.response.meal_result || undefined,
      },
    ]), ...(before ? saved.messages : [])],
  };
}
export function ragDocumentUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.pathname.startsWith("/api/")
      ? ragBase.replace(/\/$/, "") +
          url.pathname.slice(4) +
          url.search +
          url.hash
      : value;
  } catch {
    return undefined;
  }
}
export function demoReply(
  message: string,
  conversation: Conversation,
  profile: Profile,
): ChatResponse {
  const query = message.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
  const dailyEnergy = /\b(ngay|daily)\b/.test(query) && /\b(calo|kcal|calorie|nang luong)\b/.test(query)
    && /\b(bao nhieu|nhu cau)\b/.test(query)
    && !/\b(thuc don|thuc pham|dot|tieu hao|bmr|tdee|bua phu|tap luyen)\b|\d+\s*(g|gram|gam|ml)\b/.test(query);
  const energy = dailyEnergy && estimateWeightEnergy(profile);
  // Không mô phỏng tư vấn y khoa hay bịa nguồn dẫn khi chưa nối RAG.
  return {
    session_id: conversation.id,
    message_id: uid(),
    citations: [],
    warnings: [],
    answer: dailyEnergy
      ? energy
        ? `Theo hồ sơ minh họa đã lưu, mục tiêu tham khảo là ${energy.targetKcal} kcal/ngày. Mức duy trì ước tính là ${energy.maintenanceKcal} kcal/ngày.`
        : "Chưa có mục tiêu năng lượng phù hợp. Hãy kiểm tra số đo và các xác nhận sức khỏe trong hồ sơ minh họa."
      : `Bạn vừa hỏi: “${message}”.\n\nBạn đang dùng hội thoại mẫu. Trợ lý trực tuyến chưa được bật nên chưa thể trả lời câu hỏi này.`,
  };
}
