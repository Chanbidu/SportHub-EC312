import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Headphones,
  Package,
  PackageSearch,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import OrderTrackingTimeline from "./components/OrderTrackingTimeline.jsx";
import "./components/order-phase5.css";

function formatMoney(v, locale = "vi-VN") {
  return `${new Intl.NumberFormat(locale).format(Number(v || 0))}₫`;
}

export default function OrderTracking() {
  const { isEn, locale, tr } = useLanguage();
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get("order_number") || "");
  const [phone, setPhone] = useState(searchParams.get("phone") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    document.title = isEn
      ? "Order & Shipment Tracking - SportHub"
      : "Tra cứu đơn hàng & Vận đơn - SportHub";
  }, [isEn]);

  const handleTrack = async (e) => {
    e.preventDefault();
    setError("");
    setResult(null);

    if (!orderNumber.trim() || phone.replace(/\D+/g, "").length < 8) {
      setError(
        tr(
          "Vui lòng nhập đầy đủ Mã đơn hàng và Số điện thoại đặt hàng (tối thiểu 8 số).",
          "Please enter both the Order Number and Phone Number (at least 8 digits).",
        ),
      );
      return;
    }

    setLoading(true);
    try {
      const qs = new URLSearchParams({
        order_number: orderNumber.trim(),
        phone: phone.trim(),
      });
      const res = await fetch(`/api/orders/track?${qs.toString()}`, {
        headers: { Accept: "application/json" },
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || payload?.success === false || !payload?.data?.order) {
        setError(
          payload?.message ||
            tr(
              "Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại.",
              "No order matched that order number and phone number.",
            ),
        );
        return;
      }
      setResult(payload.data.order);
    } catch {
      setError(
        tr(
          "Không thể kết nối máy chủ tra cứu lúc này. Vui lòng thử lại sau.",
          "Unable to reach the tracking service right now. Please try again later.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header />
      <main className="zosan-track-page">
        <div className="zosan-track-container">
          <nav className="zosan-track-nav">
            <Link to="/products">
              <ArrowLeft size={15} /> {tr("Quay lại cửa hàng", "Back to store")}
            </Link>
            <span>
              {tr("SportHub / Tra cứu đơn hàng & CSKH", "SportHub / Order Tracking & Support")}
            </span>
          </nav>

          <header className="zosan-track-hero">
            <span className="zosan-p5-eyebrow">
              {tr("TRA CỨU VẬN ĐƠN 24/7", "24/7 SHIPMENT TRACKING")}
            </span>
            <h1>
              {tr(
                "Kiểm tra tiến trình đơn hàng & Bảo hành",
                "Track Your Order & E-Warranty",
              )}
            </h1>
            <p>
              {tr(
                "Nhập Mã đơn hàng và Số điện thoại đặt hàng để theo dõi lộ trình giao hàng, nhận hàng O2O tại cụm sân hoặc kiểm tra bảo hành điện tử.",
                "Enter your Order Number and Phone Number to track shipping progress, O2O court pickup readiness, or e-warranty coverage.",
              )}
            </p>
          </header>

          <form className="zosan-track-form" onSubmit={handleTrack}>
            <div className="zosan-track-field">
              <label htmlFor="track-order-no">
                {tr("Mã đơn hàng hoặc Mã vận đơn *", "Order or Tracking Number *")}
              </label>
              <input
                id="track-order-no"
                type="text"
                placeholder={tr(
                  "Ví dụ: ZS2026... hoặc ZSN-2026...",
                  "e.g. ZS2026... or ZSN-2026...",
                )}
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                required
              />
            </div>

            <div className="zosan-track-field">
              <label htmlFor="track-phone">
                {tr("Số điện thoại đặt hàng *", "Order Phone Number *")}
              </label>
              <input
                id="track-phone"
                type="tel"
                placeholder={tr("Ví dụ: 0912345678", "e.g. 0912345678")}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="zosan-track-submit" disabled={loading}>
              {loading ? <RefreshCw size={17} className="zosan-p5-spin" /> : <Search size={17} />}
              <span>
                {loading
                  ? tr("Đang tra cứu...", "Tracking...")
                  : tr("Tra cứu ngay", "Track Now")}
              </span>
            </button>
          </form>

          {error && (
            <div className="zosan-track-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <section className="zosan-track-result">
              <div className="zosan-track-result-top">
                <div>
                  <span className="zosan-p5-eyebrow">
                    {tr("KẾT QUẢ TRA CỨU", "TRACKING RESULT")}
                  </span>
                  <h2>
                    {tr("Đơn hàng", "Order")} #{result.order_number}
                  </h2>
                  <p>
                    {tr("Người nhận:", "Recipient:")}{" "}
                    <strong>{result.shipping_recipient_name}</strong> ({result.shipping_phone_masked}) ·{" "}
                    {result.shipping_province}
                  </p>
                </div>
                <div className="zosan-track-total">
                  <span>{tr("Tổng thanh toán", "Total amount")}</span>
                  <strong>{formatMoney(result.total_amount, locale)}</strong>
                  <small>
                    {result.payment_status === "paid"
                      ? tr("✓ Đã thanh toán", "✓ Paid")
                      : tr("Chưa thanh toán / COD", "Unpaid / COD")}
                  </small>
                </div>
              </div>

              <OrderTrackingTimeline order={result} />

              {Array.isArray(result.items) && result.items.length > 0 && (
                <div className="zosan-track-items">
                  <h3>
                    <ShoppingBag size={16} />{" "}
                    {tr("Sản phẩm trong đơn", "Items in order")} ({result.items.length})
                  </h3>
                  <div className="zosan-track-items-list">
                    {result.items.map((it, idx) => (
                      <div key={it.order_item_id ?? idx} className="zosan-track-item-row">
                        <Package size={18} />
                        <div>
                          <strong>{it.product_name}</strong>
                          <span>
                            {it.variant_name ? `${it.variant_name} · ` : ""}
                            {tr("SL:", "Qty:")} {it.quantity}
                          </span>
                        </div>
                        <strong>{formatMoney(it.total_amount, locale)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Quick CSKH Hub Cards */}
          <section className="zosan-track-cskh-grid">
            <Link to="/orders" className="zosan-track-cskh-card">
              <PackageSearch size={22} />
              <div>
                <strong>{tr("Lịch sử đơn hàng của tôi", "My Order History")}</strong>
                <p>
                  {tr(
                    "Xem toàn bộ đơn đã đặt, thanh toán lại hoặc gửi yêu cầu đổi trả/bảo hành.",
                    "View all orders, retry payment, or submit return and warranty requests.",
                  )}
                </p>
              </div>
            </Link>

            <Link to="/about?tab=doi-tra" className="zosan-track-cskh-card">
              <RotateCcw size={22} />
              <div>
                <strong>{tr("Chính sách Đổi trả 30 ngày", "30-Day Return Policy")}</strong>
                <p>
                  {tr(
                    "Hỗ trợ đổi size miễn phí, bảo hành khung vợt & hoàn tiền 200% nếu phát hiện hàng giả.",
                    "Free size exchanges, racket frame warranty & 200% authenticity guarantee.",
                  )}
                </p>
              </div>
            </Link>

            <Link to="/about?tab=CSKH" className="zosan-track-cskh-card">
              <Headphones size={22} />
              <div>
                <strong>
                  {tr("Tổng đài CSKH 0945 669 525", "Support Hotline 0945 669 525")}
                </strong>
                <p>
                  <Phone size={12} style={{ verticalAlign: "middle" }} />{" "}
                  {tr(
                    "08:00 – 22:00 hàng ngày · Hoặc bấm nút Hỗ trợ 24/7 góc phải.",
                    "08:00 – 22:00 daily · Or tap the 24/7 Support button at the bottom right.",
                  )}
                </p>
              </div>
            </Link>
          </section>

          <p className="zosan-track-security-note">
            <ShieldCheck size={15} />{" "}
            {tr(
              "Thông tin số điện thoại và địa chỉ chi tiết được tự động ẩn bớt khi tra cứu công khai để bảo vệ quyền riêng tư của bạn.",
              "Phone numbers and detailed street addresses are automatically masked in public tracking to protect your privacy.",
            )}
          </p>
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
