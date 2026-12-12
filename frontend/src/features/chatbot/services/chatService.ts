import { ApiError, json, request } from "../../../lib/api";
import type { Conversation, MealResult } from "../../../types";
import { localDate, uid } from "../../../utils";
type PlanReference = { planId: string; version: number };
export type MealReceipt = PlanReference & {
  itemId?: string;
  additionalPlans?: PlanReference[];
  failedDates?: string[];
};
export type ChatResponse = {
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

type ChatEvent =
  | { type: "start" | "heartbeat" }
  | { type: "delta"; text: string }
  | { type: "result"; response: ChatResponse }
  | { type: "error"; status: number; detail: string };

export async function readChatStream(
  response: Response,
  onDelta: (text: string) => void,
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
  ) => {
    const options = {
      method: "POST",
      signal,
      body: json({
        message,
        session_id: sessionId || null,
        save_history: saveHistory,
        local_date: localDate(),
        inline_meal_generation: true,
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
            headers: { Accept: "application/x-ndjson" },
          },
          ragBase,
          (response) => readChatStream(response, onDelta),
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
  feedback: (id: string, rating: "helpful" | "not_helpful") =>
    request<void>(
      "/feedback",
      { method: "POST", body: json({ message_id: id, rating }) },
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
      plan: { id: string; date: string };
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
        message_count: number;
        title?: string;
      }[]
    >("/sessions", {}, ragBase),
  history: (id: string) =>
    request<
      {
        id: string;
        question: string;
        response: ChatResponse;
        created_at: string;
      }[]
    >(`/sessions/${encodeURIComponent(id)}`, {}, ragBase),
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

export async function loadConversation(id: string): Promise<Conversation> {
  const turns = await rag.history(id);
  const last = turns.at(-1);
  return {
    id,
    sessionId: id,
    loaded: true,
    title: turns[0]?.question.slice(0, 50) || "Hội thoại đã lưu",
    updatedAt: last?.created_at || "",
    planId: [...turns]
      .reverse()
      .find((turn) => turn.response.meal_result?.context?.plan_id)?.response
      .meal_result?.context?.plan_id,
    messages: turns.flatMap((turn) => [
      { id: `${turn.id}:user`, role: "user" as const, text: turn.question },
      {
        id: turn.id,
        remoteId: turn.id,
        role: "assistant" as const,
        text: turn.response.answer,
        dishQuery: turn.response.dish_query || undefined,
        citations: turn.response.citations,
        warnings: turn.response.warnings,
        clarificationQuestion: turn.response.clarification_question,
        historySaved: true,
        mealResult: turn.response.meal_result || undefined,
      },
    ]),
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
): ChatResponse {
  // Không mô phỏng tư vấn y khoa hay bịa nguồn dẫn khi chưa nối RAG.
  return {
    session_id: conversation.id,
    message_id: uid(),
    citations: [],
    warnings: [],
    answer: `Bạn vừa hỏi: “${message}”.\n\nBạn đang dùng hội thoại mẫu. Trợ lý trực tuyến chưa được bật nên chưa thể trả lời câu hỏi này.`,
  };
}
