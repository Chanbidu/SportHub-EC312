import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, ExternalLink, LocateFixed, MapPin, Search, ShieldCheck, Trophy, X } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import CourtSelect from "./CourtSelect.jsx";
import CourtDatePicker from "./CourtDatePicker.jsx";
import { VIETNAM_REGIONS } from "./vietnamLocations.js";
import "./courts.css";

const API = "/api";
const BOOKING_SPORTS = ["Pickleball", "Cầu lông", "Tennis", "Bóng đá"];
const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";
const vietnamDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VIETNAM_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
const money = new Intl.NumberFormat("vi-VN");
const vietnamToday = () => {
  const parts = Object.fromEntries(vietnamDateFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const safeCssUrl = (raw) => {
  const value = String(raw || "").trim();
  if (!value || /[\r\n"'()\\]/.test(value)) return "";
  if (value.startsWith("/") || /^https?:\/\//i.test(value)) return value;
  return "";
};

export default function Courts() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    document.title = "Đặt sân thể thao - SportHub";
  }, []);
  const [courts, setCourts] = useState([]);
  const [areas, setAreas] = useState([]);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [sport, setSport] = useState("");
  const [query, setQuery] = useState("");
  const [today, setToday] = useState(vietnamToday);
  const [date, setDate] = useState(vietnamToday);
  const [location, setLocation] = useState(null);
  const [radius, setRadius] = useState("20");
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [durationHours, setDurationHours] = useState(1);
  const [selectedCourt, setSelectedCourt] = useState(null);
  const [courtDetails, setCourtDetails] = useState(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [payment, setPayment] = useState(null);
  const [paymentVisible, setPaymentVisible] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [slotLoading, setSlotLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const refreshVietnamDate = () => setToday(vietnamToday());
    const timer = setInterval(refreshVietnamDate, 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (date < today) {
      setDate(today);
      setSelectedSlot(null);
    }
  }, [date, today]);

  const loadAreas = useCallback(async (signal) => {
    try {
      const response = await fetch(`${API}/courts/areas`, { signal });
      const result = await response.json();
      if (!signal?.aborted && result.success) setAreas(result.data || []);
    } catch { /* Court listing remains usable if area suggestions are unavailable. */ }
  }, []);

  const loadCourts = useCallback(async (signal) => {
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
      const response = await fetch(`${API}/courts?${params}`, { signal });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không tải được danh sách sân.");
      if (!signal?.aborted) setCourts(result.data || []);
    } catch (err) {
      if (!signal?.aborted) setError(err.message || "Không thể kết nối máy chủ.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [province, district, sport, query, location, radius]);

  useEffect(() => { const controller = new AbortController(); loadAreas(controller.signal); return () => controller.abort(); }, [loadAreas]);
  useEffect(() => { const controller = new AbortController(); loadCourts(controller.signal); return () => controller.abort(); }, [loadCourts]);

  // Auto-open court booking modal when navigated via ?court_id=X (& optional ?date=YYYY-MM-DD)
  useEffect(() => {
    const requestedId = Number(searchParams.get("court_id"));
    if (!requestedId || loading) return;
    const requestedDate = searchParams.get("date");
    const match = courts.find((c) => Number(c.court_id) === requestedId);
    if (match) {
      if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate >= today) {
        setDate(requestedDate);
      }
      setSelectedCourt(match);
      const next = new URLSearchParams(searchParams);
      next.delete("court_id");
      next.delete("date");
      setSearchParams(next, { replace: true });
      return;
    }
    if (province || district || sport || query || location) {
      setProvince("");
      setDistrict("");
      setSport("");
      setQuery("");
      setLocation(null);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete("court_id");
    next.delete("date");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, loading, courts, today, province, district, sport, query, location]);

  useEffect(() => {
    if (!selectedCourt) return;
    let active = true;
    const controller = new AbortController();
    setSlotLoading(true);
    setError("");
    setSlots([]);
    setSelectedSlot(null);
    fetch(`${API}/courts/${selectedCourt.court_id}/slots?date=${date}&duration_hours=${durationHours}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Không tải được khung giờ.");
        return result;
      })
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.message || "Không tải được khung giờ.");
        setSlots(result.data || []);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setSlotLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [selectedCourt, date, durationHours]);

  useEffect(() => {
    if (!selectedCourt) { setCourtDetails(null); return undefined; }
    let active = true;
    setCourtDetails(null);
    setDetailLoading(true);
    fetch(`${API}/courts/${selectedCourt.court_id}`)
      .then((response) => response.json())
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.message || "Không tải được thông tin sân.");
        setCourtDetails(result.data);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedCourt]);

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

  const districts = useMemo(() => [...new Set(areas
    .filter((area) => !province || area.province === province)
    .map((area) => area.district)
    .filter(Boolean))], [areas, province]);
  const suggestedCourts = useMemo(() => {
    if (!selectedCourt) return [];
    return courts.filter((court) => court.court_id !== selectedCourt.court_id)
      .sort((a, b) => {
        const relevance = (court) => Number(Boolean(selectedCourt.province) && court.province === selectedCourt.province) * 2
          + Number(court.court_type === selectedCourt.court_type);
        return relevance(b) - relevance(a) || a.court_name.localeCompare(b.court_name, "vi");
      })
      .slice(0, 3);
  }, [courts, selectedCourt]);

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
    setCourtDetails(null);
    setGalleryIndex(0);
    setSlots([]);
    setSelectedSlot(null);
    setDurationHours(1);
    setPayment(null);
    setPaymentVisible(true);
    setPaymentStatus(null);
    setNotice("");
    setError("");
  };

  const closePayment = () => setPaymentVisible(false);

  return (
    <div className="courts-route">
      <Header />
      <main className="court-page">
        <section className="court-hero">
          <div className="court-hero-inner">
            <div className="court-hero-content">
              <span className="court-eyebrow">
                <Trophy size={13} /> HỆ THỐNG ĐẶT SÂN SPORTHUB
              </span>
              <h1>
                TÌM SÂN. CHỌN GIỜ.
                <br />
                <span>SẴN SÀNG THI ĐẤU.</span>
              </h1>
              <p>
                Khám phá hệ thống cụm sân liên kết chuẩn thi đấu gần bạn, kiểm tra khung giờ trống theo thời gian thực và giữ chỗ tức thì.
              </p>
              <div className="court-hero-actions">
                <Link to="/court-bookings" className="court-cream-pill">
                  <CalendarDays size={15} />
                  <span>Lịch đặt của tôi</span>
                  <ArrowUpRight size={15} />
                </Link>
                <div className="court-hero-note">
                  <ShieldCheck size={15} /> Giữ slot tự động 15 phút khi thanh toán
                </div>
              </div>
            </div>

            <div className="court-hero-stats" aria-label="Thông số hệ thống sân">
              <div className="court-stat-cell">
                <strong>{loading ? "10+" : `${courts.length}`}</strong>
                <span>Cụm sân đang mở</span>
              </div>
              <div className="court-stat-cell">
                <strong>04</strong>
                <span>Bộ môn chuẩn giải</span>
              </div>
              <div className="court-stat-cell">
                <strong>24/7</strong>
                <span>Xác nhận QR tức thì</span>
              </div>
            </div>
          </div>
        </section>

        <section className="court-content">
          <div className="court-search-panel">
            <label className="court-search-field"><span>Khu vực</span>
              <CourtSelect searchable aria-label="Tỉnh thành" value={province} onChange={(event) => { setProvince(event.target.value); setDistrict(""); }}>
                <option value="">Tất cả tỉnh/thành</option>{VIETNAM_REGIONS.map((region) => <optgroup key={region.name} label={region.name}>{region.provinces.map((item) => <option key={item} value={item}>{item}</option>)}</optgroup>)}
              </CourtSelect>
            </label>
            <label className="court-search-field"><span>Phường / xã</span>
              <CourtSelect searchable aria-label="Phường xã" value={district} onChange={(event) => setDistrict(event.target.value)} disabled={!districts.length}>
                <option value="">{districts.length ? "Tất cả phường / xã" : "Chưa có địa bàn sân"}</option>{districts.map((item) => <option key={item} value={item}>{item}</option>)}
              </CourtSelect>
            </label>
            <label className="court-search-field"><span>Môn thể thao</span>
              <CourtSelect searchable aria-label="Môn thể thao" value={sport} onChange={(event) => setSport(event.target.value)}>
                <option value="">Tất cả môn</option>{BOOKING_SPORTS.map((item) => <option key={item} value={item}>{item}</option>)}
              </CourtSelect>
            </label>
            <label className="court-search-field court-search-keyword"><span>Tìm sân</span>
              <span className="court-input-wrap"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tên cụm sân, địa chỉ..." /></span>
            </label>
            <div className="court-search-actions">
              {location && <label className="court-radius"><span>Bán kính</span><CourtSelect aria-label="Bán kính tìm sân" value={radius} onChange={(event) => setRadius(event.target.value)}><option value="5">5 km</option><option value="10">10 km</option><option value="20">20 km</option><option value="50">50 km</option></CourtSelect></label>}
              <button type="button" className={`court-location-button ${location ? "is-active" : ""}`} onClick={() => location ? setLocation(null) : requestLocation()}><LocateFixed size={15} />{location ? "Đang dùng GPS" : "Gần tôi"}</button>
            </div>
          </div>

          {error && <div className="court-alert court-alert-error">{error}</div>}
          {notice && !payment && <div className="court-alert court-alert-success">{notice}</div>}
          {payment && !paymentVisible && <button type="button" className="court-resume-payment" onClick={() => setPaymentVisible(true)}>Tiếp tục thanh toán · {money.format(payment.amount)} ₫ <ArrowRight size={15} /></button>}

          <div className="court-section-heading">
            <div className="court-heading-left">
              <span className="court-eyebrow court-eyebrow-dark">CỤM SÂN ĐANG MỞ LỊCH</span>
              <h2>SÂN ĐANG HOẠT ĐỘNG</h2>
            </div>

            <div className="court-heading-right">
              <div className="court-sport-tabs" role="tablist" aria-label="Lọc nhanh theo bộ môn">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sport === ""}
                  className={sport === "" ? "is-active" : ""}
                  onClick={() => setSport("")}
                >
                  Tất cả
                </button>
                {BOOKING_SPORTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={sport === item}
                    className={sport === item ? "is-active" : ""}
                    onClick={() => setSport(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <span className="court-results-count">{loading ? "Đang tìm sân..." : `${courts.length} cụm sân`}</span>
            </div>
          </div>

          {loading ? <div className="court-loading"><span className="court-spinner" />Đang tải danh sách sân...</div> : courts.length === 0 ? (
            <div className="court-empty"><div className="court-empty-icon"><MapPin size={24} /></div><h3>Chưa có sân phù hợp</h3><p>Thử đổi khu vực hoặc bộ môn thể thao để xem toàn bộ cụm sân đang mở lịch.</p></div>
          ) : <div className="court-grid">{courts.map((court, idx) => {
            const safeImg = safeCssUrl(court.image_url);
            const regionLabel = [court.district, court.province].filter(Boolean).join(", ") || "SportHub O2O";
            return (
            <article className="court-listing-card" key={court.court_id}>
              <div
                className="court-card-image"
                onClick={() => selectCourt(court)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCourt(court); } }}
                aria-label={`Xem chi tiết ${court.court_name}`}
              >
                {safeImg ? (
                  <img src={safeImg} alt={court.court_name} loading="lazy" className="court-card-photo" />
                ) : (
                  <div className="court-card-image-placeholder"><Trophy size={38} /></div>
                )}
                <div className="court-card-scrim" aria-hidden="true" />
                <div className="court-card-top-badges">
                  <span className="court-sport-tag">{court.court_type}</span>
                  <span className="court-open-tag"><i aria-hidden="true" />Đang nhận đặt</span>
                </div>
                {location && court.distance_km != null && <span className="court-distance"><LocateFixed size={12} />{court.distance_km} km</span>}
              </div>
              <div className="court-card-body">
                <div className="court-card-meta-mono">
                  <span>{String(idx + 1).padStart(2, "0")} · {regionLabel}</span>
                </div>
                <div className="court-card-topline"><h3>{court.court_name}</h3></div>
                <p className="court-address"><MapPin size={14} />{[court.address_line, court.district, court.province].filter(Boolean).join(", ") || "Đang cập nhật địa chỉ"}</p>
                {court.description && <p className="court-description">{court.description}</p>}
                <div className="court-card-footer">
                  <div className="court-card-price">
                    <small>Giá từ</small>
                    <strong>{money.format(court.price_from ?? court.price_per_hour)}đ<em>/giờ</em></strong>
                  </div>
                  <button type="button" onClick={() => selectCourt(court)}>Chọn giờ <ArrowUpRight size={15} /></button>
                </div>
                {court.pricing_basis === "reference" && <p className="court-reference-label">Giá tham khảo · thay đổi theo khung giờ</p>}
              </div>
            </article>
            );
          })}</div>}
        </section>
      </main>
      <Footer />

      {selectedCourt && !payment && <div className="court-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedCourt(null); setError(""); } }}>
        <section className="court-booking-modal" role="dialog" aria-modal="true" aria-labelledby="court-booking-title">
          <button className="court-modal-close" onClick={() => { setSelectedCourt(null); setError(""); }} aria-label="Đóng"><X size={20} /></button>
          <span className="court-eyebrow court-eyebrow-dark">CHI TIẾT SÂN · {selectedCourt.court_type}</span><h2 id="court-booking-title">{selectedCourt.court_name}</h2>
          {(() => {
            const gallery = courtDetails?.images?.length ? courtDetails.images : (selectedCourt.image_url ? [selectedCourt.image_url] : []);
            const activeImage = gallery[Math.min(galleryIndex, gallery.length - 1)];
            return gallery.length > 0 && <div className="court-gallery">
              <img className="court-detail-image" src={activeImage} alt={`${selectedCourt.court_name} – ảnh ${galleryIndex + 1}`} />
              {gallery.length > 1 && <div className="court-gallery-thumbnails" aria-label="Ảnh sân">
                {gallery.map((image, index) => <button key={`${image}-${index}`} className={index === galleryIndex ? "is-active" : ""} onClick={() => setGalleryIndex(index)} aria-label={`Xem ảnh ${index + 1}`}>
                  <img src={image} alt="" decoding="async" />
                </button>)}
              </div>}
              <span className="court-gallery-count">{galleryIndex + 1} / {gallery.length} ảnh</span>
            </div>;
          })()}
          <p className="court-address"><MapPin size={15} />{[selectedCourt.address_line, selectedCourt.district, selectedCourt.province].filter(Boolean).join(", ") || "Đang cập nhật địa chỉ"}</p>
          {detailLoading ? <div className="court-detail-loading"><span className="court-spinner" />Đang tải thông tin sân...</div> : <>
            {courtDetails?.description && <p className="court-detail-description">{courtDetails.description}</p>}
            <div className="court-detail-facts"><span>Từ <strong>{money.format(selectedCourt.price_from ?? selectedCourt.price_per_hour)} ₫</strong> / giờ</span><span>{selectedCourt.court_type}</span>{location && selectedCourt.distance_km != null && <span>Cách bạn {selectedCourt.distance_km} km</span>}</div>
            {(courtDetails?.pricing_basis || selectedCourt.pricing_basis) === "reference" && <p className="court-reference-label">Bảng giá tham khảo. Chọn ngày và giờ để xem số tiền cho lịch đặt của bạn.</p>}
            {courtDetails?.latitude != null && courtDetails?.longitude != null && <div className="court-map-row"><span><MapPin size={15} /> Tọa độ {Number(courtDetails.latitude).toFixed(5)}, {Number(courtDetails.longitude).toFixed(5)}</span><a href={`https://www.google.com/maps/search/?api=1&query=${courtDetails.latitude},${courtDetails.longitude}`} target="_blank" rel="noreferrer">Mở bản đồ <ExternalLink size={14} /></a></div>}
            {courtDetails?.operating_hours?.length > 0 && <div className="court-hours-summary"><strong>Giờ hoạt động</strong><div>{["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"].map((day, index) => { const hours = courtDetails.operating_hours.find((item) => Number(item.day_of_week) === index); return <span key={day}>{day}<b>{!hours || Number(hours.is_closed) === 1 ? "Nghỉ" : `${String(hours.opens_at).slice(0, 5)}–${String(hours.closes_at).slice(0, 5)}`}</b></span>; })}</div></div>}
          </>}
          {suggestedCourts.length > 0 && <div className="court-nearby"><strong>Sân gợi ý</strong><div>{suggestedCourts.map((court) => <button key={court.court_id} onClick={() => selectCourt(court)}><span>{court.court_name}<small>{[court.district, court.province].filter(Boolean).join(", ")}</small></span><b>{court.court_type}</b></button>)}</div></div>}
          <div className="court-date-field">
            <div className="court-date-field-head">
              <span className="court-date-field-title"><CalendarDays size={17} /> Chọn ngày</span>
              <span className="court-date-timezone">Giờ Việt Nam · GMT+7</span>
            </div>
            <CourtDatePicker
              value={date}
              min={today}
              onChange={(nextDate) => {
                setDate(nextDate);
                setSelectedSlot(null);
              }}
              ariaLabel="Chọn ngày đặt sân"
            />
          </div>
          <label className="court-duration-label"><Clock3 size={17} /> Thời lượng đặt sân
            <CourtSelect value={durationHours} onChange={(event) => { setDurationHours(Number(event.target.value)); setSelectedSlot(null); }} aria-label="Chọn số giờ đặt sân">
              {Array.from({ length: 12 }, (_, index) => index + 1).map((hours) => <option key={hours} value={hours}>{hours} giờ</option>)}
            </CourtSelect>
            <span>{selectedSlot && Number.isFinite(selectedSlot.amount) ? <>Tổng khung giờ đã chọn <strong>{money.format(selectedSlot.amount)} ₫</strong></> : "Chọn khung giờ để xem giá chính xác"}</span>
          </label>
          {slotLoading ? <div className="court-loading"><span className="court-spinner" />Đang kiểm tra lịch trống...</div> : slots.length === 0 ? <div className="court-slots-empty">Sân chưa có lịch hoạt động cho ngày này.</div> : <div className="court-slot-grid">{slots.map((slot) => { const isPast = !slot.available && (slot.reason === "past" || slot.is_past || new Date(String(slot.start_time).replace(" ", "T") + "+07:00").getTime() <= Date.now()); return <button key={slot.start_time} disabled={!slot.available} className={`court-slot ${slot.available ? "is-free" : "is-busy"} ${selectedSlot?.start_time === slot.start_time ? "is-selected" : ""}`} onClick={() => setSelectedSlot(slot)}>{slot.start_time.slice(11, 16)} – {slot.end_time.slice(11, 16)}{Number.isFinite(slot.amount) && <b className="court-slot-price">{money.format(slot.amount)} ₫</b>}<small>{selectedSlot?.start_time === slot.start_time ? "Đã chọn" : slot.available ? "Còn trống" : isPast ? "Đã qua" : "Đã đặt"}</small></button>; })}</div>}
          {selectedSlot?.price_breakdown?.length > 0 && <div className="court-selected-price"><span><ShieldCheck size={15} /> {selectedSlot.pricing_basis === "reference" ? "Giá tham khảo cho lịch đã chọn" : "Giá cho lịch đã chọn"}</span><div>{selectedSlot.price_breakdown.map((item, index) => <p key={`${item.start_time}-${index}`}><span>{String(item.start_time).slice(11, 16)} – {String(item.end_time).slice(11, 16)} · {item.label}</span><b>{money.format(item.amount)} ₫</b></p>)}</div><small>Giá được tính theo từng khoảng giờ của sân và được kiểm tra lại khi xác nhận đặt.</small></div>}
          <button className="court-continue-booking" disabled={!selectedSlot || slotLoading} onClick={() => navigate(`/court-booking?court_id=${selectedCourt.court_id}&date=${date}&start_time=${selectedSlot.start_time.slice(11, 16)}&duration_hours=${durationHours}`)}>
            Xem đầy đủ thông tin và tiến hành đặt sân <ArrowRight size={18} />
          </button>
          {error && <div className="court-alert court-alert-error">{error}</div>}
        </section>
      </div>}

      {payment && paymentVisible && <div className="court-modal-backdrop"><section className="court-payment-modal" role="dialog" aria-modal="true" aria-labelledby="court-payment-title">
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
    </div>
  );
}
