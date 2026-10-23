import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, CreditCard, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import "./courts.css";
import "./court-booking-details.css";

const money = new Intl.NumberFormat("vi-VN");

export default function CourtBookingDetails() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const courtId = params.get("court_id");
  const date = params.get("date") || "";
  const startTime = params.get("start_time") || "";
  const durationHours = Math.max(1, Math.min(12, Number(params.get("duration_hours") || 1)));
  const endTime = `${String((Number(startTime.slice(0, 2)) + durationHours) % 24).padStart(2, "0")}:00`;
  const [court, setCourt] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", note: "" });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [payment, setPayment] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState(null);

  useEffect(() => {
    if (!courtId || !date || !startTime) {
      setError("Thiếu thông tin sân hoặc khung giờ. Hãy chọn sân và giờ đặt lại.");
      setLoading(false);
      return;
    }
    let active = true;
    Promise.all([
      fetch(`/api/courts/${encodeURIComponent(courtId)}`).then((res) => res.json()),
      fetch("/api/auth/me", { credentials: "include", headers: { Accept: "application/json" } }).then((res) => res.json()).catch(() => null),
    ]).then(([courtResult, userResult]) => {
      if (!active) return;
      if (!courtResult?.success) throw new Error(courtResult?.message || "Không tải được thông tin sân.");
      setCourt(courtResult.data);
      const user = userResult?.data?.user;
      if (user) setForm((prev) => ({
        ...prev,
        name: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.full_name || user.name || "",
        email: user.email || "",
        phone: user.phone_number || user.phone || "",
      }));
    }).catch((err) => { if (active) setError(err.message || "Không tải được thông tin đặt sân."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courtId, date, startTime]);

  useEffect(() => {
    if (!payment?.booking_id) return undefined;
    const check = async () => {
      try {
        const response = await fetch(`/api/bookings/${payment.booking_id}/payment`, { credentials: "include" });
        const result = await response.json();
        if (result.success) setPaymentStatus(result.data);
      } catch { /* Keep the payment details visible during temporary network issues. */ }
    };
    check();
    const timer = setInterval(check, 4000);
    return () => clearInterval(timer);
  }, [payment]);

  const formattedDate = useMemo(() => date ? new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "", [date]);
  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ court_id: Number(courtId), date, start_time: startTime, duration_hours: durationHours, customer_name: form.name.trim(), customer_email: form.email.trim(), customer_phone: form.phone.trim(), customer_note: form.note.trim() }),
      });
      const result = await response.json();
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }));
        throw new Error("Vui lòng đăng nhập để xác nhận đặt sân.");
      }
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể tạo đặt sân.");
      setPayment(result.data);
    } catch (err) { setError(err.message || "Không thể tạo đặt sân."); }
    finally { setSubmitting(false); }
  };

  return <>
    <Header />
    <main className="court-checkout-page">
      <div className="court-checkout-container">
        <section className="court-checkout-banner">
          <button className="court-checkout-back" onClick={() => navigate(-1)}><ArrowLeft size={17} /> Quay lại chọn sân</button>
          <div className="court-checkout-heading"><span className="court-eyebrow">SPORT HUB · ĐẶT SÂN</span><h1>Chi tiết đặt sân</h1><p>Kiểm tra lịch đã chọn và điền thông tin liên hệ để tiếp tục.</p></div>
          <div className="court-checkout-orb" aria-hidden="true" />
        </section>
        {error && <div className="court-alert court-alert-error">{error}</div>}
        {loading ? <div className="court-loading"><span className="court-spinner" />Đang tải thông tin...</div> : <div className="court-checkout-layout">
          <section className="court-checkout-panel">
            <div className="court-checkout-panel-title"><UserRound size={19} /><div><h2>Thông tin người đặt</h2><p>Thông tin này được lưu cùng yêu cầu đặt sân.</p></div></div>
            <form onSubmit={submit} className="court-customer-form">
              <label>Họ và tên<input autoComplete="name" required minLength={2} maxLength={150} value={form.name} onChange={update("name")} placeholder="Nguyễn Văn An" /></label>
              <div className="court-customer-form-row">
                <label>Email<input type="email" autoComplete="email" required maxLength={255} value={form.email} onChange={update("email")} placeholder="email@example.com" /></label>
                <label>Số điện thoại<input type="tel" autoComplete="tel" required minLength={8} maxLength={30} value={form.phone} onChange={update("phone")} placeholder="09xx xxx xxx" /></label>
              </div>
              <label>Ghi chú cho sân <span className="court-optional">(không bắt buộc)</span><textarea maxLength={1000} rows={3} value={form.note} onChange={update("note")} placeholder="Yêu cầu thêm về buổi chơi..." /></label>
              <div className="court-booking-privacy"><ShieldCheck size={17} /> Khung giờ chỉ được giữ trong 15 phút sau khi xác nhận và tạo mã thanh toán.</div>
              {!payment && <button className="court-submit-booking" type="submit" disabled={submitting || loading || !court}>{submitting ? "Đang xác nhận..." : <>Xác nhận đặt sân và thanh toán <CreditCard size={18} /></>}</button>}
            </form>
          </section>
          <aside className="court-checkout-panel court-reservation-summary">
            <h2>Tóm tắt đặt sân</h2>
            {court && <><div className="court-summary-name">{court.image_url && <img src={court.image_url} alt="" />}<div><strong>{court.court_name}</strong><span>{court.court_type}</span></div></div>
              <div className="court-summary-line"><MapPin size={16} /><span>{[court.address_line, court.district, court.province].filter(Boolean).join(", ")}</span></div></>}
            <div className="court-summary-line"><CalendarDays size={16} /><span>{formattedDate}</span></div>
            <div className="court-summary-line"><Clock3 size={16} /><span>{startTime} – {endTime} · {durationHours} giờ</span></div>
            {court && <div className="court-summary-total"><span>Tổng tiền · {durationHours} giờ</span><strong>{money.format(court.price_per_hour * durationHours)} ₫</strong></div>}
          </aside>
        </div>}
      </div>
    </main>
    <Footer />
    {payment && <div className="court-modal-backdrop"><section className="court-payment-modal" aria-labelledby="court-payment-title">
      <div className="court-payment-icon"><CheckCircle2 size={26} /></div><span className="court-eyebrow court-eyebrow-dark">GIỮ SÂN THÀNH CÔNG</span><h2 id="court-payment-title">Hoàn tất thanh toán</h2>
      <p className="court-payment-intro">Quét QR bằng ứng dụng ngân hàng. Hệ thống tự xác nhận khi nhận được khoản chuyển hợp lệ.</p>
      {payment.qr_url ? <img className="court-payment-qr" src={payment.qr_url} alt="Mã QR thanh toán đặt sân" /> : <div className="court-qr-placeholder">QR sẽ hiển thị sau khi cấu hình tài khoản ngân hàng nhận.</div>}
      <div className="court-payment-details"><div><span>Số tiền</span><strong>{money.format(payment.amount)} ₫</strong></div><div><span>Số tài khoản</span><strong>{payment.bank_account || "Chưa cấu hình"}</strong></div><div><span>Chủ tài khoản</span><strong>{payment.account_holder || "Chưa cấu hình"}</strong></div><div><span>Nội dung chuyển khoản</span><strong className="court-transfer-code">{payment.transfer_code}</strong></div></div>
      <div className={`court-payment-status ${paymentStatus?.payment_status === "paid" ? "is-paid" : ""}`}><span className="court-status-pulse" />{paymentStatus?.payment_status === "paid" ? "Đã thanh toán · Biên nhận đã được gửi" : "Đang chờ xác nhận giao dịch tự động"}</div>
      <p className="court-payment-expiry">Khung giờ được giữ đến {new Date(payment.expires_at.replace(" ", "T") + "+07:00").toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}.</p>
    </section></div>}
  </>;
}
