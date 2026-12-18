import { useState } from "react";
import { usePageQuery, queryChoice } from "../../../lib/usePageQuery";
import {
  Download,
  HeartPulse,
  LockKeyhole,
  Pencil,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { API_MODE } from "../../../lib/config";
import { Button, Confirm, PageTitle } from "../../../components/common/ui";
import { useApp } from "../../../store/UserDataProvider";
import { downloadFile, localDate, number } from "../../../utils";
import { createDemoData } from "../../../data/seed";
import { ChangePasswordForm } from "./ChangePasswordForm";

export function SettingsPage() {
  const { user, userData: w, update, toast } = useApp();
  const [reset, setReset] = useState(false);
  const { params, change } = usePageQuery();
  const tab = queryChoice(params.get("tab"), ["health", "account", "privacy"], "health");
  const setTab = (id: string) => change({ tab: id === "health" ? null : id });
  const tabs = [
    ["health", "Hồ sơ sức khỏe"],
    ["account", "Tài khoản & bảo mật"],
    ["privacy", "Dữ liệu & quyền riêng tư"],
  ];
  const profile = w.profile;
  const bmi =
    profile.height > 0 && profile.weight > 0
      ? profile.weight / (profile.height / 100) ** 2
      : null;
  const goals: Record<string, string> = {
    maintain: "Duy trì cân nặng",
    lose: "Giảm cân",
    gain: "Tăng cân",
  };
  const activities: Record<string, string> = {
    sedentary: "Ít vận động",
    light: "Nhẹ · 1–3 ngày/tuần",
    moderate: "Vừa · 3–5 ngày/tuần",
    active: "Nhiều",
    very_active: "Rất nhiều",
  };
  const fields = [
    [
      "Giới tính · Ngày sinh",
      `${profile.gender === "male" ? "Nam" : profile.gender === "female" ? "Nữ" : "Khác / Không cung cấp"} · ${profile.dateOfBirth ? profile.dateOfBirth.split("-").reverse().join("/") : profile.age + " tuổi"}`,
    ],
    [
      "Chiều cao · Cân nặng",
      `${number(profile.height)} cm · ${number(profile.weight, 1)} kg${bmi ? ` (BMI ${number(bmi, 1)})` : ""}`,
    ],
    ["Mục tiêu", goals[profile.goal] || "Chưa chọn"],
    ["Mức độ vận động", activities[profile.activityLevel] || "Chưa chọn"],
    [
      "Dị ứng đã khai báo",
      profile.allergies.join(", ") || "Không khai báo dị ứng",
    ],
    [
      "Thực phẩm không ăn",
      profile.excludedFoods.join(", ") || "Không khai báo",
    ],
  ];
  return (
    <div className="stack-lg settings-page">
      <PageTitle title="Cài đặt" />
      <div className="settings-tabs" role="tablist" aria-label="Nhóm cài đặt">
        {tabs.map(([id, label], index) => (
          <button
            type="button"
            role="tab"
            key={id}
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`settings-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % tabs.length
                  : event.key === "ArrowLeft"
                    ? (index + tabs.length - 1) % tabs.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? tabs.length - 1
                        : -1;
              if (next >= 0) {
                event.preventDefault();
                setTab(tabs[next][0]);
                document
                  .getElementById(`settings-tab-${tabs[next][0]}`)
                  ?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="settings-account"
        role="tabpanel"
        id={`settings-panel-${tab}`}
        aria-labelledby={`settings-tab-${tab}`}
        tabIndex={0}
      >
        <div className="stack">
          {tab === "health" && (
            <>
              <section className="panel settings-profile-card">
                <div className="settings-card-heading">
                  <div>
                    <h2>
                      <HeartPulse size={19} /> Hồ sơ sức khỏe
                    </h2>
                    <p>Thông tin được dùng để cá nhân hóa các thực đơn sau.</p>
                  </div>
                  <Link className="button secondary" to="/ho-so">
                    <Pencil size={16} />
                    Chỉnh sửa
                  </Link>
                </div>
                <dl className="settings-profile-fields">
                  {fields.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <div className="settings-note">
                <ShieldCheck size={18} />
                <p>
                  Khi cập nhật hồ sơ, hãy tạo thực đơn mới để áp dụng thay đổi.
                  Bạn vẫn có thể xem lại các thực đơn trước đó.
                </p>
              </div>
            </>
          )}
          {tab === "account" && (
            <>
              <section className="panel form-panel">
                <h2>
                  <LockKeyhole size={19} /> Thông tin tài khoản
                </h2>
                <dl className="settings-profile-fields">
                  <div>
                    <dt>Họ và tên</dt>
                    <dd>{user?.name || profile.name}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{user?.email || "Tài khoản dùng thử"}</dd>
                  </div>
                </dl>
              </section>
              {API_MODE === "api" ? (
                <ChangePasswordForm />
              ) : (
                <div className="panel form-panel">
                  <h2>Tài khoản dùng thử</h2>
                  <p>
                    Đăng nhập bằng tài khoản đã đăng ký để sử dụng chức năng đổi
                    mật khẩu.
                  </p>
                </div>
              )}
            </>
          )}
          {tab === "privacy" && (
            <section className="panel form-panel">
              <h2>
                <ShieldCheck size={19} /> Dữ liệu của bạn
              </h2>
              <p>
                Hồ sơ sức khỏe, dị ứng và thực phẩm không ăn được dùng để lọc
                món khi tạo thực đơn. Nhật ký lưu các món đã ăn và số đo bạn ghi
                nhận.
              </p>
              <p>
                {API_MODE === "demo"
                  ? "Không gian dùng thử lưu dữ liệu trên trình duyệt này. Bạn có thể tải bản sao hoặc đặt lại bên dưới."
                  : "Bạn có thể chỉnh sửa hồ sơ trong mục Hồ sơ sức khỏe và xem, xóa từng ghi nhận tại trang Theo dõi sức khỏe."}
              </p>
              <Link className="text-link" to="/theo-doi">
                Mở nhật ký sức khỏe →
              </Link>
            </section>
          )}
          {tab === "privacy" && API_MODE === "demo" && (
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
