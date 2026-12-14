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
import OrderTrackingTimeline from "./components/OrderTrackingTimeline.jsx";
import "./components/order-phase5.css";

function formatMoney(v) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(v || 0))}đ`;
}

export default function OrderTracking() {
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get("order_number") || "");
  const [phone, setPhone] = useState(searchParams.get("phone") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    document.title = "Tra cứu đơn hàng & Vận đơn - SportHub";
  }, []);

  const handleTrack = async (e) => {
    e.preventDefault();
    setError("");
    setResult(null);

    if (!orderNumber.trim() || phone.replace(/\D+/g, "").length < 8) {
      setError("Vui lòng nhập đầy đủ Mã đơn hàng và Số điện thoại đặt hàng (tối thiểu 8 số).");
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
        setError(payload?.message || "Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại.");
        return;
      }
      setResult(payload.data.order);
    } catch {
      setError("Không thể kết nối máy chủ tra cứu lúc này. Vui lòng thử lại sau.");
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
              <ArrowLeft size={15} /> Quay lại cửa hàng
            </Link>
            <span>SportHub / Tra cứu đơn hàng &amp; CSKH</span>
          </nav>

          <header className="zosan-track-hero">
            <span className="zosan-p5-eyebrow">TRA CỨU VẬN ĐƠN 24/7</span>
            <h1>Kiểm tra tiến trình đơn hàng &amp; Bảo hành</h1>
            <p>
              Nhập Mã đơn hàng và Số điện thoại đặt hàng để theo dõi lộ trình giao hàng, nhận hàng O2O tại cụm sân hoặc kiểm tra bảo hành điện tử.
            </p>
          </header>

          <form className="zosan-track-form" onSubmit={handleTrack}>
            <div className="zosan-track-field">
              <label htmlFor="track-order-no">Mã đơn hàng hoặc Mã vận đơn *</label>
              <input
                id="track-order-no"
                type="text"
                placeholder="Ví dụ: ZS2026... hoặc ZSN-2026..."
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                required
              />
            </div>

            <div className="zosan-track-field">
              <label htmlFor="track-phone">Số điện thoại đặt hàng *</label>
              <input
                id="track-phone"
                type="tel"
                placeholder="Ví dụ: 0912345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="zosan-track-submit" disabled={loading}>
              {loading ? <RefreshCw size={17} className="zosan-p5-spin" /> : <Search size={17} />}
              <span>{loading ? "Đang tra cứu..." : "Tra cứu ngay"}</span>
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
                  <span className="zosan-p5-eyebrow">KẾT QUẢ TRA CỨU</span>
                  <h2>Đơn hàng #{result.order_number}</h2>
                  <p>
                    Người nhận: <strong>{result.shipping_recipient_name}</strong> ({result.shipping_phone_masked}) ·{" "}
                    {result.shipping_province}
                  </p>
                </div>
                <div className="zosan-track-total">
                  <span>Tổng thanh toán</span>
                  <strong>{formatMoney(result.total_amount)}</strong>
                  <small>
                    {result.payment_status === "paid" ? "✓ Đã thanh toán" : "Chưa thanh toán / COD"}
                  </small>
                </div>
              </div>

              <OrderTrackingTimeline order={result} />

              {Array.isArray(result.items) && result.items.length > 0 && (
                <div className="zosan-track-items">
                  <h3>
                    <ShoppingBag size={16} /> Sản phẩm trong đơn ({result.items.length})
                  </h3>
                  <div className="zosan-track-items-list">
                    {result.items.map((it, idx) => (
                      <div key={it.order_item_id ?? idx} className="zosan-track-item-row">
                        <Package size={18} />
                        <div>
                          <strong>{it.product_name}</strong>
                          <span>
                            {it.variant_name ? `${it.variant_name} · ` : ""}SL: {it.quantity}
                          </span>
                        </div>
                        <strong>{formatMoney(it.total_amount)}</strong>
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
                <strong>Lịch sử đơn hàng của tôi</strong>
                <p>Xem toàn bộ đơn đã đặt, thanh toán lại hoặc gửi yêu cầu đổi trả/bảo hành.</p>
              </div>
            </Link>

            <Link to="/about?tab=doi-tra" className="zosan-track-cskh-card">
              <RotateCcw size={22} />
              <div>
                <strong>Chính sách Đổi trả 30 ngày</strong>
                <p>Hỗ trợ đổi size miễn phí, bảo hành khung vợt &amp; hoàn tiền 200% nếu phát hiện hàng giả.</p>
              </div>
            </Link>

            <Link to="/about?tab=CSKH" className="zosan-track-cskh-card">
              <Headphones size={22} />
              <div>
                <strong>Tổng đài CSKH 0945 669 525</strong>
                <p>
                  <Phone size={12} style={{ verticalAlign: "middle" }} /> 08:00 – 22:00 hàng ngày · Hoặc bấm nút Hỗ trợ 24/7 góc phải.
                </p>
              </div>
            </Link>
          </section>

          <p className="zosan-track-security-note">
            <ShieldCheck size={15} /> Thông tin số điện thoại và địa chỉ chi tiết được tự động ẩn bớt khi tra cứu công khai để bảo vệ quyền riêng tư của bạn.
          </p>
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
