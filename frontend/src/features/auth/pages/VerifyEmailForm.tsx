import { useState, type FormEvent } from "react";
import { Alert, Button } from "../../../components/common/ui";
import {
  resendRegistration,
  verifyRegistration,
} from "../services/authService";

export function VerifyEmailForm({
  initialEmail,
  onComplete,
  onBack,
}: {
  initialEmail: string;
  onComplete: () => void;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(
    initialEmail
      ? "Nhập mã trong email đăng ký. Nếu mã đã hết hạn, hãy chọn “Gửi lại mã”."
      : "Nhập email đã đăng ký để yêu cầu mã xác thực.",
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await verifyRegistration(email.trim(), otp.trim());
      onComplete();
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
      await resendRegistration(email.trim());
      setMessage(
        "Nếu tài khoản cần xác thực, mã sẽ được gửi qua email. Mã có hiệu lực 2 phút; mỗi lần gửi cách nhau ít nhất 60 giây.",
      );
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
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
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
        <Button type="submit" busy={busy}>
          Xác thực email
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
          onClick={resend}
        >
          Gửi lại mã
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
