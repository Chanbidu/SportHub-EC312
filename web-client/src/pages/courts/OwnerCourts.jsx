import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeDollarSign,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Trash2,
  TrendingUp,
  UserCheck,
  Wallet,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import { courtErrorMessage, courtMoney, courtSportLabel } from "./court-checkout.js";
import CourtSelect from "./CourtSelect.jsx";
import "./courts.css";

const API = "/api";
const WEEKDAYS_VI = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const emptyHours = () => WEEKDAYS_VI.map((_, day_of_week) => ({ day_of_week, opens_at: "06:00", closes_at: "22:00", is_closed: false }));

const BOOKING_STATUS_META = {
  pending: { vi: "Chờ thanh toán", en: "Awaiting payment", tone: "warning" },
  confirmed: { vi: "Đã xác nhận", en: "Confirmed", tone: "info" },
  checked_in: { vi: "Đang chơi / Check-in", en: "Checked in / Playing", tone: "success" },
  completed: { vi: "Hoàn tất", en: "Completed", tone: "success" },
  cancelled: { vi: "Đã hủy", en: "Cancelled", tone: "danger" },
  no_show: { vi: "Vắng mặt", en: "No-show", tone: "muted" },
  expired: { vi: "Hết hạn giữ chỗ", en: "Hold expired", tone: "muted" },
};

const PAYMENT_STATUS_META = {
  paid: { vi: "Đã thanh toán", en: "Paid", tone: "success" },
  unpaid: { vi: "Thu tại sân", en: "Pay at court", tone: "warning" },
  pending: { vi: "Chờ thanh toán", en: "Pending payment", tone: "warning" },
  needs_review: { vi: "Cần đối soát", en: "Needs review", tone: "danger" },
  failed: { vi: "Thất bại", en: "Failed", tone: "danger" },
  expired: { vi: "Hết hạn", en: "Expired", tone: "muted" },
};

const METHOD_LABELS = {
  vnpay: ["VNPay", "VNPay"],
  cash: ["Tiền mặt", "Cash"],
  bank_transfer: ["Chuyển khoản", "Bank transfer"],
};

export default function OwnerCourts() {
  const { isEn, language, locale, tr } = useLanguage();
  const weekdays = isEn ? WEEKDAYS_EN : WEEKDAYS_VI;
  const formatMoney = (value) => courtMoney(Math.round(Number(value || 0)), locale);

  const [sectionTab, setSectionTab] = useState("bookings");
  const [courts, setCourts] = useState([]);
  const [active, setActive] = useState(null);
  const [hours, setHours] = useState(emptyHours());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [messageKey, setMessageKey] = useState("");
  const [errorState, setErrorState] = useState(null);
  const [pricingRules, setPricingRules] = useState([]);
  const [pricingToken, setPricingToken] = useState("");
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingErrorState, setPricingErrorState] = useState(null);
  const [pricingMessageKey, setPricingMessageKey] = useState("");

  // Owner bookings & revenue state
  const [ownerBookings, setOwnerBookings] = useState([]);
  const [bookingSummary, setBookingSummary] = useState(null);
  const [revenueByCourt, setRevenueByCourt] = useState([]);
  const [bookingPagination, setBookingPagination] = useState({ page: 1, total: 0, total_pages: 1 });
  const [ownerCsrf, setOwnerCsrf] = useState("");
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsErrorState, setBookingsErrorState] = useState(null);
  const [bookingsNoticeState, setBookingsNoticeState] = useState(null);
  const [bookingBusyId, setBookingBusyId] = useState(null);
  const [filterCourtId, setFilterCourtId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [bookingPage, setBookingPage] = useState(1);
  const [viewerRole, setViewerRole] = useState("");

  const ruleCounter = useRef(0);
  const bookingsAbortRef = useRef(null);
  const activeCourtId = active?.court_id;

  useEffect(() => {
    document.title = tr("Quản lý sân & Doanh thu - SportHub", "Court & Revenue Management - SportHub");
  }, [tr]);

  const mapPricingRules = (rules) => (rules || []).map((rule) => ({
    ...rule, key: `rule-${rule.rule_id ?? ++ruleCounter.current}`,
    day_of_week: Number(rule.day_of_week), start_time: String(rule.start_time).slice(0, 5),
    end_time: String(rule.end_time).slice(0, 5), is_active: Boolean(Number(rule.is_active)),
  }));

  const load = async () => {
    setLoading(true); setErrorState(null);
    try {
      const response = await fetch(`${API}/owner/courts`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "");
      setCourts(result.data || []);
      setActive((current) => result.data.find((court) => court.court_id === current?.court_id) || result.data[0] || null);
    } catch (err) { setErrorState({ type: "load", err }); }
    finally { setLoading(false); }
  };

  const loadOwnerBookings = useCallback(async () => {
    if (bookingsAbortRef.current) bookingsAbortRef.current.abort();
    const controller = new AbortController();
    bookingsAbortRef.current = controller;
    setBookingsLoading(true);
    setBookingsErrorState(null);
    const params = new URLSearchParams();
    params.set("page", String(bookingPage));
    params.set("limit", "15");
    if (filterCourtId) params.set("court_id", filterCourtId);
    if (filterStatus) params.set("status", filterStatus);
    if (filterDateFrom) params.set("date_from", filterDateFrom);
    if (filterDateTo) params.set("date_to", filterDateTo);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

    try {
      const res = await fetch(`${API}/owner/bookings?${params.toString()}`, {
        credentials: "include",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      const result = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!res.ok || !result.success) throw new Error(result.message || "");
      const data = result.data || {};
      setOwnerBookings(Array.isArray(data.bookings) ? data.bookings : []);
      setBookingSummary(data.summary || null);
      setRevenueByCourt(Array.isArray(data.revenue_by_court) ? data.revenue_by_court : []);
      setBookingPagination(data.pagination || { page: 1, total: 0, total_pages: 1 });
      if (data.csrf_token) setOwnerCsrf(data.csrf_token);
    } catch (err) {
      if (!controller.signal.aborted) {
        setBookingsErrorState({ type: "load", err });
      }
    } finally {
      if (!controller.signal.aborted) {
        setBookingsLoading(false);
      }
    }
  }, [bookingPage, filterCourtId, filterStatus, filterDateFrom, filterDateTo, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filterSearch), 280);
    return () => clearTimeout(timer);
  }, [filterSearch]);

  useEffect(() => {
    load();
    fetch(`${API}/auth/me`, { credentials: "include", headers: { Accept: "application/json" } })
      .then((res) => res.json().catch(() => ({})))
      .then((res) => { if (res?.success && res?.data?.role) setViewerRole(String(res.data.role)); })
      .catch(() => {});
    return () => { if (bookingsAbortRef.current) bookingsAbortRef.current.abort(); };
  }, []);

  useEffect(() => {
    if (!loading && courts.length > 0) {
      loadOwnerBookings();
    }
  }, [loading, courts.length, loadOwnerBookings]);

  useEffect(() => {
    if (!active) return;
    const next = emptyHours();
    for (const item of active.operating_hours || []) {
      const closed = Number(item.is_closed) === 1;
      next[Number(item.day_of_week)] = {
        ...item,
        day_of_week: Number(item.day_of_week),
        is_closed: closed,
        opens_at: closed ? null : String(item.opens_at || "06:00").slice(0, 5),
        closes_at: closed ? null : String(item.closes_at || "22:00").slice(0, 5),
      };
    }
    setHours(next);
  }, [active]);

  useEffect(() => {
    setPricingRules([]); setPricingToken(""); setPricingErrorState(null); setPricingMessageKey("");
    if (!activeCourtId) return undefined;
    const controller = new AbortController();
    setPricingLoading(true);
    fetch(`${API}/owner/courts/${activeCourtId}/pricing`, { credentials: "include", signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "");
        return result.data;
      })
      .then((data) => { if (!controller.signal.aborted) { setPricingRules(mapPricingRules(data.rules)); setPricingToken(data.csrf_token || ""); } })
      .catch((err) => { if (!controller.signal.aborted) setPricingErrorState({ type: "load", err }); })
      .finally(() => { if (!controller.signal.aborted) setPricingLoading(false); });
    return () => controller.abort();
  }, [activeCourtId]);

  const handleBookingStatusAction = async (bookingId, nextStatus) => {
    if (!ownerCsrf || bookingBusyId) return;
    if (nextStatus === "no_show" && !window.confirm(tr(
      "Xác nhận đánh dấu khách vắng mặt cho booking #{id}? Thao tác này không thể hoàn tác.",
      "Mark booking #{id} as no-show? This action cannot be undone.",
      { id: bookingId },
    ))) {
      return;
    }
    setBookingBusyId(bookingId);
    setBookingsErrorState(null);
    setBookingsNoticeState(null);
    try {
      const res = await fetch(`${API}/owner/bookings/${bookingId}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": ownerCsrf,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(result.message || "");
      setBookingsNoticeState({ type: "status", id: bookingId });
      await loadOwnerBookings();
    } catch (err) {
      setBookingsErrorState({ type: "status", err });
    } finally {
      setBookingBusyId(null);
    }
  };

  const handleOwnerCollectCash = async (bookingId) => {
    if (!ownerCsrf || bookingBusyId) return;
    setBookingBusyId(bookingId);
    setBookingsErrorState(null);
    setBookingsNoticeState(null);
    try {
      const res = await fetch(`${API}/owner/bookings/${bookingId}/collect-cash`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": ownerCsrf,
        },
        body: JSON.stringify({}),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(result.message || "");
      setBookingsNoticeState({ type: "cash", id: bookingId });
      await loadOwnerBookings();
    } catch (err) {
      setBookingsErrorState({ type: "cash", err });
    } finally {
      setBookingBusyId(null);
    }
  };

  const updateRule = (key, field, value) => setPricingRules((current) => current.map((rule) => rule.key === key ? { ...rule, [field]: value } : rule));
  const addRule = () => setPricingRules((current) => [...current, {
    key: `new-${++ruleCounter.current}`, day_of_week: -1, start_time: "", end_time: "", price_per_hour: "", label: "", is_active: true,
  }]);
  const savePricing = async (event) => {
    event.preventDefault();
    if (!activeCourtId || !pricingToken || pricingLoading || pricingSaving) return;
    if (pricingRules.some((rule) => !rule.start_time || !rule.end_time || rule.start_time >= rule.end_time
      || !Number.isSafeInteger(Number(rule.price_per_hour)) || Number(rule.price_per_hour) <= 0 || !rule.label.trim())) {
      setPricingErrorState({ type: "validation" }); return;
    }
    setPricingSaving(true); setPricingErrorState(null); setPricingMessageKey("");
    try {
      const response = await fetch(`${API}/owner/courts/${activeCourtId}/pricing`, {
        method: "PUT", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": pricingToken },
        body: JSON.stringify({ rules: pricingRules.map((rule) => ({
          day_of_week: Number(rule.day_of_week), start_time: rule.start_time, end_time: rule.end_time,
          price_per_hour: Number(rule.price_per_hour), label: rule.label.trim(), is_active: rule.is_active,
        })) }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "");
      setPricingRules(mapPricingRules(result.data.rules)); setPricingToken(result.data.csrf_token || pricingToken);
      setPricingMessageKey("saved");
    } catch (err) { setPricingErrorState({ type: "save", err }); }
    finally { setPricingSaving(false); }
  };

  const saveCourt = async (event) => {
    event.preventDefault(); setSaving(true); setErrorState(null); setMessageKey("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.price_per_hour = Number(payload.price_per_hour);
    payload.latitude = payload.latitude === "" ? null : Number(payload.latitude);
    payload.longitude = payload.longitude === "" ? null : Number(payload.longitude);
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "");
      setMessageKey("court_saved"); await load();
    } catch (err) { setErrorState({ type: "court_save", err }); }
    finally { setSaving(false); }
  };

  const saveHours = async () => {
    if (!active) return;
    setSaving(true); setErrorState(null); setMessageKey("");
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}/hours`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operating_hours: hours }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "");
      setMessageKey("hours_saved"); await load();
    } catch (err) { setErrorState({ type: "hours_save", err }); }
    finally { setSaving(false); }
  };

  const error = !errorState
    ? ""
    : errorState.type === "court_save"
      ? courtErrorMessage(errorState.err, "Không thể cập nhật sân.", "Could not update court details.", language)
      : errorState.type === "hours_save"
        ? courtErrorMessage(errorState.err, "Không thể cập nhật lịch.", "Could not update operating hours.", language)
        : courtErrorMessage(errorState.err, "Không tải được danh sách sân.", "Could not load your courts.", language);

  const message = messageKey === "court_saved"
    ? tr("Đã lưu thông tin sân.", "Court details saved.")
    : messageKey === "hours_saved"
      ? tr("Đã cập nhật giờ hoạt động và slot đặt sân.", "Operating hours and booking slots updated.")
      : "";

  const pricingError = !pricingErrorState
    ? ""
    : pricingErrorState.type === "validation"
      ? tr("Mỗi mức giá cần có giờ bắt đầu trước giờ kết thúc, giá nguyên dương và tên khung giờ.", "Each pricing rule must have a start time before its end time, a positive integer price, and a label.")
      : pricingErrorState.type === "save"
        ? courtErrorMessage(pricingErrorState.err, "Không thể lưu bảng giá.", "Could not save pricing rules.", language)
        : courtErrorMessage(pricingErrorState.err, "Không tải được bảng giá theo giờ.", "Could not load hourly pricing.", language);

  const pricingMessage = pricingMessageKey === "saved"
    ? tr("Đã lưu bảng giá theo khung giờ. Giá mới áp dụng cho lần đặt tiếp theo.", "Hourly pricing saved. New rates apply to upcoming bookings.")
    : "";

  const bookingsError = !bookingsErrorState
    ? ""
    : bookingsErrorState.type === "status"
      ? courtErrorMessage(bookingsErrorState.err, "Không thể cập nhật trạng thái booking.", "Could not update booking status.", language)
      : bookingsErrorState.type === "cash"
        ? courtErrorMessage(bookingsErrorState.err, "Không thể xác nhận thu tiền mặt.", "Could not confirm cash collection.", language)
        : courtErrorMessage(bookingsErrorState.err, "Không tải được dữ liệu đặt sân.", "Could not load booking data.", language);

  const bookingsNotice = !bookingsNoticeState
    ? ""
    : bookingsNoticeState.type === "status"
      ? tr("Đã cập nhật trạng thái booking #{id} thành công.", "Updated booking #{id} status successfully.", { id: bookingsNoticeState.id })
      : tr("Đã ghi nhận thu tiền mặt cho booking #{id}.", "Recorded cash payment for booking #{id}.", { id: bookingsNoticeState.id });

  return <><Header /><main className="owner-courts-page">
    <div className="owner-courts-heading owner-heading-row">
      <div>
        <span className="court-eyebrow court-eyebrow-dark">{tr("KHU VỰC ĐỐI TÁC CHỦ SÂN", "COURT OWNER PORTAL")}</span>
        <h1>{tr("Quản lý sân & Doanh thu", "Courts & Revenue Management")}</h1>
        <p>{tr("Theo dõi lịch đặt sân, xác nhận check-in / thu tiền mặt, cập nhật thông tin và bảng giá theo khung giờ.", "Track bookings, confirm check-ins and cash payments, and manage venue details and hourly pricing.")}</p>
      </div>
      {courts.length > 0 && (
        <div className="owner-section-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === "bookings"}
            className={sectionTab === "bookings" ? "is-active" : ""}
            onClick={() => setSectionTab("bookings")}
          >
            <TrendingUp size={16} />
            {tr("Lịch đặt & Doanh thu", "Bookings & Revenue")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === "settings"}
            className={sectionTab === "settings" ? "is-active" : ""}
            onClick={() => setSectionTab("settings")}
          >
            <Settings2 size={16} />
            {tr("Cấu hình sân & Bảng giá", "Court Settings & Pricing")}
          </button>
        </div>
      )}
    </div>

    {error && <div className="court-alert court-alert-error">{error}</div>}
    {message && <div className="court-alert court-alert-success">{message}</div>}

    {loading ? (
      <div className="court-loading"><span className="court-spinner" />{tr("Đang tải sân...", "Loading courts...")}</div>
    ) : courts.length === 0 ? (
      <div className="court-empty">
        <div className="court-empty-icon"><MapPin size={24} /></div>
        <h3>{tr("Tài khoản chưa được gán sân", "No courts assigned to this account")}</h3>
        <p>{viewerRole === "admin" || viewerRole === "staff"
          ? tr("Liên hệ quản trị viên để gán cụm sân vào tài khoản đối tác của bạn hoặc vào mục Quản trị sân để phân quyền chủ sân.", "Contact an administrator to assign courts to your partner account, or go to Admin Court Management to assign an owner.")
          : tr("Liên hệ quản trị viên để gán cụm sân vào tài khoản đối tác của bạn.", "Contact an administrator to assign courts to your partner account.")}</p>
        {viewerRole === "admin" || viewerRole === "staff" ? (
          <Link to="/admin/courts" className="owner-empty-link">{tr("Đi tới Quản lý sân (Admin)", "Go to Court Management (Admin)")}</Link>
        ) : (
          <Link to="/courts" className="owner-empty-link">{tr("Xem danh sách sân đặt trực tuyến", "Browse online courts")}</Link>
        )}
      </div>
    ) : sectionTab === "bookings" ? (
      <div className="owner-bookings-dashboard">
        {/* KPI SUMMARY CARDS */}
        <div className="owner-kpi-grid">
          <div className="owner-kpi-card is-highlight">
            <div className="owner-kpi-top">
              <span>{tr("Doanh thu thuần thực thu", "Net collected revenue")}</span>
              <TrendingUp size={18} />
            </div>
            <strong>{formatMoney(bookingSummary?.net_revenue || 0)}</strong>
            <small>
              {tr("Đã thu: {paid}", "Collected: {paid}", { paid: formatMoney(bookingSummary?.paid_revenue || 0) })}
              {Number(bookingSummary?.cash_refunded || 0) > 0
                ? tr(" · Đã hoàn tiền mặt: {amount}", " · Cash refunded: {amount}", { amount: formatMoney(bookingSummary.cash_refunded) })
                : ""}
            </small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>{tr("Dự kiến thu tiền mặt tại sân", "Expected cash at court")}</span>
              <BadgeDollarSign size={18} />
            </div>
            <strong>{formatMoney(bookingSummary?.unpaid_cash_expected || 0)}</strong>
            <small>{tr("Booking đã xác nhận chọn thanh toán tại quầy", "Confirmed bookings paying on site")}</small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>{tr("Lịch sắp tới", "Upcoming bookings")}</span>
              <CalendarDays size={18} />
            </div>
            <strong>{bookingSummary?.upcoming_bookings ?? 0}</strong>
            <small>{tr("Hôm nay: {count} lượt đặt", "Today: {count} {unit}", { count: bookingSummary?.today_bookings ?? 0, unit: (bookingSummary?.today_bookings ?? 0) === 1 ? "booking" : "bookings" })}</small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>{tr("Tổng lượt đặt sân", "Total bookings")}</span>
              <CheckCircle2 size={18} />
            </div>
            <strong>{bookingSummary?.total_bookings ?? 0}</strong>
            <small>
              {tr("Hoàn tất: {completed} · Đã hủy: {cancelled}", "Completed: {completed} · Cancelled: {cancelled}", {
                completed: bookingSummary?.completed_bookings ?? 0,
                cancelled: bookingSummary?.cancelled_bookings ?? 0,
              })}
            </small>
          </div>
        </div>

        {/* PER-COURT REVENUE BREAKDOWN */}
        {revenueByCourt.length > 0 && (
          <section className="owner-panel">
            <div className="owner-panel-title">
              <div>
                <span className="court-eyebrow court-eyebrow-dark">{tr("PHÂN TÍCH THEO SÂN", "REVENUE BY COURT")}</span>
                <h2>{tr("Doanh thu theo từng sân", "Per-court revenue")}</h2>
              </div>
              {filterCourtId && (
                <button
                  type="button"
                  className="owner-filter-clear"
                  onClick={() => { setFilterCourtId(""); setBookingPage(1); }}
                >
                  {tr("Xem tất cả sân", "View all courts")}
                </button>
              )}
            </div>
            <div className="owner-court-rev-grid">
              {revenueByCourt.map((item) => {
                const selected = String(filterCourtId) === String(item.court_id);
                return (
                  <button
                    key={item.court_id}
                    type="button"
                    className={`owner-court-rev-card ${selected ? "is-selected" : ""}`}
                    onClick={() => {
                      setFilterCourtId(selected ? "" : String(item.court_id));
                      setBookingPage(1);
                    }}
                  >
                    <div className="owner-court-rev-head">
                      <strong>{item.court_name}</strong>
                      <span>{courtSportLabel(item.court_type, language)}</span>
                    </div>
                    <div className="owner-court-rev-amount">{formatMoney(item.net_revenue ?? item.paid_revenue)}</div>
                    <div className="owner-court-rev-meta">
                      <span>{tr("{count} lượt đặt", "{count} {unit}", { count: item.booking_count, unit: Number(item.booking_count) === 1 ? "booking" : "bookings" })}</span>
                      <span>{tr("Sắp tới: {count}", "Upcoming: {count}", { count: item.upcoming_count })}</span>
                      {Number(item.cash_refunded || 0) > 0 && (
                        <span>{tr("Hoàn tiền mặt: {amount}", "Cash refunded: {amount}", { amount: formatMoney(item.cash_refunded) })}</span>
                      )}
                      {item.unpaid_cash_expected > 0 && (
                        <span>{tr("Thu tại sân: {amount}", "Pay at court: {amount}", { amount: formatMoney(item.unpaid_cash_expected) })}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* BOOKINGS LIST & FILTERS */}
        <section className="owner-panel">
          <div className="owner-panel-title">
            <div>
              <span className="court-eyebrow court-eyebrow-dark">{tr("QUẢN LÝ LỊCH ĐẶT", "BOOKING MANAGEMENT")}</span>
              <h2>{tr("Danh sách booking của khách", "Customer bookings")}</h2>
            </div>
            <button
              type="button"
              className="owner-save-button"
              disabled={bookingsLoading}
              onClick={loadOwnerBookings}
            >
              <RefreshCw size={15} />
              {tr("Làm mới", "Refresh")}
            </button>
          </div>

          <div className="owner-bookings-filters">
            <label>
              {tr("Cụm sân", "Court")}
              <select
                value={filterCourtId}
                onChange={(e) => { setFilterCourtId(e.target.value); setBookingPage(1); }}
              >
                <option value="">{tr("Tất cả sân ({count})", "All courts ({count})", { count: courts.length })}</option>
                {courts.map((c) => (
                  <option key={c.court_id} value={c.court_id}>{c.court_name}</option>
                ))}
              </select>
            </label>

            <label>
              {tr("Trạng thái", "Status")}
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setBookingPage(1); }}
              >
                <option value="">{tr("Tất cả trạng thái", "All statuses")}</option>
                {Object.entries(BOOKING_STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>{tr(meta.vi, meta.en)}</option>
                ))}
              </select>
            </label>

            <label>
              {tr("Từ ngày", "From date")}
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => { setFilterDateFrom(e.target.value); setBookingPage(1); }}
              />
            </label>

            <label>
              {tr("Đến ngày", "To date")}
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => { setFilterDateTo(e.target.value); setBookingPage(1); }}
              />
            </label>

            <label className="owner-filter-search">
              {tr("Tìm khách / mã đặt", "Search customer / ID")}
              <div className="owner-search-input-wrap">
                <Search size={14} />
                <input
                  type="text"
                  placeholder={tr("Tên, SĐT, email hoặc #ID...", "Name, phone, email, or #ID...")}
                  value={filterSearch}
                  onChange={(e) => { setFilterSearch(e.target.value); setBookingPage(1); }}
                />
              </div>
            </label>
          </div>

          {bookingsError && <div className="court-alert court-alert-error" role="alert">{bookingsError}</div>}
          {bookingsNotice && <div className="court-alert court-alert-success" role="status">{bookingsNotice}</div>}

          {bookingsLoading ? (
            <div className="court-loading"><span className="court-spinner" />{tr("Đang tải danh sách booking...", "Loading bookings...")}</div>
          ) : ownerBookings.length === 0 ? (
            <div className="owner-pricing-empty">
              {tr("Chưa có lượt đặt sân nào khớp với bộ lọc hiện tại.", "No bookings match the current filters.")}
            </div>
          ) : (
            <>
              <div className="owner-bookings-table-wrap">
                <table className="owner-bookings-table">
                  <thead>
                    <tr>
                      <th>{tr("Mã / Sân", "ID / Court")}</th>
                      <th>{tr("Khung giờ", "Time slot")}</th>
                      <th>{tr("Khách hàng", "Customer")}</th>
                      <th>{tr("Thanh toán", "Payment")}</th>
                      <th>{tr("Trạng thái", "Status")}</th>
                      <th>{tr("Thao tác chủ sân", "Owner actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ownerBookings.map((b) => {
                      const bMeta = BOOKING_STATUS_META[b.status] || { vi: b.status, en: b.status, tone: "muted" };
                      const pMeta = PAYMENT_STATUS_META[b.payment_status] || { vi: b.payment_status || "—", en: b.payment_status || "—", tone: "muted" };
                      const isBusy = bookingBusyId === b.booking_id;
                      return (
                        <tr key={b.booking_id}>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>#{b.booking_id} · {b.court_name}</strong>
                              <small>{courtSportLabel(b.court_type, language)}{b.transfer_code ? ` · ${b.transfer_code}` : ""}</small>
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{String(b.start_time || "").slice(0, 16)}</strong>
                              <small>{tr("đến {time}", "to {time}", { time: String(b.end_time || "").slice(11, 16) })}</small>
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{b.display_customer_name}</strong>
                              <small>{b.customer_phone || b.display_customer_email || "—"}</small>
                              {b.customer_note && <small className="owner-booking-note">{tr("Ghi chú:", "Note:")} {b.customer_note}</small>}
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{formatMoney(b.amount)}</strong>
                              <div className="owner-booking-badges">
                                <span className="owner-pill tone-neutral">
                                  {METHOD_LABELS[b.payment_method] ? tr(...METHOD_LABELS[b.payment_method]) : (b.payment_method || "—")}
                                </span>
                                <span className={`owner-pill tone-${pMeta.tone}`}>{tr(pMeta.vi, pMeta.en)}</span>
                                {Number(b.cash_refunded_amount || 0) > 0 && (
                                  <span className="owner-pill tone-danger">
                                    {tr("Hoàn tiền mặt: {amount}", "Cash refunded: {amount}", { amount: formatMoney(b.cash_refunded_amount) })}
                                  </span>
                                )}
                                {Number(b.demo_refunded_amount || 0) > 0 && (
                                  <span className="owner-pill tone-muted">
                                    {tr("Hoàn VNPay: {amount}", "VNPay refunded: {amount}", { amount: formatMoney(b.demo_refunded_amount) })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`owner-pill tone-${bMeta.tone}`}>{tr(bMeta.vi, bMeta.en)}</span>
                          </td>
                          <td>
                            <div className="owner-booking-actions">
                              {b.can_collect_cash && (
                                <button
                                  type="button"
                                  className="owner-act-btn is-cash"
                                  disabled={isBusy}
                                  onClick={() => handleOwnerCollectCash(b.booking_id)}
                                >
                                  <BadgeDollarSign size={14} />
                                  {tr("Thu tiền mặt", "Collect cash")}
                                </button>
                              )}
                              {b.can_check_in && (
                                <button
                                  type="button"
                                  className="owner-act-btn is-checkin"
                                  disabled={isBusy}
                                  onClick={() => handleBookingStatusAction(b.booking_id, "checked_in")}
                                >
                                  <UserCheck size={14} />
                                  {tr("Check-in", "Check in")}
                                </button>
                              )}
                              {b.can_complete && (
                                <button
                                  type="button"
                                  className="owner-act-btn is-complete"
                                  disabled={isBusy}
                                  onClick={() => handleBookingStatusAction(b.booking_id, "completed")}
                                >
                                  <CheckCircle2 size={14} />
                                  {tr("Hoàn tất", "Complete")}
                                </button>
                              )}
                              {b.status === "confirmed" && (
                                <button
                                  type="button"
                                  className="owner-act-btn is-noshow"
                                  disabled={isBusy}
                                  onClick={() => handleBookingStatusAction(b.booking_id, "no_show")}
                                >
                                  <XCircle size={14} />
                                  {tr("Vắng mặt", "No-show")}
                                </button>
                              )}
                              {!b.can_collect_cash && !b.can_check_in && !b.can_complete && (
                                <span className="owner-act-done">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {bookingPagination.total_pages > 1 && (
                <div className="owner-bookings-pagination">
                  <button
                    type="button"
                    disabled={bookingPage <= 1 || bookingsLoading}
                    onClick={() => setBookingPage((p) => Math.max(1, p - 1))}
                  >
                    {tr("Trang trước", "Previous")}
                  </button>
                  <span>{tr("Trang {page} / {totalPages} ({total} lượt)", "Page {page} / {totalPages} ({total} {unit})", {
                    page: bookingPagination.page,
                    totalPages: bookingPagination.total_pages,
                    total: bookingPagination.total,
                    unit: Number(bookingPagination.total) === 1 ? "booking" : "bookings",
                  })}</span>
                  <button
                    type="button"
                    disabled={bookingPage >= bookingPagination.total_pages || bookingsLoading}
                    onClick={() => setBookingPage((p) => Math.min(bookingPagination.total_pages, p + 1))}
                  >
                    {tr("Trang sau", "Next")}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    ) : (
      <div className="owner-courts-layout">
        <aside className="owner-courts-list"><h2>{tr("Sân được giao", "Assigned courts")}</h2>{courts.map((court) => <button key={court.court_id} disabled={saving || pricingSaving} className={active?.court_id === court.court_id ? "is-selected" : ""} onClick={() => { setActive(court); setMessageKey(""); }}><strong>{court.court_name}</strong><small>{courtSportLabel(court.court_type, language)} · #{court.court_id}</small></button>)}</aside>
        {active && <div className="owner-courts-main">
          <form key={active.court_id} className="owner-panel" onSubmit={saveCourt}><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">{tr("THÔNG TIN CÔNG KHAI", "PUBLIC INFORMATION")}</span><h2>{active.court_name}</h2></div><button disabled={saving} className="owner-save-button"><Save size={16} />{tr("Lưu thông tin", "Save details")}</button></div>
            <div className="owner-form-grid">
              <label>{tr("Tên sân", "Court name")}<input name="court_name" required defaultValue={active.court_name} /></label><label>{tr("Môn thể thao", "Sport")}<input name="court_type" required defaultValue={active.court_type} /></label>
              <label className="owner-field-wide">{tr("Địa chỉ", "Address")}<input name="address_line" required defaultValue={active.address_line} /></label>
              <label>{tr("Quận / huyện", "District / Ward")}<input name="district" defaultValue={active.district || ""} /></label><label>{tr("Tỉnh / thành phố", "Province / City")}<input name="province" defaultValue={active.province || ""} /></label>
              <label>{tr("Vĩ độ", "Latitude")}<input name="latitude" type="number" step="any" defaultValue={active.latitude || ""} /></label><label>{tr("Kinh độ", "Longitude")}<input name="longitude" type="number" step="any" defaultValue={active.longitude || ""} /></label>
              <label>{tr("Giá mỗi giờ (VND)", "Hourly price (VND)")}<input name="price_per_hour" type="number" min="1" step="any" required defaultValue={active.price_per_hour} /></label><label className="owner-field-wide">{tr("Ảnh sân (URL)", "Court image (URL)")}<input name="image_url" type="text" defaultValue={active.image_url || ""} placeholder={tr("https://... hoặc /courts/...", "https://... or /courts/...")} /></label>
              <label className="owner-field-wide">{tr("Mô tả", "Description")}<textarea name="description" rows="3" defaultValue={active.description || ""} /></label>
            </div>
          </form>
          <form className="owner-panel owner-pricing-panel" onSubmit={savePricing}>
            <div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">{tr("BẢNG GIÁ CỦA SÂN", "COURT PRICING")}</span><h2><Wallet size={20} /> {tr("Giá theo khung giờ", "Hourly pricing rules")}</h2></div><button type="submit" disabled={pricingLoading || pricingSaving || !pricingToken} className="owner-save-button"><Save size={16} />{pricingSaving ? tr("Đang lưu...", "Saving...") : tr("Lưu bảng giá", "Save pricing")}</button></div>
            <p className="owner-pricing-intro">{tr("Đặt giá riêng cho giờ thấp điểm, cao điểm và từng ngày trong tuần. Khoảng thời gian chưa cấu hình dùng giá cơ bản {price}/giờ. Booking đã xác nhận giữ nguyên số tiền.", "Set custom rates for off-peak, peak, and specific days of the week. Unconfigured times use the base rate of {price}/hr. Confirmed bookings keep their original price.", { price: formatMoney(active.price_per_hour) })}</p>
            {pricingError && <div className="court-alert court-alert-error" role="alert">{pricingError}</div>}
            {pricingMessage && <div className="court-alert court-alert-success" role="status">{pricingMessage}</div>}
            {pricingLoading ? <div className="court-loading"><span className="court-spinner" />{tr("Đang tải bảng giá...", "Loading pricing rules...")}</div> : <>
              {pricingRules.some((rule) => rule.source_type === "reference") && <p className="owner-pricing-reference">{tr("Bảng hiện có mức giá tham khảo. Khi lưu, bạn xác nhận bảng giá này là giá do chủ sân cung cấp.", "This table contains reference pricing. By saving, you confirm these rates as your official venue pricing.")}</p>}
              {pricingRules.length ? <div className="owner-pricing-rules">{pricingRules.map((rule, index) => <fieldset disabled={pricingSaving} className={`owner-pricing-rule ${rule.is_active ? "" : "is-paused"}`} key={rule.key}>
                <legend>{tr("Mức giá {index}", "Rate rule {index}", { index: index + 1 })}</legend>
                <div className="owner-pricing-rule-top"><strong>{rule.label || tr("Khung giờ {index}", "Time slot {index}", { index: index + 1 })}</strong><label className="owner-pricing-toggle"><input type="checkbox" checked={rule.is_active} onChange={(event) => updateRule(rule.key, "is_active", event.target.checked)} />{tr("Áp dụng", "Active")}</label><button type="button" className="owner-pricing-remove" aria-label={tr("Xóa mức giá {index}", "Delete rate rule {index}", { index: index + 1 })} onClick={() => setPricingRules((current) => current.filter((item) => item.key !== rule.key))}><Trash2 size={16} /></button></div>
                <div className="owner-pricing-fields">
                  <label>{tr("Ngày áp dụng", "Applicable day")}<CourtSelect aria-label={tr("Ngày áp dụng mức giá {index}", "Applicable day for rate rule {index}", { index: index + 1 })} value={rule.day_of_week} onChange={(event) => updateRule(rule.key, "day_of_week", Number(event.target.value))}><option value={-1}>{tr("Mọi ngày", "Every day")}</option>{weekdays.map((day, dayIndex) => <option key={day} value={dayIndex}>{day}</option>)}</CourtSelect></label>
                  <label>{tr("Từ giờ", "Start time")}<input type="time" required value={rule.start_time} onChange={(event) => updateRule(rule.key, "start_time", event.target.value)} /></label>
                  <label>{tr("Đến giờ", "End time")}<input type="time" required value={rule.end_time} onChange={(event) => updateRule(rule.key, "end_time", event.target.value)} /></label>
                  <label>{tr("Giá / giờ (VND)", "Price / hr (VND)")}<input type="number" required min="1" max="99999999" step="any" placeholder={tr("Nhập giá của sân", "Enter hourly rate")} value={rule.price_per_hour} onChange={(event) => updateRule(rule.key, "price_per_hour", event.target.value)} /></label>
                  <label className="owner-pricing-name">{tr("Tên khung giờ", "Slot label")}<input required maxLength={80} placeholder={tr("Ví dụ: Giờ thấp điểm", "e.g. Off-peak hours")} value={rule.label} onChange={(event) => updateRule(rule.key, "label", event.target.value)} /></label>
                </div>
              </fieldset>)}</div> : <div className="owner-pricing-empty">{tr("Chưa có mức giá riêng. Sân đang áp dụng giá cơ bản cho toàn bộ giờ hoạt động.", "No custom rates yet. The base rate applies to all operating hours.")}</div>}
              <button type="button" className="owner-pricing-add" disabled={!pricingToken || pricingSaving} onClick={addRule}><Plus size={16} />{tr("Thêm khung giá", "Add rate rule")}</button>
              <p className="owner-hours-note">{tr("Cấu hình ngày cụ thể được ưu tiên hơn “Mọi ngày”. Không đặt các khoảng giờ trùng nhau trong cùng một ngày áp dụng. Xóa toàn bộ mức giá rồi lưu sẽ trở về giá cơ bản.", "Specific-day rules take priority over “Every day”. Avoid overlapping time ranges on the same day. Removing all rules and saving restores the base rate.")}</p>
            </>}
          </form>
          <section className="owner-panel"><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">{tr("LỊCH ĐẶT SÂN", "BOOKING SCHEDULE")}</span><h2><Clock3 size={20} /> {tr("Giờ hoạt động hàng tuần", "Weekly operating hours")}</h2></div><button disabled={saving} className="owner-save-button" onClick={saveHours}><Save size={16} />{tr("Lưu lịch", "Save schedule")}</button></div>
            <div className="owner-hours-list">{hours.map((item) => <div className="owner-hour-row" key={item.day_of_week}><strong>{weekdays[item.day_of_week]}</strong><label className="owner-closed-toggle"><input type="checkbox" checked={item.is_closed} onChange={(event) => { const checked = event.target.checked; setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, is_closed: checked, opens_at: checked ? null : (day.opens_at ? String(day.opens_at).slice(0, 5) : "06:00"), closes_at: checked ? null : (day.closes_at ? String(day.closes_at).slice(0, 5) : "22:00") } : day)); }} /> {tr("Nghỉ", "Closed")}</label><input type="time" aria-label={tr("Mở cửa {day}", "Opening time for {day}", { day: weekdays[item.day_of_week] })} value={item.opens_at ? String(item.opens_at).slice(0, 5) : "06:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, opens_at: event.target.value } : day))} /><span>{tr("đến", "to")}</span><input type="time" aria-label={tr("Đóng cửa {day}", "Closing time for {day}", { day: weekdays[item.day_of_week] })} value={item.closes_at ? String(item.closes_at).slice(0, 5) : "22:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, closes_at: event.target.value } : day))} /></div>)}</div>
            <p className="owner-hours-note">{tr("Hệ thống tự mở các khung một tiếng trong giờ hoạt động; booking đã thanh toán sẽ chặn slot tương ứng.", "One-hour slots open automatically within operating hours; paid or confirmed bookings block their corresponding slots.")}</p>
          </section>
        </div>}
      </div>
    )}
  </main><Footer /><ChatBox /></>;
}
