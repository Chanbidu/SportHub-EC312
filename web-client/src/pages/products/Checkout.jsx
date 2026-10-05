import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CreditCard,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Tag,
  ChevronRight,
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

  // Payment method: 'cod' | 'vnpay'
  const [paymentMethod, setPaymentMethod] = useState("cod");

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponMessage, setCouponMessage] = useState({ type: "", text: "" });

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

        const payData = await payRes.json();
        if (payRes.ok && payData.success && payData.data?.payment_url) {
          // Điều hướng trực tiếp sang VNPAY Gateway Sandbox
          window.location.href = payData.data.payment_url;
          return;
        } else {
          // Nếu lỗi VNPAY, vẫn giữ đơn hàng ở trạng thái unpaid và thông báo
          setSuccessOrder({
            ...createdOrder,
            vnpay_error:
              payData.message ||
              "Không thể tạo liên kết VNPAY, vui lòng thanh toán sau.",
          });
        }
      } else {
        // COD thành công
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
    return (
      <>
        <Header />
        <main className="zosan-checkout-page">
          <div className="zosan-checkout-container">
            <div className="zosan-checkout-success-card">
              <div className="success-icon">
                <Check size={42} />
              </div>
              <span className="zosan-checkout-eyebrow">
                ĐẶT HÀNG THÀNH CÔNG
              </span>
              <h1>Cảm ơn bạn đã đặt hàng!</h1>
              <p className="order-number-banner">
                Mã đơn hàng: <strong>#{successOrder.order_number}</strong>
              </p>
              <p className="order-desc">
                Đơn hàng của bạn đã được ghi nhận vào hệ thống và đang được xử
                lý.
                {paymentMethod === "cod"
                  ? " Bạn sẽ thanh toán khi nhận hàng."
                  : ""}
              </p>

              {successOrder.vnpay_error && (
                <div className="zosan-checkout-alert is-warning">
                  <AlertCircle size={18} />
                  <span>{successOrder.vnpay_error}</span>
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
                  <span>Phương thức thanh toán:</span>
                  <span>
                    {paymentMethod === "vnpay"
                      ? "VNPAY Sandbox (Online)"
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
                <Link to="/products" className="zosan-btn-primary">
                  Tiếp tục mua sắm
                </Link>
                <Link to="/cart" className="zosan-btn-secondary">
                  Xem lại giỏ hàng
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
                          {paymentMethod === "vnpay"
                            ? "Thanh toán qua VNPAY"
                            : "Xác nhận đặt hàng"}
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
