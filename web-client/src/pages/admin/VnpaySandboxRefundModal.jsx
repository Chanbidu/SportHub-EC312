import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, LoaderCircle, Lock, ShieldCheck, X } from "lucide-react";
import { useAdminLocale } from "../../layout/admin-locale.js";
import "./vnpay-sandbox-refund.css";

function formatClock(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function VnpaySandboxRefundModal({ session, submitting = false, error = "", onConfirm, onCancel }) {
  const { t, locale } = useAdminLocale();
  const [otp, setOtp] = useState("");
  const [remaining, setRemaining] = useState(Number(session?.ttl_seconds) || 300);
  const inputRef = useRef(null);

  useEffect(() => {
    setOtp("");
    setRemaining(Number(session?.ttl_seconds) || 300);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const interval = window.setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => {
      window.clearTimeout(focusTimer);
      window.clearInterval(interval);
    };
  }, [session?.challenge_id, session?.ttl_seconds]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) onCancel?.();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel, submitting]);

  if (!session) return null;

  const formattedAmount = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(session.amount) || 0);

  const expired = remaining <= 0;
  const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
  const txnTypeText = session.transaction_type === "03"
    ? t("Hoàn một phần (03)", "Partial refund (03)")
    : t("Hoàn toàn phần (02)", "Full refund (02)");

  const handleSubmit = (event) => {
    event.preventDefault();
    if (submitting || expired || cleanOtp.length < 6) return;
    onConfirm?.(session.challenge_id, cleanOtp);
  };

  return (
    <div
      className="vnp-sb-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onCancel?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vnp-sb-refund-title"
        className="vnp-sb-dialog"
      >
        <div className="vnp-sb-topbar" />
        <header className="vnp-sb-header">
          <div className="vnp-sb-brand">
            <span className="vnp-sb-wordmark" aria-label="VNPAY">
              <span className="is-red">VN</span>
              <span className="is-blue">PAY</span>
            </span>
            <span className="vnp-sb-pill">
              <ShieldCheck size={14} /> SANDBOX · {t("Hoàn tiền API v2.1.0", "Refund API v2.1.0")}
            </span>
          </div>
          <div className="vnp-sb-header-right">
            <span className={`vnp-sb-timer${remaining <= 60 ? " is-urgent" : ""}`}>
              <Clock3 size={14} /> {t("Hết hạn sau", "Expires in")} {formatClock(remaining)}
            </span>
            <button
              type="button"
              className="vnp-sb-close"
              disabled={submitting}
              onClick={onCancel}
              aria-label={t("Đóng cổng VNPay Sandbox", "Close VNPay Sandbox")}
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="vnp-sb-body">
          <div className="vnp-sb-summary">
            <h3 id="vnp-sb-refund-title" className="vnp-sb-section-title">
              {t("Thông tin lệnh hoàn tiền", "Refund transaction details")}
            </h3>
            <dl className="vnp-sb-rows">
              <div className="vnp-sb-row">
                <dt>{t("Cổng kết nối", "Gateway host")}</dt>
                <dd className="vnp-sb-mono">{session.gateway_host || "sandbox.vnpaytest.vn"}</dd>
              </div>
              <div className="vnp-sb-row">
                <dt>{t("Mã Website (TmnCode)", "Terminal code")}</dt>
                <dd className="vnp-sb-mono">{session.tmn_code}</dd>
              </div>
              <div className="vnp-sb-row">
                <dt>{t("Mã tham chiếu gốc", "Original TxnRef")}</dt>
                <dd className="vnp-sb-mono">{session.txn_ref}</dd>
              </div>
              {session.transaction_no && (
                <div className="vnp-sb-row">
                  <dt>{t("Mã GD VNPay gốc", "Original VNPay No")}</dt>
                  <dd className="vnp-sb-mono">{session.transaction_no}</dd>
                </div>
              )}
              <div className="vnp-sb-row">
                <dt>{t("Loại hoàn trả", "Refund type")}</dt>
                <dd>{txnTypeText}</dd>
              </div>
              <div className="vnp-sb-row">
                <dt>{t("Nội dung hoàn", "Order info")}</dt>
                <dd>{session.order_info}</dd>
              </div>
              <div className="vnp-sb-row">
                <dt>{t("Chữ ký HMAC-SHA512", "HMAC-SHA512 Hash")}</dt>
                <dd className="vnp-sb-mono">{session.secure_hash_preview}</dd>
              </div>
            </dl>
            <div className="vnp-sb-amount-box">
              <span>{t("Số tiền hoàn trả", "Refund amount")}</span>
              <strong>{formattedAmount}</strong>
            </div>
          </div>

          <form className="vnp-sb-otp-panel" onSubmit={handleSubmit}>
            <h3 className="vnp-sb-section-title">
              <Lock size={15} /> {t("Xác thực OTP hoàn tiền", "Refund OTP verification")}
            </h3>
            <p className="vnp-sb-otp-desc">
              {t(
                "Nhập mã xác thực OTP 6 chữ số của Cổng thanh toán VNPay Sandbox để phê duyệt và hoàn tất giao dịch hoàn tiền về tài khoản khách hàng.",
                "Enter the 6-digit VNPay Sandbox OTP code to authorize and complete the refund back to the customer.",
              )}
            </p>

            <div className="vnp-sb-hint-card">
              <span>
                {t("Mã OTP kiểm thử Sandbox:", "Sandbox test OTP:")}{" "}
                <code>{session.test_otp_hint || "123456"}</code>
              </span>
              <button
                type="button"
                className="vnp-sb-fill-btn"
                disabled={submitting || expired}
                onClick={() => {
                  setOtp(session.test_otp_hint || "123456");
                  inputRef.current?.focus();
                }}
              >
                {t("Điền nhanh", "Auto-fill")}
              </button>
            </div>

            <div className="vnp-sb-field">
              <label htmlFor="vnp-sb-otp-field">
                {t("Mã xác thực OTP (6 chữ số) *", "OTP verification code (6 digits) *")}
              </label>
              <input
                ref={inputRef}
                id="vnp-sb-otp-field"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                disabled={submitting || expired}
                value={cleanOtp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                className="vnp-sb-otp-input"
              />
            </div>

            {expired && (
              <div role="alert" className="vnp-sb-error">
                <AlertCircle size={16} />
                <span>{t("Phiên xác thực đã hết hạn. Vui lòng đóng và khởi tạo lại lệnh hoàn tiền.", "Verification session expired. Please close and restart the refund.")}</span>
              </div>
            )}

            {error && !expired && (
              <div role="alert" className="vnp-sb-error">
                <AlertCircle size={16} />
                <span>{t(error)}</span>
              </div>
            )}

            <div className="vnp-sb-actions">
              <button type="button" className="vnp-sb-btn-cancel" disabled={submitting} onClick={onCancel}>
                {t("Hủy giao dịch", "Cancel")}
              </button>
              <button
                type="submit"
                className="vnp-sb-btn-submit"
                disabled={submitting || expired || cleanOtp.length < 6}
              >
                {submitting ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={17} />}
                {submitting ? t("Đang xác thực…", "Verifying…") : t("Xác nhận hoàn tiền", "Confirm refund")}
              </button>
            </div>
          </form>
        </div>

        <footer className="vnp-sb-footer">
          <span>
            <Lock size={13} /> {t("Kết nối chuẩn ký số VNPAY 2.1.0 (HMAC-SHA512)", "Signed with VNPAY 2.1.0 HMAC-SHA512")}
          </span>
          <span>{t("Môi trường kiểm thử Sandbox · SportHub", "Sandbox Environment · SportHub")}</span>
        </footer>
      </section>
    </div>
  );
}
