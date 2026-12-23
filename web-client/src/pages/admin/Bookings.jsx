import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import AdminInfoTip from "../../layout/AdminInfoTip.jsx";
import BookingFinancePanel from "./BookingFinancePanel.jsx";
import { announceFinanceChange } from "./booking-finance.js";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, ArrowRight, CalendarCheck2, CalendarDays, CheckCircle2,
  ChevronLeft, ChevronRight, Clock3, ClipboardCheck,
  Eye, FilterX, LoaderCircle, MapPin, RefreshCcw, Search, ShieldAlert,
  ShieldCheck, TicketCheck, UserRound, Wallet, X,
} from "lucide-react";

/**
 * SportHub Admin / Bookings
 * Backend: AdminBookingController.php. Thời gian đặt sân: GMT+7.
 * Thanh toán tiền mặt và hoàn tiền được xử lý riêng qua backend tài chính.
 */
// The page subscribes through useAdminLocale; helpers and async actions read the latest preference.
const t = adminMessage;
const API = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const num = () => new Intl.NumberFormat(t("vi-VN", "en-US"));
const money = (value) => value == null ? "—" : `${num().format(Number(value) || 0)} ₫`;
const displayDateTime = (value) => {
  if (!value) return "—";
  const raw = String(value).replace(" ", "T");
  const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}+07:00`);
  const options = { timeZone: "Asia/Ho_Chi_Minh" };
  const locale = t("vi-VN", "en-US");
  return Number.isNaN(date.getTime()) ? String(value) : `${date.toLocaleDateString(locale, options)} · ${date.toLocaleTimeString(locale, { ...options, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
};
const displayDate = (value) => displayDateTime(value).split(" · ")[0];
const displayHour = (value) => displayDateTime(value).split(" · ")[1] || "—";
const errors = {
  "Hệ thống không thể xử lý đơn đặt sân lúc này.": "Bookings cannot be processed right now.",
  "Tham số số nguyên không hợp lệ.": "Invalid integer parameter.",
  "Mã booking không hợp lệ.": "Invalid booking ID.",
  "Phiên xác thực thao tác không hợp lệ. Vui lòng tải lại trang.": "Invalid security session. Please reload the page.",
  "Bộ lọc trạng thái không hợp lệ.": "Invalid status filter.",
  "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.": "The start date must be on or before the end date.",
  "Từ khóa tìm kiếm quá dài.": "The search term is too long.",
  "Sắp xếp không hợp lệ.": "Invalid sort order.",
  "Không tìm thấy đơn đặt sân.": "Booking not found.",
  "Yêu cầu phải gửi application/json.": "The request must use application/json.",
  "Dữ liệu JSON không hợp lệ.": "Invalid JSON data.",
  "Dữ liệu gửi lên không hợp lệ.": "Invalid request data.",
  "Chỉ hỗ trợ check-in, hoàn thành sau giờ kết thúc hoặc đánh dấu vắng mặt.": "Only check-in, completion after the end time, or marking a no-show is supported.",
  "Đơn đặt sân không tồn tại.": "The booking does not exist.",
  "Trạng thái booking đã thay đổi. Hãy tải lại dữ liệu.": "The booking status has changed. Please reload the data.",
  "Chỉ thao tác với booking đã được xác nhận thanh toán qua hệ thống.": "Only bookings with a system-verified payment can be updated.",
  "Chưa đến thời điểm hoặc không thể chuyển sang trạng thái này.": "This status change is unavailable or outside the allowed time window.",
  "Trạng thái booking vừa thay đổi.": "The booking status has just changed.",
};
const messageText = (value) => {
  const http = typeof value === "string" && value.match(/^(?:Máy chủ trả về HTTP|The server returned HTTP) (\d+)$/);
  if (http) return t("Máy chủ trả về HTTP {status}", "The server returned HTTP {status}", { status: http[1] });
  const dateFormat = typeof value === "string" && value.match(/^(.+) phải có dạng YYYY-MM-DD\.$/);
  if (dateFormat) return t("{name} phải có dạng YYYY-MM-DD.", "{name} must use YYYY-MM-DD format.", { name: dateFormat[1] });
  const invalidDate = typeof value === "string" && value.match(/^Ngày (.+) không hợp lệ\.$/);
  return invalidDate ? t("Ngày {name} không hợp lệ.", "Invalid {name} date.", { name: invalidDate[1] }) : t(value, typeof value === "string" ? errors[value] : undefined);
};

const STATUS = () => ({
  pending: { title: t("Chờ thanh toán", "Awaiting payment"), cls: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  confirmed: { title: t("Đã xác nhận", "Confirmed"), cls: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" },
  checked_in: { title: t("Đã check-in", "Checked in"), cls: "bg-indigo-50 text-indigo-700 ring-indigo-200", dot: "bg-indigo-500" },
  completed: { title: t("Hoàn thành", "Completed"), cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  cancelled: { title: t("Đã hủy", "Cancelled"), cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  no_show: { title: t("Vắng mặt", "No-show"), cls: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-500" },
  expired: { title: t("Hết hạn giữ chỗ", "Reservation expired"), cls: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
});
const PAYMENT = () => ({
  unpaid: { title: t("Chưa thu tiền", "Unpaid"), cls: "bg-amber-50 text-amber-700" },
  pending: { title: t("Chờ thanh toán", "Awaiting payment"), cls: "bg-amber-50 text-amber-700" },
  paid: { title: t("Đã thanh toán", "Paid"), cls: "bg-emerald-50 text-emerald-700" },
  expired: { title: t("Hết hạn", "Expired"), cls: "bg-slate-100 text-slate-600" },
  needs_review: { title: t("Cần đối soát", "Needs review"), cls: "bg-rose-50 text-rose-700" },
});
const ACTIONS = () => ({
  checked_in: { title: t("Check-in khách", "Check in customer"), desc: t("Xác nhận khách đã đến sân", "Confirm the customer has arrived"), color: "bg-[#153a8a] hover:bg-[#102d69] text-white" },
  completed: { title: t("Hoàn thành lượt chơi", "Complete session"), desc: t("Xác nhận khách đã kết thúc thời gian sử dụng sân", "Confirm the customer has finished using the court"), color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
  no_show: { title: t("Đánh dấu vắng mặt", "Mark as no-show"), desc: t("Khách không đến sân. Thao tác này không ghi nhận tiền đã thu hoặc tự hoàn tiền", "The customer did not arrive. This does not record a payment or automatically refund money"), color: "bg-slate-800 hover:bg-slate-900 text-white" },
});
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    method: options.method || "GET", credentials: "include", cache: "no-store",
    ...options,
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const error = new Error(json?.message || t("Máy chủ trả về HTTP {status}", "The server returned HTTP {status}", { status: res.status }));
    error.status = res.status;
    throw error;
  }
  return json.data;
}

function StatusPill({ value, payment = false }) {
  const cfg = (payment ? PAYMENT() : STATUS())[value];
  if (payment) return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${cfg?.cls || "bg-slate-100 text-slate-600"}`}>{cfg?.title || value || t("Chưa có", "Not available")}</span>;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${cfg?.cls || "bg-slate-50 text-slate-600 ring-slate-200"}`}>
    <span className={`size-1.5 rounded-full ${cfg?.dot || "bg-slate-400"}`} />{cfg?.title || value || "—"}
  </span>;
}

function StatCard({ icon: Icon, title, value, detail, color }) {
  const tones = { blue: "bg-slate-100 text-slate-700", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", rose: "bg-rose-50 text-rose-700", violet: "bg-blue-50 text-blue-700" };
  return <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex items-start justify-between gap-2"><p className="text-[13px] font-medium text-slate-500">{title}</p><span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tones[color] || tones.blue}`}><Icon size={19} /></span></div>
    <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{num().format(Number(value) || 0)}</p>
    <p className="mt-1 text-xs text-slate-400">{detail}</p>
  </div>;
}

function Info({ label, children }) {
  return <div className="min-w-0"><p className="mb-1 text-xs font-medium text-slate-400">{label}</p><div className="break-words text-sm font-semibold text-slate-800">{children || "—"}</div></div>;
}

function BookingDetails({ bookingId, onClose, onUpdated }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusBusy, setBusy] = useState(false);
  const [financeBusy, setFinanceBusy] = useState(false);
  const busy = statusBusy || financeBusy;
  const [reload, setReload] = useState(0);
  const dialogRef = useRef(null);
  const initialFocus = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    api(`/admin/bookings/${bookingId}`, { signal: controller.signal })
      .then(setDetail)
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [bookingId, reload]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
      if (e.key !== "Tab" || !dialogRef.current) return;
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), summary, [tabindex="0"]')].filter(element => element.getClientRects().length);
      if (e.shiftKey && (document.activeElement === controls[0] || document.activeElement === dialogRef.current)) { e.preventDefault(); controls.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === controls.at(-1)) { e.preventDefault(); controls[0]?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = old; };
  }, [onClose, busy]);

  useEffect(() => {
    initialFocus.current = document.activeElement;
    dialogRef.current?.focus();
    return () => initialFocus.current?.focus();
  }, []);

  const changeStatus = async (next) => {
    const action = ACTIONS()[next];
    if (!detail || !action || busy) return;
    if (!window.confirm(t("Bạn xác nhận thao tác \"{action}\" cho booking #{id}?\n\n{description}.", "Confirm \"{action}\" for booking #{id}?\n\n{description}.", { action: action.title, id: detail.booking_id, description: action.desc }))) return;
    setBusy(true); setError("");
    try {
      const token = await api("/admin/bookings/csrf");
      await api(`/admin/bookings/${detail.booking_id}/status`, {
        method: "PATCH", headers: { "X-CSRF-Token": token.csrf_token },
        body: JSON.stringify({ status: next, expected_status: detail.status }),
      });
      announceFinanceChange();
      setReload((n) => n + 1);
      const statusLabels = {
        checked_in: { vi: "Đã check-in", en: "Checked in" },
        completed: { vi: "Hoàn thành", en: "Completed" },
        no_show: { vi: "Vắng mặt", en: "No-show" },
      }[next] || { vi: next, en: next };
      onUpdated({ vi: `Đã cập nhật booking #${detail.booking_id}: ${statusLabels.vi}.`, en: `Booking #${detail.booking_id} updated: ${statusLabels.en}.` });
    } catch (e) {
      setError(e.message || { vi: "Cập nhật thất bại.", en: "Update failed." });
      if (e.status === 409) setReload((n) => n + 1);
    } finally { setBusy(false); }
  };

  const customer = detail ? [detail.first_name, detail.last_name].filter(Boolean).join(" ").trim() || detail.email : "";
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[3px] sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("Chi tiết booking {id}", "Booking {id} details", { id: bookingId })} className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7">
        <div><p className="text-xs font-bold uppercase tracking-[.16em] text-blue-700">{t("Chi tiết đơn đặt sân", "Booking details")}</p><h2 className="mt-1 text-xl font-bold text-slate-900">{t("Lịch đặt #", "Booking #")}{bookingId}</h2></div>
        <button type="button" aria-label={t("Đóng chi tiết", "Close details")} disabled={busy} onClick={onClose} className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"><X size={20}/></button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-7">
        {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{messageText(error)}</div>}
        {loading ? <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={19}/> {t("Đang tải booking...", "Loading booking...")}</div> : detail ? <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f6f8fc] p-4">
            <div className="flex flex-wrap items-center gap-2"><StatusPill value={detail.display_status || detail.status}/><StatusPill payment value={detail.payment_status}/></div>
            <span className="text-xs text-slate-500">{t("Tạo lúc", "Created at")} {displayDateTime(detail.created_at)}</span>
          </div>
          <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><CalendarDays size={17} className="text-blue-700"/> {t("Thông tin sân và lịch đặt", "Court and schedule")}</h3>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Info label={t("Tên sân", "Court name")}>{detail.court_name}</Info><Info label={t("Môn thể thao", "Sport")}>{detail.court_type}</Info>
              <Info label={t("Ngày sử dụng", "Booking date")}>{displayDate(detail.start_time)}</Info><Info label={t("Khung giờ", "Time slot")}>{displayHour(detail.start_time)} – {displayHour(detail.end_time)}</Info>
              <div className="sm:col-span-2"><Info label={t("Địa chỉ", "Address")}>{[detail.address_line, detail.district, detail.province].filter(Boolean).join(", ")}</Info></div>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><UserRound size={17} className="text-blue-700"/> {t("Khách đặt sân", "Booking customer")}</h3>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Info label={t("Họ tên", "Full name")}>{detail.customer_name || customer}</Info><Info label={t("Mã khách hàng", "Customer ID")}>#{detail.user_id}</Info>
              <Info label="Email">{detail.customer_email || detail.email}</Info><Info label={t("Số điện thoại", "Phone number")}>{detail.customer_phone || detail.phone_number || t("Chưa cung cấp", "Not provided")}</Info>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900"><Wallet size={17} className="text-blue-700"/> {t("Thông tin thanh toán gốc", "Original payment details")}</h3>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Info label={t("Số tiền", "Amount")}>{money(detail.amount)}</Info><Info label={t("Phương thức", "Payment method")}>{detail.payment_method === "cash" ? t("Tiền mặt tại sân", "Cash at court") : detail.payment_method === "vnpay" ? "VNPay" : t("Chuyển khoản", "Bank transfer")}</Info>
              <Info label={t("Mã chuyển khoản / VNPay", "Transfer / VNPay reference")}>{detail.vnp_txn_ref || detail.transfer_code}</Info><Info label={t("Mã giao dịch cổng TT", "Gateway transaction ID")}>{detail.vnp_transaction_no || detail.sepay_transaction_id}</Info>
              <Info label={t("Ngày nhận tiền", "Payment received at")}>{displayDateTime(detail.paid_at)}</Info>
              <Info label={t("Email biên nhận", "Receipt email")}>{detail.email_status === "sent" ? t("Đã gửi", "Sent") : detail.email_status === "failed" ? t("Gửi lỗi", "Failed to send") : t("Chưa gửi", "Not sent")}</Info>
              <Info label={t("Hết hạn giữ chỗ", "Reservation expiry")}>{displayDateTime(detail.expires_at)}</Info>
            </div>
            {detail.payment_status === "needs_review" && <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><ShieldAlert size={17} className="mt-0.5 shrink-0"/>{t("Giao dịch cần kiểm tra. Không xác nhận thanh toán bằng cách đổi trạng thái booking.", "This transaction needs review. Changing the booking status does not confirm payment.")}</div>}
          </section>
          <BookingFinancePanel bookingId={detail.booking_id} onBusy={setFinanceBusy} onUpdated={() => { setReload(value => value + 1); onUpdated({ vi: "Đã cập nhật giao dịch đặt sân.", en: "Court booking transaction updated." }); }} />
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs leading-5 text-blue-900"><ShieldCheck className="mr-1.5 inline" size={16}/> {t("Có thể đánh dấu vắng mặt cho lịch tiền mặt chưa thu sau giờ kết thúc. Hủy lịch không tự thu hoặc hoàn tiền; mỗi khoản thu và hoàn được ghi nhận riêng.", "Unpaid cash bookings can be marked as no-show after the session ends. Cancellation does not collect or refund money; every collection and refund is recorded separately.")}</div>
        </> : <div className="py-10 text-center text-sm text-slate-500">{t("Không có dữ liệu booking.", "No booking data available.")}</div>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-7">
        <button type="button" className={secondaryButton} onClick={onClose} disabled={busy}>{t("Đóng", "Close")}</button>
        {(detail?.allowed_actions || []).map((status) => {
          const cfg = ACTIONS()[status]; if (!cfg) return null;
          return <button key={status} type="button" onClick={() => changeStatus(status)} disabled={busy || loading} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition disabled:opacity-50 ${cfg.color}`}>
            {busy ? <LoaderCircle size={16} className="animate-spin"/> : <ClipboardCheck size={16}/>} {cfg.title}
          </button>;
        })}
      </div>
    </section>
  </div>;
}

export default function AdminBookings() {
  useAdminLocale();
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [courtId, setCourtId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState({ bookings: [], courts: [], summary: {}, pagination: { total: 0, total_pages: 0, page: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setKeyword(keywordDraft.trim()); }, 350);
    return () => clearTimeout(timer);
  }, [keywordDraft]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "10", status, payment_status: paymentStatus, sort });
    if (keyword) params.set("search", keyword);
    if (courtId) params.set("court_id", courtId);
    if (fromDate) params.set("from_date", fromDate);
    if (toDate) params.set("to_date", toDate);
    setLoading(true); setError("");
    api(`/admin/bookings?${params}`, { signal: controller.signal })
      .then((result) => setData(result))
      .catch((err) => { if (err.name !== "AbortError") setError(err.message || { vi: "Không thể tải đơn đặt sân.", en: "Unable to load bookings." }); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [keyword, status, paymentStatus, courtId, fromDate, toDate, sort, page, reload]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);
  const onChanged = useCallback((message) => { setNotice(message); refresh(); }, [refresh]);
  const clearFilters = () => { setKeywordDraft(""); setKeyword(""); setStatus("all"); setPaymentStatus("all"); setCourtId(""); setFromDate(""); setToDate(""); setSort("latest"); setPage(1); };
  const filterActive = useMemo(() => !!keywordDraft || status !== "all" || paymentStatus !== "all" || !!courtId || !!fromDate || !!toDate || sort !== "latest", [keywordDraft, status, paymentStatus, courtId, fromDate, toDate, sort]);
  const summary = data.summary || {};
  const pages = data.pagination || { total: 0, total_pages: 0, page: 1 };

  return <div className="space-y-6 text-slate-800">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-950 sm:text-[26px]">{t("Quản lý đơn đặt sân", "Booking management")}</h1>
          <AdminInfoTip label={t("Quy tắc thanh toán đặt sân", "Booking payment rules")}>
            {t("VNPay được hệ thống xác thực tự động. Tiền mặt chỉ ghi nhận khi Admin xác nhận đã thu. Các khoản hoàn được quản lý tách biệt trên sổ đối soát.", "VNPay is verified automatically by the backend. Cash is recorded only after admin collection confirmation. Refunds are tracked separately on the reconciliation ledger.")}
          </AdminInfoTip>
        </div>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">{t("Theo dõi lịch sử đặt sân, kiểm tra thanh toán và quản lý tiến độ khách sử dụng sân.", "Track booking history, review payments and manage customer sessions.")}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link to="/admin/booking-payments" className={secondaryButton}><Wallet size={16}/> {t("Đối soát thanh toán", "Payment reconciliation")}</Link>
        <Link to="/admin/courts" className={secondaryButton}><MapPin size={16}/> {t("Danh sách sân", "Court list")}</Link>
        <button type="button" onClick={refresh} disabled={loading} className={secondaryButton}><RefreshCcw size={16} className={loading ? "animate-spin" : ""}/> {t("Làm mới", "Refresh")}</button>
      </div>
    </div>

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"><span className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0"/>{messageText(notice)}</span><button type="button" onClick={() => setNotice("")} aria-label={t("Đóng thông báo", "Dismiss notification")}><X size={17}/></button></div>}
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><span className="flex items-center gap-2"><AlertCircle size={17}/>{messageText(error)}</span><button type="button" className="font-bold underline" onClick={refresh}>{t("Thử lại", "Retry")}</button></div>}

    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <StatCard title={t("Tổng đơn đặt sân", "Total bookings")} icon={TicketCheck} value={summary.total} detail={t("Tất cả lượt đặt", "All bookings")} color="blue"/>
      <StatCard title={t("Chờ thanh toán", "Awaiting payment")} icon={Clock3} value={summary.pending} detail={t("Giữ chỗ chưa hết hạn", "Unexpired reservations")} color="amber"/>
      <StatCard title={t("Sắp / đang diễn ra", "Upcoming / in progress")} icon={CalendarCheck2} value={summary.upcoming} detail={t("Đã xác nhận / check-in", "Confirmed / checked in")} color="violet"/>
      <StatCard title={t("Đã hoàn thành", "Completed")} icon={CheckCircle2} value={summary.completed} detail={t("Khách đã sử dụng sân", "Completed court sessions")} color="green"/>
      <StatCard title={t("Cần đối soát", "Needs review")} icon={ShieldAlert} value={summary.needs_review} detail={t("Giao dịch chuyển khoản bất thường", "Bank transfers requiring review")} color="rose"/>
    </div>

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">{t("Danh sách booking", "Booking list")}</h2><p className="mt-1 text-xs text-slate-500">{t("Thời gian hiển thị theo múi giờ Việt Nam (GMT+7). Hôm nay có", "Times are shown in Vietnam time (GMT+7). Today:")} <strong>{num().format(Number(summary.today) || 0)}</strong> {t("lịch đặt.", "bookings.")}</p></div>
          {filterActive && <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900"><FilterX size={14}/> {t("Xóa bộ lọc", "Clear filters")}</button>}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative sm:col-span-2"><span className="sr-only">{t("Tìm booking", "Search bookings")}</span><Search size={17} className="pointer-events-none absolute left-3 top-3 text-slate-400"/><input className={`${inputClass} pl-10`} value={keywordDraft} onChange={(e) => setKeywordDraft(e.target.value)} placeholder={t("Mã booking, sân, khách hàng, email, mã chuyển khoản...", "Booking ID, court, customer, email, transfer reference...")} maxLength={100}/></label>
          <label><span className="sr-only">{t("Trạng thái đặt sân", "Booking status")}</span><AdminSelect aria-label={t("Trạng thái đặt sân", "Booking status")} className={inputClass} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="all">{t("Tất cả trạng thái", "All statuses")}</option>{Object.entries(STATUS()).map(([code, cfg]) => <option value={code} key={code}>{cfg.title}</option>)}</AdminSelect></label>
          <label><span className="sr-only">{t("Trạng thái thanh toán", "Payment status")}</span><AdminSelect aria-label={t("Trạng thái thanh toán", "Payment status")} className={inputClass} value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}><option value="all">{t("Mọi thanh toán", "All payment statuses")}</option>{Object.entries(PAYMENT()).map(([code, cfg]) => <option key={code} value={code}>{cfg.title}</option>)}</AdminSelect></label>
          <label><span className="sr-only">{t("Sân", "Court")}</span><AdminSelect aria-label={t("Sân", "Court")} className={inputClass} value={courtId} onChange={(e) => { setCourtId(e.target.value); setPage(1); }}><option value="">{t("Tất cả sân", "All courts")}</option>{(data.courts || []).map((court) => <option key={court.court_id} value={court.court_id} data-admin-translate="off">{court.court_name} · #{court.court_id}</option>)}</AdminSelect></label>
          <label><span className="sr-only">{t("Từ ngày", "From date")}</span><input className={inputClass} type="date" title={t("Từ ngày sử dụng sân", "Booking start date")} value={fromDate} max={toDate || undefined} onChange={(e) => { setFromDate(e.target.value); setPage(1); }}/></label>
          <label><span className="sr-only">{t("Đến ngày", "To date")}</span><input className={inputClass} type="date" title={t("Đến ngày sử dụng sân", "Booking end date")} value={toDate} min={fromDate || undefined} onChange={(e) => { setToDate(e.target.value); setPage(1); }}/></label>
          <label><span className="sr-only">{t("Sắp xếp", "Sort")}</span><AdminSelect aria-label={t("Sắp xếp", "Sort")} className={inputClass} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="latest">{t("Mới tạo gần đây", "Newest first")}</option><option value="schedule_asc">{t("Giờ sử dụng: tăng dần", "Booking time: earliest first")}</option><option value="schedule_desc">{t("Giờ sử dụng: giảm dần", "Booking time: latest first")}</option></AdminSelect></label>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500"><tr>
            <th className="px-3 py-3 whitespace-nowrap">{t("Mã booking", "Booking ID")}</th><th className="px-3 py-3">{t("Sân / địa điểm", "Court / location")}</th><th className="px-3 py-3">{t("Khách hàng", "Customer")}</th><th className="px-3 py-3 whitespace-nowrap">{t("Ngày & giờ", "Date & time")}</th><th className="px-3 py-3 whitespace-nowrap">{t("Trạng thái", "Status")}</th><th className="px-3 py-3 whitespace-nowrap">{t("Thanh toán", "Payment")}</th><th className="px-3 py-3 text-right whitespace-nowrap">{t("Chi tiết", "Details")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? Array.from({ length: 5 }, (_, i) => <tr key={i}>{Array.from({ length: 7 }, (_, j) => <td key={j} className="px-3 py-5"><div className="h-3 animate-pulse rounded-full bg-slate-100"/></td>)}</tr>) : (data.bookings || []).length === 0 ? <tr><td colSpan={7} className="px-6 py-16 text-center"><CalendarDays size={34} className="mx-auto mb-3 text-slate-300"/><p className="font-semibold text-slate-700">{t("Không có booking phù hợp", "No matching bookings")}</p><p className="mt-1 text-xs text-slate-400">{t("Thử thay đổi bộ lọc hoặc chọn ngày khác.", "Try changing the filters or selecting another date.")}</p></td></tr> : (data.bookings || []).map((item) => {
              const customer = [item.first_name, item.last_name].filter(Boolean).join(" ").trim() || item.email || t("Thành viên", "Member");
              return <tr key={item.booking_id} className="align-middle transition-colors hover:bg-slate-50/70">
                <td className="px-3 py-4 whitespace-nowrap"><strong className="text-[13px] text-blue-800">#{item.booking_id}</strong><div className="mt-1 text-xs text-slate-400">{displayDateTime(item.created_at)}</div></td>
                <td className="max-w-52 px-3 py-4"><div className="line-clamp-2 font-semibold text-slate-900">{item.court_name}</div><div className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12}/>{[item.district, item.province].filter(Boolean).join(", ") || item.address_line || "—"}</div></td>
                <td className="px-3 py-4"><div className="max-w-40 truncate font-medium text-slate-800" title={customer}>{customer}</div><div className="mt-1 max-w-40 truncate text-xs text-slate-500" title={item.email}>{item.email}</div></td>
                <td className="px-3 py-4 whitespace-nowrap"><span className="font-semibold text-slate-800">{displayDate(item.start_time)}</span><div className="mt-1 text-xs text-slate-500">{displayHour(item.start_time)} – {displayHour(item.end_time)}</div></td>
                <td className="px-3 py-4 whitespace-nowrap"><StatusPill value={item.display_status || item.status}/></td>
                <td className="px-3 py-4 whitespace-nowrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill payment value={item.payment_status}/>
                    {item.refund_request_status === "pending" && <span className="inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">{t("Chờ duyệt hoàn", "Refund pending")}</span>}
                    {item.customer_confirm_status === "disputed" && <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">{t("Báo đối soát", "Disputed")}</span>}
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-slate-800">
                    {money(item.amount)}
                    {Number(item.refunded_amount) > 0 && <span className="ml-1.5 font-bold text-rose-600">−{money(item.refunded_amount)}</span>}
                  </div>
                </td>
                <td className="px-3 py-4 text-right whitespace-nowrap"><button type="button" onClick={() => setSelectedId(item.booking_id)} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50"><Eye size={14}/> {t("Xem", "View")}</button></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-4 text-xs text-slate-500 sm:px-5">
        <span>{!loading && !error ? <>{t("Tìm thấy", "Found")} <strong className="text-slate-800">{num().format(Number(pages.total) || 0)}</strong> {t("booking · Trang", "bookings · Page")} {pages.page || 1}/{Math.max(1, Number(pages.total_pages) || 1)}</> : loading ? t("Đang tải...", "Loading...") : t("Chưa tải được dữ liệu", "Unable to load data")}</span>
        <div className="flex items-center gap-2"><button type="button" aria-label={t("Trang trước", "Previous page")} disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft size={17}/></button>
          <span className="min-w-8 text-center font-bold tabular-nums">{page}</span>
          <button type="button" aria-label={t("Trang tiếp", "Next page")} disabled={loading || page >= (Number(pages.total_pages) || 1)} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronRight size={17}/></button></div>
      </div>
    </section>
    {selectedId != null && <BookingDetails bookingId={selectedId} onClose={() => setSelectedId(null)} onUpdated={onChanged} />}
  </div>;
}
