export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
// The server validates the credential. The session ID only prevents switching
// accounts when another tab has replaced the shared HttpOnly cookie.
function sessionId(token: string | null): string | undefined {
  if (!token) return;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).sid;
  } catch {
    return;
  }
}

const tokenKey = "nutriguide.token";
const sidKey = "nutriguide.sid";
export type LoginData = {
  accessToken: string;
  user: { id: string; fullName: string; email: string; role?: string };
};

export function rememberLogin(token: string) {
  const sid = sessionId(token);
  if (!sid) throw new ApiError("Phiên đăng nhập không hợp lệ.", 401);
  sessionStorage.setItem(tokenKey, token);
  localStorage.setItem(sidKey, sid);
}

export function clearLogin() {
  const sid = sessionId(sessionStorage.getItem(tokenKey));
  if (sid && localStorage.getItem(sidKey) === sid)
    localStorage.removeItem(sidKey);
  sessionStorage.removeItem(tokenKey);
}

export const hasSavedSession = () => !!localStorage.getItem(sidKey);
const pending = new Map<string, Promise<string | null>>();

async function fetchRefresh(sid: string): Promise<LoginData | null> {
  const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
  const options: RequestInit = {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  };
  const csrf = await fetch(base + "/auth/csrf", options);
  if (!csrf.ok) throw new ApiError("Không lấy được mã CSRF.", csrf.status);
  const { headerName, token: csrfToken } = await csrf.json();
  const response = await fetch(base + "/auth/refresh", {
    ...options,
    method: "POST",
    headers: { [headerName]: csrfToken, "X-Session-Id": sid },
  });
  if (response.status === 401) return null;
  if (!response.ok)
    throw new ApiError(
      "Không thể gia hạn phiên. Vui lòng thử lại.",
      response.status,
    );
  const data: LoginData = (await response.json()).data;
  if (sessionId(data?.accessToken) !== sid) return null;
  return data;
}

async function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  if (navigator.locks)
    return await navigator.locks.request("nutriguide.refresh", run);
  return run();
}

// A new tab has no access token. Only the server can validate the HttpOnly cookie.
let restoring: Promise<LoginData | null> | undefined;
export function restoreLogin(): Promise<LoginData | null> {
  if (restoring) return restoring;
  const sid = localStorage.getItem(sidKey);
  if (!sid) return Promise.resolve(null);
  const unchanged = () => localStorage.getItem(sidKey) === sid;
  restoring = withRefreshLock(async () => {
    if (!unchanged()) return null;
    const data = await fetchRefresh(sid);
    if (!unchanged()) return null;
    if (!data?.user?.id) {
      localStorage.removeItem(sidKey);
      return null;
    }
    sessionStorage.setItem(tokenKey, data.accessToken);
    return data;
  }).finally(() => {
    restoring = undefined;
  });
  return restoring;
}

function refreshOnce(token: string, sid: string) {
  const running = pending.get(token);
  if (running) return running;
  const task = withRefreshLock(async () => {
    const current = sessionStorage.getItem(tokenKey);
    if (current !== token) return sessionId(current) === sid ? current : null;
    const data = await fetchRefresh(sid);
    if (!data || sessionStorage.getItem(tokenKey) !== token) return null;
    sessionStorage.setItem(tokenKey, data.accessToken);
    return data.accessToken;
  }).finally(() => pending.delete(token));
  pending.set(token, task);
  return task;
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
  base = import.meta.env.VITE_API_BASE_URL || "/api",
  read?: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    /chat|meal-plans\/(tools|generate)|^\/admin\//.test(path) ? 90000 : 30000,
  );
  const token = sessionStorage.getItem(tokenKey);
  const cancel = () => controller.abort();
  options.signal?.addEventListener("abort", cancel, { once: true });
  if (options.signal?.aborted) controller.abort();
  try {
    const send = (credential: string | null) =>
      fetch(base.replace(/\/$/, "") + path, {
        ...options,
        credentials: "include",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(credential ? { Authorization: `Bearer ${credential}` } : {}),
          ...options.headers,
        },
      });
    let used = token;
    let response = await send(used);
    if (response.status === 401 && token && !controller.signal.aborted) {
      const sid = sessionId(token);
      const renewed = sid && (await refreshOnce(token, sid));
      if (renewed) {
        used = renewed;
        response = await send(used);
      }
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      if (
        response.status === 401 &&
        used &&
        used === sessionStorage.getItem(tokenKey)
      )
        window.dispatchEvent(new Event("nutriguide:unauthorized"));
      throw new ApiError(
        typeof body.detail === "string"
          ? body.detail
          : body.detail?.message ||
              body.message ||
              `Yêu cầu thất bại (${response.status}). Vui lòng thử lại.`,
        response.status,
        body,
        Number(response.headers.get("retry-after")) || undefined,
      );
    }
    if (response.status === 204) return undefined as T;
    if (read) return await read(response);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json"))
      throw new ApiError(
        "Máy chủ trả dữ liệu không đúng định dạng. Kiểm tra địa chỉ API.",
        response.status,
      );
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted)
      throw new ApiError(
        "Đã dừng chờ phản hồi. Bạn có thể gửi câu hỏi tiếp.",
        0,
      );
    if (error instanceof DOMException && error.name === "AbortError")
      throw new ApiError("Máy chủ phản hồi quá lâu. Vui lòng thử lại.", 408);
    throw new ApiError(
      "Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và cấu hình API.",
      0,
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", cancel);
  }
}
export const json = (data: unknown) => JSON.stringify(data);
