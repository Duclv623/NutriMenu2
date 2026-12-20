import { useState, type FormEvent } from "react";
import { useApp } from "../../../store/UserDataProvider";
import { Eye, EyeOff, KeyRound, LogOut, MonitorSmartphone } from "lucide-react";
import "./AccountSecurity.css";
import { Alert, Button, Confirm } from "../../../components/common/ui";
import { json, request } from "../../../lib/api";

function PasswordField({ name, label }: {
  name: "currentPassword" | "newPassword" | "confirm";
  label: string;
}) {
  const [visible, setVisible] = useState(false);
  const current = name === "currentPassword";
  return (
    <div className="security-field">
      <label htmlFor={name}>{label}</label>
      <div className="security-input">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          minLength={current ? undefined : 8}
          maxLength={64}
          required
        />
        <button
          type="button"
          aria-label={`${visible ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
          aria-controls={name}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export function ChangePasswordForm() {
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { logout, toast } = useApp();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword"));
    const newPassword = String(data.get("newPassword"));
    setError("");

    setBusy(true);
    try {
      if (newPassword !== data.get("confirm")) throw new Error("Mật khẩu xác nhận chưa khớp.");
      if (new TextEncoder().encode(newPassword).length > 72) throw new Error("Mật khẩu mới vượt quá 72 byte UTF-8.");
      await request<void>("/auth/change-password", { method: "POST", body: json({ currentPassword, newPassword }) });
      form.reset();
      toast("Đã đổi mật khẩu thành công.");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <>
      <section className="panel form-panel account-security">
        <h2><KeyRound size={19} /> Đổi mật khẩu</h2>
        <form onSubmit={submit}>
          <div className="security-fields">
            <PasswordField name="currentPassword" label="Mật khẩu hiện tại" />
            <PasswordField name="newPassword" label="Mật khẩu mới" />
            <PasswordField name="confirm" label="Xác nhận mật khẩu mới" />
          </div>
          <small>Mật khẩu mới cần từ 8 đến 64 ký tự.</small>
          {error && <Alert error>{error}</Alert>}
          <div className="security-actions">
            <Button type="submit" busy={busy}>Lưu mật khẩu mới</Button>
          </div>
        </form>
      </section>
      <section className="panel form-panel account-security security-actions">
        <div>
          <h2><MonitorSmartphone size={19} /> Phiên đăng nhập</h2>
          <p>Đăng xuất khỏi mọi thiết bị, kể cả thiết bị này.</p>
        </div>
        <Button type="button" variant="danger" disabled={busy} onClick={() => setConfirmLogout(true)}>
          <LogOut size={16} /> Đăng xuất tất cả thiết bị
        </Button>
      </section>
      {confirmLogout && (
        <Confirm
          title="Đăng xuất tất cả thiết bị?"
          confirmLabel="Đăng xuất"
          description="Bạn sẽ cần đăng nhập lại trên từng thiết bị để tiếp tục sử dụng NutriGuide."
          onClose={() => setConfirmLogout(false)}
          onConfirm={async () => { await logout(true); }}
        />
      )}
    </>
  );
}
