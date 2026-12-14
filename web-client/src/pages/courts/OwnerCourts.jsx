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
import CourtSelect from "./CourtSelect.jsx";
import "./courts.css";

const API = "/api";
const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const emptyHours = () => WEEKDAYS.map((_, day_of_week) => ({ day_of_week, opens_at: "06:00", closes_at: "22:00", is_closed: false }));
const vnd = new Intl.NumberFormat("vi-VN");
const formatMoney = (value) => `${vnd.format(Math.round(Number(value || 0)))} ₫`;

const BOOKING_STATUS_META = {
  pending: { label: "Chờ thanh toán", tone: "warning" },
  confirmed: { label: "Đã xác nhận", tone: "info" },
  checked_in: { label: "Đang chơi / Check-in", tone: "success" },
  completed: { label: "Hoàn tất", tone: "success" },
  cancelled: { label: "Đã hủy", tone: "danger" },
  no_show: { label: "Vắng mặt", tone: "muted" },
  expired: { label: "Hết hạn giữ chỗ", tone: "muted" },
};

const PAYMENT_STATUS_META = {
  paid: { label: "Đã thanh toán", tone: "success" },
  unpaid: { label: "Thu tại sân", tone: "warning" },
  pending: { label: "Chờ thanh toán", tone: "warning" },
  needs_review: { label: "Cần đối soát", tone: "danger" },
  failed: { label: "Thất bại", tone: "danger" },
  expired: { label: "Hết hạn", tone: "muted" },
};

const METHOD_LABELS = {
  vnpay: "VNPay",
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
};

export default function OwnerCourts() {
  const [sectionTab, setSectionTab] = useState("bookings");
  const [courts, setCourts] = useState([]);
  const [active, setActive] = useState(null);
  const [hours, setHours] = useState(emptyHours());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pricingRules, setPricingRules] = useState([]);
  const [pricingToken, setPricingToken] = useState("");
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingError, setPricingError] = useState("");
  const [pricingMessage, setPricingMessage] = useState("");

  // Owner bookings & revenue state
  const [ownerBookings, setOwnerBookings] = useState([]);
  const [bookingSummary, setBookingSummary] = useState(null);
  const [revenueByCourt, setRevenueByCourt] = useState([]);
  const [bookingPagination, setBookingPagination] = useState({ page: 1, total: 0, total_pages: 1 });
  const [ownerCsrf, setOwnerCsrf] = useState("");
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState("");
  const [bookingsNotice, setBookingsNotice] = useState("");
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

  const mapPricingRules = (rules) => (rules || []).map((rule) => ({
    ...rule, key: `rule-${rule.rule_id ?? ++ruleCounter.current}`,
    day_of_week: Number(rule.day_of_week), start_time: String(rule.start_time).slice(0, 5),
    end_time: String(rule.end_time).slice(0, 5), is_active: Boolean(Number(rule.is_active)),
  }));

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${API}/owner/courts`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không tải được danh sách sân.");
      setCourts(result.data || []);
      setActive((current) => result.data.find((court) => court.court_id === current?.court_id) || result.data[0] || null);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const loadOwnerBookings = useCallback(async () => {
    if (bookingsAbortRef.current) bookingsAbortRef.current.abort();
    const controller = new AbortController();
    bookingsAbortRef.current = controller;
    setBookingsLoading(true);
    setBookingsError("");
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
      if (!res.ok || !result.success) throw new Error(result.message || "Không tải được lịch đặt sân.");
      const data = result.data || {};
      setOwnerBookings(Array.isArray(data.bookings) ? data.bookings : []);
      setBookingSummary(data.summary || null);
      setRevenueByCourt(Array.isArray(data.revenue_by_court) ? data.revenue_by_court : []);
      setBookingPagination(data.pagination || { page: 1, total: 0, total_pages: 1 });
      if (data.csrf_token) setOwnerCsrf(data.csrf_token);
    } catch (err) {
      if (!controller.signal.aborted) {
        setBookingsError(err.message || "Không tải được dữ liệu đặt sân.");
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
    setPricingRules([]); setPricingToken(""); setPricingError(""); setPricingMessage("");
    if (!activeCourtId) return undefined;
    const controller = new AbortController();
    setPricingLoading(true);
    fetch(`${API}/owner/courts/${activeCourtId}/pricing`, { credentials: "include", signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Không tải được bảng giá theo giờ.");
        return result.data;
      })
      .then((data) => { if (!controller.signal.aborted) { setPricingRules(mapPricingRules(data.rules)); setPricingToken(data.csrf_token || ""); } })
      .catch((err) => { if (!controller.signal.aborted) setPricingError(err.message || "Không tải được bảng giá."); })
      .finally(() => { if (!controller.signal.aborted) setPricingLoading(false); });
    return () => controller.abort();
  }, [activeCourtId]);

  const handleBookingStatusAction = async (bookingId, nextStatus) => {
    if (!ownerCsrf || bookingBusyId) return;
    if (nextStatus === "no_show" && !window.confirm(`Xác nhận đánh dấu khách vắng mặt cho booking #${bookingId}? Thao tác này không thể hoàn tác.`)) {
      return;
    }
    setBookingBusyId(bookingId);
    setBookingsError("");
    setBookingsNotice("");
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
      if (!res.ok || !result.success) throw new Error(result.message || "Không thể cập nhật trạng thái booking.");
      setBookingsNotice(`Đã cập nhật trạng thái booking #${bookingId} thành công.`);
      await loadOwnerBookings();
    } catch (err) {
      setBookingsError(err.message || "Không thể cập nhật trạng thái.");
    } finally {
      setBookingBusyId(null);
    }
  };

  const handleOwnerCollectCash = async (bookingId) => {
    if (!ownerCsrf || bookingBusyId) return;
    setBookingBusyId(bookingId);
    setBookingsError("");
    setBookingsNotice("");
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
      if (!res.ok || !result.success) throw new Error(result.message || "Không thể xác nhận thu tiền mặt.");
      setBookingsNotice(`Đã ghi nhận thu tiền mặt cho booking #${bookingId}.`);
      await loadOwnerBookings();
    } catch (err) {
      setBookingsError(err.message || "Không thể xác nhận thu tiền mặt.");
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
      setPricingError("Mỗi mức giá cần có giờ bắt đầu trước giờ kết thúc, giá nguyên dương và tên khung giờ."); return;
    }
    setPricingSaving(true); setPricingError(""); setPricingMessage("");
    try {
      const response = await fetch(`${API}/owner/courts/${activeCourtId}/pricing`, {
        method: "PUT", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": pricingToken },
        body: JSON.stringify({ rules: pricingRules.map((rule) => ({
          day_of_week: Number(rule.day_of_week), start_time: rule.start_time, end_time: rule.end_time,
          price_per_hour: Number(rule.price_per_hour), label: rule.label.trim(), is_active: rule.is_active,
        })) }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể lưu bảng giá.");
      setPricingRules(mapPricingRules(result.data.rules)); setPricingToken(result.data.csrf_token || pricingToken);
      setPricingMessage("Đã lưu bảng giá theo khung giờ. Giá mới áp dụng cho lần đặt tiếp theo.");
    } catch (err) { setPricingError(err.message || "Không thể lưu bảng giá."); }
    finally { setPricingSaving(false); }
  };

  const saveCourt = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.price_per_hour = Number(payload.price_per_hour);
    payload.latitude = payload.latitude === "" ? null : Number(payload.latitude);
    payload.longitude = payload.longitude === "" ? null : Number(payload.longitude);
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể cập nhật sân.");
      setMessage("Đã lưu thông tin sân."); await load();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveHours = async () => {
    if (!active) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}/hours`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operating_hours: hours }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể cập nhật lịch.");
      setMessage("Đã cập nhật giờ hoạt động và slot đặt sân."); await load();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  return <><Header /><main className="owner-courts-page">
    <div className="owner-courts-heading owner-heading-row">
      <div>
        <span className="court-eyebrow court-eyebrow-dark">KHU VỰC ĐỐI TÁC CHỦ SÂN</span>
        <h1>Quản lý sân & Doanh thu</h1>
        <p>Theo dõi lịch đặt sân, xác nhận check-in / thu tiền mặt, cập nhật thông tin và bảng giá theo khung giờ.</p>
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
            Lịch đặt & Doanh thu
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === "settings"}
            className={sectionTab === "settings" ? "is-active" : ""}
            onClick={() => setSectionTab("settings")}
          >
            <Settings2 size={16} />
            Cấu hình sân & Bảng giá
          </button>
        </div>
      )}
    </div>

    {error && <div className="court-alert court-alert-error">{error}</div>}
    {message && <div className="court-alert court-alert-success">{message}</div>}

    {loading ? (
      <div className="court-loading"><span className="court-spinner" />Đang tải sân...</div>
    ) : courts.length === 0 ? (
      <div className="court-empty">
        <div className="court-empty-icon"><MapPin size={24} /></div>
        <h3>Tài khoản chưa được gán sân</h3>
        <p>Liên hệ quản trị viên để gán cụm sân vào tài khoản đối tác của bạn{viewerRole === "admin" || viewerRole === "staff" ? " hoặc vào mục Quản trị sân để phân quyền chủ sân." : "."}</p>
        {viewerRole === "admin" || viewerRole === "staff" ? (
          <Link to="/admin/courts" className="owner-empty-link">Đi tới Quản lý sân (Admin)</Link>
        ) : (
          <Link to="/courts" className="owner-empty-link">Xem danh sách sân đặt trực tuyến</Link>
        )}
      </div>
    ) : sectionTab === "bookings" ? (
      <div className="owner-bookings-dashboard">
        {/* KPI SUMMARY CARDS */}
        <div className="owner-kpi-grid">
          <div className="owner-kpi-card is-highlight">
            <div className="owner-kpi-top">
              <span>Doanh thu thuần thực thu</span>
              <TrendingUp size={18} />
            </div>
            <strong>{formatMoney(bookingSummary?.net_revenue || 0)}</strong>
            <small>
              Đã thu: {formatMoney(bookingSummary?.paid_revenue || 0)}
              {Number(bookingSummary?.cash_refunded || 0) > 0
                ? ` · Đã hoàn tiền mặt: ${formatMoney(bookingSummary.cash_refunded)}`
                : ""}
            </small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>Dự kiến thu tiền mặt tại sân</span>
              <BadgeDollarSign size={18} />
            </div>
            <strong>{formatMoney(bookingSummary?.unpaid_cash_expected || 0)}</strong>
            <small>Booking đã xác nhận chọn thanh toán tại quầy</small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>Lịch sắp tới</span>
              <CalendarDays size={18} />
            </div>
            <strong>{bookingSummary?.upcoming_bookings ?? 0}</strong>
            <small>Hôm nay: {bookingSummary?.today_bookings ?? 0} lượt đặt</small>
          </div>

          <div className="owner-kpi-card">
            <div className="owner-kpi-top">
              <span>Tổng lượt đặt sân</span>
              <CheckCircle2 size={18} />
            </div>
            <strong>{bookingSummary?.total_bookings ?? 0}</strong>
            <small>
              Hoàn tất: {bookingSummary?.completed_bookings ?? 0} · Đã hủy: {bookingSummary?.cancelled_bookings ?? 0}
            </small>
          </div>
        </div>

        {/* PER-COURT REVENUE BREAKDOWN */}
        {revenueByCourt.length > 0 && (
          <section className="owner-panel">
            <div className="owner-panel-title">
              <div>
                <span className="court-eyebrow court-eyebrow-dark">PHÂN TÍCH THEO SÂN</span>
                <h2>Doanh thu theo từng sân</h2>
              </div>
              {filterCourtId && (
                <button
                  type="button"
                  className="owner-filter-clear"
                  onClick={() => { setFilterCourtId(""); setBookingPage(1); }}
                >
                  Xem tất cả sân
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
                      <span>{item.court_type}</span>
                    </div>
                    <div className="owner-court-rev-amount">{formatMoney(item.net_revenue ?? item.paid_revenue)}</div>
                    <div className="owner-court-rev-meta">
                      <span>{item.booking_count} lượt đặt</span>
                      <span>Sắp tới: {item.upcoming_count}</span>
                      {Number(item.cash_refunded || 0) > 0 && (
                        <span>Hoàn tiền mặt: {formatMoney(item.cash_refunded)}</span>
                      )}
                      {item.unpaid_cash_expected > 0 && (
                        <span>Thu tại sân: {formatMoney(item.unpaid_cash_expected)}</span>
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
              <span className="court-eyebrow court-eyebrow-dark">QUẢN LÝ LỊCH ĐẶT</span>
              <h2>Danh sách booking của khách</h2>
            </div>
            <button
              type="button"
              className="owner-save-button"
              disabled={bookingsLoading}
              onClick={loadOwnerBookings}
            >
              <RefreshCw size={15} />
              Làm mới
            </button>
          </div>

          <div className="owner-bookings-filters">
            <label>
              Cụm sân
              <select
                value={filterCourtId}
                onChange={(e) => { setFilterCourtId(e.target.value); setBookingPage(1); }}
              >
                <option value="">Tất cả sân ({courts.length})</option>
                {courts.map((c) => (
                  <option key={c.court_id} value={c.court_id}>{c.court_name}</option>
                ))}
              </select>
            </label>

            <label>
              Trạng thái
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setBookingPage(1); }}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(BOOKING_STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>{meta.label}</option>
                ))}
              </select>
            </label>

            <label>
              Từ ngày
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => { setFilterDateFrom(e.target.value); setBookingPage(1); }}
              />
            </label>

            <label>
              Đến ngày
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => { setFilterDateTo(e.target.value); setBookingPage(1); }}
              />
            </label>

            <label className="owner-filter-search">
              Tìm khách / mã đặt
              <div className="owner-search-input-wrap">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Tên, SĐT, email hoặc #ID..."
                  value={filterSearch}
                  onChange={(e) => { setFilterSearch(e.target.value); setBookingPage(1); }}
                />
              </div>
            </label>
          </div>

          {bookingsError && <div className="court-alert court-alert-error" role="alert">{bookingsError}</div>}
          {bookingsNotice && <div className="court-alert court-alert-success" role="status">{bookingsNotice}</div>}

          {bookingsLoading ? (
            <div className="court-loading"><span className="court-spinner" />Đang tải danh sách booking...</div>
          ) : ownerBookings.length === 0 ? (
            <div className="owner-pricing-empty">
              Chưa có lượt đặt sân nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <>
              <div className="owner-bookings-table-wrap">
                <table className="owner-bookings-table">
                  <thead>
                    <tr>
                      <th>Mã / Sân</th>
                      <th>Khung giờ</th>
                      <th>Khách hàng</th>
                      <th>Thanh toán</th>
                      <th>Trạng thái</th>
                      <th>Thao tác chủ sân</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ownerBookings.map((b) => {
                      const bMeta = BOOKING_STATUS_META[b.status] || { label: b.status, tone: "muted" };
                      const pMeta = PAYMENT_STATUS_META[b.payment_status] || { label: b.payment_status || "—", tone: "muted" };
                      const isBusy = bookingBusyId === b.booking_id;
                      return (
                        <tr key={b.booking_id}>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>#{b.booking_id} · {b.court_name}</strong>
                              <small>{b.court_type}{b.transfer_code ? ` · ${b.transfer_code}` : ""}</small>
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{String(b.start_time || "").slice(0, 16)}</strong>
                              <small>đến {String(b.end_time || "").slice(11, 16)}</small>
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{b.display_customer_name}</strong>
                              <small>{b.customer_phone || b.display_customer_email || "—"}</small>
                              {b.customer_note && <small className="owner-booking-note">Ghi chú: {b.customer_note}</small>}
                            </div>
                          </td>
                          <td>
                            <div className="owner-booking-cell-main">
                              <strong>{formatMoney(b.amount)}</strong>
                              <div className="owner-booking-badges">
                                <span className="owner-pill tone-neutral">
                                  {METHOD_LABELS[b.payment_method] || b.payment_method || "—"}
                                </span>
                                <span className={`owner-pill tone-${pMeta.tone}`}>{pMeta.label}</span>
                                {Number(b.cash_refunded_amount || 0) > 0 && (
                                  <span className="owner-pill tone-danger">
                                    Hoàn tiền mặt: {formatMoney(b.cash_refunded_amount)}
                                  </span>
                                )}
                                {Number(b.demo_refunded_amount || 0) > 0 && (
                                  <span className="owner-pill tone-muted">
                                    Hoàn Demo: {formatMoney(b.demo_refunded_amount)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`owner-pill tone-${bMeta.tone}`}>{bMeta.label}</span>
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
                                  Thu tiền mặt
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
                                  Check-in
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
                                  Hoàn tất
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
                                  Vắng mặt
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
                    Trang trước
                  </button>
                  <span>Trang {bookingPagination.page} / {bookingPagination.total_pages} ({bookingPagination.total} lượt)</span>
                  <button
                    type="button"
                    disabled={bookingPage >= bookingPagination.total_pages || bookingsLoading}
                    onClick={() => setBookingPage((p) => Math.min(bookingPagination.total_pages, p + 1))}
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    ) : (
      <div className="owner-courts-layout">
        <aside className="owner-courts-list"><h2>Sân được giao</h2>{courts.map((court) => <button key={court.court_id} disabled={saving || pricingSaving} className={active?.court_id === court.court_id ? "is-selected" : ""} onClick={() => { setActive(court); setMessage(""); }}><strong>{court.court_name}</strong><small>{court.court_type} · #{court.court_id}</small></button>)}</aside>
        {active && <div className="owner-courts-main">
          <form key={active.court_id} className="owner-panel" onSubmit={saveCourt}><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">THÔNG TIN CÔNG KHAI</span><h2>{active.court_name}</h2></div><button disabled={saving} className="owner-save-button"><Save size={16} />Lưu thông tin</button></div>
            <div className="owner-form-grid">
              <label>Tên sân<input name="court_name" required defaultValue={active.court_name} /></label><label>Môn thể thao<input name="court_type" required defaultValue={active.court_type} /></label>
              <label className="owner-field-wide">Địa chỉ<input name="address_line" required defaultValue={active.address_line} /></label>
              <label>Quận / huyện<input name="district" defaultValue={active.district || ""} /></label><label>Tỉnh / thành phố<input name="province" defaultValue={active.province || ""} /></label>
              <label>Vĩ độ<input name="latitude" type="number" step="any" defaultValue={active.latitude || ""} /></label><label>Kinh độ<input name="longitude" type="number" step="any" defaultValue={active.longitude || ""} /></label>
              <label>Giá mỗi giờ (VND)<input name="price_per_hour" type="number" min="1" step="any" required defaultValue={active.price_per_hour} /></label><label className="owner-field-wide">Ảnh sân (URL)<input name="image_url" type="text" defaultValue={active.image_url || ""} placeholder="https://... hoặc /courts/..." /></label>
              <label className="owner-field-wide">Mô tả<textarea name="description" rows="3" defaultValue={active.description || ""} /></label>
            </div>
          </form>
          <form className="owner-panel owner-pricing-panel" onSubmit={savePricing}>
            <div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">BẢNG GIÁ CỦA SÂN</span><h2><Wallet size={20} /> Giá theo khung giờ</h2></div><button type="submit" disabled={pricingLoading || pricingSaving || !pricingToken} className="owner-save-button"><Save size={16} />{pricingSaving ? "Đang lưu..." : "Lưu bảng giá"}</button></div>
            <p className="owner-pricing-intro">Đặt giá riêng cho giờ thấp điểm, cao điểm và từng ngày trong tuần. Khoảng thời gian chưa cấu hình dùng giá cơ bản {new Intl.NumberFormat("vi-VN").format(active.price_per_hour)} ₫/giờ. Booking đã xác nhận giữ nguyên số tiền.</p>
            {pricingError && <div className="court-alert court-alert-error" role="alert">{pricingError}</div>}
            {pricingMessage && <div className="court-alert court-alert-success" role="status">{pricingMessage}</div>}
            {pricingLoading ? <div className="court-loading"><span className="court-spinner" />Đang tải bảng giá...</div> : <>
              {pricingRules.some((rule) => rule.source_type === "reference") && <p className="owner-pricing-reference">Bảng hiện có mức giá tham khảo. Khi lưu, bạn xác nhận bảng giá này là giá do chủ sân cung cấp.</p>}
              {pricingRules.length ? <div className="owner-pricing-rules">{pricingRules.map((rule, index) => <fieldset disabled={pricingSaving} className={`owner-pricing-rule ${rule.is_active ? "" : "is-paused"}`} key={rule.key}>
                <legend>Mức giá {index + 1}</legend>
                <div className="owner-pricing-rule-top"><strong>{rule.label || `Khung giờ ${index + 1}`}</strong><label className="owner-pricing-toggle"><input type="checkbox" checked={rule.is_active} onChange={(event) => updateRule(rule.key, "is_active", event.target.checked)} />Áp dụng</label><button type="button" className="owner-pricing-remove" aria-label={`Xóa mức giá ${index + 1}`} onClick={() => setPricingRules((current) => current.filter((item) => item.key !== rule.key))}><Trash2 size={16} /></button></div>
                <div className="owner-pricing-fields">
                  <label>Ngày áp dụng<CourtSelect aria-label={`Ngày áp dụng mức giá ${index + 1}`} value={rule.day_of_week} onChange={(event) => updateRule(rule.key, "day_of_week", Number(event.target.value))}><option value={-1}>Mọi ngày</option>{WEEKDAYS.map((day, dayIndex) => <option key={day} value={dayIndex}>{day}</option>)}</CourtSelect></label>
                  <label>Từ giờ<input type="time" required value={rule.start_time} onChange={(event) => updateRule(rule.key, "start_time", event.target.value)} /></label>
                  <label>Đến giờ<input type="time" required value={rule.end_time} onChange={(event) => updateRule(rule.key, "end_time", event.target.value)} /></label>
                  <label>Giá / giờ (VND)<input type="number" required min="1" max="99999999" step="any" placeholder="Nhập giá của sân" value={rule.price_per_hour} onChange={(event) => updateRule(rule.key, "price_per_hour", event.target.value)} /></label>
                  <label className="owner-pricing-name">Tên khung giờ<input required maxLength={80} placeholder="Ví dụ: Giờ thấp điểm" value={rule.label} onChange={(event) => updateRule(rule.key, "label", event.target.value)} /></label>
                </div>
              </fieldset>)}</div> : <div className="owner-pricing-empty">Chưa có mức giá riêng. Sân đang áp dụng giá cơ bản cho toàn bộ giờ hoạt động.</div>}
              <button type="button" className="owner-pricing-add" disabled={!pricingToken || pricingSaving} onClick={addRule}><Plus size={16} />Thêm khung giá</button>
              <p className="owner-hours-note">Cấu hình ngày cụ thể được ưu tiên hơn “Mọi ngày”. Không đặt các khoảng giờ trùng nhau trong cùng một ngày áp dụng. Xóa toàn bộ mức giá rồi lưu sẽ trở về giá cơ bản.</p>
            </>}
          </form>
          <section className="owner-panel"><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">LỊCH ĐẶT SÂN</span><h2><Clock3 size={20} /> Giờ hoạt động hàng tuần</h2></div><button disabled={saving} className="owner-save-button" onClick={saveHours}><Save size={16} />Lưu lịch</button></div>
            <div className="owner-hours-list">{hours.map((item) => <div className="owner-hour-row" key={item.day_of_week}><strong>{WEEKDAYS[item.day_of_week]}</strong><label className="owner-closed-toggle"><input type="checkbox" checked={item.is_closed} onChange={(event) => { const checked = event.target.checked; setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, is_closed: checked, opens_at: checked ? null : (day.opens_at ? String(day.opens_at).slice(0, 5) : "06:00"), closes_at: checked ? null : (day.closes_at ? String(day.closes_at).slice(0, 5) : "22:00") } : day)); }} /> Nghỉ</label><input type="time" aria-label={`Mở cửa ${WEEKDAYS[item.day_of_week]}`} value={item.opens_at ? String(item.opens_at).slice(0, 5) : "06:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, opens_at: event.target.value } : day))} /><span>đến</span><input type="time" aria-label={`Đóng cửa ${WEEKDAYS[item.day_of_week]}`} value={item.closes_at ? String(item.closes_at).slice(0, 5) : "22:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, closes_at: event.target.value } : day))} /></div>)}</div>
            <p className="owner-hours-note">Hệ thống tự mở các khung một tiếng trong giờ hoạt động; booking đã thanh toán sẽ chặn slot tương ứng.</p>
          </section>
        </div>}
      </div>
    )}
  </main><Footer /></>;
}
