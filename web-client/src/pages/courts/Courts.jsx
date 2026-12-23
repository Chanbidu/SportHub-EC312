import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, ExternalLink, LocateFixed, MapPin, Search, ShieldCheck, Trophy, X } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import CourtSelect from "./CourtSelect.jsx";
import CourtDatePicker from "./CourtDatePicker.jsx";
import {
  courtErrorMessage,
  courtPriceLabel,
  courtProvinceLabel,
  courtRegionLabel,
  courtSportLabel,
} from "./court-checkout.js";
import { VIETNAM_REGIONS } from "./vietnamLocations.js";
import "./courts.css";

const API = "/api";
const BOOKING_SPORTS = ["Pickleball", "Cầu lông", "Tennis", "Bóng đá"];
const WEEKDAYS_VI = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";
const vietnamDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VIETNAM_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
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
  const { isEn, language, locale, tr } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const money = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const formatPrice = useCallback((value) => (isEn ? `₫${money.format(value)}` : `${money.format(value)} ₫`), [isEn, money]);
  const formatCardPrice = useCallback((value) => (isEn ? `₫${money.format(value)}` : `${money.format(value)}đ`), [isEn, money]);
  const weekdays = isEn ? WEEKDAYS_EN : WEEKDAYS_VI;

  useEffect(() => {
    document.title = tr("Đặt sân thể thao - SportHub", "Book Sports Courts - SportHub");
  }, [tr]);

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
  const [errorState, setErrorState] = useState(null);
  const [noticeKey, setNoticeKey] = useState("");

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
    setErrorState(null);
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
      if (!response.ok || !result.success) throw new Error(result.message || "");
      if (!signal?.aborted) setCourts(result.data || []);
    } catch (err) {
      if (!signal?.aborted) setErrorState({ type: "courts", err });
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
    setErrorState(null);
    setSlots([]);
    setSelectedSlot(null);
    fetch(`${API}/courts/${selectedCourt.court_id}/slots?date=${date}&duration_hours=${durationHours}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "");
        return result;
      })
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.message || "");
        setSlots(result.data || []);
      })
      .catch((err) => { if (active) setErrorState({ type: "slots", err }); })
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
        if (!result.success) throw new Error(result.message || "");
        setCourtDetails(result.data);
      })
      .catch((err) => { if (active) setErrorState({ type: "details", err }); })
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
          if (result.data.payment_status === "paid") setNoticeKey("paid");
          else if (["expired", "cancelled"].includes(result.data.booking_status)) setNoticeKey("expired");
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
        return relevance(b) - relevance(a) || a.court_name.localeCompare(b.court_name, locale);
      })
      .slice(0, 3);
  }, [courts, selectedCourt, locale]);

  const requestLocation = () => {
    setErrorState(null);
    if (!navigator.geolocation) { setErrorState({ type: "geo_unsupported" }); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setLocation({ latitude: coords.latitude, longitude: coords.longitude }),
      () => setErrorState({ type: "geo_failed" }),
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
    setNoticeKey("");
    setErrorState(null);
  };

  const closePayment = () => setPaymentVisible(false);

  const error = !errorState
    ? ""
    : errorState.type === "geo_unsupported"
      ? tr("Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể lọc theo khu vực.", "Your browser does not support geolocation. You can still filter by area.")
      : errorState.type === "geo_failed"
        ? tr("Không lấy được vị trí. Hãy lọc sân theo khu vực.", "Unable to determine your location. Please filter courts by area.")
        : errorState.type === "slots"
          ? courtErrorMessage(errorState.err, "Không tải được khung giờ.", "Could not load available time slots.", language)
          : errorState.type === "details"
            ? courtErrorMessage(errorState.err, "Không tải được thông tin sân.", "Could not load court details.", language)
            : courtErrorMessage(errorState.err, "Không tải được danh sách sân.", "Could not load courts list.", language);

  const notice = noticeKey === "paid"
    ? tr("Thanh toán đã xác nhận. Biên nhận đã được gửi đến email tài khoản của bạn.", "Payment confirmed. A receipt has been sent to your account email.")
    : noticeKey === "expired"
      ? tr("Thời gian giữ chỗ đã hết. Bạn có thể chọn lại khung giờ.", "Your slot hold has expired. You can select another time slot.")
      : "";

  return (
    <div className="courts-route">
      <Header />
      <main className="court-page">
        <section className="court-hero">
          <div className="court-hero-inner">
            <div className="court-hero-content">
              <span className="court-eyebrow">
                <Trophy size={13} /> {tr("HỆ THỐNG ĐẶT SÂN SPORTHUB", "SPORTHUB COURT BOOKING")}
              </span>
              <h1>
                {tr("TÌM SÂN. CHỌN GIỜ.", "FIND A COURT. PICK A TIME.")}
                <br />
                <span>{tr("SẴN SÀNG THI ĐẤU.", "READY TO PLAY.")}</span>
              </h1>
              <p>
                {tr(
                  "Khám phá hệ thống cụm sân liên kết chuẩn thi đấu gần bạn, kiểm tra khung giờ trống theo thời gian thực và giữ chỗ tức thì.",
                  "Discover tournament-grade partner venues near you, check real-time slot availability, and book instantly.",
                )}
              </p>
              <div className="court-hero-actions">
                <Link to="/court-bookings" className="court-cream-pill">
                  <CalendarDays size={15} />
                  <span>{tr("Lịch đặt của tôi", "My bookings")}</span>
                  <ArrowUpRight size={15} />
                </Link>
                <div className="court-hero-note">
                  <ShieldCheck size={15} /> {tr("Giữ slot tự động 15 phút khi thanh toán", "15-minute automatic slot hold during checkout")}
                </div>
              </div>
            </div>

            <div className="court-hero-stats" aria-label={tr("Thông số hệ thống sân", "Court network statistics")}>
              <div className="court-stat-cell">
                <strong>{loading ? "10+" : `${courts.length}`}</strong>
                <span>{tr("Cụm sân đang mở", "Active venues")}</span>
              </div>
              <div className="court-stat-cell">
                <strong>04</strong>
                <span>{tr("Bộ môn chuẩn giải", "Competition sports")}</span>
              </div>
              <div className="court-stat-cell">
                <strong>24/7</strong>
                <span>{tr("Xác nhận QR tức thì", "Instant QR confirmation")}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="court-content">
          <div className="court-search-panel">
            <label className="court-search-field"><span>{tr("Khu vực", "Province / City")}</span>
              <CourtSelect searchable aria-label={tr("Tỉnh thành", "Province or city")} value={province} onChange={(event) => { setProvince(event.target.value); setDistrict(""); }}>
                <option value="">{tr("Tất cả tỉnh/thành", "All provinces / cities")}</option>{VIETNAM_REGIONS.map((region) => <optgroup key={region.name} label={courtRegionLabel(region.name, language)}>{region.provinces.map((item) => <option key={item} value={item}>{courtProvinceLabel(item, language)}</option>)}</optgroup>)}
              </CourtSelect>
            </label>
            <label className="court-search-field"><span>{tr("Phường / xã", "District / Ward")}</span>
              <CourtSelect searchable aria-label={tr("Phường xã", "District or ward")} value={district} onChange={(event) => setDistrict(event.target.value)} disabled={!districts.length}>
                <option value="">{districts.length ? tr("Tất cả phường / xã", "All districts / wards") : tr("Chưa có địa bàn sân", "No areas available")}</option>{districts.map((item) => <option key={item} value={item}>{item}</option>)}
              </CourtSelect>
            </label>
            <label className="court-search-field"><span>{tr("Môn thể thao", "Sport")}</span>
              <CourtSelect searchable aria-label={tr("Môn thể thao", "Sport")} value={sport} onChange={(event) => setSport(event.target.value)}>
                <option value="">{tr("Tất cả môn", "All sports")}</option>{BOOKING_SPORTS.map((item) => <option key={item} value={item}>{courtSportLabel(item, language)}</option>)}
              </CourtSelect>
            </label>
            <label className="court-search-field court-search-keyword"><span>{tr("Tìm sân", "Search courts")}</span>
              <span className="court-input-wrap"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tr("Tên cụm sân, địa chỉ...", "Venue name, address...")} /></span>
            </label>
            <div className="court-search-actions">
              {location && <label className="court-radius"><span>{tr("Bán kính", "Radius")}</span><CourtSelect aria-label={tr("Bán kính tìm sân", "Search radius")} value={radius} onChange={(event) => setRadius(event.target.value)}><option value="5">5 km</option><option value="10">10 km</option><option value="20">20 km</option><option value="50">50 km</option></CourtSelect></label>}
              <button type="button" className={`court-location-button ${location ? "is-active" : ""}`} onClick={() => location ? setLocation(null) : requestLocation()}><LocateFixed size={15} />{location ? tr("Đang dùng GPS", "Using GPS") : tr("Gần tôi", "Near me")}</button>
            </div>
          </div>

          {error && <div className="court-alert court-alert-error">{error}</div>}
          {notice && !payment && <div className="court-alert court-alert-success">{notice}</div>}
          {payment && !paymentVisible && <button type="button" className="court-resume-payment" onClick={() => setPaymentVisible(true)}>{tr("Tiếp tục thanh toán", "Continue payment")} · {formatPrice(payment.amount)} <ArrowRight size={15} /></button>}

          <div className="court-section-heading">
            <div className="court-heading-left">
              <span className="court-eyebrow court-eyebrow-dark">{tr("CỤM SÂN ĐANG MỞ LỊCH", "OPEN FOR BOOKING")}</span>
              <h2>{tr("SÂN ĐANG HOẠT ĐỘNG", "AVAILABLE COURTS")}</h2>
            </div>

            <div className="court-heading-right">
              <div className="court-sport-tabs" role="tablist" aria-label={tr("Lọc nhanh theo bộ môn", "Quick filter by sport")}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sport === ""}
                  className={sport === "" ? "is-active" : ""}
                  onClick={() => setSport("")}
                >
                  {tr("Tất cả", "All")}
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
                    {courtSportLabel(item, language)}
                  </button>
                ))}
              </div>
              <span className="court-results-count">{loading ? tr("Đang tìm sân...", "Finding courts...") : tr("{count} cụm sân", "{count} {unit}", { count: courts.length, unit: courts.length === 1 ? "venue" : "venues" })}</span>
            </div>
          </div>

          {loading ? <div className="court-loading"><span className="court-spinner" />{tr("Đang tải danh sách sân...", "Loading courts...")}</div> : courts.length === 0 ? (
            <div className="court-empty"><div className="court-empty-icon"><MapPin size={24} /></div><h3>{tr("Chưa có sân phù hợp", "No matching courts found")}</h3><p>{tr("Thử đổi khu vực hoặc bộ môn thể thao để xem toàn bộ cụm sân đang mở lịch.", "Try changing the area or sport to view all available venues.")}</p></div>
          ) : <div className="court-grid">{courts.map((court, idx) => {
            const safeImg = safeCssUrl(court.image_url);
            const regionLabel = [court.district, courtProvinceLabel(court.province, language)].filter(Boolean).join(", ") || "SportHub O2O";
            return (
            <article className="court-listing-card" key={court.court_id}>
              <div
                className="court-card-image"
                onClick={() => selectCourt(court)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCourt(court); } }}
                aria-label={tr("Xem chi tiết {name}", "View details for {name}", { name: court.court_name })}
              >
                {safeImg ? (
                  <img src={safeImg} alt={court.court_name} loading="lazy" className="court-card-photo" />
                ) : (
                  <div className="court-card-image-placeholder"><Trophy size={38} /></div>
                )}
                <div className="court-card-scrim" aria-hidden="true" />
                <div className="court-card-top-badges">
                  <span className="court-sport-tag">{courtSportLabel(court.court_type, language)}</span>
                  <span className="court-open-tag"><i aria-hidden="true" />{tr("Đang nhận đặt", "Accepting bookings")}</span>
                </div>
                {location && court.distance_km != null && <span className="court-distance"><LocateFixed size={12} />{court.distance_km} km</span>}
              </div>
              <div className="court-card-body">
                <div className="court-card-meta-mono">
                  <span>{String(idx + 1).padStart(2, "0")} · {regionLabel}</span>
                </div>
                <div className="court-card-topline"><h3>{court.court_name}</h3></div>
                <p className="court-address"><MapPin size={14} />{[court.address_line, court.district, courtProvinceLabel(court.province, language)].filter(Boolean).join(", ") || tr("Đang cập nhật địa chỉ", "Address updating")}</p>
                {court.description && <p className="court-description">{court.description}</p>}
                <div className="court-card-footer">
                  <div className="court-card-price">
                    <small>{tr("Giá từ", "From")}</small>
                    <strong>{formatCardPrice(court.price_from ?? court.price_per_hour)}<em>{tr("/giờ", "/hr")}</em></strong>
                  </div>
                  <button type="button" onClick={() => selectCourt(court)}>{tr("Chọn giờ", "Pick slot")} <ArrowUpRight size={15} /></button>
                </div>
                {court.pricing_basis === "reference" && <p className="court-reference-label">{tr("Giá tham khảo · thay đổi theo khung giờ", "Reference price · varies by time slot")}</p>}
              </div>
            </article>
            );
          })}</div>}
        </section>
      </main>
      <Footer />

      {selectedCourt && !payment && <div className="court-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedCourt(null); setErrorState(null); } }}>
        <section className="court-booking-modal" role="dialog" aria-modal="true" aria-labelledby="court-booking-title">
          <button className="court-modal-close" onClick={() => { setSelectedCourt(null); setErrorState(null); }} aria-label={tr("Đóng", "Close")}><X size={20} /></button>
          <span className="court-eyebrow court-eyebrow-dark">{tr("CHI TIẾT SÂN", "COURT DETAILS")} · {courtSportLabel(selectedCourt.court_type, language)}</span><h2 id="court-booking-title">{selectedCourt.court_name}</h2>
          {(() => {
            const gallery = courtDetails?.images?.length ? courtDetails.images : (selectedCourt.image_url ? [selectedCourt.image_url] : []);
            const activeImage = gallery[Math.min(galleryIndex, gallery.length - 1)];
            return gallery.length > 0 && <div className="court-gallery">
              <img className="court-detail-image" src={activeImage} alt={tr("{name} – ảnh {index}", "{name} – photo {index}", { name: selectedCourt.court_name, index: galleryIndex + 1 })} />
              {gallery.length > 1 && <div className="court-gallery-thumbnails" aria-label={tr("Ảnh sân", "Court photos")}>
                {gallery.map((image, index) => <button key={`${image}-${index}`} className={index === galleryIndex ? "is-active" : ""} onClick={() => setGalleryIndex(index)} aria-label={tr("Xem ảnh {index}", "View photo {index}", { index: index + 1 })}>
                  <img src={image} alt="" decoding="async" />
                </button>)}
              </div>}
              <span className="court-gallery-count">{galleryIndex + 1} / {gallery.length} {tr("ảnh", gallery.length === 1 ? "photo" : "photos")}</span>
            </div>;
          })()}
          <p className="court-address"><MapPin size={15} />{[selectedCourt.address_line, selectedCourt.district, courtProvinceLabel(selectedCourt.province, language)].filter(Boolean).join(", ") || tr("Đang cập nhật địa chỉ", "Address updating")}</p>
          {detailLoading ? <div className="court-detail-loading"><span className="court-spinner" />{tr("Đang tải thông tin sân...", "Loading court details...")}</div> : <>
            {courtDetails?.description && <p className="court-detail-description">{courtDetails.description}</p>}
            <div className="court-detail-facts"><span>{tr("Từ", "From")} <strong>{formatPrice(selectedCourt.price_from ?? selectedCourt.price_per_hour)}</strong> {tr("/ giờ", "/ hr")}</span><span>{courtSportLabel(selectedCourt.court_type, language)}</span>{location && selectedCourt.distance_km != null && <span>{tr("Cách bạn {distance} km", "{distance} km away", { distance: selectedCourt.distance_km })}</span>}</div>
            {(courtDetails?.pricing_basis || selectedCourt.pricing_basis) === "reference" && <p className="court-reference-label">{tr("Bảng giá tham khảo. Chọn ngày và giờ để xem số tiền cho lịch đặt của bạn.", "Reference pricing. Select a date and time slot to see the exact total for your booking.")}</p>}
            {courtDetails?.latitude != null && courtDetails?.longitude != null && <div className="court-map-row"><span><MapPin size={15} /> {tr("Tọa độ", "Coordinates")} {Number(courtDetails.latitude).toFixed(5)}, {Number(courtDetails.longitude).toFixed(5)}</span><a href={`https://www.google.com/maps/search/?api=1&query=${courtDetails.latitude},${courtDetails.longitude}`} target="_blank" rel="noreferrer">{tr("Mở bản đồ", "Open in Maps")} <ExternalLink size={14} /></a></div>}
            {courtDetails?.operating_hours?.length > 0 && <div className="court-hours-summary"><strong>{tr("Giờ hoạt động", "Operating hours")}</strong><div>{weekdays.map((day, index) => { const hours = courtDetails.operating_hours.find((item) => Number(item.day_of_week) === index); return <span key={day}>{day}<b>{!hours || Number(hours.is_closed) === 1 ? tr("Nghỉ", "Closed") : `${String(hours.opens_at).slice(0, 5)}–${String(hours.closes_at).slice(0, 5)}`}</b></span>; })}</div></div>}
          </>}
          {suggestedCourts.length > 0 && <div className="court-nearby"><strong>{tr("Sân gợi ý", "Suggested courts")}</strong><div>{suggestedCourts.map((court) => <button key={court.court_id} onClick={() => selectCourt(court)}><span>{court.court_name}<small>{[court.district, courtProvinceLabel(court.province, language)].filter(Boolean).join(", ")}</small></span><b>{courtSportLabel(court.court_type, language)}</b></button>)}</div></div>}
          <div className="court-date-field">
            <div className="court-date-field-head">
              <span className="court-date-field-title"><CalendarDays size={17} /> {tr("Chọn ngày", "Select date")}</span>
              <span className="court-date-timezone">{tr("Giờ Việt Nam · GMT+7", "Vietnam Time · GMT+7")}</span>
            </div>
            <CourtDatePicker
              value={date}
              min={today}
              onChange={(nextDate) => {
                setDate(nextDate);
                setSelectedSlot(null);
              }}
              ariaLabel={tr("Chọn ngày đặt sân", "Select booking date")}
            />
          </div>
          <label className="court-duration-label"><Clock3 size={17} /> {tr("Thời lượng đặt sân", "Booking duration")}
            <CourtSelect value={durationHours} onChange={(event) => { setDurationHours(Number(event.target.value)); setSelectedSlot(null); }} aria-label={tr("Chọn số giờ đặt sân", "Select booking duration")}>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((hours) => <option key={hours} value={hours}>{hours} {tr("giờ", hours === 1 ? "hour" : "hours")}</option>)}
            </CourtSelect>
            <span>{selectedSlot && Number.isFinite(selectedSlot.amount) ? <>{tr("Tổng khung giờ đã chọn", "Selected slot total")} <strong>{formatPrice(selectedSlot.amount)}</strong></> : tr("Chọn khung giờ để xem giá chính xác", "Select a time slot to see the exact price")}</span>
          </label>
          {slotLoading ? <div className="court-loading"><span className="court-spinner" />{tr("Đang kiểm tra lịch trống...", "Checking available slots...")}</div> : slots.length === 0 ? <div className="court-slots-empty">{tr("Sân chưa có lịch hoạt động cho ngày này.", "No operating hours available for this date.")}</div> : <div className="court-slot-grid">{slots.map((slot) => { const isPast = !slot.available && (slot.reason === "past" || slot.is_past || new Date(String(slot.start_time).replace(" ", "T") + "+07:00").getTime() <= Date.now()); return <button key={slot.start_time} disabled={!slot.available} className={`court-slot ${slot.available ? "is-free" : "is-busy"} ${selectedSlot?.start_time === slot.start_time ? "is-selected" : ""}`} onClick={() => setSelectedSlot(slot)}>{slot.start_time.slice(11, 16)} – {slot.end_time.slice(11, 16)}{Number.isFinite(slot.amount) && <b className="court-slot-price">{formatPrice(slot.amount)}</b>}<small>{selectedSlot?.start_time === slot.start_time ? tr("Đã chọn", "Selected") : slot.available ? tr("Còn trống", "Available") : isPast ? tr("Đã qua", "Passed") : tr("Đã đặt", "Booked")}</small></button>; })}</div>}
          {selectedSlot?.price_breakdown?.length > 0 && <div className="court-selected-price"><span><ShieldCheck size={15} /> {selectedSlot.pricing_basis === "reference" ? tr("Giá tham khảo cho lịch đã chọn", "Reference price for selected slot") : tr("Giá cho lịch đã chọn", "Price for selected slot")}</span><div>{selectedSlot.price_breakdown.map((item, index) => <p key={`${item.start_time}-${index}`}><span>{String(item.start_time).slice(11, 16)} – {String(item.end_time).slice(11, 16)} · {courtPriceLabel(item.label, language)}</span><b>{formatPrice(item.amount)}</b></p>)}</div><small>{tr("Giá được tính theo từng khoảng giờ của sân và được kiểm tra lại khi xác nhận đặt.", "Pricing is calculated per time segment and re-verified upon confirmation.")}</small></div>}
          <button className="court-continue-booking" disabled={!selectedSlot || slotLoading} onClick={() => navigate(`/court-booking?court_id=${selectedCourt.court_id}&date=${date}&start_time=${selectedSlot.start_time.slice(11, 16)}&duration_hours=${durationHours}`)}>
            {tr("Xem đầy đủ thông tin và tiến hành đặt sân", "Review details & proceed to booking")} <ArrowRight size={18} />
          </button>
          {error && <div className="court-alert court-alert-error">{error}</div>}
        </section>
      </div>}

      {payment && paymentVisible && <div className="court-modal-backdrop"><section className="court-payment-modal" role="dialog" aria-modal="true" aria-labelledby="court-payment-title">
        <button className="court-modal-close" onClick={closePayment} aria-label={tr("Đóng", "Close")}><X size={20} /></button>
        <div className="court-payment-icon"><CheckCircle2 size={26} /></div>
        <span className="court-eyebrow court-eyebrow-dark">{tr("GIỮ SÂN THÀNH CÔNG", "SLOT RESERVED")}</span><h2 id="court-payment-title">{tr("Hoàn tất thanh toán", "Complete payment")}</h2>
        <p className="court-payment-intro">{tr("Quét QR bằng ứng dụng ngân hàng. Hệ thống tự xác nhận khi nhận được khoản chuyển hợp lệ.", "Scan the QR code with your banking app. Your booking confirms automatically once payment is received.")}</p>
        {payment.qr_url ? <img className="court-payment-qr" src={payment.qr_url} alt={tr("Mã QR thanh toán đặt sân", "Court booking payment QR code")} /> : <div className="court-qr-placeholder">{tr("QR sẽ hiển thị sau khi cấu hình tài khoản ngân hàng nhận.", "QR code will appear once a receiving bank account is configured.")}</div>}
        <div className="court-payment-details">
          <div><span>{tr("Số tiền", "Amount")}</span><strong>{formatPrice(payment.amount)}</strong></div>
          <div><span>{tr("Ngân hàng", "Bank")}</span><strong>{payment.bank_name || payment.bank_code || tr("Chưa cấu hình", "Not configured")}</strong></div>
          <div><span>{tr("Số tài khoản", "Account number")}</span><strong>{payment.bank_account || tr("Chưa cấu hình", "Not configured")}</strong></div>
          <div><span>{tr("Chủ tài khoản", "Account holder")}</span><strong>{payment.account_holder || tr("Chưa cấu hình", "Not configured")}</strong></div>
          <div><span>{tr("Nội dung chuyển khoản", "Transfer note")}</span><strong className="court-transfer-code">{payment.transfer_code}</strong></div>
        </div>
        <div className={`court-payment-status ${paymentStatus?.payment_status === "paid" ? "is-paid" : ""}`}><span className="court-status-pulse" />{paymentStatus?.payment_status === "paid" ? tr("Đã thanh toán · Đang gửi email biên nhận", "Paid · Sending receipt email") : tr("Đang chờ xác nhận giao dịch tự động", "Waiting for automatic payment confirmation")}</div>
        <p className="court-payment-expiry">{tr("Giữ chỗ đến {time}. Không đóng trang trong khi chờ xác nhận.", "Reserved until {time}. Do not close this page while awaiting confirmation.", { time: new Date(payment.expires_at.replace(" ", "T") + "+07:00").toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: VIETNAM_TIME_ZONE }) })}</p>
        {notice && <div className="court-alert court-alert-success">{notice}</div>}
        <button className="court-payment-done" onClick={closePayment}>{tr("Đóng", "Close")}</button>
      </section></div>}
      <ChatBox />
    </div>
  );
}
