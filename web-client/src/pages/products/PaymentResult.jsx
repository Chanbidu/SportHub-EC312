import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CheckCircle2, XCircle, RefreshCw, AlertCircle } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import "./style/checkout.css";

const API_BASE = "/api";

export default function PaymentResult() {
  const { isEn, locale, tr } = useLanguage();
  const [searchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState(null);

  useEffect(() => {
    document.title = isEn ? "Payment Result - SportHub" : "Kết quả thanh toán - SportHub";
  }, [isEn]);

  // A result belongs only to the URL and request that were verified.
  const isCurrent = verification?.queryString === queryString
    && verification?.attempt === attempt;
  const status = isCurrent ? verification.status : "verifying";
  const verifyMessage = isCurrent ? verification.message : null;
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
        finish("pending", {
          vi: "Thiếu thông tin để xác minh giao dịch. Vui lòng kiểm tra đơn hàng hoặc liên hệ hỗ trợ.",
          en: "Missing information to verify this transaction. Please check your orders or contact support.",
        });
        return;
      }

      timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(`${API_BASE}/vnpay/ipn?${queryString}`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const data = await res.json();

        if (!res.ok || data?.success !== true) {
          finish("pending", {
            vi: "Chưa thể xác nhận thanh toán từ máy chủ. Vui lòng kiểm tra lại sau.",
            en: "Unable to confirm payment from the server yet. Please check again shortly.",
          });
          return;
        }

        const backendStatus = data?.data?.status;
        if (backendStatus === "paid") {
          finish("paid", {
            vi: "Thanh toán đã được máy chủ xác nhận.",
            en: "Payment has been verified by the server.",
          });
        } else if (backendStatus === "failed" || backendStatus === "cancelled") {
          finish(
            "failed",
            backendStatus === "cancelled"
              ? {
                  vi: "Máy chủ xác nhận giao dịch này đã bị hủy.",
                  en: "The server confirmed this transaction was cancelled.",
                }
              : {
                  vi: "Máy chủ xác nhận giao dịch này không thành công.",
                  en: "The server confirmed this transaction did not succeed.",
                },
          );
        } else {
          finish("pending", {
            vi: "Máy chủ chưa xác nhận giao dịch đã thanh toán. Vui lòng kiểm tra lại sau.",
            en: "The server has not confirmed payment yet. Please check again shortly.",
          });
        }
      } catch (error) {
        finish(
          "pending",
          error?.name === "AbortError"
            ? {
                vi: "Máy chủ phản hồi quá lâu. Vui lòng kiểm tra lại kết quả thanh toán.",
                en: "The server took too long to respond. Please re-check your payment status.",
              }
            : {
                vi: "Không thể xác minh kết quả với máy chủ. Vui lòng kiểm tra lại khi kết nối ổn định.",
                en: "Unable to verify payment with the server. Please try again when your connection is stable.",
              },
        );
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

  const resolvedVerifyMessage = verifyMessage
    ? typeof verifyMessage === "string"
      ? verifyMessage
      : tr(verifyMessage.vi, verifyMessage.en)
    : "";

  return (
    <>
      <Header />
      <main className="zosan-checkout-page">
        <div className="zosan-checkout-container">
          <div className="zosan-checkout-success-card" style={{ maxWidth: "680px" }}>
            {verifying ? (
              <div style={{ padding: "40px 0" }}>
                <RefreshCw size={36} className="is-spinning" style={{ margin: "0 auto 16px", color: "var(--chk-blue)" }} />
                <h2>
                  {tr(
                    "Đang kiểm tra kết quả giao dịch VNPAY...",
                    "Verifying VNPAY transaction result...",
                  )}
                </h2>
                <p style={{ color: "var(--chk-muted)" }}>
                  {tr("Vui lòng đợi trong giây lát.", "Please wait a moment.")}
                </p>
              </div>
            ) : status === "paid" ? (
              <>
                <div className="success-icon" style={{ background: "#f0fdf4", color: "#16a34a", borderColor: "#bbf7d0" }}>
                  <CheckCircle2 size={42} />
                </div>
                <span className="zosan-checkout-eyebrow">
                  {tr("GIAO DỊCH THÀNH CÔNG", "TRANSACTION SUCCEEDED")}
                </span>
                <h1>{tr("Thanh toán hoàn tất!", "Payment complete!")}</h1>
                <p className="order-desc" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  {tr(
                    "Cảm ơn bạn đã tin tưởng mua sắm tại SportHub. Đơn hàng của bạn đã được thanh toán trực tuyến qua cổng VNPAY.",
                    "Thank you for shopping at SportHub. Your order has been paid online via VNPAY.",
                  )}
                </p>

                <div className="order-summary-box">
                  <div className="summary-row">
                    <span>{tr("Số tiền thanh toán:", "Amount paid:")}</span>
                    <strong style={{ color: "#16a34a", fontSize: "16px" }}>
                      {new Intl.NumberFormat(locale).format(amount)}₫
                    </strong>
                  </div>
                  {txnRef && (
                    <div className="summary-row">
                      <span>{tr("Mã tham chiếu đơn:", "Order reference:")}</span>
                      <span>{txnRef}</span>
                    </div>
                  )}
                  {transactionNo && (
                    <div className="summary-row">
                      <span>{tr("Mã giao dịch VNPAY:", "VNPAY transaction no.:")}</span>
                      <span>{transactionNo}</span>
                    </div>
                  )}
                  {bankCode && (
                    <div className="summary-row">
                      <span>{tr("Ngân hàng thanh toán:", "Payment bank:")}</span>
                      <span>{bankCode}</span>
                    </div>
                  )}
                  {orderInfo && (
                    <div className="summary-row">
                      <span>{tr("Nội dung giao dịch:", "Transaction note:")}</span>
                      <span>{orderInfo}</span>
                    </div>
                  )}
                </div>

                <div className="success-actions">
                  <Link to="/orders" className="zosan-btn-primary">
                    {tr("Xem danh sách đơn hàng", "View my orders")}
                  </Link>
                  <Link to="/products" className="zosan-btn-secondary">
                    {tr("Tiếp tục mua sắm", "Continue shopping")}
                  </Link>
                </div>
              </>
            ) : status === "pending" ? (
              <>
                <div className="success-icon" style={{ background: "#fffbeb", color: "#b45309", borderColor: "#fde68a" }}>
                  <AlertCircle size={42} />
                </div>
                <span className="zosan-checkout-eyebrow" style={{ color: "#b45309" }}>
                  {tr("CHỜ XÁC NHẬN", "PENDING CONFIRMATION")}
                </span>
                <h1>{tr("Đang chờ xác nhận thanh toán", "Awaiting payment confirmation")}</h1>
                <p className="order-desc" role="status" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  {resolvedVerifyMessage}
                </p>
                <p>
                  {tr(
                    "Nếu tài khoản đã bị trừ tiền, vui lòng kiểm tra đơn hàng trước khi thanh toán lại.",
                    "If your account was debited, please check your orders before retrying payment.",
                  )}
                </p>
                {txnRef && (
                  <div className="order-summary-box">
                    <div className="summary-row">
                      <span>{tr("Mã tham chiếu cần kiểm tra:", "Reference to check:")}</span>
                      <span>{txnRef}</span>
                    </div>
                  </div>
                )}
                <div className="success-actions">
                  <button type="button" className="zosan-btn-primary" onClick={() => setAttempt(value => value + 1)}>
                    <RefreshCw size={18} /> {tr("Kiểm tra lại", "Check again")}
                  </button>
                  <Link to="/orders" className="zosan-btn-secondary">
                    {tr("Xem danh sách đơn hàng", "View my orders")}
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="success-icon" style={{ background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" }}>
                  <XCircle size={42} />
                </div>
                <span className="zosan-checkout-eyebrow" style={{ color: "#dc2626" }}>
                  {tr("GIAO DỊCH THẤT BẠI", "TRANSACTION FAILED")}
                </span>
                <h1>{tr("Thanh toán không thành công", "Payment unsuccessful")}</h1>
                <p className="order-desc" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  {resolvedVerifyMessage ||
                    tr(
                      "Giao dịch thanh toán qua cổng VNPAY đã bị hủy hoặc xảy ra lỗi trong quá trình xử lý.",
                      "The VNPAY payment was cancelled or encountered an error during processing.",
                    )}
                </p>

                <div className="order-summary-box">
                  {amount > 0 && (
                    <div className="summary-row">
                      <span>{tr("Số tiền dự kiến:", "Expected amount:")}</span>
                      <strong>{new Intl.NumberFormat(locale).format(amount)}₫</strong>
                    </div>
                  )}
                  {txnRef && (
                    <div className="summary-row">
                      <span>{tr("Mã tham chiếu:", "Reference:")}</span>
                      <span>{txnRef}</span>
                    </div>
                  )}
                  {responseCode && (
                    <div className="summary-row">
                      <span>{tr("Mã phản hồi VNPAY:", "VNPAY response code:")}</span>
                      <span style={{ color: "#dc2626", fontWeight: "700" }}>
                        {tr("Mã", "Code")} {responseCode}
                      </span>
                    </div>
                  )}
                </div>

                <div className="success-actions">
                  <Link to="/cart" className="zosan-btn-primary">
                    {tr("Quay lại giỏ hàng", "Back to cart")}
                  </Link>
                  <Link to="/orders" className="zosan-btn-secondary">
                    {tr("Xem danh sách đơn hàng", "View my orders")}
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
