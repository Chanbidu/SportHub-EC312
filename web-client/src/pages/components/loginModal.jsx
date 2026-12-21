import React, { useEffect, useRef, useState } from "react";
import "../style/homepage/loginModal.css";
import eyeOpen from "../../assets/eye_open.png";
import eyeClose from "../../assets/eye_close.png";
import bgImage from "../../assets/bg-auth.png";

const API_BASE = "/api/auth";
const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const EMPTY_MESSAGE = {
  type: "",
  text: "",
  actionUrl: "",
  actionLabel: "",
  inboxUrl: "",
  resendEmail: "",
};
// Google Identity Services -> ID token -> POST /api/auth/google -> PHP session.

function loadGoogleIdentityScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }

    const existingScript = document.querySelector(
      `script[src="${GOOGLE_SCRIPT_SRC}"]`,
    );

    if (existingScript) {
      existingScript.addEventListener("load", resolve, { once: true });
      existingScript.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = GOOGLE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = () =>
      reject(new Error("Không thể tải Google Identity Services."));
    document.head.appendChild(script);
  });
}

export default function AuthModal({ isOpen, onClose }) {
  const [activeForm, setActiveForm] = useState("login");
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [showSignupPwd, setShowSignupPwd] = useState(false);
  const [showSignupRePwd, setShowSignupRePwd] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPwdInput, setLoginPwdInput] = useState("");

  const [regFirstName, setRegFirstName] = useState("");
  const [regLastName, setRegLastName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPwd, setRegPwd] = useState("");
  const [regRePwd, setRegRePwd] = useState("");

  const [resetEmailInput, setResetEmailInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const [message, setMessage] = useState(EMPTY_MESSAGE);

  const googleButtonRef = useRef(null);
  const googleInitializedRef = useRef(false);
  const googleClientIdRef = useRef("");

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

  useEffect(() => {
    if (!isOpen) {
      document.body.style.overflow = "unset";
      return undefined;
    }

    document.body.style.overflow = "hidden";
    setMessage(EMPTY_MESSAGE);
    setActiveForm("login");

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = "unset";
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || activeForm !== "login") {
      setGoogleButtonReady(false);
      return undefined;
    }

    let cancelled = false;

    const initializeGoogle = async () => {
      if (!googleClientId) {
        setGoogleButtonReady(false);
        return;
      }

      try {
        await loadGoogleIdentityScript();

        if (cancelled || !window.google?.accounts?.id) {
          return;
        }

        if (
          !googleInitializedRef.current ||
          googleClientIdRef.current !== googleClientId
        ) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredential,
            auto_select: false,
            cancel_on_tap_outside: true,
            context: "signin",
            ux_mode: "popup",
          });

          googleInitializedRef.current = true;
          googleClientIdRef.current = googleClientId;
        }

        if (cancelled || !googleButtonRef.current) {
          return;
        }

        googleButtonRef.current.innerHTML = "";

        const renderedWidth = String(
          Math.min(
            380,
            Math.max(220, Math.floor(googleButtonRef.current.clientWidth || 320)),
          ),
        );

        window.google.accounts.id.renderButton(googleButtonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width: renderedWidth,
          locale: "vi",
        });

        setGoogleButtonReady(true);
      } catch (error) {
        console.error("Google Identity Services error:", error);

        if (!cancelled) {
          setGoogleButtonReady(false);
          setMessage({
            type: "error",
            text: "Không thể tải đăng nhập Google. Vui lòng tải lại trang.",
          });
        }
      }
    };

    initializeGoogle();

    return () => {
      cancelled = true;

      if (googleButtonRef.current) {
        googleButtonRef.current.innerHTML = "";
      }

      setGoogleButtonReady(false);
    };
  }, [isOpen, activeForm, googleClientId]);

  if (!isOpen) return null;

  const switchForm = (formName) => {
    setActiveForm(formName);
    setMessage(EMPTY_MESSAGE);
  };

  const handleGoogleCredential = async (response) => {
    if (!response?.credential) {
      setMessage({
        type: "error",
        text: "Google không trả về thông tin xác thực. Vui lòng thử lại.",
      });
      return;
    }

    setIsLoading(true);
    setMessage({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/google`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ credential: response.credential }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(
          data.message || "Đăng nhập bằng Google thất bại. Vui lòng thử lại.",
        );
      }

      setMessage({
        type: "success",
        text: data.message || "Đăng nhập Google thành công!",
      });

      setTimeout(() => {
        onClose?.();
        window.location.reload();
      }, 700);
    } catch (error) {
      console.error("Google login error:", error);
      setMessage({
        type: "error",
        text: error.message || "Không thể kết nối đến máy chủ.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage({ type: "", text: "" });

    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPwdInput,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        if (data?.data?.requires_verification) {
          setMessage({
            type: "error",
            text: data.message || "Tài khoản chưa được xác thực email.",
            actionUrl: "",
            actionLabel: "",
            inboxUrl: "",
            resendEmail: data.data.email || loginEmail.trim(),
          });
          return;
        }
        throw new Error(data.message || "Đăng nhập thất bại.");
      }

      setMessage({
        type: "success",
        text: data.message || "Đăng nhập thành công!",
      });

      setTimeout(() => {
        onClose?.();
        window.location.reload();
      }, 700);
    } catch (error) {
      console.error("Login error:", error);
      setMessage({
        type: "error",
        text: error.message || "Lỗi kết nối tới máy chủ.",
      });
    } finally {
      setIsLoading(false);
    }
  };
  const handleResendVerification = async (targetEmail) => {
    if (!targetEmail || isResending) return;
    setIsResending(true);

    try {
      const response = await fetch(`${API_BASE}/resend-verification`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Không thể gửi lại email xác thực.");
      }

      const verificationUrl = data?.data?.verification_url || "";
      const inboxUrl = data?.data?.mail_inbox_url || "";

      setMessage({
        type: "success",
        text: data.message || "Đã gửi lại email xác thực.",
        actionUrl: verificationUrl,
        actionLabel: verificationUrl ? "Xác thực tài khoản ngay" : "",
        inboxUrl,
        resendEmail: "",
      });
    } catch (error) {
      console.error("Resend verification error:", error);
      setMessage({
        type: "error",
        text: error.message || "Lỗi kết nối tới máy chủ.",
        actionUrl: "",
        actionLabel: "",
        inboxUrl: "",
        resendEmail: targetEmail,
      });
    } finally {
      setIsResending(false);
    }
  };

  const handleGoogleButtonClick = () => {
    if (isLoading) return;

    if (!googleClientId) {
      setMessage({
        type: "error",
        text: "Chưa cấu hình Google Client ID.",
      });
      return;
    }

    if (!window.google?.accounts?.id || !googleButtonReady) {
      setMessage({
        type: "error",
        text: "Google Login chưa sẵn sàng. Vui lòng chờ một chút rồi thử lại.",
      });
      return;
    }

    setMessage({ type: "", text: "" });
  };
  const handleRegister = async (e) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });

    if (regPwd !== regRePwd) {
      setMessage({ type: "error", text: "Mật khẩu xác nhận không khớp!" });
      return;
    }

    if (regPwd.length < 8) {
      setMessage({
        type: "error",
        text: "Mật khẩu phải có ít nhất 8 ký tự.",
      });
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE}/register`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: regFirstName.trim(),
          last_name: regLastName.trim(),
          email: regEmail.trim(),
          password: regPwd,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Đăng ký thất bại.");
      }

      const verificationUrl = data?.data?.verification_url || "";
      const inboxUrl = data?.data?.mail_inbox_url || "";

      setMessage({
        type: "success",
        text: data.message || "Đăng ký thành công!",
        actionUrl: verificationUrl,
        actionLabel: verificationUrl ? "Xác thực tài khoản ngay" : "",
        inboxUrl,
      });

      setRegEmail("");
      setRegPwd("");
      setRegRePwd("");
      setRegFirstName("");
      setRegLastName("");
    } catch (error) {
      console.error("Register error:", error);
      setMessage({
        type: "error",
        text: error.message || "Lỗi kết nối tới máy chủ.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage({ type: "", text: "" });

    try {
      const response = await fetch(`${API_BASE}/reset`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmailInput.trim() }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Không thể gửi yêu cầu khôi phục.");
      }

      const resetUrl = data?.data?.reset_url || "";
      const inboxUrl = data?.data?.mail_inbox_url || "";

      setMessage({
        type: "success",
        text:
          data.message || "Đã gửi email khôi phục! Kiểm tra hộp thư của bạn.",
        actionUrl: resetUrl,
        actionLabel: resetUrl ? "Đặt lại mật khẩu ngay" : "",
        inboxUrl,
      });
      setResetEmailInput("");
    } catch (error) {
      console.error("Reset password error:", error);
      setMessage({
        type: "error",
        text: error.message || "Lỗi kết nối tới máy chủ.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  let wrapperClass = "auth-wrapper";
  if (activeForm === "signup") wrapperClass += " signup-active";
  if (activeForm === "forgot") wrapperClass += " forgot-active";
  if (activeForm === "reset") wrapperClass += " reset-active";

  const AlertMessage = () => {
    if (!message.text) return null;

    return (
      <div
        role="alert"
        style={{
          padding: "10px 12px",
          marginBottom: "15px",
          borderRadius: "8px",
          fontSize: "14px",
          backgroundColor: message.type === "error" ? "#fee2e2" : "#dcfce3",
          color: message.type === "error" ? "#b91c1c" : "#166534",
        }}
      >
        <div>{message.text}</div>
        {(message.actionUrl || message.inboxUrl || message.resendEmail) && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              marginTop: "10px",
            }}
          >
            {message.resendEmail && (
              <button
                type="button"
                disabled={isResending}
                onClick={() => handleResendVerification(message.resendEmail)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "6px 12px",
                  borderRadius: "999px",
                  border: "none",
                  backgroundColor: "#05102b",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: isResending ? "wait" : "pointer",
                  opacity: isResending ? 0.7 : 1,
                }}
              >
                {isResending ? "Đang gửi lại..." : "Gửi lại email xác thực"}
              </button>
            )}
            {message.actionUrl && (
              <a
                href={message.actionUrl}
                onClick={() => onClose?.()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "6px 12px",
                  borderRadius: "999px",
                  backgroundColor: "#05102b",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {message.actionLabel}
              </a>
            )}
            {message.inboxUrl && (
              <a
                href={message.inboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "6px 12px",
                  borderRadius: "999px",
                  border: "1px solid #166534",
                  backgroundColor: "rgba(255,255,255,0.7)",
                  color: "#166534",
                  fontSize: "12px",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Mở hộp thư local (Mailpit)
              </a>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className="modal-backdrop fade show"
        onClick={onClose}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          backgroundColor: "rgba(0,0,0,0.6)",
          zIndex: 99998,
        }}
      />

      <div
        className="modal fade show"
        id="loginModal"
        tabIndex="-1"
        aria-hidden="false"
        role="dialog"
        aria-modal="true"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 99999,
          padding: "20px",
        }}
      >
        <div
          className="modal-dialog modal-dialog-centered"
          style={{ width: "100%", maxWidth: "1000px", margin: 0 }}
        >
          <div
            className="modal-content auth-modal-content"
            style={{
              position: "relative",
              borderRadius: "24px",
              border: "none",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.4)",
              background: "transparent",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ đăng nhập"
              style={{
                position: "absolute",
                top: "16px",
                right: "20px",
                zIndex: 9999,
                background: "transparent",
                border: "none",
                fontSize: "24px",
                cursor: "pointer",
                color: "#64748b",
                transition: "color 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "#0f172a")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "#64748b")}
            >
              ✖
            </button>

            <div className="modal-body p-0">
              <div
                className={wrapperClass}
                id="authWrapper"
                style={{
                  minHeight: "550px",
                  borderRadius: "24px",
                  overflow: "hidden",
                }}
              >
                <div className="auth-side auth-form-side sign-in-side">
                  <div className="auth-container">
                    <div className="auth-header">
                      <h1>Chào mừng</h1>
                      <p>Đăng nhập để tiếp tục trải nghiệm hệ thống</p>
                    </div>

                    <AlertMessage />

                    <form className="auth-form" onSubmit={handleLogin}>
                      <div className="input-group-glass">
                        <label htmlFor="login-email">Email</label>
                        <div className="input-wrapper">
                          <input
                            id="login-email"
                            type="email"
                            placeholder="name@example.com"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            autoComplete="email"
                            required
                          />
                        </div>
                      </div>

                      <div className="input-group-glass">
                        <label htmlFor="login-password">Mật khẩu</label>
                        <div className="input-wrapper relative">
                          <input
                            id="login-password"
                            type={showLoginPwd ? "text" : "password"}
                            placeholder="••••••••"
                            value={loginPwdInput}
                            onChange={(e) => setLoginPwdInput(e.target.value)}
                            autoComplete="current-password"
                            required
                          />
                          <button
                            type="button"
                            className="eye-toggle"
                            onClick={() => setShowLoginPwd((value) => !value)}
                            aria-label={
                              showLoginPwd ? "Ẩn mật khẩu" : "Hiển thị mật khẩu"
                            }
                          >
                            <img
                              src={showLoginPwd ? eyeOpen : eyeClose}
                              alt=""
                              className="eye-icon"
                            />
                          </button>
                        </div>
                      </div>

                      <div className="auth-options justify-content-end">
                        <a
                          href="#forgot-password"
                          className="forgot-link"
                          onClick={(e) => {
                            e.preventDefault();
                            switchForm("forgot");
                          }}
                        >
                          Quên mật khẩu?
                        </a>
                      </div>

                      <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                      >
                        {isLoading ? "Đang xử lý..." : "Đăng nhập"}
                      </button>
                    </form>

                    <div className="auth-divider">
                      <span>Hoặc tiếp tục với</span>
                    </div>
                    <div
                      className="zosan-google-button-wrapper"
                      style={{
                        position: "relative",
                        width: "100%",
                        minHeight: "48px",
                      }}
                    >
                      <button
                        type="button"
                        className="zosan-google-button"
                        onClick={handleGoogleButtonClick}
                        disabled={isLoading}
                        aria-label="Đăng nhập với Google"
                        style={{
                          width: "100%",
                          minHeight: "48px",
                          position: "relative",
                          zIndex: 1,
                        }}
                      >
                        <svg
                          className="google-logo"
                          viewBox="0 0 48 48"
                          aria-hidden="true"
                        >
                          <path
                            fill="#FFC107"
                            d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-2.641-.21-5.236-.611-7.743z"
                          />
                          <path
                            fill="#FF3D00"
                            d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4c-7.682 0-14.344 4.337-17.694 10.691z"
                          />
                          <path
                            fill="#4CAF50"
                            d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
                          />
                          <path
                            fill="#1976D2"
                            d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C42.022 35.026 44 30.038 44 24c0-2.641-.21-5.236-.611-7.743z"
                          />
                        </svg>

                        <span>Tiếp tục với Google</span>
                      </button>

                      {googleClientId && (
                        <div
                          ref={googleButtonRef}
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            inset: 0,
                            zIndex: 2,
                            opacity: googleButtonReady ? 0.01 : 0,
                            overflow: "hidden",
                            borderRadius: "inherit",
                            pointerEvents: googleButtonReady ? "auto" : "none",
                          }}
                        />
                      )}
                    </div>
                    {!googleClientId && (
                      <p
                        style={{
                          marginTop: "8px",
                          marginBottom: 0,
                          fontSize: "12px",
                          color: "#b91c1c",
                          textAlign: "center",
                        }}
                      >
                        Chưa cấu hình VITE_GOOGLE_CLIENT_ID.
                      </p>
                    )}

                    <p className="auth-switch-text">
                      Chưa có tài khoản?{" "}
                      <a
                        href="#signup"
                        onClick={(e) => {
                          e.preventDefault();
                          switchForm("signup");
                        }}
                      >
                        Đăng ký ngay
                      </a>
                    </p>
                  </div>
                </div>

                <div className="auth-side auth-form-side sign-up-side">
                  <div className="auth-container">
                    <div className="auth-header">
                      <h1>Tạo tài khoản mới</h1>
                      <p>Bắt đầu hành trình cùng hệ sinh thái SportHub</p>
                    </div>

                    <AlertMessage />

                    <form className="auth-form" onSubmit={handleRegister}>
                      <div className="row g-3">
                        <div className="col-6">
                          <div className="input-group-glass">
                            <label htmlFor="register-first-name">Tên</label>
                            <div className="input-wrapper">
                              <input
                                id="register-first-name"
                                type="text"
                                placeholder="Tên"
                                value={regFirstName}
                                onChange={(e) =>
                                  setRegFirstName(e.target.value)
                                }
                                autoComplete="given-name"
                                required
                              />
                            </div>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className="input-group-glass">
                            <label htmlFor="register-last-name">Họ</label>
                            <div className="input-wrapper">
                              <input
                                id="register-last-name"
                                type="text"
                                placeholder="Họ"
                                value={regLastName}
                                onChange={(e) => setRegLastName(e.target.value)}
                                autoComplete="family-name"
                                required
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="input-group-glass">
                        <label htmlFor="register-email">Email</label>
                        <div className="input-wrapper">
                          <input
                            id="register-email"
                            type="email"
                            placeholder="name@example.com"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            autoComplete="email"
                            required
                          />
                        </div>
                      </div>

                      <div className="input-group-glass">
                        <label htmlFor="register-password">Mật khẩu</label>
                        <div className="input-wrapper relative">
                          <input
                            id="register-password"
                            type={showSignupPwd ? "text" : "password"}
                            placeholder="••••••••"
                            value={regPwd}
                            onChange={(e) => setRegPwd(e.target.value)}
                            autoComplete="new-password"
                            minLength={8}
                            required
                          />
                          <button
                            type="button"
                            className="eye-toggle"
                            onClick={() => setShowSignupPwd((value) => !value)}
                            aria-label={
                              showSignupPwd
                                ? "Ẩn mật khẩu"
                                : "Hiển thị mật khẩu"
                            }
                          >
                            <img
                              src={showSignupPwd ? eyeOpen : eyeClose}
                              alt=""
                              className="eye-icon"
                            />
                          </button>
                        </div>
                      </div>

                      <div className="input-group-glass">
                        <label htmlFor="register-confirm-password">
                          Nhập lại mật khẩu
                        </label>
                        <div className="input-wrapper relative">
                          <input
                            id="register-confirm-password"
                            type={showSignupRePwd ? "text" : "password"}
                            placeholder="••••••••"
                            value={regRePwd}
                            onChange={(e) => setRegRePwd(e.target.value)}
                            autoComplete="new-password"
                            minLength={8}
                            required
                          />
                          <button
                            type="button"
                            className="eye-toggle"
                            onClick={() =>
                              setShowSignupRePwd((value) => !value)
                            }
                            aria-label={
                              showSignupRePwd
                                ? "Ẩn mật khẩu"
                                : "Hiển thị mật khẩu"
                            }
                          >
                            <img
                              src={showSignupRePwd ? eyeOpen : eyeClose}
                              alt=""
                              className="eye-icon"
                            />
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                      >
                        {isLoading ? "Đang đăng ký..." : "Đăng ký tài khoản"}
                      </button>
                    </form>

                    <p className="auth-switch-text">
                      Đã có tài khoản?{" "}
                      <a
                        href="#login"
                        onClick={(e) => {
                          e.preventDefault();
                          switchForm("login");
                        }}
                      >
                        Đăng nhập
                      </a>
                    </p>
                  </div>
                </div>

                <div className="auth-side auth-form-side forgot-side">
                  <div className="auth-container">
                    <div className="auth-header">
                      <h1>Quên mật khẩu</h1>
                      <p>
                        Nhập email đăng ký để nhận hướng dẫn đặt lại mật khẩu
                      </p>
                    </div>

                    <AlertMessage />

                    <form className="auth-form" onSubmit={handleResetPassword}>
                      <div className="input-group-glass">
                        <label htmlFor="reset-email">Email</label>
                        <div className="input-wrapper">
                          <input
                            id="reset-email"
                            type="email"
                            placeholder="name@example.com"
                            value={resetEmailInput}
                            onChange={(e) => setResetEmailInput(e.target.value)}
                            autoComplete="email"
                            required
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="btn-auth-submit"
                        disabled={isLoading}
                      >
                        {isLoading ? "Đang gửi..." : "Gửi liên kết"}
                      </button>
                    </form>

                    <p className="auth-switch-text">
                      Nhớ mật khẩu?{" "}
                      <a
                        href="#login"
                        onClick={(e) => {
                          e.preventDefault();
                          switchForm("login");
                        }}
                      >
                        Đăng nhập
                      </a>
                    </p>
                  </div>
                </div>

                <div
                  className="auth-side auth-visual-side"
                  style={{ backgroundImage: `url(${bgImage})` }}
                >
                  <div className="visual-overlay" />
                  <div className="visual-content">
                    <div className="testimonial-stack">
                      <div className="testimonial-card animate-1">
                        <img
                          src="https://api.dicebear.com/7.x/avataaars/svg?seed=Tran+Hai+Yen"
                          alt="Ảnh đại diện Trần Hải Yến"
                        />
                        <div className="testi-info">
                          <p className="testi-name">Trần Hải Yến</p>
                          <p className="testi-text">
                            Nền tảng tuyệt vời! Trải nghiệm người dùng mượt mà
                            và các tính năng rất hữu ích.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
