import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, LocateFixed, MapPin, Search, ShieldCheck, Trophy, X } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import "./courts.css";

const API = "/api";
const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "short" });
const money = new Intl.NumberFormat("vi-VN");
const dateValue = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export default function Courts() {
  const [courts, setCourts] = useState([]);
  const [areas, setAreas] = useState([]);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [sport, setSport] = useState("");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState(dateValue(new Date()));
  const [location, setLocation] = useState(null);
  const [radius, setRadius] = useState("20");
  const [slots, setSlots] = useState([]);
  const [selectedCourt, setSelectedCourt] = useState(null);
  const [payment, setPayment] = useState(null);
  const [paymentVisible, setPaymentVisible] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [slotLoading, setSlotLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAreas = useCallback(async () => {
    try {
      const response = await fetch(`${API}/courts/areas`);
      const result = await response.json();
      if (result.success) setAreas(result.data || []);
    } catch { /* Court listing remains usable if area suggestions are unavailable. */ }
  }, []);

  const loadCourts = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (province) params.set("province", province);
    if (district) params.set("district", district);
    if (sport) params.set("court_type", sport);
    if (query.trim()) params.set("search", query.trim());
    if (location) {
      params.set("latitude", String(location.latitude));
      params.set("longitude", String(location.longitude));
      params.set("radius_km", radius);
    }
    try {
      const response = await fetch(`${API}/courts?${params}`);
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không tải được danh sách sân.");
      setCourts(result.data || []);
    } catch (err) {
      setError(err.message || "Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }, [province, district, sport, query, location, radius]);

  useEffect(() => { loadAreas(); }, [loadAreas]);
  useEffect(() => { loadCourts(); }, [loadCourts]);

  useEffect(() => {
    if (!selectedCourt) return;
    let active = true;
    setSlotLoading(true);
    fetch(`${API}/courts/${selectedCourt.court_id}/slots?date=${date}`)
      .then((response) => response.json())
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.message || "Không tải được khung giờ.");
        setSlots(result.data || []);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setSlotLoading(false); });
    return () => { active = false; };
  }, [selectedCourt, date]);

  useEffect(() => {
    if (!payment) return undefined;
    const poll = async () => {
      try {
        const response = await fetch(`${API}/bookings/${payment.booking_id}/payment`, { credentials: "include" });
        const result = await response.json();
        if (result.success) {
          setPaymentStatus(result.data);
          if (result.data.payment_status === "paid") setNotice("Thanh toán đã xác nhận. Biên nhận đã được gửi đến email tài khoản của bạn.");
          else if (["expired", "cancelled"].includes(result.data.booking_status)) setNotice("Thời gian giữ chỗ đã hết. Bạn có thể chọn lại khung giờ.");
        }
      } catch { /* Keep QR visible during temporary connection loss. */ }
    };
    poll();
    const timer = setInterval(poll, 4000);
    return () => clearInterval(timer);
  }, [payment]);

  const sports = useMemo(() => [...new Set(courts.map((court) => court.court_type).filter(Boolean))], [courts]);
  const districts = useMemo(() => [...new Set(areas.filter((area) => !province || area.province === province).map((area) => area.district).filter(Boolean))], [areas, province]);
  const provinces = useMemo(() => [...new Set(areas.map((area) => area.province).filter(Boolean))], [areas]);
  const dateChoices = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const value = new Date(); value.setDate(value.getDate() + index);
    return { value: dateValue(value), label: index === 0 ? "Hôm nay" : index === 1 ? "Ngày mai" : weekday.format(value) };
  }), []);

  const requestLocation = () => {
    setError("");
    if (!navigator.geolocation) { setError("Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể lọc theo khu vực."); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setLocation({ latitude: coords.latitude, longitude: coords.longitude }),
      () => setError("Không lấy được vị trí. Hãy lọc sân theo khu vực."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
  };

  const selectCourt = (court) => {
    setSelectedCourt(court);
    setSlots([]);
    setPayment(null);
    setPaymentVisible(true);
    setPaymentStatus(null);
    setNotice("");
    setError("");
  };

  const bookSlot = async (slot) => {
    setBookingBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${API}/bookings`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ court_id: selectedCourt.court_id, date, start_time: slot.start_time.slice(11, 16) }),
      });
      const result = await response.json();
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }));
        throw new Error("Vui lòng đăng nhập để đặt sân.");
      }
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể đặt sân.");
      setPayment(result.data); setPaymentVisible(true); setPaymentStatus({ booking_status: "pending", payment_status: "pending" });
      setNotice(result.data.qr_url ? "Đã giữ sân trong 15 phút. Quét mã QR bằng ứng dụng ngân hàng để thanh toán." : "Đã giữ sân trong 15 phút. Tài khoản nhận QR chưa được cấu hình cho môi trường này.");
    } catch (err) { setError(err.message || "Không thể tạo booking."); }
    finally { setBookingBusy(false); }
  };

  const closePayment = () => setPaymentVisible(false);

  return (
    <>
      <Header />
      <main className="court-page">
        <section className="court-hero">
          <div className="court-hero-content">
            <span className="court-eyebrow"><Trophy size={15} /> SPORT HUB · O2O</span>
            <h1>Tìm sân. Chọn giờ.<br /><span>Sẵn sàng thi đấu.</span></h1>
            <p>Khám phá sân thể thao gần bạn và giữ chỗ chỉ trong vài bước.</p>
            <div className="court-hero-note"><ShieldCheck size={17} /> Slot được giữ 15 phút trong khi bạn thanh toán</div>
          </div>
          <div className="court-hero-orb court-hero-orb-one" /><div className="court-hero-orb court-hero-orb-two" />
        </section>

        <section className="court-content">
          <div className="court-search-panel">
            <label className="court-search-field"><span>Khu vực</span>
              <select value={province} onChange={(event) => { setProvince(event.target.value); setDistrict(""); }}>
                <option value="">Tất cả tỉnh/thành</option>{provinces.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="court-search-field"><span>Quận / huyện</span>
              <select value={district} onChange={(event) => setDistrict(event.target.value)} disabled={!districts.length}>
                <option value="">Tất cả khu vực</option>{districts.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="court-search-field"><span>Môn thể thao</span>
              <select value={sport} onChange={(event) => setSport(event.target.value)}>
                <option value="">Tất cả môn</option>{sports.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="court-search-field court-search-keyword"><span>Tìm sân</span>
              <span className="court-input-wrap"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tên sân, địa chỉ..." /></span>
            </label>
            <div className="court-search-actions">
              {location && <label className="court-radius"><span>Bán kính</span><select value={radius} onChange={(event) => setRadius(event.target.value)}><option value="5">5 km</option><option value="10">10 km</option><option value="20">20 km</option><option value="50">50 km</option></select></label>}
              <button className={`court-location-button ${location ? "is-active" : ""}`} onClick={() => location ? setLocation(null) : requestLocation()}><LocateFixed size={17} />{location ? "Đang dùng GPS" : "Gần tôi"}</button>
            </div>
          </div>

          {error && <div className="court-alert court-alert-error">{error}</div>}
          {notice && !payment && <div className="court-alert court-alert-success">{notice}</div>}
          {payment && !paymentVisible && <button className="court-resume-payment" onClick={() => setPaymentVisible(true)}>Tiếp tục thanh toán · {money.format(payment.amount)} ₫ <ArrowRight size={15} /></button>}

          <div className="court-section-heading">
            <div><span className="court-eyebrow court-eyebrow-dark">LỰA CHỌN CỦA BẠN</span><h2>Sân đang hoạt động</h2></div>
            <span className="court-results-count">{loading ? "Đang tìm sân..." : `${courts.length} sân phù hợp`}</span>
          </div>

          {loading ? <div className="court-loading"><span className="court-spinner" />Đang tải danh sách sân...</div> : courts.length === 0 ? (
            <div className="court-empty"><div className="court-empty-icon"><MapPin size={24} /></div><h3>Chưa có sân phù hợp</h3><p>Thử đổi khu vực hoặc môn thể thao. Danh sách sẽ hiển thị khi có dữ liệu sân được thêm vào hệ thống.</p></div>
          ) : <div className="court-grid">{courts.map((court) => (
            <article className="court-listing-card" key={court.court_id}>
              <div className="court-card-image" style={court.image_url ? { backgroundImage: `url("${court.image_url}")` } : undefined}>
                {!court.image_url && <div className="court-card-image-placeholder"><Trophy size={38} /></div>}
                <span className="court-sport-tag">{court.court_type}</span>
                {court.distance_km !== null && <span className="court-distance"><LocateFixed size={13} />{court.distance_km} km</span>}
              </div>
              <div className="court-card-body">
                <div className="court-card-topline"><h3>{court.court_name}</h3><span className="court-open-tag">Đang nhận đặt</span></div>
                <p className="court-address"><MapPin size={15} />{[court.address_line, court.district, court.province].filter(Boolean).join(", ") || "Đang cập nhật địa chỉ"}</p>
                {court.description && <p className="court-description">{court.description}</p>}
                <div className="court-card-footer"><strong>{money.format(court.price_per_hour)} ₫<small>/ giờ</small></strong><button onClick={() => selectCourt(court)}>Chọn giờ <ArrowRight size={16} /></button></div>
              </div>
            </article>
          ))}</div>}
        </section>
      </main>
      <Footer />

      {selectedCourt && !payment && <div className="court-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedCourt(null); }}>
        <section className="court-booking-modal" aria-labelledby="court-booking-title">
          <button className="court-modal-close" onClick={() => setSelectedCourt(null)} aria-label="Đóng"><X size={20} /></button>
          <span className="court-eyebrow court-eyebrow-dark">CHỌN LỊCH THI ĐẤU</span><h2 id="court-booking-title">{selectedCourt.court_name}</h2>
          <p className="court-address"><MapPin size={15} />{[selectedCourt.address_line, selectedCourt.district, selectedCourt.province].filter(Boolean).join(", ")}</p>
          <label className="court-date-label"><CalendarDays size={17} /> Chọn ngày
            <select value={date} onChange={(event) => setDate(event.target.value)}>{dateChoices.map((item) => <option key={item.value} value={item.value}>{item.label} · {new Date(`${item.value}T00:00:00`).toLocaleDateString("vi-VN")}</option>)}</select>
          </label>
          <div className="court-slot-title"><Clock3 size={17} /> Khung giờ một tiếng <span>{money.format(selectedCourt.price_per_hour)} ₫/giờ</span></div>
          {slotLoading ? <div className="court-loading"><span className="court-spinner" />Đang kiểm tra lịch trống...</div> : slots.length === 0 ? <div className="court-slots-empty">Sân chưa có lịch hoạt động cho ngày này.</div> : <div className="court-slot-grid">{slots.map((slot) => <button key={slot.start_time} disabled={!slot.available || bookingBusy} className={`court-slot ${slot.available ? "is-free" : "is-busy"}`} onClick={() => bookSlot(slot)}>{slot.start_time.slice(11, 16)} – {slot.end_time.slice(11, 16)}<small>{slot.available ? "Còn trống" : "Đã đặt"}</small></button>)}</div>}
          {error && <div className="court-alert court-alert-error">{error}</div>}
        </section>
      </div>}

      {payment && paymentVisible && <div className="court-modal-backdrop"><section className="court-payment-modal" aria-labelledby="court-payment-title">
        <button className="court-modal-close" onClick={closePayment} aria-label="Đóng"><X size={20} /></button>
        <div className="court-payment-icon"><CheckCircle2 size={26} /></div>
        <span className="court-eyebrow court-eyebrow-dark">GIỮ SÂN THÀNH CÔNG</span><h2 id="court-payment-title">Hoàn tất thanh toán</h2>
        <p className="court-payment-intro">Quét QR bằng ứng dụng ngân hàng. Hệ thống tự xác nhận khi nhận được khoản chuyển hợp lệ.</p>
        {payment.qr_url ? <img className="court-payment-qr" src={payment.qr_url} alt="Mã QR thanh toán đặt sân" /> : <div className="court-qr-placeholder">QR sẽ hiển thị sau khi cấu hình tài khoản ngân hàng nhận.</div>}
        <div className="court-payment-details">
          <div><span>Số tiền</span><strong>{money.format(payment.amount)} ₫</strong></div>
          <div><span>Ngân hàng</span><strong>{payment.bank_name || payment.bank_code || "Chưa cấu hình"}</strong></div>
          <div><span>Số tài khoản</span><strong>{payment.bank_account || "Chưa cấu hình"}</strong></div>
          <div><span>Chủ tài khoản</span><strong>{payment.account_holder || "Chưa cấu hình"}</strong></div>
          <div><span>Nội dung chuyển khoản</span><strong className="court-transfer-code">{payment.transfer_code}</strong></div>
        </div>
        <div className={`court-payment-status ${paymentStatus?.payment_status === "paid" ? "is-paid" : ""}`}><span className="court-status-pulse" />{paymentStatus?.payment_status === "paid" ? "Đã thanh toán · Đang gửi email biên nhận" : "Đang chờ xác nhận giao dịch tự động"}</div>
        <p className="court-payment-expiry">Giữ chỗ đến {new Date(payment.expires_at.replace(" ", "T") + "+07:00").toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}. Không đóng trang trong khi chờ xác nhận.</p>
        {notice && <div className="court-alert court-alert-success">{notice}</div>}
        <button className="court-payment-done" onClick={closePayment}>Đóng</button>
      </section></div>}
    </>
  );
}
