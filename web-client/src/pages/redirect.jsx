import React, { useEffect, useRef, useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "../i18n";
import "./style/redirect.css";
const API_BASE = "/api/auth";

/* =========================================================
   STATUS
   ========================================================= */

const STATUS = {
  LOADING: "loading",
  SUCCESS: "success",
  ERROR: "error",
  RESET_INPUT: "reset_input",
};

/* =========================================================
   REDIRECT PAGE
   ========================================================= */

export default function RedirectPage() {
  const { tr } = useLanguage();
  const [searchParams] = useSearchParams();

  const navigate = useNavigate();

  /* =========================================================
     QUERY PARAMETERS
     ========================================================= */

  const action = searchParams.get("action");

  const token = searchParams.get("token");

  /* =========================================================
     PAGE STATE
     ========================================================= */

  const [status, setStatus] = useState(STATUS.LOADING);

  const [message, setMessage] = useState({
    vi: "Đang xử lý yêu cầu của bạn...",
    en: "Processing your request...",
  });

  const renderMessage = () =>
    typeof message === "string" ? message : tr(message.vi, message.en);

  /* =========================================================
     PASSWORD RESET STATE
     ========================================================= */

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const verifyStartedRef = useRef(false);

  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const redirectToHome = (delay = 2500) => {
    redirectTimerRef.current = window.setTimeout(() => {
      navigate("/", {
        replace: true,
      });
    }, delay);
  };

  /* =========================================================
     VERIFY EMAIL
     ========================================================= */

  const handleVerifyEmail = async (authToken) => {
    try {
      setStatus(STATUS.LOADING);

      setMessage({ vi: "Đang xác thực email...", en: "Verifying email..." });

      const response = await fetch(`${API_BASE}/verify`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          token: authToken,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
            tr(
              "Token xác thực không hợp lệ hoặc đã hết hạn.",
              "Verification token is invalid or expired.",
            ),
        );
      }

      setStatus(STATUS.SUCCESS);

      setMessage(
        data.message || {
          vi: "Xác thực tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ.",
          en: "Account verified successfully! You can sign in now.",
        },
      );

      redirectToHome(2500);
    } catch (error) {
      console.error("Verify email error:", error);

      setStatus(STATUS.ERROR);

      setMessage(
        error instanceof Error
          ? error.message
          : {
              vi: "Không thể xác thực email. Vui lòng thử lại sau.",
              en: "Unable to verify email. Please try again later.",
            },
      );
    }
  };

  /* =========================================================
     RESET PASSWORD
     ========================================================= */

  const submitNewPassword = async (event) => {
    event.preventDefault();

    if (!token) {
      setStatus(STATUS.ERROR);
      setMessage({
        vi: "Thiếu mã đặt lại mật khẩu.",
        en: "Missing password reset token.",
      });
      return;
    }

    if (newPassword.length < 8) {
      setStatus(STATUS.RESET_INPUT);
      setMessage({
        vi: "Mật khẩu mới phải có ít nhất 8 ký tự.",
        en: "New password must be at least 8 characters.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatus(STATUS.RESET_INPUT);
      setMessage({
        vi: "Mật khẩu xác nhận không khớp.",
        en: "Password confirmation does not match.",
      });
      return;
    }

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setStatus(STATUS.LOADING);
    setMessage({
      vi: "Đang cập nhật mật khẩu...",
      en: "Updating password...",
    });

    try {
      const response = await fetch(`${API_BASE}/update-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          token,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message || tr("Đổi mật khẩu thất bại.", "Failed to reset password."),
        );
      }

      setStatus(STATUS.SUCCESS);

      setMessage(
        data.message || {
          vi: "Đổi mật khẩu thành công! Bạn có thể đăng nhập lại ngay bây giờ.",
          en: "Password changed successfully! You can sign in now.",
        },
      );

      setNewPassword("");
      setConfirmPassword("");

      redirectToHome(2500);
    } catch (error) {
      console.error("Reset password error:", error);

      setStatus(STATUS.RESET_INPUT);

      setMessage(
        error instanceof Error
          ? error.message
          : {
              vi: "Không thể cập nhật mật khẩu.",
              en: "Unable to update password.",
            },
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  /* =========================================================
     HANDLE QUERY ACTION
     ========================================================= */

  useEffect(() => {
    if (!action) {
      setStatus(STATUS.ERROR);
      setMessage({
        vi: "Đường dẫn không hợp lệ hoặc thiếu thông tin xử lý.",
        en: "Invalid link or missing action parameters.",
      });
      return;
    }

    if (action === "verify") {
      if (!token) {
        setStatus(STATUS.ERROR);
        setMessage({
          vi: "Thiếu mã xác thực email hoặc mã đã hết hạn.",
          en: "Missing or expired email verification token.",
        });
        return;
      }

      if (verifyStartedRef.current === token) {
        return;
      }

      verifyStartedRef.current = token;
      void handleVerifyEmail(token);
      return;
    }

    if (action === "reset") {
      if (!token) {
        setStatus(STATUS.ERROR);
        setMessage({
          vi: "Thiếu mã đặt lại mật khẩu hoặc mã đã hết hạn.",
          en: "Missing or expired password reset token.",
        });
        return;
      }

      setStatus(STATUS.RESET_INPUT);
      setMessage({
        vi: "Vui lòng nhập mật khẩu mới cho tài khoản SportHub.",
        en: "Please enter a new password for your SportHub account.",
      });
      return;
    }

    if (action === "google") {
      setStatus(STATUS.ERROR);
      setMessage({
        vi: "Google Login của SportHub được xử lý trực tiếp trong cửa sổ đăng nhập. Vui lòng quay lại trang chủ.",
        en: "SportHub Google Sign-In is handled directly inside the login modal. Please return to the home page.",
      });
      return;
    }

    setStatus(STATUS.ERROR);
    setMessage({
      vi: "Hành động không được hệ thống hỗ trợ.",
      en: "This action is not supported.",
    });
  }, [action, token]);

  const isLoading = status === STATUS.LOADING;
  const isSuccess = status === STATUS.SUCCESS;
  const isError = status === STATUS.ERROR;
  const isResetInput = status === STATUS.RESET_INPUT;

  return (
    <main className="redirect-page">
      <section
        className={`redirect-card ${isSuccess ? "redirect-card-success" : ""} ${
          isError ? "redirect-card-error" : ""
        }`}
        aria-live="polite"
      >
        <div className="redirect-logo">
          <img src="/logo.png" alt="SportHub" />
        </div>

        <h1 className="redirect-title">
          {isSuccess
            ? tr("Hoàn tất!", "All set!")
            : isError
              ? tr("Có vấn đề xảy ra", "Something went wrong")
              : isResetInput
                ? tr("Đặt lại mật khẩu", "Reset password")
                : tr("Đang xử lý", "Processing")}
        </h1>

        <p className="redirect-message">{renderMessage()}</p>

        {isLoading && (
          <div className="redirect-spinner" aria-label={tr("Đang xử lý", "Processing")} />
        )}

        {isResetInput && (
          <form className="redirect-reset-form" onSubmit={submitNewPassword}>
            <div className="redirect-input-group">
              <label htmlFor="new-password">{tr("Mật khẩu mới", "New password")}</label>

              <div className="redirect-password-wrapper">
                <input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder={tr("Nhập mật khẩu mới", "Enter new password")}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={isSubmitting}
                />

                <button
                  type="button"
                  className="redirect-password-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={
                    showPassword
                      ? tr("Ẩn mật khẩu", "Hide password")
                      : tr("Hiện mật khẩu", "Show password")
                  }
                >
                  {showPassword ? tr("Ẩn", "Hide") : tr("Hiện", "Show")}
                </button>
              </div>
            </div>

            <div className="redirect-input-group">
              <label htmlFor="confirm-password">
                {tr("Xác nhận mật khẩu", "Confirm password")}
              </label>

              <div className="redirect-password-wrapper">
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={tr("Nhập lại mật khẩu", "Re-enter password")}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={isSubmitting}
                />

                <button
                  type="button"
                  className="redirect-password-toggle"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-label={
                    showConfirmPassword
                      ? tr("Ẩn mật khẩu", "Hide password")
                      : tr("Hiện mật khẩu", "Show password")
                  }
                >
                  {showConfirmPassword ? tr("Ẩn", "Hide") : tr("Hiện", "Show")}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="redirect-submit-button"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? tr("Đang cập nhật...", "Updating...")
                : tr("Đặt lại mật khẩu", "Reset password")}
            </button>
          </form>
        )}

        {isSuccess && (
          <div className="redirect-status success">
            <span className="redirect-status-icon">✓</span>

            <span>
              {tr(
                "Hệ thống sẽ đưa bạn về trang chủ sau giây lát.",
                "Redirecting you to the home page shortly.",
              )}
            </span>
          </div>
        )}

        {isError && (
          <div className="redirect-actions">
            <Link to="/" className="redirect-home-button">
              {tr("← Về trang chủ", "← Back to home")}
            </Link>
          </div>
        )}

        {isResetInput && (
          <div className="redirect-footer">
            <Link to="/">{tr("← Quay lại trang chủ", "← Back to home")}</Link>
          </div>
        )}
      </section>
    </main>
  );
}
