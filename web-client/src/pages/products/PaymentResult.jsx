import React, { useEffect, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { CheckCircle2, XCircle, ArrowRight, ShoppingBag, RefreshCw, AlertCircle } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import "./style/checkout.css";

const API_BASE = "/api";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [verifying, setVerifying] = useState(true);
  const [verifySuccess, setVerifySuccess] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState("");

  const responseCode = searchParams.get("vnp_ResponseCode");
  const transactionStatus = searchParams.get("vnp_TransactionStatus");
  const amount = searchParams.get("vnp_Amount") ? Number(searchParams.get("vnp_Amount")) / 100 : 0;
  const txnRef = searchParams.get("vnp_TxnRef") || "";
  const bankCode = searchParams.get("vnp_BankCode") || "";
  const transactionNo = searchParams.get("vnp_TransactionNo") || "";
  const orderInfo = searchParams.get("vnp_OrderInfo") || "";

  const isSuccess = responseCode === "00" && transactionStatus === "00";

  useEffect(() => {
    async function verifyWithBackend() {
      if (!searchParams.toString()) {
        setVerifying(false);
        setVerifyMessage("Không tìm thấy thông tin giao dịch VNPAY.");
        return;
      }

      try {
        // Gửi toàn bộ query string về backend để verify chữ ký và cập nhật status đơn hàng
        const res = await fetch(`${API_BASE}/vnpay/ipn?${searchParams.toString()}`, {
          method: "GET",
          credentials: "include",
          headers: { Accept: "application/json" },
        });

        const data = await res.json().catch(() => null);

        if (res.ok && data?.success) {
          setVerifySuccess(true);
          setVerifyMessage(isSuccess ? "Thanh toán thành công qua VNPAY!" : "Giao dịch không thành công.");
        } else {
          // Ngay cả khi IPN báo đã xử lý trước đó, nếu responseCode là 00 thì vẫn hiển thị trạng thái thanh toán thành công
          if (isSuccess) {
            setVerifySuccess(true);
            setVerifyMessage("Thanh toán thành công qua VNPAY!");
          } else {
            setVerifySuccess(false);
            setVerifyMessage(data?.message || "Giao dịch bị hủy hoặc không thành công.");
          }
        }
      } catch (err) {
        if (isSuccess) {
          setVerifySuccess(true);
          setVerifyMessage("Thanh toán thành công qua VNPAY!");
        } else {
          setVerifySuccess(false);
          setVerifyMessage("Không thể xác thực kết quả giao dịch với máy chủ.");
        }
      } finally {
        setVerifying(false);
      }
    }

    verifyWithBackend();
  }, [searchParams, isSuccess]);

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
            ) : verifySuccess && isSuccess ? (
              <>
                <div className="success-icon" style={{ background: "#f0fdf4", color: "#16a34a", borderColor: "#bbf7d0" }}>
                  <CheckCircle2 size={42} />
                </div>
                <span className="zosan-checkout-eyebrow">GIAO DỊCH THÀNH CÔNG</span>
                <h1>Thanh toán hoàn tất!</h1>
                <p className="order-desc" style={{ maxWidth: "500px", margin: "0 auto 20px" }}>
                  Cảm ơn bạn đã tin tưởng mua sắm tại SportHub. Đơn hàng của bạn đã được thanh toán trực tuyến qua cổng VNPAY.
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
                      <span>{decodeURIComponent(orderInfo.replace(/\+/g, " "))}</span>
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
