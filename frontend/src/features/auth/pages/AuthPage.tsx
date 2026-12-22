import { API_MODE } from "../../../lib/config";
import { ApiError } from "../../../lib/api";
import { useSceneTransition } from "../../../lib/useSceneTransition";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { usePageQuery } from "../../../lib/usePageQuery";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CircleCheck,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";

import {
  authenticate,
  demoUser,
  registerAccount,
} from "../services/authService";
import { VerifyEmailForm } from "./VerifyEmailForm";
import { PasswordRecoveryForm } from "./PasswordRecoveryForm";
import { Alert, Button, IconButton } from "../../../components/common/ui";
export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, login } = useApp();
  const navigate = useNavigate();
  const { params, change } = usePageQuery();
  const [pendingEmail, setPendingEmail] = useState(() =>
    sessionStorage.getItem("nutriguide.pendingEmail") || "",
  );
  const verificationEmail = API_MODE === "api" && params.get("view") === "verify" && pendingEmail ? pendingEmail : null;
  const [notice, setNotice] = useState("");
  const [passwordReset, setPasswordReset] = useState(false);
  useEffect(() => {
    if (!passwordReset) return;
    const timer = window.setTimeout(() => setPasswordReset(false), 3000);
    return () => window.clearTimeout(timer);
  }, [passwordReset]);
  const recovering = !register && API_MODE === "api" && params.get("view") === "recover";
  function setRecovering(open: boolean) {
    change({ view: open ? "recover" : null }, open ? "push" : "close");
  }
  function setVerificationEmail(email: string) {
    sessionStorage.setItem("nutriguide.pendingEmail", email);
    setPendingEmail(email);
    change({ view: "verify" });
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const {
    ref: sceneRef,
    transition,
    moving,
  } = useSceneTransition<HTMLElement>(
    `${register}:${verificationEmail !== null}:${recovering}`,
    true,
    "y",
  );
  if (user) return <Navigate to="/" replace />;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || moving) return;
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    setNotice("");
    try {
      const name = String(form.get("name") || "").trim(),
        password = String(form.get("password") || "");
      if (register && (!name || !accepted))
        throw new Error("Vui lòng nhập họ tên và xác nhận thông tin đăng ký.");
      if (password.length < 8) throw new Error("Mật khẩu cần ít nhất 8 ký tự.");
      if (register && API_MODE === "api") {
        await registerAccount(name, email, password);
        await transition(() => setVerificationEmail(email));
      } else {
        const account = await authenticate(name, email, password, register);
        await transition(() => login(account));
      }
    } catch (e) {
      if (
        !register &&
        e instanceof ApiError &&
        e.status === 403 &&
        e.message.includes("xác thực email")
      ) {
        await transition(() => setVerificationEmail(email));
      } else {
        setError((e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      ref={sceneRef}
      inert={moving}
      aria-busy={busy || moving}
      className="auth-page"
      id="main-content"
    >
      {passwordReset && createPortal(
        <div className="toast password-reset-toast" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          Đặt lại mật khẩu thành công!
        </div>,
        document.body,
      )}
      <div className="auth-form-side">
        <Link to="/" className="brand">
          <span className="brand-icon">
            <Leaf size={24} />
          </span>
          <span>NutriGuide</span>
        </Link>
        <div className="auth-form">
          <h1>
            {recovering
              ? "Đặt lại mật khẩu"
              : verificationEmail !== null
                ? "Xác thực email"
                : register
                  ? "Tạo tài khoản"
                  : "Đăng nhập"}
          </h1>
          {!recovering && verificationEmail === null && (
            <p>
              {register
                ? "Tạo tài khoản để lưu hồ sơ và khám phá thực đơn mỗi ngày."
                : "Truy cập hồ sơ và thực đơn cá nhân của bạn."}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {recovering ? (
            <PasswordRecoveryForm
              onBack={() => void transition(() => setRecovering(false))}
              onComplete={() => {
                void transition(() => {
                  setRecovering(false);
                  setPasswordReset(true);
                });
              }}
            />
          ) : verificationEmail !== null ? (
            <VerifyEmailForm
              initialEmail={verificationEmail}
              onBack={() => {
                void transition(() => {
                  sessionStorage.removeItem("nutriguide.pendingEmail");
                  setPendingEmail("");
                  navigate("/dang-nhap", { replace: true });
                });
              }}
              onComplete={() => {
                void transition(() => {
                  sessionStorage.removeItem("nutriguide.pendingEmail");
                  setPendingEmail("");
                  setError("");
                  setNotice("Xác thực email thành công. Bạn có thể đăng nhập.");
                  navigate("/dang-nhap", { replace: true });
                });
              }}
            />
          ) : (
            <>
              {error && <Alert error>{error}</Alert>}
              <form onSubmit={submit} className="stack">
                {register && (
                  <label>
                    Họ và tên
                    <input
                      name="name"
                      autoComplete="name"
                      required
                      maxLength={80}
                      placeholder="Nhập họ và tên"
                    />
                  </label>
                )}
                <label>
                  Email
                  <div className="input-icon">
                    <Mail size={17} />
                    <input
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="ban@example.com"
                    />
                  </div>
                </label>
                <div className="auth-password-field">
                  <div className="auth-password-heading">
                    <label htmlFor="account-password">Mật khẩu</label>
                    {!register && API_MODE === "api" && (
                      <button
                        type="button"
                        className="password-recovery-link"
                        disabled={busy}
                        onClick={() =>
                          void transition(() => {
                            setError("");
                            setNotice("");
                            setRecovering(true);
                          })
                        }
                      >
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="input-icon">
                    <LockKeyhole size={17} />
                    <input
                      id="account-password"
                      name="password"
                      type={visible ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={64}
                      autoComplete={
                        register ? "new-password" : "current-password"
                      }
                      placeholder={
                        register ? "Ít nhất 8 ký tự" : "Nhập mật khẩu"
                      }
                    />
                    <IconButton
                      label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      type="button"
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </IconButton>
                  </div>
                </div>
                {register && (
                  <label className="native-checkbox">
                    <input
                      type="checkbox"
                      checked={accepted}
                      required
                      onChange={(e) => setAccepted(e.target.checked)}
                    />
                    {API_MODE === "demo"
                      ? "Tôi hiểu đây là bản thử nghiệm và sẽ sử dụng thông tin giả lập."
                      : "Tôi đồng ý lưu tài khoản và thông tin đã cung cấp để sử dụng dịch vụ."}
                  </label>
                )}
                <Button busy={busy} type="submit">
                  {register ? "Tạo tài khoản" : "Đăng nhập"}
                  <ArrowRight size={17} />
                </Button>
              </form>
              <p className="auth-switch">
                {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
                <Link
                  to={register ? "/dang-nhap" : "/dang-ky"}
                  onClick={() => setError("")}
                >
                  {register ? "Đăng nhập" : "Đăng ký ngay"}
                </Link>
              </p>
            </>
          )}
          {API_MODE === "demo" && (
            <>
              <div className="divider">
                <span>hoặc khám phá trước</span>
              </div>
              <Button
                variant="secondary"
                className="full"
                onClick={() => void transition(() => login(demoUser))}
              >
                Dùng thử với dữ liệu mẫu <ArrowRight size={16} />
              </Button>
              <p className="fineprint">
                Tài khoản dùng thử chỉ lưu trên trình duyệt này. Không dùng mật
                khẩu hoặc hồ sơ sức khỏe thật.
              </p>
            </>
          )}
        </div>
        <small className="auth-copyright">
          © {new Date().getFullYear()} NutriGuide
        </small>
      </div>
      <div className="auth-story">
        <div className="story-inner">
          <h2>Trọn vị Việt,<br /><em>vừa vặn với bạn.</em></h2>
          <p>Gợi ý thực đơn từ những món quen, phù hợp với sở thích và mục tiêu của bạn.</p>
          <img className="story-meal" src="/nutriguide-meal.png" alt="Cơm gạo lứt, thịt gà, rau xanh và nước chấm" />
          <div className="story-summary">
            <span className="story-tag"><Leaf size={14} /> Bữa trưa mẫu</span>
            <h3>Cơm gạo lứt và gà áp chảo</h3>
            <dl className="story-macros">
              <div><dt>Năng lượng</dt><dd>565 <small>kcal</small></dd></div>
              <div><dt>Chất đạm</dt><dd>39 <small>g</small></dd></div>
              <div><dt>Chất xơ</dt><dd>8 <small>g</small></dd></div>
            </dl>
          </div>
        </div>
      </div>
    </main>
  );
}
