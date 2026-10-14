import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CheckCircle2, XCircle, RefreshCw, AlertCircle } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import "./style/checkout.css";

const API_BASE = "/api";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState(null);

  // A result belongs only to the URL and request that were verified.
  const isCurrent = verification?.queryString === queryString
    && verification?.attempt === attempt;
  const status = isCurrent ? verification.status : "verifying";
  const verifyMessage = isCurrent ? verification.message : "";
  const verifying = status === "verifying";

  // URL fields are display data only; they never determine payment status.
  const responseCode = searchParams.get("vnp_ResponseCode");
  const rawAmount = searchParams.get("vnp_Amount") || "";
  const minorAmount = /^\d+$/.test(rawAmount) ? Number(rawAmount) : NaN;
  const amount = Number.isSafeInteger(minorAmount) && minorAmount > 0
    ? minorAmount / 100 : 0;
  const txnRef = searchParams.get("vnp_TxnRef") || "";
  const bankCode = searchParams.get("vnp_BankCode") || "";
  const transactionNo = searchParams.get("vnp_TransactionNo") || "";
  const orderInfo = searchParams.get("vnp_OrderInfo") || "";

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timeoutId;

    function finish(nextStatus, message) {
      if (active) {
        setVerification({ queryString, attempt, status: nextStatus, message });
      }
    }

    async function verifyWithBackend() {
      const params = new URLSearchParams(queryString);
      if (!params.get("vnp_TxnRef") || !params.get("vnp_SecureHash")) {
        finish("pending", "Thiếu thông tin để xác minh giao dịch. Vui lòng kiểm tra đơn hàng hoặc liên hệ hỗ trợ.");
        return;
      }

      timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        // Existing backend contract: validate signature, commit transaction,
        // then return { success: true, data: { status: "paid" | "failed" } }.
        const res = await fetch(`${API_BASE}/vnpay/ipn?${queryString}`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const data = await res.json();

        if (!res.ok || data?.success !== true) {
          finish("pending", "Chưa thể xác nhận thanh toán từ máy chủ. Vui lòng kiểm tra lại sau.");
          return;
        }

        // An accepted callback (success: true) does not itself mean paid.
        const backendStatus = data?.data?.status;
        if (backendStatus === "paid") {
          finish("paid", "Thanh toán đã được máy chủ xác nhận.");
        } else if (backendStatus === "failed" || backendStatus === "cancelled") {
          finish("failed", backendStatus === "cancelled"
            ? "Máy chủ xác nhận giao dịch này đã bị hủy."
            : "Máy chủ xác nhận giao dịch này không thành công.");
        } else {
          finish("pending", "Máy chủ chưa xác nhận giao dịch đã thanh toán. Vui lòng kiểm tra lại sau.");
        }
      } catch (error) {
        finish("pending", error?.name === "AbortError"
          ? "Máy chủ phản hồi quá lâu. Vui lòng kiểm tra lại kết quả thanh toán."
          : "Không thể xác minh kết quả với máy chủ. Vui lòng kiểm tra lại khi kết nối ổn định.");
      } finally {
        clearTimeout(timeoutId);
      }
    }

    verifyWithBackend();
    return () => {
      active = false;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [queryString, attempt]);

  return (
    <>
      <Header />
      <main className="zosan-checkout-page">
        <div className="zosan-checkout-container">
          <div className="zosan-checkout-success-card" style={{ maxWidth: "680px" }}>
            {verifying ? (
              <div style={{ padding: "40px 0" }}>
                <RefreshCw size={36} className="is-spinning" style={{ margin: "0 auto 16px", color: "var(--chk-blue)" }} />
                <h2>Đang kiểm tra kết quả giao dịch VNPAY...</h2>
                <p style={{ color: "var(--chk-muted)" }}>Vui lòng đợi trong giây lát.</p>
              </div>
            ) : status === "paid" ? (
              <>
                <div className="success-icon" style={{ background: "#f0fdf4", color: "#16a34a", borderColor: "#bbf7d0" }}>
                  <CheckCircle2 size={42} />
                </div>
                <span className="zosan-checkout-eyebrow">GIAO DỊCH THÀNH CÔNG</span>
                <h1>Thanh toán hoàn tất!</h1>
                <p className="order-desc" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  Cảm ơn bạn đã tin tưởng mua sắm tại ZoSan. Đơn hàng của bạn đã được thanh toán trực tuyến qua cổng VNPAY.
                </p>

                <div className="order-summary-box">
                  <div className="summary-row">
                    <span>Số tiền thanh toán:</span>
                    <strong style={{ color: "#16a34a", fontSize: "16px" }}>
                      {new Intl.NumberFormat("vi-VN").format(amount)}đ
                    </strong>
                  </div>
                  {txnRef && (
                    <div className="summary-row">
                      <span>Mã tham chiếu đơn:</span>
                      <span>{txnRef}</span>
                    </div>
                  )}
                  {transactionNo && (
                    <div className="summary-row">
                      <span>Mã giao dịch VNPAY:</span>
                      <span>{transactionNo}</span>
                    </div>
                  )}
                  {bankCode && (
                    <div className="summary-row">
                      <span>Ngân hàng thanh toán:</span>
                      <span>{bankCode}</span>
                    </div>
                  )}
                  {orderInfo && (
                    <div className="summary-row">
                      <span>Nội dung giao dịch:</span>
                      <span>{orderInfo}</span>
                    </div>
                  )}
                </div>

                <div className="success-actions">
                  <Link to="/orders" className="zosan-btn-primary">
                    Xem danh sách đơn hàng
                  </Link>
                  <Link to="/products" className="zosan-btn-secondary">
                    Tiếp tục mua sắm
                  </Link>
                </div>
              </>
            ) : status === "pending" ? (
              <>
                <div className="success-icon" style={{ background: "#fffbeb", color: "#b45309", borderColor: "#fde68a" }}>
                  <AlertCircle size={42} />
                </div>
                <span className="zosan-checkout-eyebrow" style={{ color: "#b45309" }}>CHỜ XÁC NHẬN</span>
                <h1>Đang chờ xác nhận thanh toán</h1>
                <p className="order-desc" role="status" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  {verifyMessage}
                </p>
                <p>Nếu tài khoản đã bị trừ tiền, vui lòng kiểm tra đơn hàng trước khi thanh toán lại.</p>
                {txnRef && (
                  <div className="order-summary-box">
                    <div className="summary-row">
                      <span>Mã tham chiếu cần kiểm tra:</span>
                      <span>{txnRef}</span>
                    </div>
                  </div>
                )}
                <div className="success-actions">
                  <button type="button" className="zosan-btn-primary" onClick={() => setAttempt(value => value + 1)}>
                    <RefreshCw size={18} /> Kiểm tra lại
                  </button>
                  <Link to="/orders" className="zosan-btn-secondary">Xem danh sách đơn hàng</Link>
                </div>
              </>
            ) : (
              <>
                <div className="success-icon" style={{ background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" }}>
                  <XCircle size={42} />
                </div>
                <span className="zosan-checkout-eyebrow" style={{ color: "#dc2626" }}>GIAO DỊCH THẤT BẠI</span>
                <h1>Thanh toán không thành công</h1>
                <p className="order-desc" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  {verifyMessage || "Giao dịch thanh toán qua cổng VNPAY đã bị hủy hoặc xảy ra lỗi trong quá trình xử lý."}
                </p>

                <div className="order-summary-box">
                  {amount > 0 && (
                    <div className="summary-row">
                      <span>Số tiền dự kiến:</span>
                      <strong>{new Intl.NumberFormat("vi-VN").format(amount)}đ</strong>
                    </div>
                  )}
                  {txnRef && (
                    <div className="summary-row">
                      <span>Mã tham chiếu:</span>
                      <span>{txnRef}</span>
                    </div>
                  )}
                  {responseCode && (
                    <div className="summary-row">
                      <span>Mã phản hồi VNPAY:</span>
                      <span style={{ color: "#dc2626", fontWeight: "700" }}>Mã {responseCode}</span>
                    </div>
                  )}
                </div>

                <div className="success-actions">
                  <Link to="/cart" className="zosan-btn-primary">
                    Quay lại giỏ hàng
                  </Link>
                  <Link to="/orders" className="zosan-btn-secondary">
                    Xem danh sách đơn hàng
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
