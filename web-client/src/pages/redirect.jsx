import React, { useEffect, useRef, useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";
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

  const [message, setMessage] = useState("Đang xử lý yêu cầu của bạn...");

  /* =========================================================
     PASSWORD RESET STATE
     ========================================================= */

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);

  /* =========================================================
     VERIFY REQUEST GUARD
     
     React StrictMode trong development có thể
     chạy useEffect hai lần.
     
     Ref này đảm bảo /verify chỉ gọi một lần
     trong cùng một lần mount.
     ========================================================= */

  const verifyStartedRef = useRef(false);

  /* =========================================================
     REDIRECT TIMER
     ========================================================= */

  const redirectTimerRef = useRef(null);

  /* =========================================================
     CLEANUP
     ========================================================= */

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  /* =========================================================
     REDIRECT TO HOME
     
     Header của SportHub sử dụng AuthModal,
     nên sau khi xác nhận xong ta về "/".
     ========================================================= */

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

      setMessage("Đang xác thực email...");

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
          data?.message || "Token xác thực không hợp lệ hoặc đã hết hạn.",
        );
      }

      setStatus(STATUS.SUCCESS);

      setMessage(
        data.message ||
          "Xác thực tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ.",
      );

      /*
       * Về homepage.
       *
       * Vì SportHub dùng AuthModal thay vì
       * trang /login riêng.
       */
      redirectToHome(2500);
    } catch (error) {
      console.error("Verify email error:", error);

      setStatus(STATUS.ERROR);

      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể xác thực email. Vui lòng thử lại sau.",
      );
    }
  };

  /* =========================================================
     RESET PASSWORD
     ========================================================= */

  const submitNewPassword = async (event) => {
    event.preventDefault();

    /*
     * Validate token
     */
    if (!token) {
      setStatus(STATUS.ERROR);

      setMessage("Thiếu mã đặt lại mật khẩu.");

      return;
    }

    /*
     * Validate password
     */
    if (newPassword.length < 8) {
      setStatus(STATUS.RESET_INPUT);

      setMessage("Mật khẩu mới phải có ít nhất 8 ký tự.");

      return;
    }

    /*
     * Validate confirmation
     */
    if (newPassword !== confirmPassword) {
      setStatus(STATUS.RESET_INPUT);

      setMessage("Mật khẩu xác nhận không khớp.");

      return;
    }

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);

    setStatus(STATUS.LOADING);

    setMessage("Đang cập nhật mật khẩu...");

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
        throw new Error(data?.message || "Đổi mật khẩu thất bại.");
      }

      setStatus(STATUS.SUCCESS);

      setMessage(
        data.message ||
          "Đổi mật khẩu thành công! Bạn có thể đăng nhập lại ngay bây giờ.",
      );

      setNewPassword("");

      setConfirmPassword("");

      /*
       * Đưa user về homepage.
       */
      redirectToHome(2500);
    } catch (error) {
      console.error("Reset password error:", error);

      setStatus(STATUS.RESET_INPUT);

      setMessage(
        error instanceof Error ? error.message : "Không thể cập nhật mật khẩu.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  /* =========================================================
     HANDLE QUERY ACTION
     ========================================================= */

  useEffect(() => {
    /*
     * Không có action
     */
    if (!action) {
      setStatus(STATUS.ERROR);

      setMessage("Đường dẫn không hợp lệ hoặc thiếu thông tin xử lý.");

      return;
    }

    /* =======================================================
       VERIFY EMAIL
       ======================================================= */

    if (action === "verify") {
      if (!token) {
        setStatus(STATUS.ERROR);

        setMessage("Thiếu mã xác thực email hoặc mã đã hết hạn.");

        return;
      }

      /*
       * QUAN TRỌNG:
       * Chặn double request do React StrictMode.
       */
      if (verifyStartedRef.current === token) {
        return;
      }

      verifyStartedRef.current = token;

      void handleVerifyEmail(token);

      return;
    }

    /* =======================================================
       RESET PASSWORD
       ======================================================= */

    if (action === "reset") {
      if (!token) {
        setStatus(STATUS.ERROR);

        setMessage("Thiếu mã đặt lại mật khẩu hoặc mã đã hết hạn.");

        return;
      }

      setStatus(STATUS.RESET_INPUT);

      setMessage("Vui lòng nhập mật khẩu mới cho tài khoản SportHub.");

      return;
    }

    /* =======================================================
       GOOGLE
       ======================================================= */

    if (action === "google") {
      setStatus(STATUS.ERROR);

      setMessage(
        "Google Login của SportHub được xử lý trực tiếp trong cửa sổ đăng nhập. Vui lòng quay lại trang chủ.",
      );

      return;
    }

    /* =======================================================
       UNKNOWN ACTION
       ======================================================= */

    setStatus(STATUS.ERROR);

    setMessage("Hành động không được hệ thống hỗ trợ.");
  }, [action, token]);

  /* =========================================================
     STATUS FLAGS
     ========================================================= */

  const isLoading = status === STATUS.LOADING;

  const isSuccess = status === STATUS.SUCCESS;

  const isError = status === STATUS.ERROR;

  const isResetInput = status === STATUS.RESET_INPUT;

  /* =========================================================
     RENDER
     ========================================================= */

  return (
    <main className="redirect-page">
      <section
        className={`redirect-card ${isSuccess ? "redirect-card-success" : ""} ${
          isError ? "redirect-card-error" : ""
        }`}
        aria-live="polite"
      >
        {/* =================================================
            LOGO
        ================================================== */}

        <div className="redirect-logo">
          <img src="/logo.png" alt="SportHub" />
        </div>

        {/* =================================================
            TITLE
        ================================================== */}

        <h1 className="redirect-title">
          {isSuccess
            ? "Hoàn tất!"
            : isError
              ? "Có vấn đề xảy ra"
              : isResetInput
                ? "Đặt lại mật khẩu"
                : "Đang xử lý"}
        </h1>

        {/* =================================================
            MESSAGE
        ================================================== */}

        <p className="redirect-message">{message}</p>

        {/* =================================================
            LOADING
        ================================================== */}

        {isLoading && (
          <div className="redirect-spinner" aria-label="Đang xử lý" />
        )}

        {/* =================================================
            RESET PASSWORD FORM
        ================================================== */}

        {isResetInput && (
          <form className="redirect-reset-form" onSubmit={submitNewPassword}>
            {/* New password */}

            <div className="redirect-input-group">
              <label htmlFor="new-password">Mật khẩu mới</label>

              <div className="redirect-password-wrapper">
                <input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={isSubmitting}
                />

                <button
                  type="button"
                  className="redirect-password-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPassword ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </div>

            {/* Confirm password */}

            <div className="redirect-input-group">
              <label htmlFor="confirm-password">Xác nhận mật khẩu</label>

              <div className="redirect-password-wrapper">
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Nhập lại mật khẩu"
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
                    showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                  }
                >
                  {showConfirmPassword ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </div>

            {/* Submit */}

            <button
              type="submit"
              className="redirect-submit-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Đang cập nhật..." : "Đặt lại mật khẩu"}
            </button>
          </form>
        )}

        {/* =================================================
            SUCCESS
        ================================================== */}

        {isSuccess && (
          <div className="redirect-status success">
            <span className="redirect-status-icon">✓</span>

            <span>Hệ thống sẽ đưa bạn về trang chủ sau giây lát.</span>
          </div>
        )}

        {/* =================================================
            ERROR
        ================================================== */}

        {isError && (
          <div className="redirect-actions">
            <Link to="/" className="redirect-home-button">
              ← Về trang chủ
            </Link>
          </div>
        )}

        {/* =================================================
            RESET INPUT FOOTER
        ================================================== */}

        {isResetInput && (
          <div className="redirect-footer">
            <Link to="/">← Quay lại trang chủ</Link>
          </div>
        )}
      </section>
    </main>
  );
}
