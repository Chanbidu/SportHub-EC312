import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle, Ban, CalendarDays, CheckCircle2,
  ChevronLeft, ChevronRight, Clock3, Eye,
  FilterX, LoaderCircle, LockKeyhole, Mail, Phone, RefreshCw,
  Search, ShieldAlert, ShieldCheck, ShoppingBag, Sparkles, UnlockKeyhole,
  UserRound, Users, X,
} from "lucide-react";

/**
 * SportHub — Customers admin dashboard.
 * Backed by AdminCustomerController.php. Does not expose privileged roles.
 * AdminRoute in React and requireAdmin() in PHP remain mandatory.
 */
// The page subscribes through useAdminLocale; helpers and async actions read the latest preference.
const t = adminMessage;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const currentLocale = () => t("vi-VN", "en-US");
const formatNum = (v) => new Intl.NumberFormat(currentLocale()).format(Number(v) || 0);
const formatMoney = (v) => new Intl.NumberFormat(currentLocale(), { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(v) || 0);
const dateOnly = (v) => {
  if (!v) return t("Chưa có", "Not available");
  const dt = new Date(String(v).includes("T") ? v : String(v).replace(" ", "T"));
  return Number.isNaN(dt.getTime()) ? String(v) : dt.toLocaleDateString(currentLocale());
};
const dateTime = (v) => {
  if (!v) return t("Chưa có", "Not available");
  const dt = new Date(String(v).includes("T") ? v : String(v).replace(" ", "T"));
  return Number.isNaN(dt.getTime()) ? String(v) : dt.toLocaleString(currentLocale(), { dateStyle: "short", timeStyle: "short" });
};
const displayName = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(" ").trim() || t("Thành viên SportHub", "SportHub member");
const initials = (u) => {
  const words = displayName(u).split(/\s+/).filter(Boolean);
  return (words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : words[0]?.slice(0, 2) || "SH").toLocaleUpperCase("vi-VN");
};
const roleStatus = (u) => Number(u?.is_banned) === 1;
const errors = {
  "Không nhận được mã bảo vệ CSRF.": "The CSRF security token was not received.",
  "Không thể cập nhật tài khoản.": "Unable to update the account.",
  "Không thể xử lý dữ liệu khách hàng lúc này.": "Customer data cannot be processed right now.",
  "Mã khách hàng không hợp lệ.": "Invalid customer ID.",
  "Mã xác thực không hợp lệ. Vui lòng tải lại trang.": "Invalid security token. Please reload the page.",
  "Từ khóa tìm kiếm không được quá 100 ký tự.": "Search terms cannot exceed 100 characters.",
  "Bộ lọc trạng thái không hợp lệ.": "Invalid status filter.",
  "Không tìm thấy tài khoản thành viên.": "Member account not found.",
  "Vui lòng gửi dữ liệu JSON.": "Please send JSON data.",
  "JSON không hợp lệ.": "Invalid JSON.",
  "Trạng thái tài khoản không hợp lệ.": "Invalid account status.",
  "Lý do khóa tài khoản phải dài từ 8 đến 500 ký tự.": "The ban reason must contain 8 to 500 characters.",
  "Tài khoản đã được cập nhật ở phiên khác. Vui lòng tải lại.": "The account was updated in another session. Please reload.",
  "Trạng thái tài khoản không thay đổi.": "The account status has not changed.",
};
const messageText = (value) => {
  const reverse = typeof value === "string" && Object.entries(errors).find(([, english]) => english === value);
  if (reverse) return t(reverse[0], reverse[1]);
  const http = typeof value === "string" && value.match(/^(?:Không thể tải dữ liệu|Unable to load data) \(HTTP (\d+)\)\.$/);
  if (http) return t("Không thể tải dữ liệu (HTTP {status}).", "Unable to load data (HTTP {status}).", { status: http[1] });
  const parameter = typeof value === "string" && value.match(/^Tham số (.+) không hợp lệ\.$/);
  return parameter ? t("Tham số {name} không hợp lệ.", "Invalid {name} parameter.", { name: parameter[1] }) : t(value, typeof value === "string" ? errors[value] : undefined);
};
const orderLabels = () => ({
  pending: t("Chờ xử lý", "Pending"), confirmed: t("Đã xác nhận", "Confirmed"), processing: t("Đang xử lý", "Processing"),
  packing: t("Đóng gói", "Packing"), shipping: t("Đang giao", "Shipping"), delivered: t("Đã giao", "Delivered"),
  completed: t("Hoàn thành", "Completed"), cancelled: t("Đã hủy", "Cancelled"), refunded: t("Hoàn tiền", "Refunded"), failed: t("Thất bại", "Failed"),
});
const bookingLabels = () => ({
  pending: t("Chờ xác nhận", "Awaiting confirmation"), confirmed: t("Đã xác nhận", "Confirmed"), checked_in: t("Đã check-in", "Checked in"),
  completed: t("Hoàn thành", "Completed"), cancelled: t("Đã hủy", "Cancelled"), no_show: t("Không đến", "No-show"), expired: t("Hết hạn", "Expired"),
});
const paymentLabel = (status) => ({
  pending: t("Chờ thanh toán", "Awaiting payment"), paid: t("Đã thanh toán", "Paid"),
  failed: t("Thất bại", "Failed"), refunded: t("Đã hoàn tiền", "Refunded"),
  cancelled: t("Đã hủy", "Cancelled"), unpaid: t("Chưa thanh toán", "Unpaid"),
})[status] || status || "—";
const inputClass = "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10";
const secondaryButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-700/15 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",
    credentials: "include",
    cache: "no-store",
    signal: options.signal,
    headers: { Accept: "application/json", ...(options.headers || {}) },
    ...(options.body !== undefined ? { body: options.body } : {}),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success !== true) {
    const err = new Error(json?.message || t("Không thể tải dữ liệu (HTTP {status}).", "Unable to load data (HTTP {status}).", { status: response.status }));
    err.status = response.status;
    throw err;
  }
  return json.data || {};
}

function Avatar({ user, size = "md" }) {
  const [broken, setBroken] = useState(false);
  const sizes = size === "lg" ? "h-16 w-16 text-xl" : "h-11 w-11 text-sm";
  const avatar = user?.avatar_url;
  useEffect(() => setBroken(false), [avatar]);
  return avatar && !broken ? (
    <img className={`${sizes} shrink-0 rounded-2xl border border-slate-200 object-cover`} src={avatar} alt={t("Ảnh đại diện thành viên", "Member avatar")} onError={() => setBroken(true)} />
  ) : (
    <div className={`${sizes} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 font-extrabold text-blue-700`} aria-hidden="true">
      {initials(user)}
    </div>
  );
}

function StatusTag({ banned }) {
  return banned ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-100 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700"><Ban size={12} />{t("Đã khóa", "Banned")}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{t("Hoạt động", "Active")}</span>
  );
}

function SmallStatus({ status, labels }) {
  const warn = ["pending", "processing", "packing", "confirmed"].includes(status);
  const negative = ["cancelled", "failed", "refunded", "expired", "no_show"].includes(status);
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${negative ? "bg-rose-50 text-rose-700" : warn ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{labels[status] || status || "—"}</span>;
}

function StatCard({ icon: Icon, title, value, note, tone = "blue", isLoading }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700", violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}><Icon size={19} /></span>
      </div>
      {isLoading ? <div className="mt-2 h-8 w-20 animate-pulse rounded-lg bg-slate-100" /> : <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-3xl">{formatNum(value)}</p>}
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function LoadingList() {
  return <div className="space-y-3 p-5" role="status" aria-label={t("Đang tải danh sách khách hàng", "Loading customers")}>{Array.from({ length: 5 }, (_, i) => (
    <div key={i} className="flex animate-pulse items-center gap-4 rounded-xl border border-slate-100 p-4"><div className="h-11 w-11 rounded-xl bg-slate-100"/><div className="flex-1 space-y-2"><div className="h-3 w-36 rounded bg-slate-100"/><div className="h-3 w-52 max-w-full rounded bg-slate-100"/></div><div className="hidden h-5 w-20 rounded bg-slate-100 sm:block"/></div>
  ))}</div>;
}

function DetailDrawer({ id, onClose, onChangeRequest }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("orders");
  const reload = useCallback(async (signal) => {
    setLoading(true); setError("");
    try { setDetails(await request(`/admin/customers/${id}`, { signal })); }
    catch (err) { if (err.name !== "AbortError") setError(err.message); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    const keydown = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", keydown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);
  const customer = details?.customer;
  const summary = details?.summary || {};
  const history = tab === "orders" ? (details?.orders || []) : (details?.bookings || []);
  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/55 backdrop-blur-[2px]" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={t("Chi tiết khách hàng", "Customer details")} className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-[#f7f9fc] shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div><p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-600">{t("Hồ sơ thành viên", "Member profile")}</p><h2 className="mt-1 text-lg font-bold text-slate-900">{t("Chi tiết khách hàng #", "Customer details #")}{id}</h2></div>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label={t("Đóng chi tiết", "Close details")}><X size={21}/></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? <div className="flex items-center justify-center gap-2 p-14 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={19}/>{t("Đang tải hồ sơ...", "Loading profile...")}</div> : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"><AlertCircle className="mr-2 inline" size={17}/>{messageText(error)}<button className="ml-2 font-bold underline" onClick={() => reload()}>{t("Thử lại", "Retry")}</button></div>
          ) : customer ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start gap-4"><Avatar user={customer} size="lg"/><div className="min-w-0 flex-1"><h3 className="text-xl font-extrabold text-slate-900">{displayName(customer)}</h3><p className="mt-1 break-all text-sm text-slate-500">{customer.email}</p><div className="mt-2 flex flex-wrap gap-2"><StatusTag banned={roleStatus(customer)}/><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{customer.membership_tier || t("Thành viên", "Member")}</span></div></div></div>
                <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                  <Info icon={Mail} label="Email" value={customer.email}/><Info icon={Phone} label={t("Số điện thoại", "Phone number")} value={customer.phone_number || t("Chưa cập nhật", "Not provided")}/>
                  <Info icon={CalendarDays} label={t("Ngày tham gia", "Joined on")} value={dateOnly(customer.created_at)}/><Info icon={Clock3} label={t("Đăng nhập cuối", "Last login")} value={dateTime(customer.last_login_at)}/>
                  <Info icon={UserRound} label={t("Đăng ký qua", "Sign-up method")} value={customer.auth_provider === "google" ? "Google" : t("Email & mật khẩu", "Email & password")}/><Info icon={Sparkles} label={t("Điểm tích lũy", "Loyalty points")} value={t("{count} điểm", "{count} points", { count: formatNum(customer.loyalty_coin) })}/>
                </div>
                {roleStatus(customer) && customer.banned_reason && <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-800"><strong>{t("Lý do khóa:", "Ban reason:")}</strong> {customer.banned_reason}</div>}
                <button type="button" className={`mt-5 w-full ${roleStatus(customer) ? primaryButton : "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-rose-100"}`} onClick={() => onChangeRequest(customer)}>
                  {roleStatus(customer) ? <UnlockKeyhole size={17}/> : <LockKeyhole size={17}/>}{roleStatus(customer) ? t("Mở khóa thành viên", "Unban member") : t("Khóa tài khoản thành viên", "Ban member account")}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <Metric label={t("Đơn mua", "Orders")} value={formatNum(summary.order_count)}/><Metric label={t("Đặt sân", "Court bookings")} value={formatNum(summary.booking_count)}/><Metric label={t("Đã ghi nhận", "Recorded revenue")} value={formatMoney(summary.lifetime_spend)} compact/>
              </div>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex gap-1 border-b border-slate-200 p-3">
                  {[{value:"orders",text:t("Lịch sử đơn mua", "Order history"),icon:ShoppingBag},{value:"bookings",text:t("Lịch đặt sân", "Booking history"),icon:CalendarDays}].map(({value,text,icon:Icon})=><button key={value} onClick={()=>setTab(value)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${tab===value?"bg-blue-600 text-white":"text-slate-600 hover:bg-slate-100"}`}><Icon size={16}/>{text}</button>)}
                </div>
                <div className="space-y-0 divide-y divide-slate-100">
                  {history.length === 0 ? <div className="py-12 text-center text-sm text-slate-500">{tab === "orders" ? t("Chưa có đơn hàng.", "No orders yet.") : t("Chưa có lịch đặt sân.", "No bookings yet.")}</div> : history.map((entry)=>tab === "orders" ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4" key={entry.order_id}><div><p className="font-bold text-slate-800">#{entry.order_number}</p><p className="mt-1 text-xs text-slate-500">{dateTime(entry.created_at)} · {entry.payment_status === "paid" ? t("Đã thanh toán", "Paid") : t("Thanh toán: {status}", "Payment: {status}", { status: paymentLabel(entry.payment_status) })}</p></div><div className="text-right"><p className="mb-1 text-sm font-bold text-slate-900">{formatMoney(entry.total_amount)}</p><SmallStatus status={entry.status} labels={orderLabels()}/></div></div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4" key={entry.booking_id}><div><p className="font-bold text-slate-800">{t("Lịch đặt #", "Booking #")}{entry.booking_id} {t("· Sân #", "· Court #")}{entry.court_id}</p><p className="mt-1 text-xs text-slate-500">{dateTime(entry.start_time)} → {dateTime(entry.end_time)}</p></div><SmallStatus status={entry.status} labels={bookingLabels()}/></div>
                  ))}
                </div>
                {history.length >= 20 && <p className="border-t border-slate-100 p-3 text-center text-xs text-slate-500">{t("Hiển thị 20 bản ghi gần nhất.", "Showing the 20 most recent records.")}</p>}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Info({ icon: Icon, label, value }) {
  return <div className="flex min-w-0 items-start gap-2"><Icon size={16} className="mt-0.5 shrink-0 text-blue-500"/><div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="break-words font-semibold text-slate-800">{value}</p></div></div>;
}
function Metric({ label, value, compact }) {
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm"><p className="text-xs text-slate-500">{label}</p><p className={`${compact?"text-sm sm:text-base":"text-lg sm:text-xl"} mt-1 break-all font-extrabold text-slate-900 tabular-nums`}>{value}</p></div>;
}

export default function AdminCustomers() {
  useAdminLocale();
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, banned: 0, new_this_month: 0 });
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailId, setDetailId] = useState(null);
  const [confirmUser, setConfirmUser] = useState(null);
  const [banReason, setBanReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const refresh = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    if (!confirmUser) return undefined;
    const onKey = (event) => { if (event.key === "Escape" && !saving) setConfirmUser(null); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [confirmUser, saving]);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchDraft.trim()); setPage(1); }, 420);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError("");
      const params = new URLSearchParams({ search, status, page: String(page), limit: String(limit) });
      try {
        const data = await request(`/admin/customers?${params.toString()}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRows(Array.isArray(data.customers) ? data.customers : []);
        setStats(data.stats || { total: 0, active: 0, banned: 0, new_this_month: 0 });
        setPagination(data.pagination || { page, total: 0, total_pages: 1 });
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [search, status, page, limit, revision]);

  const visibleRange = useMemo(() => {
    const start = Number(pagination.total) === 0 ? 0 : (page - 1) * limit + 1;
    const end = Math.min(page * limit, Number(pagination.total) || 0);
    return { start, end };
  }, [pagination, page, limit]);

  const openStatusChange = useCallback((user) => {
    setConfirmUser(user);
    setBanReason("");
    setActionError("");
    setDetailId(null);
  }, []);
  const submitStatus = async (event) => {
    event.preventDefault();
    if (!confirmUser || saving) return;
    const ban = !roleStatus(confirmUser);
    if (ban && banReason.trim().length < 8) { setActionError({ vi: "Vui lòng nhập lý do khóa ít nhất 8 ký tự.", en: "Enter a ban reason of at least 8 characters." }); return; }
    setSaving(true); setActionError("");
    try {
      const csrf = await request("/admin/customers/csrf");
      if (!csrf.csrf_token) throw new Error(t("Không nhận được mã bảo vệ CSRF.", "The CSRF security token was not received."));
      await request(`/admin/customers/${confirmUser.user_id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({ is_banned: ban, expected_is_banned: roleStatus(confirmUser), reason: ban ? banReason.trim() : "" }),
      });
      setNotice({ vi: ban ? "Đã khóa tài khoản {email}." : "Đã mở khóa tài khoản {email}.", en: ban ? "Account {email} has been banned." : "Account {email} has been unbanned.", params: { email: confirmUser.email } });
      setConfirmUser(null);
      refresh();
    } catch (err) { setActionError(err.message || { vi: "Không thể cập nhật tài khoản.", en: "Unable to update the account." }); }
    finally { setSaving(false); }
  };
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10 text-slate-900">
      <section className="relative overflow-hidden rounded-3xl bg-[#0d1b36] px-5 py-7 text-white shadow-lg shadow-slate-800/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border-[52px] border-blue-400/10"/>
        <div className="pointer-events-none absolute -bottom-40 right-36 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl"/>
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-xl"><div className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.22em] text-blue-300"><ShieldCheck size={15}/> {t("SportHub Admin · Khách hàng", "SportHub Admin · Customers")}</div><h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("Quản lý khách hàng", "Customer management")}</h1><p className="mt-2 text-sm leading-6 text-slate-300">{t("Theo dõi tài khoản thành viên, lịch sử mua hàng, đặt sân và trạng thái truy cập — dữ liệu trực tiếp từ hệ thống.", "Track member accounts, orders, court bookings and access status using live system data.")}</p></div>
          <button className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-60" onClick={refresh} disabled={loading}><RefreshCw size={17} className={loading?"animate-spin":""}/>{t("Làm mới", "Refresh")}</button>
        </div>
      </section>

      {notice && <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status"><span className="flex items-center gap-2"><CheckCircle2 size={18}/>{messageText(notice)}</span><button onClick={()=>setNotice("")} aria-label={t("Đóng thông báo", "Dismiss notification")}><X size={16}/></button></div>}
      {error && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert"><span className="flex items-center gap-2"><AlertCircle size={18}/>{messageText(error)}</span><button className="font-semibold underline" onClick={refresh}>{t("Thử lại", "Retry")}</button></div>}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4" aria-label={t("Thống kê thành viên", "Member statistics")}>
        <StatCard icon={Users} title={t("Tổng thành viên", "Total members")} value={stats.total} note={t("Tài khoản có vai trò member", "Accounts with the member role")} tone="blue" isLoading={loading && revision===0}/>
        <StatCard icon={ShieldCheck} title={t("Đang hoạt động", "Active")} value={stats.active} note={t("Không bị khóa truy cập", "Accounts with access enabled")} tone="green" isLoading={loading && revision===0}/>
        <StatCard icon={Ban} title={t("Đã khóa", "Banned")} value={stats.banned} note={t("Bị hạn chế đăng nhập", "Sign-in restricted")} tone="amber" isLoading={loading && revision===0}/>
        <StatCard icon={Sparkles} title={t("Mới trong tháng", "New this month")} value={stats.new_this_month} note={t("Tài khoản đăng ký tháng này", "Accounts registered this month")} tone="violet" isLoading={loading && revision===0}/>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label={t("Danh sách khách hàng", "Customer list")}>
        <div className="border-b border-slate-100 px-4 py-5 sm:px-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-extrabold text-slate-900">{t("Danh sách thành viên", "Member list")}</h2><p className="mt-1 text-xs text-slate-500">{t("Tìm kiếm và xem hồ sơ khách hàng trong hệ thống.", "Search and view customer profiles in the system.")}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{formatNum(pagination.total)} {t("kết quả", "results")}</span></div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_120px]">
            <label className="relative block"><Search size={18} className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400"/><input value={searchDraft} onChange={(e)=>setSearchDraft(e.target.value)} className={`${inputClass} pl-10`} placeholder={t("Tìm tên, email, số điện thoại, ID...", "Search name, email, phone number, ID...")} aria-label={t("Tìm kiếm khách hàng", "Search customers")} maxLength={100}/></label>
            <AdminSelect className={inputClass} value={status} onChange={(e)=>{setStatus(e.target.value);setPage(1);}} aria-label={t("Lọc trạng thái", "Filter by status")}><option value="all">{t("Tất cả trạng thái", "All statuses")}</option><option value="active">{t("Đang hoạt động", "Active")}</option><option value="banned">{t("Đã khóa", "Banned")}</option></AdminSelect>
            <AdminSelect className={inputClass} value={limit} onChange={(e)=>{setLimit(Number(e.target.value));setPage(1);}} aria-label={t("Số dòng mỗi trang", "Rows per page")}><option value={10}>{t("10 / trang", "10 / page")}</option><option value={15}>{t("15 / trang", "15 / page")}</option><option value={25}>{t("25 / trang", "25 / page")}</option><option value={50}>{t("50 / trang", "50 / page")}</option></AdminSelect>
          </div>
          {(searchDraft || status!=="all") && <button className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-blue-700 hover:underline" onClick={()=>{setSearchDraft("");setSearch("");setStatus("all");setPage(1);}}><FilterX size={15}/>{t("Xóa bộ lọc", "Clear filters")}</button>}
        </div>
        {loading ? <LoadingList/> : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center"><div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100"><Users size={28} className="text-slate-400"/></div><h3 className="font-bold text-slate-800">{t("Không tìm thấy khách hàng", "No customers found")}</h3><p className="mt-1 text-sm text-slate-500">{t("Hãy thử thay đổi từ khóa hoặc bộ lọc tìm kiếm.", "Try changing the search term or filters.")}</p></div>
        ) : <>
          <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-bold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-4">{t("Khách hàng", "Customer")}</th><th className="px-4 py-4">{t("Liên hệ", "Contact")}</th><th className="px-4 py-4">{t("Đăng ký", "Registered")}</th><th className="px-4 py-4 text-center">{t("Đơn hàng", "Orders")}</th><th className="px-4 py-4 text-right">{t("Đã ghi nhận", "Recorded revenue")}</th><th className="px-4 py-4">{t("Trạng thái", "Status")}</th><th className="px-5 py-4 text-right">{t("Thao tác", "Actions")}</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((u)=><tr className="transition hover:bg-blue-50/30" key={u.user_id}><td className="px-5 py-4"><div className="flex items-center gap-3"><Avatar user={u}/><div className="min-w-0"><p className="max-w-[180px] truncate font-bold text-slate-900" title={displayName(u)}>{displayName(u)}</p><p className="mt-0.5 text-xs text-slate-500">ID #{u.user_id} · {u.membership_tier || "Bronze"}</p></div></div></td><td className="px-4 py-4"><p className="max-w-[210px] truncate font-medium text-slate-700" title={u.email}>{u.email}</p><p className="mt-1 text-xs text-slate-500">{u.phone_number || t("Chưa cập nhật số điện thoại", "Phone number not provided")}</p></td><td className="px-4 py-4 text-slate-600">{dateOnly(u.created_at)}</td><td className="px-4 py-4 text-center font-bold tabular-nums">{formatNum(u.order_count)}</td><td className="px-4 py-4 text-right font-bold text-slate-800 tabular-nums">{formatMoney(u.lifetime_spend)}</td><td className="px-4 py-4"><StatusTag banned={roleStatus(u)}/></td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button onClick={()=>setDetailId(u.user_id)} title={t("Xem hồ sơ", "View profile")} aria-label={t("Xem hồ sơ {name}", "View profile for {name}", { name: displayName(u) })} className="rounded-xl p-2 text-blue-700 hover:bg-blue-50"><Eye size={19}/></button><button onClick={()=>openStatusChange(u)} title={roleStatus(u)?t("Mở khóa", "Unban"):t("Khóa tài khoản", "Ban account")} aria-label={`${roleStatus(u)?t("Mở khóa", "Unban"):t("Khóa", "Ban")} ${displayName(u)}`} className={`rounded-xl p-2 ${roleStatus(u)?"text-emerald-700 hover:bg-emerald-50":"text-rose-700 hover:bg-rose-50"}`}>{roleStatus(u)?<UnlockKeyhole size={18}/>:<LockKeyhole size={18}/>}</button></div></td></tr>)}</tbody></table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4 sm:px-6"><p className="text-xs text-slate-500">{t("Hiển thị", "Showing")} <strong>{formatNum(visibleRange.start)}–{formatNum(visibleRange.end)}</strong> {t("trên", "of")} <strong>{formatNum(pagination.total)}</strong> {t("khách hàng", "customers")}</p><div className="flex items-center gap-2"><button aria-label={t("Trang trước", "Previous page")} className={secondaryButton} disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={17}/></button><span className="px-1 text-sm font-semibold text-slate-700">{formatNum(page)} / {formatNum(pagination.total_pages)}</span><button aria-label={t("Trang sau", "Next page")} className={secondaryButton} disabled={page>=Number(pagination.total_pages||1)} onClick={()=>setPage(p=>p+1)}><ChevronRight size={17}/></button></div></div>
        </>}
      </section>
      <p className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-800"><ShieldAlert size={17} className="mt-0.5 shrink-0"/>{t("Trang này chỉ thao tác với tài khoản member. Khóa tài khoản sẽ thu hồi phiên đăng nhập hiện có; dữ liệu đơn hàng và lịch đặt sân vẫn được giữ nguyên. Doanh thu ghi nhận dùng cùng quy tắc với Dashboard.", "This page manages member accounts. Banning an account revokes existing sessions while preserving orders and booking history. Recorded revenue follows the same rules as the Dashboard.")}</p>
      {detailId !== null && <DetailDrawer id={detailId} onClose={()=>setDetailId(null)} onChangeRequest={openStatusChange}/>}
      {confirmUser && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget&&!saving)setConfirmUser(null);}}><form onSubmit={submitStatus} role="dialog" aria-modal="true" aria-label={t("Xác nhận thay đổi trạng thái", "Confirm status change")} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"><div className="flex items-start gap-3"><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${roleStatus(confirmUser)?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700"}`}>{roleStatus(confirmUser)?<UnlockKeyhole size={22}/>:<LockKeyhole size={22}/>}</span><div><h3 className="text-lg font-extrabold text-slate-900">{roleStatus(confirmUser)?t("Mở khóa tài khoản?", "Unban this account?"):t("Khóa tài khoản?", "Ban this account?")}</h3><p className="mt-1 break-all text-sm text-slate-600">{confirmUser.email}</p></div></div><p className="mt-4 text-sm leading-6 text-slate-600">{roleStatus(confirmUser)?t("Thành viên sẽ có thể đăng nhập lại sau khi mở khóa. Các phiên cũ vẫn hết hiệu lực.", "The member can sign in again after being unbanned. Previous sessions remain invalid."):t("Khóa sẽ chặn thành viên đăng nhập và thu hồi phiên hiện có. Đơn hàng và lịch sử vẫn được lưu.", "Banning prevents sign-in and revokes existing sessions. Orders and history are preserved.")}</p>{!roleStatus(confirmUser)&&<label className="mt-4 block text-sm font-semibold text-slate-700">{t("Lý do khóa", "Ban reason")} <span className="text-rose-600">*</span><textarea className={`${inputClass} mt-2 min-h-[100px] resize-y`} value={banReason} onChange={(e)=>setBanReason(e.target.value)} placeholder={t("Ví dụ: Vi phạm điều khoản sử dụng...", "Example: Violation of the terms of use...")} maxLength={500} required/></label>}{actionError&&<p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{messageText(actionError)}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setConfirmUser(null)} disabled={saving} className={secondaryButton}>{t("Đóng", "Close")}</button><button type="submit" disabled={saving} className={roleStatus(confirmUser)?primaryButton:"inline-flex min-h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"}>{saving?<LoaderCircle size={17} className="animate-spin"/>:roleStatus(confirmUser)?<UnlockKeyhole size={17}/>:<LockKeyhole size={17}/>} {roleStatus(confirmUser)?t("Xác nhận mở khóa", "Confirm unban"):t("Xác nhận khóa", "Confirm ban")}</button></div></form></div>}
    </div>
  );
}
