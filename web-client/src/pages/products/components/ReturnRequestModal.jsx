import React, { useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, X } from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./order-phase5.css";

export default function ReturnRequestModal({ order, isCancelRefund = false, onClose, onSubmitted }) {
  const { tr } = useLanguage();
  const isVnpay = String(order?.payment_method || "").toLowerCase() === "vnpay";
  const [requestType, setRequestType] = useState(isCancelRefund ? "refund" : "exchange");
  const [reasonCode, setReasonCode] = useState(isCancelRefund ? "other" : "wrong_size");
  const [reasonDescription, setReasonDescription] = useState("");
  const [refundChannel, setRefundChannel] = useState(isVnpay ? "vnpay" : "bank_transfer");
  const [bankName, setBankName] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [bankHolder, setBankHolder] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [successState, setSuccessState] = useState(null);

  if (!order) return null;

  const requestTypes = [
    { value: "exchange", label: tr("Đổi size / Đổi mẫu mới", "Exchange size / Switch model") },
    { value: "return", label: tr("Trả hàng (Chính sách 30 ngày)", "Return item (30-day policy)") },
    { value: "refund", label: tr("Bảo hành / Hoàn tiền", "Warranty / Refund") },
  ];

  const reasonCodes = [
    {
      value: "wrong_size",
      label: tr("Chưa vừa size / Muốn đổi thông số vợt", "Wrong size / Want different racket specs"),
    },
    {
      value: "damaged",
      label: tr("Hàng bị móp méo, hư hại khi vận chuyển", "Item arrived dented or damaged in transit"),
    },
    {
      value: "defective",
      label: tr("Lỗi kỹ thuật từ nhà sản xuất", "Manufacturer technical defect"),
    },
    {
      value: "not_as_described",
      label: tr("Sản phẩm không đúng mô tả / sai mẫu", "Product not as described / wrong item"),
    },
    {
      value: "other",
      label: tr("Thay đổi nhu cầu / Lý do khác", "Changed mind / Other reason"),
    },
  ];

  const needsRefundInfo = requestType === "refund" || requestType === "return";
  const isPaid = ["paid", "partially_refunded"].includes(String(order?.payment_status || "").toLowerCase());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorState(null);
    if (reasonDescription.trim().length < 10) {
      setErrorState({ code: "min_desc" });
      return;
    }
    if (needsRefundInfo && isPaid && refundChannel === "bank_transfer") {
      if (!bankName.trim() || !bankAccount.trim() || !bankHolder.trim()) {
        setErrorState({ code: "bank_required" });
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${order.order_id}/return-request`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          request_type: requestType,
          reason_code: reasonCode,
          reason_description: reasonDescription.trim(),
          ...(needsRefundInfo && isPaid
            ? {
                refund_channel: refundChannel,
                bank_name: refundChannel === "bank_transfer" ? bankName.trim() : "",
                bank_account_number: refundChannel === "bank_transfer" ? bankAccount.trim() : "",
                bank_account_holder: refundChannel === "bank_transfer" ? bankHolder.trim() : "",
              }
            : {}),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || payload?.success === false) {
        setErrorState(payload?.message ? { text: payload.message } : { code: "submit_failed" });
        return;
      }
      setSuccessState(payload?.message ? { text: payload.message } : { code: "submitted" });
      if (typeof onSubmitted === "function") {
        onSubmitted();
      }
    } catch {
      setErrorState({ code: "network_error" });
    } finally {
      setSubmitting(false);
    }
  };

  const errorText = errorState?.text
    ? errorState.text
    : errorState?.code === "min_desc"
      ? tr(
          "Vui lòng mô tả chi tiết tình trạng hoặc lý do tối thiểu 10 ký tự.",
          "Please describe the condition or reason in at least 10 characters.",
        )
      : errorState?.code === "bank_required"
        ? tr(
            "Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Tên chủ tài khoản để nhận hoàn tiền.",
            "Please fill in Bank name, Account number, and Account holder name to receive your refund.",
          )
        : errorState?.code === "submit_failed"
          ? tr("Không thể gửi yêu cầu lúc này.", "Unable to submit your request right now.")
          : errorState?.code === "network_error"
            ? tr("Lỗi kết nối máy chủ khi gửi yêu cầu.", "Server connection error while submitting your request.")
            : "";

  const successMsg = successState?.text
    ? successState.text
    : successState?.code === "submitted"
      ? tr(
          "Đã gửi yêu cầu thành công. Admin SportHub sẽ kiểm duyệt và phản hồi sớm nhất.",
          "Request submitted successfully. SportHub Admin will review and respond as soon as possible.",
        )
      : "";

  return (
    <div
      className="zosan-p5-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zosan-p5-modal"
        role="dialog"
        aria-modal="true"
        aria-label={
          isCancelRefund
            ? tr("Yêu cầu hủy đơn & hoàn tiền", "Cancel order & refund request")
            : tr("Yêu cầu đổi trả hoặc hoàn tiền", "Return, exchange, or refund request")
        }
      >
        <div className="zosan-p5-modal-head">
          <div>
            <span className="zosan-p5-eyebrow">
              {isCancelRefund
                ? tr("HỦY ĐƠN & HOÀN TIỀN (ADMIN DUYỆT)", "CANCEL & REFUND (ADMIN REVIEW)")
                : tr("HẬU MÃI & HOÀN TIỀN 30 NGÀY", "30-DAY AFTER-SALES & REFUND")}
            </span>
            <h2>
              {isCancelRefund
                ? tr("Hủy & hoàn tiền đơn #{code}", "Cancel & refund order #{code}", {
                    code: order.order_number,
                  })
                : tr("Đổi trả / Hoàn tiền đơn #{code}", "Return / Refund order #{code}", {
                    code: order.order_number,
                  })}
            </h2>
          </div>
          <button
            type="button"
            className="zosan-p5-close"
            onClick={onClose}
            aria-label={tr("Đóng", "Close")}
          >
            <X size={19} />
          </button>
        </div>

        {successMsg ? (
          <div className="zosan-p5-success">
            <CheckCircle2 size={38} />
            <h3>{tr("Yêu cầu đã được gửi đến Admin!", "Your request has been sent to Admin!")}</h3>
            <p>{successMsg}</p>
            <button type="button" className="zosan-p5-btn-primary" onClick={onClose}>
              {tr("Đóng cửa sổ", "Close window")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="zosan-p5-form">
            {!isCancelRefund && (
              <div className="zosan-p5-field">
                <label>{tr("Loại yêu cầu", "Request type")}</label>
                <div className="zosan-p5-radio-row">
                  {requestTypes.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      className={requestType === t.value ? "is-active" : ""}
                      onClick={() => setRequestType(t.value)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="zosan-p5-field">
              <label htmlFor="zosan-ret-reason">{tr("Lý do chính", "Primary reason")}</label>
              <select
                id="zosan-ret-reason"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
              >
                {reasonCodes.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {needsRefundInfo && isPaid && (
              <div className="zosan-p5-field zosan-p5-refund-section">
                <label>
                  {tr(
                    "Kênh nhận tiền hoàn (Admin đối soát & chi hoàn)",
                    "Refund channel (Admin verification & payout)",
                  )}
                </label>
                <div className="zosan-p5-radio-row">
                  {isVnpay && (
                    <button
                      type="button"
                      className={refundChannel === "vnpay" ? "is-active" : ""}
                      onClick={() => setRefundChannel("vnpay")}
                    >
                      {tr("Hoàn về cổng VNPay gốc", "Refund to original VNPay gateway")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={refundChannel === "bank_transfer" ? "is-active" : ""}
                    onClick={() => setRefundChannel("bank_transfer")}
                  >
                    {tr("Chuyển khoản ngân hàng", "Bank transfer")}
                  </button>
                </div>
                {refundChannel === "bank_transfer" && (
                  <div className="zosan-p5-bank-grid">
                    <input
                      type="text"
                      placeholder={tr("Tên ngân hàng * (VD: Vietcombank)", "Bank name * (e.g., Vietcombank)")}
                      maxLength={120}
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                    <input
                      type="text"
                      placeholder={tr("Số tài khoản *", "Account number *")}
                      maxLength={64}
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                    />
                    <input
                      type="text"
                      className="is-full"
                      placeholder={tr(
                        "Tên chủ tài khoản (VD: NGUYEN VAN A) *",
                        "Account holder name (e.g., NGUYEN VAN A) *",
                      )}
                      maxLength={120}
                      value={bankHolder}
                      onChange={(e) => setBankHolder(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="zosan-p5-field">
              <label htmlFor="zosan-ret-desc">{tr("Mô tả chi tiết *", "Detailed description *")}</label>
              <textarea
                id="zosan-ret-desc"
                rows={4}
                placeholder={
                  isCancelRefund
                    ? tr(
                        "Ví dụ: Mình đặt nhầm mẫu vợt nên muốn hủy đơn và nhận hoàn tiền trước khi giao...",
                        "Example: I ordered the wrong racket model and would like to cancel and get a refund before dispatch...",
                      )
                    : tr(
                        "Ví dụ: Mình muốn đổi đôi giày từ size 41 sang 42, sản phẩm còn nguyên hộp và tem kiểm định...",
                        "Example: I would like to exchange these shoes from size 41 to 42; original box and authenticity tag are intact...",
                      )
                }
                value={reasonDescription}
                onChange={(e) => setReasonDescription(e.target.value)}
              />
            </div>

            {errorText && <div className="zosan-p5-error">{errorText}</div>}

            <div className="zosan-p5-actions">
              <button type="button" className="zosan-p5-btn-ghost" onClick={onClose}>
                {tr("Hủy", "Cancel")}
              </button>
              <button type="submit" className="zosan-p5-btn-primary" disabled={submitting}>
                {submitting ? <RefreshCw size={15} className="zosan-p5-spin" /> : <RotateCcw size={15} />}
                {submitting
                  ? tr("Đang gửi...", "Submitting...")
                  : isCancelRefund
                    ? tr("Gửi yêu cầu hủy & hoàn tiền", "Submit cancel & refund request")
                    : tr("Gửi yêu cầu", "Submit request")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
