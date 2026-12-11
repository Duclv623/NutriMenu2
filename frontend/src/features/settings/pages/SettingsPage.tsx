import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { API_MODE } from "../../../lib/config";
import { Button, Confirm, PageTitle } from "../../../components/common/ui";
import { useApp } from "../../../store/UserDataProvider";
import { downloadFile, localDate } from "../../../utils";
import { createDemoData } from "../../../data/seed";
import { ChangePasswordForm } from "./ChangePasswordForm";

export function SettingsPage() {
  const { userData: w, update, toast } = useApp();
  const [reset, setReset] = useState(false);
  return (
    <div className="stack-lg">
      <PageTitle title="Cài đặt" />
      <div className="settings-account">
        <div className="stack">
          {API_MODE === "api" && <ChangePasswordForm />}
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
