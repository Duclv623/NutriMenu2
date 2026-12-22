import { resendRegistration, verifyRegistration } from "../services/authService";
import { OtpForm } from "./OtpForm";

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
  return (
    <OtpForm
      onVerify={(otp) => verifyRegistration(email, otp)}
      onResend={() => resendRegistration(email)}
      onComplete={onComplete}
      onBack={onBack}
    />
  );
}
