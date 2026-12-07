import { useState, type FormEvent } from "react";
import { Alert, Button } from "../../../components/common/ui";
import {
  resetPassword,
  startPasswordRecovery,
  verifyPasswordRecovery,
} from "../services/authService";

export function PasswordRecoveryForm({
  onComplete,
  onBack,
}: {
  onComplete: () => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState<"email" | "otp" | "password">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [challenge, setChallenge] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(
    "Nhập email đã đăng ký để đặt lại mật khẩu.",
  );

  async function sendCode() {
    setChallenge(await startPasswordRecovery(email.trim()));
    setOtp("");
    setStep("otp");
    setMessage(
      "Nếu tài khoản hợp lệ, mã sẽ được gửi qua email. Mã có hiệu lực 2 phút; mỗi lần gửi cách nhau ít nhất 60 giây.",
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "email") await sendCode();
      else if (step === "otp") {
        setResetToken(await verifyPasswordRecovery(challenge, otp));
        setStep("password");
        setMessage("Đã xác minh mã. Nhập mật khẩu mới của bạn.");
      } else {
        if (password !== confirm)
          throw new Error("Mật khẩu xác nhận chưa khớp.");
        if (new TextEncoder().encode(password).length > 72)
          throw new Error("Mật khẩu không được vượt quá 72 byte UTF-8.");
        await resetPassword(resetToken, password);
        onComplete();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError("");
    try {
      await sendCode();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p role="status">{message}</p>
      {error && <Alert error>{error}</Alert>}
      <form className="stack" onSubmit={submit}>
        {step === "email" && (
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {step === "otp" && (
          <label>
            Mã xác thực 6 số
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
            />
          </label>
        )}
        {step === "password" && (
          <>
            <label>
              Mật khẩu mới
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={64}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Xác nhận mật khẩu mới
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={64}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          </>
        )}
        <Button type="submit" busy={busy}>
          {step === "email"
            ? "Gửi mã xác thực"
            : step === "otp"
              ? "Xác minh mã"
              : "Lưu mật khẩu mới"}
        </Button>
        {step === "otp" && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={resend}
          >
            Gửi lại mã
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={onBack}
        >
          Quay lại đăng nhập
        </Button>
      </form>
    </>
  );
}
