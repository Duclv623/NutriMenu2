import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ChangePasswordForm } from "../features/settings/pages/ChangePasswordForm";

const logout = vi.fn();
const toast = vi.fn();
const clearSession = vi.fn();
vi.mock("../lib/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/api")>(),
  request: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ logout, clearSession, toast }),
}));

it("clears the password fields without ending the session", async () => {
  logout.mockClear();
  render(<ChangePasswordForm />);
  for (const [label, value] of [
    ["Mật khẩu hiện tại", "old-password"],
    ["Mật khẩu mới", "new-password"],
    ["Xác nhận mật khẩu mới", "new-password"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Lưu mật khẩu mới" }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith("Đã đổi mật khẩu thành công."));
  expect(screen.getByLabelText("Mật khẩu mới")).toHaveValue("");
  expect(clearSession).not.toHaveBeenCalled();
  expect(logout).not.toHaveBeenCalled();
});

it("toggles individual passwords and requires confirmation before signing out", async () => {
  render(<ChangePasswordForm />);
  fireEvent.click(screen.getByRole("button", { name: "Hiện mật khẩu mới" }));
  expect(screen.getByLabelText("Mật khẩu mới")).toHaveAttribute("type", "text");
  expect(screen.getByLabelText("Mật khẩu hiện tại")).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Ẩn mật khẩu mới" }));
  expect(screen.getByLabelText("Mật khẩu mới")).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Đăng xuất tất cả thiết bị" }));
  expect(logout).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  expect(logout).toHaveBeenCalledWith(true);
});
