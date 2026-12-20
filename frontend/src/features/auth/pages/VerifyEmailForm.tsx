import { useEffect, useRef, useState, type FormEvent } from "react";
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
  const email = initialEmail.trim();
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const otp = digits.join("");
  const locked = busy || verified;

  useEffect(() => {
    if (!verified) return;
    const timer = window.setTimeout(onComplete, 900);
    return () => window.clearTimeout(timer);
  }, [verified, onComplete]);

  function fill(index: number, value: string) {
    if (locked) return;
    const numbers = value.replace(/\D/g, "").slice(0, 6);
    if (value && !numbers) return;
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    if (!numbers) next[start] = "";
    else next.splice(start, numbers.length, ...numbers.split(""));
    setDigits(next.slice(0, 6));
    setError("");
    setMessage("");
    inputs.current[Math.min(start + numbers.length, 5)]?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (locked || otp.length !== 6) return;
    setMessage("");
    setBusy(true);
    setError("");
    try {
      await verifyRegistration(email, otp);
      setVerified(true);
      setMessage("Xác thực thành công!");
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
      await resendRegistration(email);
      setDigits(Array(6).fill(""));
      inputs.current[0]?.focus();
      setMessage("Nếu yêu cầu còn hiệu lực, bạn sẽ nhận mã qua email. Vui lòng chờ 60 giây trước khi gửi lại.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {message && <p role="status">{message}</p>}
      {error && <Alert error>{error}</Alert>}
      <form className="stack" onSubmit={submit}>
        <div
          className={`verify-digits${verified ? " is-verified" : ""}`}
          role="group"
          aria-label="Mã xác thực 6 số"
        >
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(input) => { inputs.current[i] = input; }}
              aria-label={`Chữ số thứ ${i + 1}`}
              autoFocus={i === 0}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={i === 0 ? 6 : 1}
              value={digit}
              readOnly={locked}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => fill(i, e.target.value)}
              onPaste={(e) => {
                e.preventDefault();
                fill(i, e.clipboardData.getData("text"));
              }}
              onKeyDown={(e) => {
                if (locked) return;
                if (e.key === "Backspace" && !digit && i > 0) {
                  e.preventDefault();
                  fill(i - 1, "");
                } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  inputs.current[i + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
                }
              }}
            />
          ))}
        </div>
        <div className="verify-email-actions">
          <Button type="submit" busy={busy} disabled={verified || otp.length !== 6}>
            Xác nhận
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={locked}
            onClick={resend}
          >
            Gửi lại mã
          </Button>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={locked}
          onClick={onBack}
        >
          Quay lại đăng nhập
        </Button>
      </form>
    </>
  );
}
