import { afterEach, expect, it, vi } from "vitest";
import { request } from "./api";

const key = "nutriguide.token";
const token = (id: string) =>
  "header." + btoa(JSON.stringify({ sid: "session", jti: id })) + ".sig";
const old = token("old");
const next = token("new");
const csrf = { headerName: "X-CSRF-TOKEN", token: "csrf" };

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it("shares one refresh and retries both protected calls with the new JWT", async () => {
  sessionStorage.setItem(key, old);
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (url.endsWith("/auth/csrf")) return Response.json(csrf);
    if (url.endsWith("/auth/refresh")) {
      expect(headers.get("X-Session-Id")).toBe("session");
      expect(headers.get("X-CSRF-TOKEN")).toBe("csrf");
      expect(headers.has("Authorization")).toBe(false);
      expect(init.credentials).toBe("include");
      return Response.json({ data: { accessToken: next } });
    }
    return headers.get("Authorization") === "Bearer " + next
      ? Response.json({ ok: true })
      : new Response(null, { status: 401 });
  });
  vi.stubGlobal("fetch", fetcher);
  await expect(
    Promise.all([request("/first"), request("/second")]),
  ).resolves.toEqual([{ ok: true }, { ok: true }]);
  expect(
    fetcher.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")),
  ).toHaveLength(1);
  expect(sessionStorage.getItem(key)).toBe(next);
});

it("ends a revoked session without looping", async () => {
  sessionStorage.setItem(key, old);
  const unauthorized = vi.fn();
  window.addEventListener("nutriguide:unauthorized", unauthorized, {
    once: true,
  });
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json(csrf))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(request("/users/me")).rejects.toMatchObject({ status: 401 });
  expect(unauthorized).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("never restores a session cleared during refresh", async () => {
  sessionStorage.setItem(key, old);
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json(csrf))
      .mockImplementationOnce(async () => {
        sessionStorage.removeItem(key);
        return Response.json({ data: { accessToken: next } });
      }),
  );
  await expect(request("/users/me")).rejects.toMatchObject({ status: 401 });
  expect(sessionStorage.getItem(key)).toBeNull();
});
