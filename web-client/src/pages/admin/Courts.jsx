import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, BadgeCheck, CalendarClock, CheckCircle2, ChevronLeft,
  ChevronRight, Clock3, ImageOff, Loader2, Pencil, Plus, RefreshCcw, Search,
  ShieldAlert, ShieldCheck, Store, Users, X,
} from "lucide-react";

// The page subscribes through useAdminLocale; helpers and async actions read the latest preference.
const t = adminMessage;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const number = () => new Intl.NumberFormat(t("vi-VN", "en-US"));
const currency = (v) => `${number().format(Number(v) || 0)} ₫`;
const DAYS = () => [t("Chủ nhật", "Sunday"), t("Thứ hai", "Monday"), t("Thứ ba", "Tuesday"), t("Thứ tư", "Wednesday"), t("Thứ năm", "Thursday"), t("Thứ sáu", "Friday"), t("Thứ bảy", "Saturday")];
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50";
const buttonPrimary = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#153a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0e2d72] disabled:cursor-not-allowed disabled:opacity-60";
const buttonSecondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";

const emptyCourt = () => ({
  court_name: "", court_type: "Cầu lông", address_line: "", district: "", province: "",
  price_per_hour: "", latitude: "", longitude: "", image_url: "", description: "",
});
const defaultHours = () => DAYS().map((_, day_of_week) => ({
  day_of_week, opens_at: "06:00", closes_at: "22:00", is_closed: false,
}));
const trimClock = (value, fallback) => String(value || fallback).slice(0, 5);
const friendlyTime = (value) => {
  if (!value) return "—";
  const raw = String(value).replace(" ", "T");
  const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}+07:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(t("vi-VN", "en-US"), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
};
const count = (value) => number().format(Number(value) || 0);
const errors = {
  "Máy chủ không cấp mã bảo mật CSRF.": "The server did not issue a CSRF security token.",
  "ID sân không hợp lệ.": "Invalid court ID.",
  "Yêu cầu phải gửi JSON.": "The request must contain JSON.",
  "JSON không hợp lệ.": "Invalid JSON.",
  "Dữ liệu phải là đối tượng JSON.": "The payload must be a JSON object.",
  "Phiên bảo mật không hợp lệ. Hãy tải lại trang.": "Invalid security session. Please reload the page.",
  "Không thể xử lý sân lúc này. Vui lòng thử lại.": "Courts cannot be processed right now. Please try again.",
  "Giá thuê phải lớn hơn 0 và không vượt quá 99.999.999,99 đồng/giờ.": "The hourly rate must be greater than 0 and no more than VND 99,999,999.99.",
  "Vĩ độ và kinh độ phải được nhập cùng nhau.": "Latitude and longitude must be entered together.",
  "Vĩ độ không hợp lệ.": "Invalid latitude.",
  "Kinh độ không hợp lệ.": "Invalid longitude.",
  "URL hình ảnh phải bắt đầu bằng http:// hoặc https://.": "The image URL must start with http:// or https://.",
  "ID chủ sân không hợp lệ.": "Invalid court owner ID.",
  "Không tìm thấy tài khoản chủ sân hợp lệ.": "No eligible court owner account was found.",
  "Không tìm thấy sân thể thao.": "Court not found.",
  "Không tìm thấy sân.": "Court not found.",
  "Trạng thái sân không hợp lệ.": "Invalid court status.",
  "Bộ lọc quá dài.": "The filter is too long.",
  "Từ khóa quá dài.": "The search term is too long.",
  "Thiếu owner_user_id.": "The owner_user_id field is required.",
  "Cần nhập đủ 7 ngày hoạt động.": "Enter operating hours for all 7 days.",
  "Lịch hoạt động không hợp lệ.": "Invalid operating schedule.",
  "Ngày trong tuần bị trùng hoặc không hợp lệ.": "A weekday is duplicated or invalid.",
  "Giờ mở/đóng phải có dạng HH:MM và giờ đóng lớn hơn giờ mở.": "Opening and closing times must use HH:MM, with closing time after opening time.",
  "Lịch cần đủ Chủ nhật đến Thứ bảy.": "The schedule must include Sunday through Saturday.",
};
function messageText(value) {
  if (typeof value !== "string") return t(value);
  const reverse = Object.entries(errors).find(([, english]) => english === value);
  if (reverse) return t(reverse[0], reverse[1]);
  const http = value.match(/^(?:Máy chủ trả về HTTP|The server returned HTTP) (\d+)$/);
  if (http) return t("Máy chủ trả về HTTP {status}", "The server returned HTTP {status}", { status: http[1] });
  const parameter = value.match(/^Tham số (.+) không hợp lệ\.$/);
  if (parameter) return t("Tham số {name} không hợp lệ.", "Invalid {name} parameter.", { name: parameter[1] });
  const stringField = value.match(/^Trường (.+) phải là chuỗi\.$/);
  if (stringField) return t("Trường {name} phải là chuỗi.", "The {name} field must contain text.", { name: stringField[1] });
  const required = value.match(/^Vui lòng nhập (.+)\.$/);
  if (required) return t("Vui lòng nhập {name}.", "Please enter {name}.", { name: required[1] });
  const length = value.match(/^Trường (.+) quá dài hoặc không đúng UTF-8\.$/);
  if (length) return t("Trường {name} quá dài hoặc không đúng UTF-8.", "The {name} field is too long or is not valid UTF-8.", { name: length[1] });
  const conflict = value.match(/^Lịch mới xung đột với lượt đặt sân #(\d+)\. Hãy giữ khung giờ đã đặt hoặc xử lý booking trước\.$/);
  if (conflict) return t("Lịch mới xung đột với lượt đặt sân #{id}. Hãy giữ khung giờ đã đặt hoặc xử lý booking trước.", "The new schedule conflicts with booking #{id}. Keep the booked time slot or resolve the booking first.", { id: conflict[1] });
  const future = value.match(/^Sân còn (\d+) lượt đặt đang hiệu lực\. Các lượt này KHÔNG bị hủy khi ngừng sân\. Hãy xác nhận tiếp tục\.$/);
  if (future) return t("Sân còn {count} lượt đặt đang hiệu lực. Các lượt này KHÔNG bị hủy khi ngừng sân. Hãy xác nhận tiếp tục.", "This court has {count} valid bookings. Deactivating the court preserves these bookings. Please confirm to continue.", { count: future[1] });
  return t(value, errors[value]);
}
const bookingStatus = (value) => ({
  pending: t("Chờ thanh toán", "Awaiting payment"), confirmed: t("Đã xác nhận", "Confirmed"),
  checked_in: t("Đã check-in", "Checked in"), completed: t("Hoàn thành", "Completed"),
  cancelled: t("Đã hủy", "Cancelled"), expired: t("Hết hạn", "Expired"),
  no_show: t("Vắng mặt", "No-show"),
})[value] || value || "—";

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    const error = new Error(result?.message || t("Máy chủ trả về HTTP {status}", "The server returned HTTP {status}", { status: response.status }));
    error.status = response.status;
    error.data = result?.data;
    throw error;
  }
  return result.data;
}

function StatusBadge({ status }) {
  return status === "active" ? (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">
      <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" /> {t("Đang hoạt động", "Active")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
      <span className="size-1.5 shrink-0 rounded-full bg-slate-400" /> {t("Tạm ngừng", "Inactive")}
    </span>
  );
}

function StatCard({ title, value, icon: Icon, accent = "blue", detail }) {
  const theme = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    slate: "bg-slate-100 text-slate-600",
    purple: "bg-violet-50 text-violet-700",
  }[accent];
  return (
    <div className="rounded-[20px] border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-slate-500">{title}</p>
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${theme}`}><Icon size={20} /></span>
      </div>
      <p className="mt-1 text-[27px] font-bold tracking-tight text-slate-900 tabular-nums">{count(value)}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

function Modal({ title, subtitle, children, onClose, width = "max-w-3xl" }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = old; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[3px] sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[94dvh] w-full ${width} flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl`}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" aria-label={t("Đóng", "Close")} onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
      </section>
    </div>
  );
}

function Field({ label, children, required, className = "", hint }) {
  return <label className={`block min-w-0 ${className}`}>
    <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">{label} {required && <span className="text-rose-500">*</span>}</span>
    {children}
    {hint && <span className="mt-1.5 block text-xs text-slate-400">{hint}</span>}
  </label>;
}

function CourtFields({ values, onChange }) {
  const change = (key, value) => onChange((old) => ({ ...old, [key]: value }));
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <Field label={t("Tên sân", "Court name")} required>
      <input className={inputClass} required maxLength={150} value={values.court_name} onChange={(e) => change("court_name", e.target.value)} placeholder={t("VD: Sân cầu lông Đại học Quốc gia", "Example: National University Badminton Court")} />
    </Field>
    <Field label={t("Môn thể thao", "Sport")} required>
      <input className={inputClass} required maxLength={100} list="sporthub-court-sports" value={values.court_type} onChange={(e) => change("court_type", e.target.value)} placeholder={t("Cầu lông / Pickleball / Bóng đá...", "Badminton / Pickleball / Football...")} />
      <datalist id="sporthub-court-sports"><option value="Cầu lông" label={t("Cầu lông", "Badminton")}/><option value="Pickleball"/><option value="Bóng đá" label={t("Bóng đá", "Football")}/><option value="Tennis"/><option value="Bóng rổ" label={t("Bóng rổ", "Basketball")}/><option value="Bóng chuyền" label={t("Bóng chuyền", "Volleyball")}/></datalist>
    </Field>
    <Field label={t("Địa chỉ", "Address")} className="sm:col-span-2" required>
      <input className={inputClass} required maxLength={255} value={values.address_line} onChange={(e) => change("address_line", e.target.value)} placeholder={t("Số nhà, đường, phường...", "Street number, street, ward...")} />
    </Field>
    <Field label={t("Quận / huyện", "District")}>
      <input className={inputClass} maxLength={150} value={values.district} onChange={(e) => change("district", e.target.value)} placeholder={t("VD: Thủ Đức", "Example: Thu Duc")} />
    </Field>
    <Field label={t("Tỉnh / thành phố", "Province / city")}>
      <input className={inputClass} maxLength={150} value={values.province} onChange={(e) => change("province", e.target.value)} placeholder={t("VD: Thành phố Hồ Chí Minh", "Example: Ho Chi Minh City")} />
    </Field>
    <Field label={t("Giá thuê / giờ (VND)", "Hourly rate (VND)")} required hint={t("Giá mới chỉ áp dụng cho các booking được tạo sau khi cập nhật.", "The new rate applies only to bookings created after the update.")}>
      <div className="relative"><input type="number" min="1" max="99999999" step="any" className={`${inputClass} pr-14`} value={values.price_per_hour} onChange={(e) => change("price_per_hour", e.target.value)} required placeholder="150000"/><span className="pointer-events-none absolute right-4 top-3 text-xs font-semibold text-slate-400">VND</span></div>
    </Field>
    <Field label={t("URL hình ảnh sân", "Court image URL")}>
      <input className={inputClass} type="text" maxLength={500} value={values.image_url} onChange={(e) => change("image_url", e.target.value)} placeholder="https://... hoặc /courts/..."/>
    </Field>
    <Field label={t("Vĩ độ", "Latitude")} hint={t("Nhập cùng kinh độ hoặc để trống cả hai.", "Enter both latitude and longitude, or leave both blank.")}>
      <input className={inputClass} type="number" min="-90" max="90" step="any" value={values.latitude} onChange={(e) => change("latitude", e.target.value)} placeholder="10.870..." />
    </Field>
    <Field label={t("Kinh độ", "Longitude")}>
      <input className={inputClass} type="number" min="-180" max="180" step="any" value={values.longitude} onChange={(e) => change("longitude", e.target.value)} placeholder="106.800..." />
    </Field>
    <Field label={t("Mô tả sân", "Court description")} className="sm:col-span-2">
      <textarea className={inputClass} rows={3} maxLength={5000} value={values.description} onChange={(e) => change("description", e.target.value)} placeholder={t("Chất lượng mặt sân, tiện ích, bãi đỗ xe...", "Court surface, amenities, parking...")} />
    </Field>
  </div>;
}

function ScheduleEditor({ hours, setHours, upcomingBookings, saving, onSubmit, error }) {
  const changeDay = (day, field, value) => setHours((old) => old.map((x) => x.day_of_week === day ? { ...x, [field]: value } : x));
  return <form onSubmit={onSubmit} className="space-y-4">
    <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
      <ShieldCheck className="mt-0.5 shrink-0" size={19}/>
      <p>{t("Hệ thống mở slot 1 tiếng theo lịch này. Bạn không thể lưu giờ nghỉ mới nếu xung đột với booking tương lai còn hiệu lực.", "The system creates one-hour slots from this schedule. New closed hours cannot conflict with valid future bookings.")}</p>
    </div>
    {error && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{messageText(error)}</div>}
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <div className="min-w-[530px] divide-y divide-slate-100">
        {hours.map((day) => <div key={day.day_of_week} className="grid grid-cols-[105px_90px_1fr_22px_1fr] items-center gap-3 px-4 py-3 text-sm">
          <span className="font-semibold text-slate-700">{DAYS()[day.day_of_week]}</span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={day.is_closed} onChange={(e) => changeDay(day.day_of_week, "is_closed", e.target.checked)} /> {t("Nghỉ", "Closed")}
          </label>
          <input type="time" step="60" aria-label={t("{day}: giờ mở cửa", "{day}: opening time", { day: DAYS()[day.day_of_week] })} className={inputClass} disabled={day.is_closed} value={day.opens_at} onChange={(e) => changeDay(day.day_of_week, "opens_at", e.target.value)}/>
          <span className="text-center text-slate-400">–</span>
          <input type="time" step="60" aria-label={t("{day}: giờ đóng cửa", "{day}: closing time", { day: DAYS()[day.day_of_week] })} className={inputClass} disabled={day.is_closed} value={day.closes_at} onChange={(e) => changeDay(day.day_of_week, "closes_at", e.target.value)}/>
        </div>)}
      </div>
    </div>
    <p className="text-xs text-slate-500">{count(upcomingBookings.length)} {t("booking tương lai được hiển thị trong mục “Đặt sân sắp tới”. Lịch đã lưu sẽ có hiệu lực ngay cho những lượt đặt mới.", "future bookings appear under “Upcoming bookings”. Saved hours take effect immediately for new bookings.")}</p>
    <div className="flex justify-end pt-1"><button type="submit" disabled={saving} className={buttonPrimary}>{saving ? <Loader2 size={17} className="animate-spin"/> : <Clock3 size={17}/>} {t("Lưu giờ hoạt động", "Save operating hours")}</button></div>
  </form>;
}

export default function AdminCourts() {
  useAdminLocale();
  const [courts, setCourts] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, owners: 0 });
  const [filters, setFilters] = useState({ types: [], provinces: [] });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sport, setSport] = useState("");
  const [province, setProvince] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createValues, setCreateValues] = useState(emptyCourt);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [tab, setTab] = useState("info");
  const [editValues, setEditValues] = useState(emptyCourt);
  const [hours, setHours] = useState(defaultHours);
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [ownerCourt, setOwnerCourt] = useState(null);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [owners, setOwners] = useState([]);
  const [ownerLoading, setOwnerLoading] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const tokenRef = useRef("");

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const getToken = useCallback(async (force = false) => {
    if (!force && tokenRef.current) return tokenRef.current;
    const result = await api("/admin/courts/csrf");
    const next = result?.csrf_token;
    if (!next) throw new Error(t("Máy chủ không cấp mã bảo mật CSRF.", "The server did not issue a CSRF security token."));
    tokenRef.current = next;
    return next;
  }, []);

  const load = useCallback(async ({ silent = false, signal } = {}) => {
    if (!silent) setLoading(true); else setRefreshing(true);
    setError("");
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (search) qs.set("search", search);
      if (status) qs.set("status", status);
      if (sport) qs.set("court_type", sport);
      if (province) qs.set("province", province);
      const data = await api(`/admin/courts?${qs}`, { signal });
      if (signal?.aborted) return;
      setCourts(Array.isArray(data.courts) ? data.courts : []);
      setStats(data.stats || { total: 0, active: 0, inactive: 0, owners: 0 });
      setFilters(data.filters || { types: [], provinces: [] });
      setPagination(data.pagination || { page, limit: pageSize, total: 0, total_pages: 1 });
    } catch (err) {
      if (err.name !== "AbortError" && !signal?.aborted) setError(err.message || { vi: "Không tải được danh sách sân.", en: "Unable to load courts." });
    } finally {
      if (!signal?.aborted) { setLoading(false); setRefreshing(false); }
    }
  }, [page, pageSize, search, sport, province, status]);

  useEffect(() => {
    const controller = new AbortController();
    load({ signal: controller.signal });
    return () => controller.abort();
  }, [load]);

  const activeFilters = !!(search || status || sport || province);
  const showDetail = useCallback(async (id, nextTab = "info") => {
    setDetailLoading(true); setModalError(""); setTab(nextTab);
    try {
      const data = await api(`/admin/courts/${id}`);
      setDetail(data);
      const c = data.court || {};
      setEditValues({
        court_name: c.court_name || "", court_type: c.court_type || "", address_line: c.address_line || "",
        district: c.district || "", province: c.province || "", price_per_hour: String(c.price_per_hour ?? ""),
        latitude: c.latitude == null ? "" : String(c.latitude), longitude: c.longitude == null ? "" : String(c.longitude),
        image_url: c.image_url || "", description: c.description || "",
      });
      const next = defaultHours();
      for (const value of (data.operating_hours || [])) {
        const day = Number(value.day_of_week);
        if (day >= 0 && day <= 6) next[day] = {
          day_of_week: day, opens_at: trimClock(value.opens_at, "06:00"),
          closes_at: trimClock(value.closes_at, "22:00"), is_closed: Number(value.is_closed) === 1,
        };
      }
      setHours(next);
    } catch (err) {
      setError(err.message || { vi: "Không tải được chi tiết sân.", en: "Unable to load court details." });
    } finally { setDetailLoading(false); }
  }, []);

  const write = useCallback(async (path, method, payload) => {
    const token = await getToken();
    try {
      return await api(path, { method, headers: { "X-CSRF-Token": token }, body: JSON.stringify(payload) });
    } catch (err) {
      // Nếu phiên PHP thay đổi, cho phép lấy token mới ở lần thao tác tiếp theo.
      if (err.status === 403) tokenRef.current = "";
      throw err;
    }
  }, [getToken]);

  const saveCreate = async (e) => {
    e.preventDefault(); setModalError(""); setSaving(true);
    try {
      const data = await write("/admin/courts", "POST", { ...createValues, owner_user_id: null });
      setCreateOpen(false);
      setCreateValues(emptyCourt());
      setNotice({ vi: "Đã tạo sân #{id}. Lịch mặc định: 06:00–22:00 hàng ngày.", en: "Court #{id} has been created. Default hours: 06:00–22:00 daily.", params: { id: data.court_id } });
      setPage(1);
      await load({ silent: true });
    } catch (err) { setModalError(err.message); }
    finally { setSaving(false); }
  };

  const saveInfo = async (e) => {
    e.preventDefault(); if (!detail) return;
    setModalError(""); setSaving(true);
    try {
      await write(`/admin/courts/${detail.court.court_id}`, "PUT", editValues);
      setNotice({ vi: "Đã cập nhật thông tin sân #{id}.", en: "Court #{id} information has been updated.", params: { id: detail.court.court_id } });
      await Promise.all([showDetail(detail.court.court_id, "info"), load({ silent: true })]);
    } catch (err) { setModalError(err.message); }
    finally { setSaving(false); }
  };

  const saveHours = async (e) => {
    e.preventDefault(); if (!detail) return;
    setModalError(""); setSaving(true);
    try {
      await write(`/admin/courts/${detail.court.court_id}/hours`, "PUT", { operating_hours: hours });
      setNotice({ vi: "Đã lưu giờ hoạt động của sân #{id}.", en: "Operating hours for court #{id} have been saved.", params: { id: detail.court.court_id } });
      await showDetail(detail.court.court_id, "hours");
    } catch (err) { setModalError(err.message); }
    finally { setSaving(false); }
  };

  const toggleCourt = async (court) => {
    const to = court.status === "active" ? "inactive" : "active";
    if (to === "inactive" && !window.confirm(t("Tạm ngừng sân “{name}”? Các booking đã tồn tại vẫn được giữ nguyên.", "Deactivate court “{name}”? Existing bookings will be preserved.", { name: court.court_name }))) return;
    setError(""); setNotice(""); setBusyId(court.court_id);
    try {
      let result;
      try {
        result = await write(`/admin/courts/${court.court_id}/status`, "PATCH", { status: to });
      } catch (err) {
        if (err.status === 409 && err.data?.requires_confirmation) {
          if (!window.confirm(`${messageText(err.message)}\n\n${t("Tiếp tục tạm ngừng nhận booking mới?", "Continue deactivating this court for new bookings?")}`)) return;
          result = await write(`/admin/courts/${court.court_id}/status`, "PATCH", { status: to, acknowledge_existing_bookings: true });
        } else throw err;
      }
      setNotice(result?.status === "active" ? { vi: "Đã mở sân để nhận đặt chỗ mới.", en: "The court is now accepting new bookings." } : { vi: "Đã tạm ngừng nhận đặt sân mới. Booking cũ không bị hủy.", en: "New bookings are paused. Existing bookings are preserved." });
      await load({ silent: true });
      if (detail?.court?.court_id === court.court_id) await showDetail(court.court_id, tab);
    } catch (err) { setError(err.message || { vi: "Không cập nhật được trạng thái sân.", en: "Unable to update the court status." }); }
    finally { setBusyId(null); }
  };

  const openOwner = (court) => {
    setOwnerCourt(court); setOwnerSearch(""); setSelectedOwner(court.owner_user_id ? String(court.owner_user_id) : "");
    setModalError("");
  };
  useEffect(() => {
    if (!ownerCourt) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setOwnerLoading(true);
      try {
        const qs = new URLSearchParams();
        if (ownerSearch.trim()) qs.set("search", ownerSearch.trim());
        const data = await api(`/admin/courts/owners?${qs}`, { signal: controller.signal });
        if (!cancelled) setOwners(data.owners || []);
      } catch (err) {
        if (!cancelled && err.name !== "AbortError") setModalError(err.message);
      } finally { if (!cancelled) setOwnerLoading(false); }
    }, 220);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [ownerCourt, ownerSearch]);

  const saveOwner = async () => {
    if (!ownerCourt) return;
    setSaving(true); setModalError("");
    try {
      await write(`/admin/courts/${ownerCourt.court_id}/owner`, "PUT", { owner_user_id: selectedOwner === "" ? null : Number(selectedOwner) });
      setNotice({ vi: "Đã cập nhật người quản lý sân #{id}.", en: "The manager for court #{id} has been updated.", params: { id: ownerCourt.court_id } });
      setOwnerCourt(null);
      await load({ silent: true });
      if (detail?.court?.court_id === ownerCourt.court_id) await showDetail(ownerCourt.court_id, tab);
    } catch (err) { setModalError(err.message); }
    finally { setSaving(false); }
  };

  const clearFilters = () => { setSearchInput(""); setSearch(""); setSport(""); setProvince(""); setStatus(""); setPage(1); };
  const listCount = useMemo(() => courts.length, [courts]);
  return (
    <div className="space-y-6 pb-8 text-slate-800">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600"><Store size={14}/> {t("SPORT HUB / VẬN HÀNH", "SPORTHUB / OPERATIONS")}</div>
          <h1 className="mt-2 text-[27px] font-extrabold tracking-tight text-slate-900 sm:text-[32px]">{t("Quản lý sân thể thao", "Court management")}</h1>
          <p className="mt-1 text-sm leading-6 text-slate-500">{t("Quản lý địa điểm, giá thuê, lịch mở cửa và tài khoản đối tác trên một giao diện.", "Manage venues, rates, opening hours and partner accounts in one place.")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" title={t("Tải lại danh sách", "Reload the list")} aria-label={t("Tải lại", "Reload")} className={buttonSecondary} onClick={() => load({ silent: true })} disabled={refreshing || loading}><RefreshCcw size={17} className={refreshing ? "animate-spin" : ""}/><span className="hidden sm:inline">{t("Làm mới", "Refresh")}</span></button>
          <button type="button" className={buttonPrimary} onClick={() => { setCreateValues(emptyCourt()); setModalError(""); setCreateOpen(true); }}><Plus size={17}/> {t("Thêm sân mới", "Add court")}</button>
        </div>
      </div>

      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><span className="flex items-center gap-2"><CheckCircle2 size={18} className="shrink-0"/>{messageText(notice)}</span><button onClick={() => setNotice("")} aria-label={t("Đóng thông báo", "Dismiss notification")}><X size={16}/></button></div>}
      {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span className="flex items-center gap-2"><AlertCircle size={18} className="shrink-0"/>{messageText(error)}</span><button onClick={() => setError("")} aria-label={t("Đóng lỗi", "Dismiss error")}><X size={16}/></button></div>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard title={t("Tổng số sân", "Total courts")} value={stats.total} icon={Store} detail={t("Toàn bộ sân trong hệ thống", "All courts in the system")}/>
        <StatCard title={t("Sân đang hoạt động", "Active courts")} value={stats.active} icon={BadgeCheck} accent="green" detail={t("Khách có thể tìm và đặt giờ", "Available for customers to find and book")}/>
        <StatCard title={t("Sân tạm ngừng", "Inactive courts")} value={stats.inactive} icon={ShieldAlert} accent="slate" detail={t("Không nhận đặt chỗ mới", "Not accepting new bookings")}/>
        <StatCard title={t("Đối tác đang quản lý", "Assigned partners")} value={stats.owners} icon={Users} accent="purple" detail={t("Số tài khoản được phân công", "Number of assigned accounts")}/>
      </div>

      <section className="overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold text-slate-900">{t("Danh sách sân", "Court list")}</h2>
            <p className="text-xs text-slate-500">{count(pagination.total)} {t("kết quả ·", "results ·")} {count(listCount)} {t("sân trong trang này", "courts on this page")}</p>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_175px_175px_175px]">
            <label className="relative"><Search size={17} className="pointer-events-none absolute left-3.5 top-3 text-slate-400"/>
              <input className={`${inputClass} pl-10`} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder={t("Tên sân, địa chỉ, email chủ sân...", "Court name, address, owner email...")} aria-label={t("Tìm sân", "Search courts")}/>
            </label>
            <AdminSelect className={inputClass} aria-label={t("Lọc trạng thái", "Filter by status")} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">{t("Mọi trạng thái", "All statuses")}</option><option value="active">{t("Đang hoạt động", "Active")}</option><option value="inactive">{t("Tạm ngừng", "Inactive")}</option></AdminSelect>
            <AdminSelect className={inputClass} aria-label={t("Lọc môn", "Filter by sport")} value={sport} onChange={(e) => { setSport(e.target.value); setPage(1); }}><option value="">{t("Mọi môn thể thao", "All sports")}</option>{(filters.types || []).map((v) => <option key={v} value={v} data-admin-translate="off">{v}</option>)}</AdminSelect>
            <AdminSelect className={inputClass} aria-label={t("Lọc tỉnh thành", "Filter by province or city")} value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }}><option value="">{t("Mọi tỉnh/thành", "All provinces / cities")}</option>{(filters.provinces || []).map((v) => <option key={v} value={v} data-admin-translate="off">{v}</option>)}</AdminSelect>
          </div>
          {activeFilters && <button type="button" onClick={clearFilters} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"><X size={14}/> {t("Xóa bộ lọc", "Clear filters")}</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left text-sm">
            <thead className="bg-slate-50/90 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
              <tr><th className="px-5 py-3.5">{t("Sân thể thao", "Court")}</th><th className="px-4 py-3.5">{t("Khu vực", "Area")}</th><th className="px-4 py-3.5">{t("Giá thuê", "Rate")}</th><th className="px-4 py-3.5">{t("Chủ sân", "Court owner")}</th><th className="px-4 py-3.5">{t("Trạng thái", "Status")}</th><th className="px-4 py-3.5">{t("Booking sắp tới", "Upcoming bookings")}</th><th className="px-5 py-3.5 text-right">{t("Hành động", "Actions")}</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && Array.from({ length: 5 }, (_, i) => <tr key={i}>{Array.from({ length: 7 }, (_, k) => <td key={k} className="px-5 py-5"><div className="h-4 animate-pulse rounded bg-slate-100"/></td>)}</tr>)}
              {!loading && courts.length === 0 && <tr><td colSpan={7} className="px-5 py-16 text-center"><Store size={30} className="mx-auto text-slate-300"/><p className="mt-3 font-semibold text-slate-600">{t("Không tìm thấy sân phù hợp", "No matching courts found")}</p><p className="mt-1 text-xs text-slate-400">{t("Thử thay đổi bộ lọc hoặc thêm sân đầu tiên.", "Try changing the filters or add your first court.")}</p></td></tr>}
              {!loading && courts.map((court) => <tr key={court.court_id} className="align-middle transition hover:bg-slate-50/80">
                <td className="px-5 py-4"><div className="flex min-w-[220px] items-center gap-3">
                  <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-100 bg-slate-100 text-slate-400">
                    {court.image_url ? <img src={court.image_url} alt={court.court_name} loading="lazy" className="size-full object-cover"/> : <ImageOff size={19}/>}
                  </div>
                  <div className="min-w-0"><p className="max-w-[220px] truncate font-bold text-slate-900" title={court.court_name}>{court.court_name}</p><p className="mt-1 text-xs text-slate-500">#{court.court_id} · {court.court_type}</p></div>
                </div></td>
                <td className="max-w-[190px] px-4 py-4"><p className="truncate font-medium text-slate-700">{court.district || court.province || t("Chưa cập nhật", "Not provided")}</p><p className="mt-1 truncate text-xs text-slate-400" title={court.address_line}>{court.address_line || "—"}</p></td>
                <td className="whitespace-nowrap px-4 py-4"><strong className="text-slate-800">{currency(court.price_per_hour)}</strong><span className="block text-xs text-slate-400">{t("mỗi giờ", "per hour")}</span></td>
                <td className="max-w-[175px] px-4 py-4"><p className="truncate text-sm font-medium text-slate-700">{court.owner_name || (court.owner_user_id ? t("Tài khoản #{id}", "User #{id}", { id: court.owner_user_id }) : t("Chưa phân công", "Unassigned"))}</p><p className="truncate text-xs text-slate-400">{court.owner_email || "—"}</p></td>
                <td className="px-4 py-4"><StatusBadge status={court.status}/></td>
                <td className="px-4 py-4"><span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><CalendarClock size={15} className="text-blue-500"/>{count(court.upcoming_bookings)}</span></td>
                <td className="px-5 py-4"><div className="flex items-center justify-end gap-1.5">
                  <button type="button" title={t("Xem và chỉnh sửa", "View and edit")} aria-label={t("Chỉnh sửa {name}", "Edit {name}", { name: court.court_name })} disabled={detailLoading} onClick={() => showDetail(court.court_id)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><Pencil size={17}/></button>
                  <button type="button" title={t("Phân công chủ sân", "Assign court owner")} aria-label={t("Chọn chủ sân cho {name}", "Assign an owner for {name}", { name: court.court_name })} onClick={() => openOwner(court)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"><Users size={17}/></button>
                  <button type="button" title={court.status === "active" ? t("Tạm ngừng sân", "Deactivate court") : t("Kích hoạt sân", "Activate court")} aria-label={`${court.status === "active" ? t("Tạm ngừng", "Deactivate") : t("Kích hoạt", "Activate")} ${court.court_name}`} disabled={busyId === court.court_id} onClick={() => toggleCourt(court)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50">{busyId === court.court_id ? <Loader2 size={16} className="animate-spin"/> : court.status === "active" ? t("Tạm ngừng", "Deactivate") : t("Mở sân", "Activate")}</button>
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2 text-xs text-slate-500">{t("Hiển thị", "Showing")} <AdminSelect aria-label={t("Số sân mỗi trang", "Courts per page")} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></AdminSelect> {t("sân/trang", "courts / page")}</div>
          <div className="flex items-center gap-2"><span className="mr-2 text-xs text-slate-500">{t("Trang", "Page")} {page} / {Math.max(1, Number(pagination.total_pages))}</span><button type="button" title={t("Trang trước", "Previous page")} aria-label={t("Trang trước", "Previous page")} className={buttonSecondary} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={16}/></button><button type="button" title={t("Trang sau", "Next page")} aria-label={t("Trang sau", "Next page")} className={buttonSecondary} disabled={page >= Number(pagination.total_pages) || loading} onClick={() => setPage((p) => p + 1)}><ChevronRight size={16}/></button></div>
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs leading-5 text-blue-800"><ShieldCheck size={20} className="shrink-0"/><span><strong>{t("Giữ an toàn dữ liệu:", "Data protection:")}</strong> {t("Tạm ngừng sân chỉ chặn lượt đặt mới, không tự hủy lượt đặt hoặc hoàn tiền. Không có chức năng xóa sân để tránh làm mất quan hệ với lịch đặt sân cũ.", "Deactivating a court blocks new bookings and preserves existing bookings and payments. Court deletion is unavailable to retain links to historical bookings.")}</span></div>

      {createOpen && <Modal title={t("Thêm sân thể thao", "Add court")} subtitle={t("Sân mới sẽ được tạo với lịch mở cửa 06:00–22:00 mỗi ngày. Bạn có thể phân công chủ sân sau khi tạo.", "New courts open from 06:00 to 22:00 daily by default. You can assign an owner after creation.")} onClose={() => { if (!saving) setCreateOpen(false); }}>
        <form onSubmit={saveCreate} className="space-y-5">
          {modalError && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{messageText(modalError)}</div>}
          <CourtFields values={createValues} onChange={setCreateValues}/>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" className={buttonSecondary} onClick={() => setCreateOpen(false)} disabled={saving}>{t("Hủy", "Cancel")}</button><button type="submit" disabled={saving} className={buttonPrimary}>{saving ? <Loader2 size={17} className="animate-spin"/> : <Plus size={17}/>} {t("Tạo sân", "Create court")}</button></div>
        </form>
      </Modal>}

      {detail && <Modal title={t("Sân #{id} · {name}", "Court #{id} · {name}", { id: detail.court.court_id, name: detail.court.court_name })} subtitle={`${detail.court.court_type} · ${detail.court.district || detail.court.province || t("Thông tin sân", "Court information")}`} onClose={() => { if (!saving) { setDetail(null); setModalError(""); } }} width="max-w-4xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><StatusBadge status={detail.court.status}/><button type="button" onClick={() => { const c = detail.court; setDetail(null); openOwner(c); }} className={buttonSecondary}><Users size={16}/> {t("Phân công chủ sân", "Assign court owner")}</button></div>
        <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist" aria-label={t("Thông tin sân", "Court information")}>
          {[{ id: "info", label: t("Thông tin", "Information"), icon: Pencil }, { id: "hours", label: t("Giờ hoạt động", "Operating hours"), icon: Clock3 }, { id: "bookings", label: t("Đặt sân sắp tới", "Upcoming bookings"), icon: CalendarClock }].map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setModalError(""); }} className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold ${tab === id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}><Icon size={16}/>{label}</button>)}
        </div>
        {tab === "info" && <form onSubmit={saveInfo} className="space-y-5">{modalError && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{messageText(modalError)}</div>}<CourtFields values={editValues} onChange={setEditValues}/><div className="flex justify-end border-t border-slate-100 pt-4"><button type="submit" disabled={saving} className={buttonPrimary}>{saving ? <Loader2 size={17} className="animate-spin"/> : <Pencil size={17}/>} {t("Lưu thay đổi", "Save changes")}</button></div></form>}
        {tab === "hours" && <ScheduleEditor hours={hours} setHours={setHours} upcomingBookings={detail.upcoming_bookings || []} saving={saving} onSubmit={saveHours} error={messageText(modalError)}/>}
        {tab === "bookings" && <div className="space-y-3">
          <p className="text-sm text-slate-500">{t("Tối đa 20 lượt đặt sắp tới còn hiệu lực, gồm chờ thanh toán chưa hết hạn và đã xác nhận.", "Up to 20 valid upcoming bookings, including unexpired pending payments and confirmed bookings.")}</p>
          {!detail.upcoming_bookings?.length ? <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">{t("Chưa có booking sắp tới.", "No upcoming bookings.")}</div> :
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{detail.upcoming_bookings.map((b) => <div key={b.booking_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><div className="font-semibold text-slate-800">{t("Lịch đặt #", "Booking #")}{b.booking_id} · {friendlyTime(b.start_time)}</div><div className="mt-1 text-xs text-slate-500">{b.customer_email || t("Không có email", "No email")} · {String(b.end_time || "").slice(11, 16)}</div></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{bookingStatus(b.status)}</span></div>)}</div>}
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">{t("Để quản lý giao dịch hoặc xử lý đặt sân, sử dụng phân hệ Thanh toán sân / Đơn đặt sân (khi đã triển khai). Không hủy booking từ màn hình này.", "Use Court payments or Bookings to manage transactions and bookings. Bookings cannot be cancelled from this screen.")}</p>
        </div>}
      </Modal>}

      {ownerCourt && <Modal title={t("Phân công chủ sân", "Assign court owner")} subtitle={t("{name} · Sân #{id}", "{name} · Court #{id}", { name: ownerCourt.court_name, id: ownerCourt.court_id })} onClose={() => { if (!saving) setOwnerCourt(null); }} width="max-w-xl">
        <div className="space-y-4">
          {modalError && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{messageText(modalError)}</div>}
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600"><span className="font-semibold">{t("Đang phụ trách:", "Current owner:")}</span> {ownerCourt.owner_name || ownerCourt.owner_email || t("Chưa phân công", "Unassigned")}</div>
          <Field label={t("Tìm tài khoản có thể quản lý sân", "Search eligible court managers")}><input autoFocus className={inputClass} value={ownerSearch} onChange={(e) => setOwnerSearch(e.target.value)} placeholder={t("Tên, email của thành viên/nhân sự...", "Member or staff name, email...")}/></Field>
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
            <label className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 ${selectedOwner === "" ? "bg-blue-50" : "hover:bg-slate-50"}`}><input type="radio" name="sporthub_owner" checked={selectedOwner === ""} onChange={() => setSelectedOwner("")}/><span className="text-sm font-semibold text-slate-700">{t("Chưa phân công / Bỏ phân công", "Unassigned / Remove assignment")}</span></label>
            {ownerLoading ? <div className="flex items-center justify-center gap-2 p-5 text-sm text-slate-500"><Loader2 className="animate-spin" size={16}/> {t("Đang tìm...", "Searching...")}</div> :
              owners.map((owner) => <label key={owner.user_id} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 ${selectedOwner === String(owner.user_id) ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                <input type="radio" name="sporthub_owner" checked={selectedOwner === String(owner.user_id)} onChange={() => setSelectedOwner(String(owner.user_id))}/>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{`${owner.first_name || ""} ${owner.last_name || ""}`.trim() || owner.email}</span><span className="block truncate text-xs text-slate-500">{owner.email} · #{owner.user_id} · {owner.role}</span></span>
              </label>)}
            {!ownerLoading && owners.length === 0 && <p className="p-4 text-center text-sm text-slate-400">{t("Không tìm thấy tài khoản phù hợp.", "No matching accounts found.")}</p>}
          </div>
          {selectedOwner && !owners.some((owner) => String(owner.user_id) === selectedOwner) && <p className="text-xs text-amber-700">{t("Tài khoản đã chọn không nằm trong kết quả hiện tại. Bạn vẫn có thể lưu ID này; máy chủ sẽ kiểm tra quyền và trạng thái tài khoản.", "The selected account is outside the current results. You can still save this ID; the server will validate the account permissions and status.")}</p>}
          <p className="text-xs leading-5 text-slate-500">{t("Chỉ phân công tài khoản chưa bị khóa thuộc nhóm thành viên, nhân viên hoặc huấn luyện viên. Thao tác không cấp quyền Admin cho chủ sân.", "Only active member, staff or coach accounts can be assigned. This action does not grant Admin access to the court owner.")}</p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" className={buttonSecondary} onClick={() => setOwnerCourt(null)} disabled={saving}>{t("Hủy", "Cancel")}</button><button type="button" className={buttonPrimary} onClick={saveOwner} disabled={saving}>{saving ? <Loader2 size={17} className="animate-spin"/> : <Users size={17}/>} {t("Lưu phân công", "Save assignment")}</button></div>
        </div>
      </Modal>}
    </div>
  );
}
