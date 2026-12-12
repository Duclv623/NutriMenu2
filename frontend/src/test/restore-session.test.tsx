import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { authenticate } from "../features/auth/services/authService";
import { clearLogin, rememberLogin, restoreLogin } from "../lib/api";
import { UserDataProvider, useApp } from "../store/UserDataProvider";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));

const token = (jti: string, sid = "s1") =>
  "header." + btoa(JSON.stringify({ sid, jti })) + ".sig";
const csrf = () => Response.json({ headerName: "X-CSRF-TOKEN", token: "csrf" });
const issued = (jwt: string) =>
  Response.json({
    data: {
      accessToken: jwt,
      user: {
        id: "123",
        fullName: "Anh",
        email: "anh@example.com",
        role: "ADMIN",
      },
    },
  });

afterEach(() => vi.unstubAllGlobals());

function Account() {
  const { user, logout } = useApp();
  const { pathname } = useLocation();
  if (!user) return <p>Khách</p>;
  return (
    <button onClick={() => void logout()}>
      {user.name} {user.role} {pathname}
    </button>
  );
}

function openBrowser() {
  sessionStorage.clear();
  render(
    <StrictMode>
      <MemoryRouter initialEntries={["/ho-so"]}>
        <UserDataProvider>
          <Account />
        </UserDataProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

it("restores before routing, sends CSRF and only persists the session id across browser sessions", async () => {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (url.endsWith("/auth/csrf")) return csrf();
    if (url.endsWith("/auth/login")) return issued(token("first"));
    if (url.endsWith("/auth/refresh")) {
      expect(init.credentials).toBe("include");
      expect(headers.get("X-Session-Id")).toBe("s1");
      expect(headers.get("X-CSRF-TOKEN")).toBe("csrf");
      expect(headers.has("Authorization")).toBe(false);
      return issued(token("next"));
    }
    if (url.endsWith("/auth/logout"))
      return new Response(null, { status: 204 });
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetcher);
  await authenticate("", "anh@example.com", "password", false);
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem("nutriguide.sid")).toBe("s1");
  openBrowser();
  expect(screen.queryByText("Khách")).toBeNull();
  const account = await screen.findByRole("button", {
    name: "Anh ADMIN /ho-so",
  });
  expect(
    fetcher.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")),
  ).toHaveLength(1);
  expect(sessionStorage.getItem("nutriguide.token")).toBe(token("next"));
  expect(sessionStorage.getItem("nutriguide.user")).toContain(
    "anh@example.com",
  );
  fireEvent.click(account);
  await screen.findByText("Khách");
  expect(sessionStorage.getItem("nutriguide.token")).toBeNull();
  expect(localStorage.getItem("nutriguide.sid")).toBeNull();
  expect(await restoreLogin()).toBeNull();
});

it("forgets an expired session and returns to sign-in", async () => {
  rememberLogin(token("first"));
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", fetcher);
  openBrowser();
  await screen.findByText("Khách");
  expect(localStorage.getItem("nutriguide.sid")).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("retains the session id on a transient outage and supports retry", async () => {
  rememberLogin(token("first"));
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(issued(token("next")))
      .mockImplementation(async () => Response.json({})),
  );
  openBrowser();
  const retry = await screen.findByText("Thử lại");
  expect(localStorage.getItem("nutriguide.sid")).toBe("s1");
  fireEvent.click(retry);
  await screen.findByRole("button", { name: "Anh ADMIN /ho-so" });
});

it("does not overwrite or clear another tab's newer login", async () => {
  rememberLogin(token("first"));
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockImplementationOnce(async () => {
        localStorage.setItem("nutriguide.sid", "s2");
        return issued(token("next"));
      }),
  );
  expect(await restoreLogin()).toBeNull();
  expect(sessionStorage.getItem("nutriguide.token")).toBeNull();
  sessionStorage.setItem("nutriguide.token", token("first"));
  clearLogin();
  expect(localStorage.getItem("nutriguide.sid")).toBe("s2");
});
