import { useState, type FormEvent } from "react";
import { Alert, Button } from "../../../components/common/ui";
import { OtpForm } from "./OtpForm";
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
  const [challenge, setChallenge] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode() {
    setChallenge(await startPasswordRecovery(email.trim()));
    setStep("otp");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "email") await sendCode();
      else if (step === "password") {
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

  if (step === "otp") {
    return (
      <OtpForm
        onVerify={async (otp) => {
          setResetToken(await verifyPasswordRecovery(challenge, otp));
        }}
        onResend={sendCode}
        onComplete={() => setStep("password")}
        onBack={onBack}
      />
    );
  }

  return (
    <>
      <p role="status">
        {step === "email"
          ? "Nhập email đã đăng ký để đặt lại mật khẩu."
          : "Đã xác minh mã. Nhập mật khẩu mới của bạn."}
      </p>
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
          {step === "email" ? "Gửi mã xác thực" : "Lưu mật khẩu mới"}
        </Button>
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
