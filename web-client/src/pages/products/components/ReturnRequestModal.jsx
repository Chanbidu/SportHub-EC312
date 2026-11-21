import React, { useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, X } from "lucide-react";
import "./order-phase5.css";

const REQUEST_TYPES = [
  { value: "exchange", label: "Đổi size / Đổi mẫu mới" },
  { value: "return", label: "Trả hàng (Chính sách 30 ngày)" },
  { value: "refund", label: "Bảo hành / Hoàn tiền" },
];

const REASON_CODES = [
  { value: "wrong_size", label: "Chưa vừa size / Muốn đổi thông số vợt" },
  { value: "damaged", label: "Hàng bị móp méo, hư hại khi vận chuyển" },
  { value: "defective", label: "Lỗi kỹ thuật từ nhà sản xuất" },
  { value: "not_as_described", label: "Sản phẩm không đúng mô tả / sai mẫu" },
  { value: "other", label: "Lý do khác" },
];

export default function ReturnRequestModal({ order, onClose, onSubmitted }) {
  const [requestType, setRequestType] = useState("exchange");
  const [reasonCode, setReasonCode] = useState("wrong_size");
  const [reasonDescription, setReasonDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  if (!order) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (reasonDescription.trim().length < 10) {
      setError("Vui lòng mô tả chi tiết tình trạng sản phẩm tối thiểu 10 ký tự.");
      return;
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
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || payload?.success === false) {
        setError(payload?.message || "Không thể gửi yêu cầu đổi trả lúc này.");
        return;
      }
      setSuccessMsg(
        payload?.message ||
          "Đã tiếp nhận yêu cầu đổi trả/bảo hành. CSKH SportHub sẽ liên hệ trong 2 giờ.",
      );
      if (typeof onSubmitted === "function") {
        onSubmitted();
      }
    } catch {
      setError("Lỗi kết nối máy chủ khi gửi yêu cầu.");
    } finally {
      setSubmitting(false);
    }
  };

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
        aria-label="Yêu cầu đổi trả hoặc bảo hành"
      >
        <div className="zosan-p5-modal-head">
          <div>
            <span className="zosan-p5-eyebrow">HẬU MÃI &amp; BẢO HÀNH 30 NGÀY</span>
            <h2>Đổi trả / Bảo hành đơn #{order.order_number}</h2>
          </div>
          <button type="button" className="zosan-p5-close" onClick={onClose} aria-label="Đóng">
            <X size={19} />
          </button>
        </div>

        {successMsg ? (
          <div className="zosan-p5-success">
            <CheckCircle2 size={38} />
            <h3>Yêu cầu đã được ghi nhận!</h3>
            <p>{successMsg}</p>
            <button type="button" className="zosan-p5-btn-primary" onClick={onClose}>
              Đóng cửa sổ
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="zosan-p5-form">
            <div className="zosan-p5-field">
              <label>Loại yêu cầu</label>
              <div className="zosan-p5-radio-row">
                {REQUEST_TYPES.map((t) => (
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

            <div className="zosan-p5-field">
              <label htmlFor="zosan-ret-reason">Lý do chính</label>
              <select
                id="zosan-ret-reason"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
              >
                {REASON_CODES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="zosan-p5-field">
              <label htmlFor="zosan-ret-desc">Mô tả chi tiết *</label>
              <textarea
                id="zosan-ret-desc"
                rows={4}
                placeholder="Ví dụ: Mình muốn đổi đôi giày từ size 41 sang 42, sản phẩm còn nguyên hộp và tem kiểm định..."
                value={reasonDescription}
                onChange={(e) => setReasonDescription(e.target.value)}
              />
            </div>

            {error && <div className="zosan-p5-error">{error}</div>}

            <div className="zosan-p5-actions">
              <button type="button" className="zosan-p5-btn-ghost" onClick={onClose}>
                Hủy
              </button>
              <button type="submit" className="zosan-p5-btn-primary" disabled={submitting}>
                {submitting ? <RefreshCw size={15} className="zosan-p5-spin" /> : <RotateCcw size={15} />}
                {submitting ? "Đang gửi..." : "Gửi yêu cầu đổi trả"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
