import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";

const API_BASE = "/api/auth";

export default function RedirectPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const action = searchParams.get("action");
  const token = searchParams.get("token");

  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Đang xử lý yêu cầu của bạn...");
  const [newPassword, setNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!action) {
      setStatus("error");
      setMessage("Đường dẫn không hợp lệ hoặc thiếu thông tin xử lý.");
      return;
    }

    if (action === "verify") {
      if (!token) {
        setStatus("error");
        setMessage("Thiếu mã xác thực email hoặc mã đã hết hạn.");
        return;
      }

      void handleVerifyEmail(token);
      return;
    }

    if (action === "reset") {
      if (!token) {
        setStatus("error");
        setMessage("Thiếu mã đặt lại mật khẩu hoặc mã đã hết hạn.");
        return;
      }

      setStatus("reset_input");
      setMessage("Vui lòng nhập mật khẩu mới cho tài khoản của bạn.");
      return;
    }

    // Google Login không dùng redirect.jsx trong flow mới.
    if (action === "google") {
      setStatus("error");
      setMessage(
        "Google Login của ZoSan hiện được xử lý trực tiếp trong cửa sổ đăng nhập. Vui lòng quay lại trang đăng nhập."
      );
      return;
    }

    setStatus("error");
    setMessage("Hành động không được hệ thống hỗ trợ.");
  }, [action, token]);

  const handleVerifyEmail = async (authToken) => {
    try {
      setStatus("loading");
      setMessage("Đang xác thực email...");

      const response = await fetch(`${API_BASE}/verify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: authToken }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Xác thực thất bại. Token có thể đã hết hạn."
        );
      }

      setStatus("success");
      setMessage(
        data.message ||
          "Xác thực email thành công! Bạn có thể đăng nhập ngay bây giờ."
      );

      setTimeout(() => navigate("/login", { replace: true }), 2500);
    } catch (error) {
      console.error("Verify email error:", error);
      setStatus("error");
      setMessage(
        error.message ||
          "Không thể kết nối đến máy chủ. Vui lòng thử lại sau."
      );
    }
  };

  const submitNewPassword = async (e) => {
    e.preventDefault();

    if (!token) {
      setStatus("error");
      setMessage("Thiếu mã đặt lại mật khẩu.");
      return;
    }

    if (newPassword.length < 8) {
      setStatus("reset_input");
      setMessage("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }

    setIsSubmitting(true);
    setStatus("loading");
    setMessage("Đang cập nhật mật khẩu...");

    try {
      const response = await fetch(`${API_BASE}/update-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          new_password: newPassword,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Đổi mật khẩu thất bại.");
      }

      setStatus("success");
      setMessage(
        data.message ||
          "Đổi mật khẩu thành công! Hệ thống đang chuyển hướng..."
      );
      setNewPassword("");

      setTimeout(() => navigate("/login", { replace: true }), 2500);
    } catch (error) {
      console.error("Update password error:", error);
      setStatus("error");
      setMessage(error.message || "Không thể cập nhật mật khẩu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isError = status === "error";
  const isSuccess = status === "success";

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        padding: "24px",
        backgroundColor: "#f0f2f5",
      }}
    >
      <div
        style={{
          backgroundColor: "#fff",
          padding: "40px",
          borderRadius: "12px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.10)",
          textAlign: "center",
          maxWidth: "440px",
          width: "100%",
        }}
      >
        <h2 style={{ marginBottom: "20px", color: "#111827" }}>
          Xử lý tài khoản ZoSan
        </h2>

        <p
          role="status"
          style={{
            color: isError ? "#dc2626" : isSuccess ? "#16a34a" : "#374151",
            marginBottom: "24px",
            lineHeight: 1.6,
          }}
        >
          {message}
        </p>

        {status === "loading" && (
          <div
            aria-label="Đang xử lý"
            style={{
              width: "28px",
              height: "28px",
              margin: "0 auto 8px",
              border: "3px solid #e5e7eb",
              borderTopColor: "#007bff",
              borderRadius: "50%",
              animation: "zosan-spin 0.8s linear infinite",
            }}
          />
        )}

        {status === "reset_input" && (
          <form
            onSubmit={submitNewPassword}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <input
              type="password"
              placeholder="Nhập mật khẩu mới"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              disabled={isSubmitting}
              style={{
                padding: "12px",
                borderRadius: "6px",
                border: "1px solid #ccc",
                fontSize: "16px",
              }}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                padding: "12px",
                backgroundColor: isSubmitting ? "#93c5fd" : "#007bff",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                fontSize: "16px",
                cursor: isSubmitting ? "not-allowed" : "pointer",
                fontWeight: "bold",
              }}
            >
              {isSubmitting ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
            </button>
          </form>
        )}

        {(isError || isSuccess) && (
          <Link
            to="/"
            style={{
              display: "inline-block",
              marginTop: "16px",
              textDecoration: "none",
              color: "#007bff",
              fontWeight: "500",
            }}
          >
            &larr; Quay lại trang chủ
          </Link>
        )}
      </div>

      <style>{`
        @keyframes zosan-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}