import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VerifyEmailForm } from "../features/auth/pages/VerifyEmailForm";
import { PasswordRecoveryForm } from "../features/auth/pages/PasswordRecoveryForm";
import {
  startPasswordRecovery,
  verifyPasswordRecovery,
  resetPassword,
} from "../features/auth/services/authService";
import {
  resendRegistration,
  verifyRegistration,
} from "../features/auth/services/authService";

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
    fireEvent.change(screen.getByLabelText("Mã xác thực 6 số"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác thực email" }));
    await screen.findByText("Mã đã hết hạn");
    expect(onComplete).not.toHaveBeenCalled();
    vi.mocked(verifyRegistration).mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Xác thực email" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(verifyRegistration).toHaveBeenLastCalledWith(
      "test@example.com",
      "123456",
    );
  });

  it("allows an unverified user to request another registration code", async () => {
    vi.mocked(resendRegistration).mockResolvedValueOnce(undefined);
    render(
      <VerifyEmailForm initialEmail="" onComplete={vi.fn()} onBack={vi.fn()} />,
    );
    const button = screen.getByRole("button", { name: "Gửi lại mã" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "test@example.com" },
    });
    fireEvent.click(button);
    await waitFor(() =>
      expect(resendRegistration).toHaveBeenCalledWith("test@example.com"),
    );
    await screen.findByText(/mỗi lần gửi cách nhau ít nhất 60 giây/);
  });
});

describe("password recovery", () => {
  it("requires the email challenge and OTP before allowing a password reset", async () => {
    vi.mocked(startPasswordRecovery).mockResolvedValueOnce(
      "recovery-challenge",
    );
    vi.mocked(verifyPasswordRecovery).mockResolvedValueOnce("reset-token");
    vi.mocked(resetPassword).mockResolvedValueOnce(undefined);
    const onComplete = vi.fn();
    render(<PasswordRecoveryForm onComplete={onComplete} onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "test@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi mã xác thực" }));
    fireEvent.change(await screen.findByLabelText("Mã xác thực 6 số"), {
      target: { value: "654321" },
    });
    expect(resetPassword).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác minh mã" }));
    fireEvent.change(await screen.findByLabelText("Mật khẩu mới"), {
      target: { value: "new-password123" },
    });
    fireEvent.change(screen.getByLabelText("Xác nhận mật khẩu mới"), {
      target: { value: "new-password123" },
    });
    expect(verifyPasswordRecovery).toHaveBeenCalledWith(
      "recovery-challenge",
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
