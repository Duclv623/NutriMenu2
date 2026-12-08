import { API_MODE, RAG_ENABLED } from "../../../lib/config";
import { rag } from "../../chatbot/services/chatService";
import { useState } from "react";


import { Download, RefreshCw, Trash2 } from "lucide-react";

import { Alert, Badge, Button, Confirm, PageTitle } from "../../../components/common/ui";

import { useApp } from "../../../store/UserDataProvider";



import { downloadFile, localDate } from "../../../utils";


import { createDemoData } from "../../../data/seed";
import { ChangePasswordForm } from "./ChangePasswordForm";

export function SettingsPage() {
  const { userData: w, update, toast } = useApp();
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reset, setReset] = useState(false);
  async function check() {
    setBusy(true);
    setError("");
    setStatus(null);
    try {
      setStatus(await rag.status());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack-lg">
      <PageTitle
        title="Cài đặt"
        description="Quản lý tài khoản, dữ liệu và kết nối trợ lý dinh dưỡng."
      />
      <div className="settings-account">
        <div className="stack">
          {API_MODE === "api" && <ChangePasswordForm />}
          <section className="panel form-panel">
            <h2>Lưu trữ dữ liệu</h2>
            <div className="settings-row">
              <span>Hồ sơ và thực đơn</span>
              <strong>{API_MODE === "demo" ? "Trên trình duyệt này" : "Trong tài khoản của bạn"}</strong>
            </div>
            {API_MODE === "demo" && <p>Bạn đang dùng dữ liệu mẫu. Khẩu phần minh họa chưa được tính theo hồ sơ của bạn.</p>}
          </section>
          <section className="panel form-panel">
            <div className="section-title">
              <div>
                <h2>Trợ lý dinh dưỡng</h2>
                <p>{RAG_ENABLED ? "Kiểm tra khả năng trả lời và tra cứu tài liệu." : "Bạn đang sử dụng hội thoại mẫu."}</p>
              </div>
              <Button
                variant="secondary"
                busy={busy}
                disabled={!RAG_ENABLED}
                onClick={() => void check()}
              >
                <RefreshCw size={15} />
                Kiểm tra
              </Button>
            </div>
            {error && <Alert error>{error}</Alert>}
            {status && (
              <div className="stack">
                <div className="settings-row">
                  <span>Tra cứu tài liệu</span>
                  <Badge tone={status.index_ready ? "green" : "amber"}>
                    {status.index_ready ? "Sẵn sàng" : "Chưa sẵn sàng"}
                  </Badge>
                </div>
                <div className="settings-row">
                  <span>Tạo câu trả lời</span>
                  <strong>
                    {status.provider_configured
                      ? "Đã thiết lập"
                      : "Chưa thiết lập"}
                  </strong>
                </div>
                <div className="settings-row">
                  <span>Số đoạn tài liệu</span>
                  <strong>{String(status.chunk_count ?? "—")}</strong>
                </div>
              </div>
            )}

          </section>
          {API_MODE === "demo" && (
            <section className="panel form-panel">
              <h2>Dữ liệu mẫu trên trình duyệt</h2>
              <p>
                Tải bản sao hoặc đưa không gian hiện tại về dữ liệu ban đầu.
              </p>
              <div className="actions">
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadFile(
                      `nutriguide-demo-${localDate()}.json`,
                      JSON.stringify(w, null, 2),
                      "application/json",
                    )
                  }
                >
                  <Download size={16} />
                  Tải bản sao
                </Button>
                <Button variant="danger" onClick={() => setReset(true)}>
                  <Trash2 size={16} />
                  Đặt lại dữ liệu
                </Button>
              </div>
            </section>
          )}
        </div>

      </div>
      {reset && (
        <Confirm
          title="Đặt lại dữ liệu mẫu?"
          description="Hồ sơ, thực đơn, nhật ký và hội thoại trong không gian dùng thử hiện tại sẽ được đưa về ban đầu. Tải bản sao trước nếu muốn giữ lại."
          onClose={() => setReset(false)}
          onConfirm={async () => {
            update(() => createDemoData(w.profile.name));
            toast("Đã khôi phục dữ liệu mẫu ban đầu.");
          }}
        />
      )}
    </div>
  );
}
