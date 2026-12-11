import { useState, type FormEvent } from "react";
import { Alert, Button, Modal } from "../../../components/common/ui";
import { API_MODE } from "../../../lib/config";
import { useApp } from "../../../store/UserDataProvider";
import type { CheckIn } from "../../../types";
import { localDate, uid } from "../../../utils";
import { activityService } from "../services/activityService";

export function CheckInModal({ onClose }: { onClose: () => void }) {
  const { userData: w, update, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const date = String(form.get("date")),
        weight = Number(form.get("weight")),
        value = String(form.get("glucose"));
      if (!date || date > localDate() || weight < 20 || weight > 400)
        throw new Error("Ngày ghi nhận hoặc cân nặng không hợp lệ.");
      if (value && (Number(value) < 0.1 || Number(value) > 60))
        throw new Error("Kiểm tra lại giá trị và đơn vị đường huyết mmol/L.");
      let next: CheckIn = {
        id: uid(),
        date,
        weight,
        ...(value ? { glucose: Number(value) } : {}),
        note: String(form.get("note") || "").trim(),
      };
      if (API_MODE === "api") next = await activityService.checkIn(next);
      update((s) => ({ ...s, checkIns: [...s.checkIns, next] }));
      toast("Đã thêm ghi nhận sức khỏe.");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Thêm ghi nhận sức khỏe" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>
          Ngày ghi nhận
          <input
            name="date"
            type="date"
            required
            max={localDate()}
            defaultValue={localDate()}
          />
        </label>
        <label>
          Cân nặng (kg)
          <input
            name="weight"
            type="number"
            required
            min={20}
            max={400}
            step={0.1}
            defaultValue={w.profile.weight}
          />
        </label>
        <label>
          Đường huyết (mmol/L) · không bắt buộc
          <input
            name="glucose"
            type="number"
            min={0.1}
            max={60}
            step={0.1}
            placeholder="Nhập số đo nếu có"
          />
        </label>
        <label>
          Ghi chú
          <textarea
            name="note"
            maxLength={500}
            rows={3}
            placeholder="Ví dụ: đo buổi sáng, trước bữa ăn…"
          />
        </label>
        {error && <Alert error>{error}</Alert>}
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Hủy
          </Button>
          <Button busy={busy} type="submit">
            Lưu ghi nhận
          </Button>
        </div>
      </form>
    </Modal>
  );
}
