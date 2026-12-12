import { useState, type FormEvent } from "react";
import { useApp } from "../../../store/UserDataProvider";
import { Alert, Button } from "../../../components/common/ui";
import { json, request } from "../../../lib/api";

export function ChangePasswordForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { logout, clearSession } = useApp();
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
      clearSession();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="panel form-panel">
    <h2>Đổi mật khẩu</h2>
    <form className="stack" onSubmit={submit}>
      <label>Mật khẩu hiện tại<input name="currentPassword" type="password" autoComplete="current-password" maxLength={64} required /></label>
      <label>Mật khẩu mới<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></label>
      <label>Xác nhận mật khẩu mới<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></label>
      {error && <Alert error>{error}</Alert>}
      <p>Sau khi đổi mật khẩu, bạn cần đăng nhập lại trên tất cả thiết bị.</p>
      <Button type="submit" busy={busy}>Lưu mật khẩu mới</Button>
    </form>
    <Button type="button" variant="secondary" disabled={busy} onClick={async () => {
      if (!window.confirm("Đăng xuất khỏi tất cả thiết bị, kể cả thiết bị này?")) return;
      setBusy(true);
      try { await logout(true); }
      catch (e) { setError((e as Error).message); }
      finally { setBusy(false); }
    }}>Đăng xuất tất cả thiết bị</Button>
  </section>;
}
