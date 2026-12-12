import type { User } from "../../../types";
import { uid } from "../../../utils";
import { API_MODE } from "../../../lib/config";
import { json, rememberLogin, request, restoreLogin, type LoginData } from "../../../lib/api";

type Account = { user: User; salt: string; hash: string };
async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function authenticate(
  name: string,
  email: string,
  password: string,
  register: boolean,
): Promise<User> {
  if (API_MODE === "api") {
    if (register)
      throw new Error(
        "Vui lòng đăng ký và xác thực email trước khi đăng nhập.",
      );
    const { data } = await authRequest<{ data: LoginData }>("/auth/login", {
      email,
      password,
    });
    if (!data.user?.id || !data.accessToken)
      throw new Error("Máy chủ chưa cung cấp phiên đăng nhập hợp lệ.");
    rememberLogin(data.accessToken);
    return toUser(data.user);
  }
  const accounts: Account[] = JSON.parse(
    localStorage.getItem("nutriguide.demo.accounts") || "[]",
  );
  const normalized = email.trim().toLowerCase();
  const existing = accounts.find((a) => a.user.email === normalized);
  if (register) {
    if (existing)
      throw new Error("Email này đã được đăng ký trên trình duyệt.");
    const salt = uid();
    const user = {
      id: uid(),
      name: name.trim(),
      email: normalized,
      demo: true,
    };
    accounts.push({ user, salt, hash: await hashPassword(password, salt) });
    localStorage.setItem("nutriguide.demo.accounts", JSON.stringify(accounts));
    return user;
  }
  if (
    !existing ||
    existing.hash !== (await hashPassword(password, existing.salt))
  )
    throw new Error("Email hoặc mật khẩu chưa đúng.");
  return existing.user;
}
export const demoUser: User = {
  id: "demo",
  name: "Minh Anh",
  email: "demo@nutriguide.local",
  demo: true,
};

async function authRequest<T>(path: string, body: unknown): Promise<T> {
  sessionStorage.removeItem("nutriguide.token");
  const csrf = await request<{ headerName: string; token: string }>(
    "/auth/csrf",
  );
  return request<T>(path, {
    method: "POST",
    headers: { [csrf.headerName]: csrf.token },
    body: json(body),
  });
}

function toUser(user: LoginData["user"]): User {
  return {
    id: user.id,
    role: user.role,
    name: user.fullName,
    email: user.email,
    demo: false,
  };
}

export async function restoreAccount(): Promise<User | null> {
  const data = await restoreLogin();
  return data ? toUser(data.user) : null;
}

export async function logoutAccount(allDevices = false) {
  await request<void>(allDevices ? "/auth/logout-all" : "/auth/logout", { method: "POST" });
}

export async function registerAccount(
  name: string,
  email: string,
  password: string,
) {
  await authRequest("/auth/register", { fullName: name, email, password });
}

export async function verifyRegistration(email: string, otp: string) {
  await authRequest("/auth/register/verify", { email, otp });
}

export async function resendRegistration(email: string) {
  await authRequest("/auth/register/resend", { email });
}

export async function startPasswordRecovery(email: string) {
  const result = await authRequest<{ data: { otpResetToken: string } }>(
    "/auth/forgot-password",
    { email },
  );
  return result.data.otpResetToken;
}

export async function verifyPasswordRecovery(
  otpResetToken: string,
  otp: string,
) {
  const result = await authRequest<{ data: { resetToken: string } }>(
    "/auth/reset-password/verify",
    { otpResetToken, otp },
  );
  return result.data.resetToken;
}

export async function resetPassword(resetToken: string, newPassword: string) {
  await authRequest("/auth/reset-password", { resetToken, newPassword });
}
