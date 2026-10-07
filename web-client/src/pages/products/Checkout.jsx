import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Tag,
  ChevronRight,
  Zap,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import "./style/checkout.css";

const API_BASE = "/api";
const CART_EVENT = "zosan-cart-change";

export default function Checkout() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedItemIdsParam = searchParams.get("items");

  // State
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successOrder, setSuccessOrder] = useState(null);

  // Cart & items
  const [cartItems, setCartItems] = useState([]);
  const [subtotal, setSubtotal] = useState(0);

  // Form shipping info
  const [shippingInfo, setShippingInfo] = useState({
    recipient_name: "",
    phone: "",
    address_line: "",
    ward: "",
    district: "",
    province: "",
    notes: "",
  });

  // Payment method: 'vietqr' | 'cod' | 'vnpay'
  const [paymentMethod, setPaymentMethod] = useState("vietqr");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [copiedField, setCopiedField] = useState("");
  const [qrSecondsLeft, setQrSecondsLeft] = useState(900); // 15 mins

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponMessage, setCouponMessage] = useState({ type: "", text: "" });

  // Countdown timer for QR
  useEffect(() => {
    if (!successOrder || (paymentMethod !== "vietqr" && paymentMethod !== "vnpay") || paymentConfirmed) {
      return;
    }
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [successOrder, paymentMethod, paymentConfirmed]);

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleCopy = (text, fieldName) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(""), 2000);
  };

  // Confirm payment handler (đồng bộ doanh thu Admin không cần tiền thật)
  const handleConfirmPayment = async () => {
    if (!successOrder?.order_id) return;
    setConfirmingPayment(true);

    try {
      const res = await fetch(`${API_BASE}/orders/${successOrder.order_id}/confirm-payment`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          payment_method: paymentMethod,
          order_id: successOrder.order_id,
          note: `Xác nhận thanh toán VietQR đơn hàng #${successOrder.order_number}`,
        }),
      });

      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || "Không thể xác nhận thanh toán.");
      }

      setPaymentConfirmed(true);
    } catch (err) {
      alert(err.message || "Lỗi khi xác nhận thanh toán.");
    } finally {
      setConfirmingPayment(false);
    }
  };

  // Load user profile & cart
  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      setLoading(true);
      setError("");

      try {
        // 1. Lấy thông tin user hiện tại (nếu có) để tự điền form
        const userRes = await fetch(`${API_BASE}/auth/me`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        if (userRes.ok) {
          const userData = await userRes.json();
          if (userData?.data?.user) {
            const u = userData.data.user;
            setShippingInfo((prev) => ({
              ...prev,
              recipient_name:
                prev.recipient_name || u.full_name || u.name || "",
              phone: prev.phone || u.phone || u.phone_number || "",
              address_line: prev.address_line || u.address || "",
              province: prev.province || u.province || "",
            }));
          }
        }

        // 2. Lấy dữ liệu giỏ hàng
        const cartRes = await fetch(`${API_BASE}/cart`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });

        if (cartRes.status === 401) {
          throw new Error("Vui lòng đăng nhập để thanh toán đơn hàng.");
        }

        const cartData = await cartRes.json();
        if (!cartRes.ok || cartData?.success === false) {
          throw new Error(cartData?.message || "Không thể tải giỏ hàng.");
        }

        const rawItems =
          cartData?.data?.cart?.items || cartData?.data?.items || [];
        if (!Array.isArray(rawItems) || rawItems.length === 0) {
          throw new Error("Giỏ hàng của bạn đang trống.");
        }

        // Lọc theo selected items nếu có query parameter
        let selectedList = rawItems;
        if (selectedItemIdsParam) {
          const idList = selectedItemIdsParam.split(",").map((s) => s.trim());
          const filtered = rawItems.filter((it) =>
            idList.includes(String(it.cart_item_id || it.id)),
          );
          if (filtered.length > 0) {
            selectedList = filtered;
          }
        }

        if (isMounted) {
          setCartItems(selectedList);
          const computedSubtotal = selectedList.reduce((acc, it) => {
            const price = Number(
              it.variant?.price || it.unit_price || it.price || 0,
            );
            const qty = Number(it.quantity || 1);
            return acc + price * qty;
          }, 0);
          setSubtotal(computedSubtotal);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || "Đã có lỗi xảy ra.");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [selectedItemIdsParam]);

  // Handle form change
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setShippingInfo((prev) => ({ ...prev, [name]: value }));
  };

  // Validate & apply coupon
  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponInput.trim()) return;

    setCouponValidating(true);
    setCouponMessage({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/coupons/validate`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          coupon_code: couponInput.trim(),
          subtotal: subtotal,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.success === false) {
        setCouponMessage({
          type: "error",
          text: data.message || "Mã giảm giá không hợp lệ.",
        });
        setAppliedCoupon(null);
      } else {
        setAppliedCoupon(data.data);
        setCouponMessage({
          type: "success",
          text: `Đã áp dụng mã: ${data.data.coupon_code} (-${new Intl.NumberFormat("vi-VN").format(data.data.discount_amount)}đ)`,
        });
      }
    } catch {
      setCouponMessage({
        type: "error",
        text: "Không thể kiểm tra mã giảm giá.",
      });
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage({ type: "", text: "" });
  };

  // Calculate totals
  const discountAmount = appliedCoupon
    ? Number(appliedCoupon.discount_amount)
    : 0;
  const shippingFee = 0; // Free shipping default
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  // Submit Order
  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    setError("");

    // Validate inputs
    if (
      !shippingInfo.recipient_name.trim() ||
      !shippingInfo.phone.trim() ||
      !shippingInfo.address_line.trim() ||
      !shippingInfo.province.trim()
    ) {
      setError(
        "Vui lòng điền đầy đủ họ tên, số điện thoại, địa chỉ và tỉnh/thành phố.",
      );
      return;
    }

    setSubmitting(true);

    try {
      // 1. Tạo đơn hàng qua OrderController
      const cartItemIds = selectedItemIdsParam
        ? selectedItemIdsParam
            .split(",")
            .map((id) => Number(id.trim()))
            .filter((id) => Number.isInteger(id) && id > 0)
        : [];

      const orderPayload = {
        cart_item_ids: cartItemIds,

        shipping_recipient_name: shippingInfo.recipient_name.trim(),
        shipping_phone: shippingInfo.phone.trim(),
        shipping_address_line: shippingInfo.address_line.trim(),
        shipping_ward: shippingInfo.ward.trim(),
        shipping_district: shippingInfo.district.trim(),
        shipping_province: shippingInfo.province.trim(),

        payment_method: paymentMethod,

        coupon_code: appliedCoupon?.coupon_code || null,
        notes: shippingInfo.notes.trim() || null,
      };

      const res = await fetch(`${API_BASE}/orders`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(orderPayload),
      });

      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || "Đặt hàng không thành công.");
      }

      const createdOrder = data.data;

      // Thông báo cập nhật giỏ hàng trên toàn app
      window.dispatchEvent(new CustomEvent(CART_EVENT));

      // 2. Xử lý thanh toán theo phương thức
      if (paymentMethod === "vnpay") {
        // Gọi PaymentController tạo URL thanh toán VNPAY Sandbox
        const payRes = await fetch(`${API_BASE}/checkout`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            order_id: createdOrder.order_id,
            return_url: `${window.location.origin}/payment-result`,
            amount: createdOrder.total_amount,
            order_desc: `Thanh toan don hang #${createdOrder.order_number}`,
            bank_code: "",
          }),
        });

        const payData = await payRes.json().catch(() => ({}));
        if (payRes.ok && payData.success && payData.data?.payment_url) {
          // Điều hướng trực tiếp sang VNPAY Gateway Sandbox
          window.location.href = payData.data.payment_url;
          return;
        } else {
          // Nếu VNPAY không chuyển hướng, hiển thị ngay mã VietQR thay thế
          setSuccessOrder(createdOrder);
        }
      } else {
        // VietQR hoặc COD thành công
        setSuccessOrder(createdOrder);
      }
    } catch (err) {
      setError(err.message || "Đã xảy ra sự cố khi đặt hàng.");
    } finally {
      setSubmitting(false);
    }
  };

  // Render Order Success State
  if (successOrder) {
    const bankAccount = "0345678999";
    const bankName = "MB Bank (Ngân hàng TMCP Quân Đội)";
    const accountName = "SPORTHUB STORE";
    const transferMemo = successOrder.order_number;
    const transferAmount = Math.round(Number(successOrder.total_amount || 0));
    const qrImageUrl = `https://img.vietqr.io/image/MB-${bankAccount}-compact2.png?amount=${transferAmount}&addInfo=${encodeURIComponent(transferMemo)}&accountName=${encodeURIComponent(accountName)}`;
    const isOnlinePayment = paymentMethod === "vietqr" || paymentMethod === "vnpay";

    return (
      <>
        <Header />
        <main className="zosan-checkout-page">
          <div className="zosan-checkout-container">
            <div className="zosan-checkout-success-card">
              <div
                className="success-icon"
                style={
                  paymentConfirmed
                    ? {
                        background: "#dcfce7",
                        color: "#16a34a",
                        borderColor: "#86efac",
                      }
                    : {}
                }
              >
                <Check size={42} />
              </div>
              <span className="zosan-checkout-eyebrow">
                {paymentConfirmed
                  ? "HOÀN TẤT THANH TOÁN"
                  : "ĐẶT HÀNG THÀNH CÔNG"}
              </span>
              <h1>
                {paymentConfirmed
                  ? "Thanh toán đơn hàng thành công!"
                  : "Cảm ơn bạn đã đặt hàng!"}
              </h1>
              <p className="order-number-banner">
                Mã đơn hàng: <strong>#{successOrder.order_number}</strong>
              </p>
              <p className="order-desc">
                {paymentConfirmed ? (
                  <span>
                    Đơn hàng đã được thanh toán và chuyển sang trạng thái{" "}
                    <strong>Hoàn thành</strong>.
                    <br />
                    Doanh thu đã được ghi nhận vào hệ thống Quản trị (Admin
                    Dashboard).
                  </span>
                ) : isOnlinePayment ? (
                  "Vui lòng quét mã QR ngân hàng bên dưới để thanh toán, hoặc bấm Xác nhận thanh toán để mô phỏng tích hợp doanh thu Admin:"
                ) : (
                  "Đơn hàng của bạn đã được ghi nhận vào hệ thống. Bạn sẽ thanh toán tiền mặt khi nhận hàng (COD)."
                )}
              </p>

              {/* KHỐI QUÉT MÃ VIETQR DÀNH CHO THANH TOÁN ONLINE */}
              {isOnlinePayment && !paymentConfirmed && (
                <div className="vietqr-card">
                  <div className="vietqr-header">
                    <div className="vietqr-brand">
                      <span className="vietqr-brand-badge">VietQR</span>
                      <h3 className="vietqr-title">Quét mã QR để thanh toán</h3>
                    </div>
                    <div className="vietqr-timer">
                      <Clock size={14} />
                      <span>Hiệu lực: {formatTimer(qrSecondsLeft)}</span>
                    </div>
                  </div>

                  <div className="vietqr-content-grid">
                    <div className="vietqr-qr-wrapper">
                      <img
                        src={qrImageUrl}
                        alt={`VietQR ${transferMemo}`}
                        className="vietqr-qr-img"
                      />
                      <div className="vietqr-qr-hint">
                        Quét bằng App Ngân hàng hoặc MoMo / VNPay
                      </div>
                    </div>

                    <div className="vietqr-info-table">
                      <div className="vietqr-info-row">
                        <span className="vietqr-info-label">Ngân hàng</span>
                        <div className="vietqr-info-val-wrap">
                          <strong className="vietqr-info-val">
                            {bankName}
                          </strong>
                        </div>
                      </div>

                      <div className="vietqr-info-row">
                        <span className="vietqr-info-label">Số tài khoản</span>
                        <div className="vietqr-info-val-wrap">
                          <strong className="vietqr-info-val">
                            {bankAccount}
                          </strong>
                          <button
                            type="button"
                            className={`vietqr-copy-btn ${copiedField === "account" ? "copied" : ""}`}
                            onClick={() => handleCopy(bankAccount, "account")}
                          >
                            {copiedField === "account" ? (
                              <Check size={12} />
                            ) : (
                              <Copy size={12} />
                            )}
                            {copiedField === "account"
                              ? "Đã chép"
                              : "Sao chép"}
                          </button>
                        </div>
                      </div>

                      <div className="vietqr-info-row">
                        <span className="vietqr-info-label">Chủ tài khoản</span>
                        <div className="vietqr-info-val-wrap">
                          <strong className="vietqr-info-val">
                            {accountName}
                          </strong>
                        </div>
                      </div>

                      <div className="vietqr-info-row">
                        <span className="vietqr-info-label">Số tiền</span>
                        <div className="vietqr-info-val-wrap">
                          <strong className="vietqr-info-val highlight">
                            {new Intl.NumberFormat("vi-VN").format(
                              transferAmount,
                            )}
                            đ
                          </strong>
                          <button
                            type="button"
                            className={`vietqr-copy-btn ${copiedField === "amount" ? "copied" : ""}`}
                            onClick={() =>
                              handleCopy(String(transferAmount), "amount")
                            }
                          >
                            {copiedField === "amount" ? (
                              <Check size={12} />
                            ) : (
                              <Copy size={12} />
                            )}
                            {copiedField === "amount"
                              ? "Đã chép"
                              : "Sao chép"}
                          </button>
                        </div>
                      </div>

                      <div className="vietqr-info-row">
                        <span className="vietqr-info-label">Nội dung CK</span>
                        <div className="vietqr-info-val-wrap">
                          <strong className="vietqr-info-val highlight">
                            {transferMemo}
                          </strong>
                          <button
                            type="button"
                            className={`vietqr-copy-btn ${copiedField === "memo" ? "copied" : ""}`}
                            onClick={() => handleCopy(transferMemo, "memo")}
                          >
                            {copiedField === "memo" ? (
                              <Check size={12} />
                            ) : (
                              <Copy size={12} />
                            )}
                            {copiedField === "memo"
                              ? "Đã chép"
                              : "Sao chép"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* KHỐI XÁC NHẬN DEMO TÍCH HỢP DOANH THU ADMIN */}
                  <div className="vietqr-demo-box">
                    <div className="vietqr-demo-title">
                      <Zap size={16} />
                      <span>
                        Tính năng hỗ trợ kiểm tra doanh thu Admin (Demo):
                      </span>
                    </div>
                    <p className="vietqr-demo-desc">
                      Không cần quét tiền thật! Bấm nút bên dưới để xác nhận
                      thanh toán mô phỏng. Hệ thống sẽ tự động cập nhật đơn hàng
                      thành <strong>Đã thanh toán / Hoàn thành</strong> để
                      Admin Dashboard hiển thị ngay doanh thu thực tế.
                    </p>
                    <button
                      type="button"
                      disabled={confirmingPayment}
                      onClick={handleConfirmPayment}
                      className="vietqr-confirm-btn"
                    >
                      {confirmingPayment ? (
                        <>
                          <RefreshCw size={16} className="is-spinning" />
                          <span>Đang cập nhật doanh thu vào Admin...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={18} />
                          <span>
                            Xác nhận đã thanh toán (Cập nhật doanh thu Admin
                            ngay)
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {paymentConfirmed && (
                <div className="vietqr-paid-success">
                  <CheckCircle2 size={32} />
                  <div>
                    <strong>
                      Thanh toán thành công & Doanh thu đã được ghi nhận!
                    </strong>
                    <p>
                      Đơn hàng #{successOrder.order_number} (
                      {new Intl.NumberFormat("vi-VN").format(transferAmount)}
                      đ) đã được xác nhận thanh toán. Bạn có thể mở trang Admin
                      để kiểm tra số liệu doanh thu.
                    </p>
                  </div>
                </div>
              )}

              <div className="order-summary-box">
                <div className="summary-row">
                  <span>Tổng tiền thanh toán:</span>
                  <strong>
                    {new Intl.NumberFormat("vi-VN").format(
                      successOrder.total_amount,
                    )}
                    đ
                  </strong>
                </div>
                <div className="summary-row">
                  <span>Trạng thái thanh toán:</span>
                  <span
                    style={{
                      color: paymentConfirmed
                        ? "var(--chk-green)"
                        : "var(--chk-orange)",
                      fontWeight: "700",
                    }}
                  >
                    {paymentConfirmed
                      ? "● Đã thanh toán thành công"
                      : "○ Chờ thanh toán"}
                  </span>
                </div>
                <div className="summary-row">
                  <span>Phương thức thanh toán:</span>
                  <span>
                    {paymentMethod === "vietqr"
                      ? "Chuyển khoản VietQR (Mã QR ngân hàng)"
                      : paymentMethod === "vnpay"
                        ? "Cổng VNPAY Sandbox (Online)"
                        : "Thanh toán khi nhận hàng (COD)"}
                  </span>
                </div>
                <div className="summary-row">
                  <span>Người nhận:</span>
                  <span>
                    {shippingInfo.recipient_name} ({shippingInfo.phone})
                  </span>
                </div>
                <div className="summary-row">
                  <span>Địa chỉ giao hàng:</span>
                  <span>
                    {shippingInfo.address_line}, {shippingInfo.province}
                  </span>
                </div>
              </div>

              <div className="success-actions">
                <Link to="/orders" className="zosan-btn-primary">
                  Xem đơn hàng của tôi
                </Link>
                <Link to="/products" className="zosan-btn-secondary">
                  Tiếp tục mua sắm
                </Link>
              </div>
            </div>
          </div>
        </main>
        <Footer />
        <ChatBox />
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="zosan-checkout-page">
        <div className="zosan-checkout-container">
          <div className="zosan-checkout-topbar">
            <button type="button" onClick={() => navigate("/cart")}>
              <ArrowLeft size={16} /> Quay lại giỏ hàng
            </button>
            <span>BƯỚC THANH TOÁN AN TOÀN</span>
          </div>

          <div className="zosan-checkout-heading">
            <div>
              <span className="zosan-checkout-eyebrow">SPORTHUB CHECKOUT</span>
              <h1>Xác nhận đặt hàng</h1>
              <p>
                Vui lòng kiểm tra lại thông tin giao hàng và phương thức thanh
                toán.
              </p>
            </div>
          </div>

          {error && (
            <div className="zosan-checkout-alert is-error">
              <AlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="zosan-checkout-loading">
              <RefreshCw size={28} className="is-spinning" />
              <span>Đang tải thông tin đơn hàng...</span>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitOrder}
              className="zosan-checkout-layout"
            >
              {/* Cột trái: Thông tin nhận hàng & Phương thức thanh toán */}
              <div className="checkout-main-column">
                {/* 1. Thông tin giao hàng */}
                <div className="zosan-checkout-card">
                  <div className="card-header">
                    <Truck size={20} className="card-icon" />
                    <h2>1. Thông tin người nhận & Địa chỉ giao hàng</h2>
                  </div>
                  <div className="card-body">
                    <div className="form-grid">
                      <div className="form-group full-width">
                        <label>Họ và tên người nhận *</label>
                        <input
                          type="text"
                          name="recipient_name"
                          value={shippingInfo.recipient_name}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Nguyễn Văn A"
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label>Số điện thoại *</label>
                        <input
                          type="tel"
                          name="phone"
                          value={shippingInfo.phone}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: 0912345678"
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label>Tỉnh / Thành phố *</label>
                        <input
                          type="text"
                          name="province"
                          value={shippingInfo.province}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: TP. Hồ Chí Minh"
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label>Quận / Huyện</label>
                        <input
                          type="text"
                          name="district"
                          value={shippingInfo.district}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Quận 1"
                        />
                      </div>

                      <div className="form-group">
                        <label>Phường / Xã</label>
                        <input
                          type="text"
                          name="ward"
                          value={shippingInfo.ward}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: Phường Bến Nghé"
                        />
                      </div>

                      <div className="form-group full-width">
                        <label>Địa chỉ chi tiết (Số nhà, tên đường) *</label>
                        <input
                          type="text"
                          name="address_line"
                          value={shippingInfo.address_line}
                          onChange={handleInputChange}
                          placeholder="Ví dụ: 123 Lê Lợi, Tòa nhà Bitexco"
                          required
                        />
                      </div>

                      <div className="form-group full-width">
                        <label>Ghi chú đơn hàng (Tùy chọn)</label>
                        <textarea
                          name="notes"
                          rows={2}
                          value={shippingInfo.notes}
                          onChange={handleInputChange}
                          placeholder="Giao vào giờ hành chính, gọi trước khi giao..."
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Phương thức thanh toán */}
                <div className="zosan-checkout-card">
                  <div className="card-header">
                    <CreditCard size={20} className="card-icon" />
                    <h2>2. Phương thức thanh toán</h2>
                  </div>
                  <div className="card-body">
                    <div className="payment-options">
                      <label
                        className={`payment-option ${paymentMethod === "vietqr" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="vietqr"
                          checked={paymentMethod === "vietqr"}
                          onChange={() => setPaymentMethod("vietqr")}
                        />
                        <div className="option-info">
                          <div className="vnpay-badge-row">
                            <strong>Chuyển khoản VietQR / Quét mã QR ngân hàng</strong>
                            <span className="badge-tag is-popular">
                              Khuyên dùng • Tức thì
                            </span>
                          </div>
                          <span>
                            Tạo mã QR thanh toán động qua mọi App Ngân hàng (MB, VCB, Techcombank, MoMo, VNPay...). Tích hợp nút xác nhận thanh toán demo cập nhật doanh thu Admin ngay.
                          </span>
                        </div>
                      </label>

                      <label
                        className={`payment-option ${paymentMethod === "cod" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="cod"
                          checked={paymentMethod === "cod"}
                          onChange={() => setPaymentMethod("cod")}
                        />
                        <div className="option-info">
                          <strong>Thanh toán khi nhận hàng (COD)</strong>
                          <span>
                            Thanh toán tiền mặt trực tiếp cho nhân viên giao
                            hàng khi nhận được gói hàng.
                          </span>
                        </div>
                      </label>

                      <label
                        className={`payment-option ${paymentMethod === "vnpay" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="vnpay"
                          checked={paymentMethod === "vnpay"}
                          onChange={() => setPaymentMethod("vnpay")}
                        />
                        <div className="option-info">
                          <div className="vnpay-badge-row">
                            <strong>Cổng thanh toán VNPAY (Sandbox)</strong>
                            <span className="badge-tag">
                              Hỗ trợ QR / ATM / Visa
                            </span>
                          </div>
                          <span>
                            Chuyển tiếp đến cổng VNPAY an toàn để quét mã QR
                            ngân hàng hoặc thanh toán thẻ nội địa/quốc tế.
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Cột phải: Danh sách sản phẩm & Tóm tắt đơn hàng */}
              <div className="checkout-summary-column">
                <div className="zosan-checkout-card sticky-card">
                  <div className="card-header">
                    <ShoppingBag size={20} className="card-icon" />
                    <h2>Đơn hàng của bạn ({cartItems.length})</h2>
                  </div>

                  <div className="checkout-items-list">
                    {cartItems.map((item, idx) => {
                      const name =
                        item.product?.product_name ||
                        item.product_name ||
                        "Sản phẩm";
                      const variantName =
                        item.variant?.variant_name || item.variant_name || "";
                      const price = Number(
                        item.variant?.price ||
                          item.unit_price ||
                          item.price ||
                          0,
                      );
                      const qty = Number(item.quantity || 1);
                      const img =
                        item.product?.image_url ||
                        item.image_url ||
                        item.variant?.image_url ||
                        "";

                      return (
                        <div
                          key={item.cart_item_id || idx}
                          className="checkout-item-row"
                        >
                          <div className="item-thumbnail">
                            {img ? (
                              <img src={img} alt={name} />
                            ) : (
                              <Package size={20} />
                            )}
                            <span className="item-badge">{qty}</span>
                          </div>
                          <div className="item-details">
                            <h4>{name}</h4>
                            {variantName && <small>{variantName}</small>}
                          </div>
                          <div className="item-price">
                            {new Intl.NumberFormat("vi-VN").format(price * qty)}
                            đ
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Mã giảm giá */}
                  <div className="coupon-section">
                    <label>
                      <Tag size={15} /> Mã giảm giá (Coupon)
                    </label>
                    {appliedCoupon ? (
                      <div className="applied-coupon-pill">
                        <div>
                          <strong>{appliedCoupon.coupon_code}</strong>
                          <small>
                            {" "}
                            -
                            {new Intl.NumberFormat("vi-VN").format(
                              appliedCoupon.discount_amount,
                            )}
                            đ
                          </small>
                        </div>
                        <button type="button" onClick={handleRemoveCoupon}>
                          Gỡ
                        </button>
                      </div>
                    ) : (
                      <div className="coupon-input-group">
                        <input
                          type="text"
                          placeholder="Nhập mã ưu đãi..."
                          value={couponInput}
                          onChange={(e) =>
                            setCouponInput(e.target.value.toUpperCase())
                          }
                        />
                        <button
                          type="button"
                          disabled={couponValidating || !couponInput.trim()}
                          onClick={handleApplyCoupon}
                        >
                          {couponValidating ? (
                            <RefreshCw size={14} className="is-spinning" />
                          ) : (
                            "Áp dụng"
                          )}
                        </button>
                      </div>
                    )}

                    {!appliedCoupon && (
                      <div className="quick-coupons">
                        <span>Gợi ý mã:</span>
                        {["ZOSAN10", "GIAM50K", "CHAOMUNG"].map((c) => (
                          <button
                            type="button"
                            key={c}
                            className="quick-coupon-tag"
                            onClick={() => {
                              setCouponInput(c);
                            }}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )}

                    {couponMessage.text && (
                      <div className={`coupon-feedback ${couponMessage.type}`}>
                        {couponMessage.text}
                      </div>
                    )}
                  </div>

                  {/* Chi phí */}
                  <div className="pricing-breakdown">
                    <div className="price-row">
                      <span>Tạm tính</span>
                      <span>
                        {new Intl.NumberFormat("vi-VN").format(subtotal)}đ
                      </span>
                    </div>

                    {discountAmount > 0 && (
                      <div className="price-row discount-row">
                        <span>Giảm giá ưu đãi</span>
                        <span>
                          -
                          {new Intl.NumberFormat("vi-VN").format(
                            discountAmount,
                          )}
                          đ
                        </span>
                      </div>
                    )}

                    <div className="price-row">
                      <span>Phí vận chuyển</span>
                      <span>Miễn phí</span>
                    </div>

                    <div className="price-divider" />

                    <div className="price-row grand-total">
                      <span>Tổng thanh toán</span>
                      <strong>
                        {new Intl.NumberFormat("vi-VN").format(totalAmount)}đ
                      </strong>
                    </div>
                  </div>

                  {/* Nút đặt hàng */}
                  <button
                    type="submit"
                    className="submit-order-button"
                    disabled={submitting || cartItems.length === 0}
                  >
                    {submitting ? (
                      <>
                        <RefreshCw size={18} className="is-spinning" />
                        <span>Đang xử lý đơn hàng...</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {paymentMethod === "vietqr"
                            ? "Đặt hàng & Lấy mã QR thanh toán"
                            : paymentMethod === "vnpay"
                              ? "Thanh toán qua VNPAY"
                              : "Xác nhận đặt hàng (COD)"}
                        </span>
                        <ChevronRight size={18} />
                      </>
                    )}
                  </button>

                  <div className="trust-footer">
                    <ShieldCheck size={16} />
                    <span>
                      Bảo mật thông tin giao dịch & Hoàn tiền 100% nếu lỗi hàng
                    </span>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
