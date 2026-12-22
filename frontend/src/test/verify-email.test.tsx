import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthPage } from "../features/auth/pages/AuthPage";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VerifyEmailForm } from "../features/auth/pages/VerifyEmailForm";
import { PasswordRecoveryForm } from "../features/auth/pages/PasswordRecoveryForm";
import {
  resendRegistration,
  resetPassword,
  startPasswordRecovery,
  verifyPasswordRecovery,
  verifyRegistration,
} from "../features/auth/services/authService";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ user: null, login: vi.fn() }),
}));
vi.mock("../features/auth/services/authService", () => ({
  startPasswordRecovery: vi.fn(),
  verifyPasswordRecovery: vi.fn(),
  resetPassword: vi.fn(),
  resendRegistration: vi.fn(),
  verifyRegistration: vi.fn(),
}));

describe("registration email verification", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps the form open on an invalid OTP and completes only after verification", async () => {
    const onComplete = vi.fn();
    vi.mocked(verifyRegistration).mockRejectedValueOnce(
      new Error("Mã đã hết hạn"),
    );
    render(
      <VerifyEmailForm
        initialEmail="test@example.com"
        onComplete={onComplete}
        onBack={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    const boxes = screen.getAllByRole("textbox");
    expect(boxes).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Xác nhận" })).toBeDisabled();
    boxes.forEach((box, index) => {
      fireEvent.change(box, { target: { value: String(index + 1) } });
      if (index < 5) expect(boxes[index + 1]).toHaveFocus();
    });
    expect(screen.queryByText(/Nhập mã trong email đăng ký/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }));
    await screen.findByText("Mã đã hết hạn");
    expect(screen.getByRole("group")).not.toHaveClass("is-verified");
    expect(onComplete).not.toHaveBeenCalled();
    vi.mocked(verifyRegistration).mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }));
    await screen.findByText("Xác thực thành công!");
    expect(screen.getByRole("group")).toHaveClass("is-verified");
    expect(onComplete).not.toHaveBeenCalled();
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce(), { timeout: 2000 });
    expect(verifyRegistration).toHaveBeenLastCalledWith(
      "test@example.com",
      "123456",
    );
  });

  it("allows an unverified user to request another registration code", async () => {
    vi.mocked(resendRegistration).mockResolvedValueOnce(undefined);
    render(
      <VerifyEmailForm initialEmail="test@example.com" onComplete={vi.fn()} onBack={vi.fn()} />,
    );
    const button = screen.getByRole("button", { name: "Gửi lại mã" });
    const boxes = screen.getAllByRole("textbox");
    fireEvent.paste(boxes[0], {
      clipboardData: { getData: () => "012345" },
    });
    boxes.forEach((box, i) => expect(box).toHaveValue(String(i)));
    fireEvent.change(boxes[5], { target: { value: "" } });
    fireEvent.keyDown(boxes[5], { key: "Backspace" });
    expect(boxes[4]).toHaveFocus();
    expect(boxes[4]).toHaveValue("");
    fireEvent.click(button);
    await waitFor(() =>
      expect(resendRegistration).toHaveBeenCalledWith("test@example.com"),
    );
    await screen.findByText(/chờ 60 giây/);
    boxes.forEach((box) => expect(box).toHaveValue(""));
  });
});

describe("password recovery", () => {
  it("shows a floating success message for three seconds after returning to login", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(startPasswordRecovery).mockResolvedValueOnce("challenge");
      vi.mocked(verifyPasswordRecovery).mockResolvedValueOnce("reset-token");
      vi.mocked(resetPassword).mockResolvedValueOnce(undefined);
      render(
        <MemoryRouter initialEntries={["/dang-nhap?view=recover"]}>
          <AuthPage />
        </MemoryRouter>,
      );
      const enter = (label: string, value: string) =>
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
      const click = async (name: string) => {
        await act(async () => {
          fireEvent.click(screen.getByRole("button", { name }));
        });
      };
      enter("Email", "test@example.com");
      await click("Gửi mã xác thực");
      enter("Chữ số thứ 1", "123456");
      await click("Xác nhận");
      await act(() => vi.advanceTimersByTimeAsync(900));
      enter("Mật khẩu mới", "new-password123");
      enter("Xác nhận mật khẩu mới", "new-password123");
      await click("Lưu mật khẩu mới");
      expect(screen.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
      const toast = screen.getByRole("status");
      expect(toast).toHaveTextContent("Đặt lại mật khẩu thành công!");
      expect(toast).toHaveClass("password-reset-toast");
      await act(() => vi.advanceTimersByTimeAsync(2500));
      expect(toast).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(500));
      expect(toast).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("requires the email challenge and OTP before allowing a password reset", async () => {
    vi.mocked(startPasswordRecovery)
      .mockResolvedValueOnce("recovery-challenge")
      .mockResolvedValueOnce("new-challenge");
    vi.mocked(verifyPasswordRecovery)
      .mockRejectedValueOnce(new Error("Mã không hợp lệ"))
      .mockResolvedValueOnce("reset-token");
    vi.mocked(resetPassword).mockResolvedValueOnce(undefined);
    const onComplete = vi.fn();
    render(<PasswordRecoveryForm onComplete={onComplete} onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "test@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi mã xác thực" }));
    const group = await screen.findByRole("group", { name: "Mã xác thực 6 số" });
    const boxes = screen.getAllByRole("textbox");
    expect(boxes).toHaveLength(6);
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Xác nhận" });
    expect(confirm).toBeDisabled();
    fireEvent.paste(boxes[0], { clipboardData: { getData: () => "111111" } });
    fireEvent.click(confirm);
    await screen.findByText("Mã không hợp lệ");
    expect(group).not.toHaveClass("is-verified");
    expect(screen.queryByLabelText("Mật khẩu mới")).not.toBeInTheDocument();
    expect(verifyPasswordRecovery).toHaveBeenCalledWith("recovery-challenge", "111111");
    fireEvent.click(screen.getByRole("button", { name: "Gửi lại mã" }));
    await waitFor(() => expect(boxes[0]).toHaveValue(""));
    boxes.forEach((box, index) => {
      fireEvent.change(box, { target: { value: String(6 - index) } });
    });
    expect(resetPassword).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() => expect(group).toHaveClass("is-verified"));
    expect(confirm).toBeDisabled();
    fireEvent.change(await screen.findByLabelText("Mật khẩu mới", {}, { timeout: 2000 }), {
      target: { value: "new-password123" },
    });
    fireEvent.change(screen.getByLabelText("Xác nhận mật khẩu mới"), {
      target: { value: "new-password123" },
    });
    expect(verifyPasswordRecovery).toHaveBeenCalledWith(
      "new-challenge",
      "654321",
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu mật khẩu mới" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(resetPassword).toHaveBeenCalledWith(
      "reset-token",
      "new-password123",
    );
  });
});
