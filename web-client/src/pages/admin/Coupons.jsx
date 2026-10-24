import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, Clock3,
  Copy, Eye, Gift, Info, LoaderCircle, Pencil,
  Plus, RefreshCw, Search, ShieldCheck, Tag, TicketPercent,
  ToggleLeft, Trash2, TriangleAlert, X,
} from "lucide-react";

/**
 * SportHub Admin • Coupon management
 * API: /api/admin/coupons (+ /csrf, /:id, /:id/status)
 * All data is loaded from the server. No fixture/placeholder business data.
 * A global route AdminRoute + backend requireAdmin() protects these screens.
 */
const uiMessage = (vi, en, params) => ({ vi, en, params });

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const BASE = `${API_BASE}/admin/coupons`;
const formatMoney = (value, locale) => `${formatNumber(value, locale)} ₫`;
const formatNumber = (value, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number(value) || 0);
const formatPercent = (value, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(value) || 0);
const datetime = (value, locale) => {
  if (!value) return adminMessage("Không giới hạn", "Unlimited");
  const text = String(value).replace("T", " ");
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
  if (!match) return text;
  const datePart = locale === "en-US" ? `${match[2]}/${match[3]}/${match[1]}` : `${match[3]}/${match[2]}/${match[1]}`;
  return `${datePart} · ${match[4]}:${match[5]}`;
};
const toDateInput = (value) => value ? String(value).replace(" ", "T").slice(0, 16) : "";
const createFilters = (t) => [
  { value: "all", label: t("Tất cả", "All") },
  { value: "active", label: t("Đang áp dụng", "Active") },
  { value: "scheduled", label: t("Sắp bắt đầu", "Scheduled") },
  { value: "expired", label: t("Hết hạn", "Expired") },
  { value: "exhausted", label: t("Hết lượt", "Usage exhausted") },
  { value: "inactive", label: t("Đã tắt", "Disabled") },
];
const createStatus = (t) => ({
  active: { label: t("Đang áp dụng", "Active"), className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  scheduled: { label: t("Sắp bắt đầu", "Scheduled"), className: "bg-sky-50 text-sky-700 ring-sky-200" },
  expired: { label: t("Hết hạn", "Expired"), className: "bg-slate-100 text-slate-600 ring-slate-200" },
  exhausted: { label: t("Hết lượt", "Usage exhausted"), className: "bg-amber-50 text-amber-700 ring-amber-200" },
  inactive: { label: t("Đã tắt", "Disabled"), className: "bg-rose-50 text-rose-700 ring-rose-200" },
});
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
const primaryBtn = "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/15 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryBtn = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

function Pill({ value }) {
  const { t } = useAdminLocale();
  const statuses = createStatus(t);
  const item = statuses[value] || statuses.inactive;
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${item.className}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current" /> {item.label}
  </span>;
}

async function request(path = "", options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    credentials: "include",
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const displayMessage = payload.message || uiMessage("Không thể xử lý yêu cầu (HTTP {status}).", "Unable to process the request (HTTP {status}).", { status: response.status });
    const error = new Error(adminMessage(displayMessage));
    error.uiMessage = displayMessage;
    error.status = response.status;
    throw error;
  }
  return payload.data || {};
}

async function mutation(path, method, data) {
  // Bind the CSRF token to the current PHP session on every write.
  const result = await request("/csrf");
  if (!result.csrf_token) {
    const displayMessage = uiMessage("Không lấy được mã xác thực thao tác.", "Unable to obtain the action verification token.");
    const error = new Error(adminMessage(displayMessage));
    error.uiMessage = displayMessage;
    throw error;
  }
  return request(path, {
    method,
    headers: { "X-CSRF-Token": result.csrf_token },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
}

function Field({ label, hint, required, children }) {
  return <label className="block min-w-0">
    <span className="mb-1.5 block text-xs font-bold text-slate-700">{label}{required && <span className="ml-1 text-red-500">*</span>}</span>
    {children}
    {hint && <span className="mt-1 block text-[11px] leading-5 text-slate-500">{hint}</span>}
  </label>;
}

function EmptyState({ onReset }) {
  const { t } = useAdminLocale();
  return <div className="flex min-h-72 flex-col items-center justify-center px-5 py-10 text-center">
    <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><TicketPercent size={28} /></span>
    <h3 className="text-base font-bold text-slate-900">{t("Không tìm thấy mã giảm giá", "No coupons found")}</h3>
    <p className="mt-1 max-w-sm text-sm text-slate-500">{t("Thử thay đổi từ khóa hoặc bộ lọc để xem các chương trình ưu đãi khác.", "Try a different keyword or filter to see other offers.")}</p>
    <button type="button" onClick={onReset} className={`mt-4 ${secondaryBtn}`}>{t("Xóa bộ lọc", "Clear filters")}</button>
  </div>;
}

function StatCard({ label, value, icon: Icon, tone = "blue", subtitle }) {
  const { locale } = useAdminLocale();
  const colors = {
    blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700", violet: "bg-violet-50 text-violet-700",
  };
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">{formatNumber(value, locale)}</p></div>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${colors[tone]}`}><Icon size={20}/></span>
    </div>
    <p className="mt-3 text-xs text-slate-500">{subtitle}</p>
  </div>;
}

function Overlay({ title, onClose, children, width = "max-w-2xl" }) {
  const { t } = useAdminLocale();
  useEffect(() => {
    const onEscape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onEscape);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onEscape); document.body.style.overflow = previous; };
  }, [onClose]);
  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[3px] sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[94vh] w-full ${width} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl`}>
      <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 className="min-w-0 break-words text-lg font-bold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={t("Đóng", "Close")}><X size={19}/></button>
      </header>
      {children}
    </section>
  </div>;
}

const EMPTY_FORM = {
  code: "", coupon_name: "", description: "", discount_type: "percentage", discount_value: "10",
  maximum_discount: "", minimum_order_amount: "", usage_limit: "", usage_limit_per_user: "1",
  starts_at: "", expires_at: "", is_active: true,
};

function couponToForm(item) {
  if (!item) return { ...EMPTY_FORM };
  const converted = { ...EMPTY_FORM };
  for (const key of ["code", "coupon_name", "description", "discount_type", "discount_value", "maximum_discount", "minimum_order_amount", "usage_limit", "usage_limit_per_user"]) {
    converted[key] = item[key] === null || item[key] === undefined ? "" : String(item[key]);
  }
  converted.starts_at = toDateInput(item.starts_at);
  converted.expires_at = toDateInput(item.expires_at);
  converted.is_active = Boolean(Number(item.is_active));
  return converted;
}

function Editor({ coupon, onClose, onSave }) {
  const { t } = useAdminLocale();
  const editing = Boolean(coupon);
  const used = Boolean(coupon && Number(coupon.used_count) > 0);
  const [form, setForm] = useState(() => couponToForm(coupon));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (key, value) => setForm((old) => ({ ...old, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    setError("");
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{2,49}$/.test(code)) return setError(uiMessage("Mã phải có từ 3 đến 50 ký tự A-Z, 0-9, _ hoặc -.", "The code must contain 3–50 characters: A–Z, 0–9, _ or -."));
    if (form.coupon_name.trim().length < 2) return setError(uiMessage("Tên chương trình tối thiểu 2 ký tự.", "The campaign name must contain at least 2 characters."));
    const value = Number(form.discount_value);
    if (!Number.isFinite(value) || value <= 0 || (form.discount_type === "percentage" && value > 100)) return setError(uiMessage("Giá trị giảm không hợp lệ.", "Invalid discount value."));
    if (form.starts_at && form.expires_at && form.expires_at <= form.starts_at) return setError(uiMessage("Ngày kết thúc phải sau ngày bắt đầu.", "The end date must be after the start date."));
    for (const key of ["usage_limit", "usage_limit_per_user"]) {
      if (form[key] !== "" && (!Number.isInteger(Number(form[key])) || Number(form[key]) <= 0)) return setError(uiMessage("Giới hạn lượt sử dụng phải là số nguyên dương.", "Usage limits must be positive integers."));
    }
    const data = {
      code, coupon_name: form.coupon_name.trim(), description: form.description.trim() || null,
      discount_type: form.discount_type, discount_value: value,
      maximum_discount: form.discount_type === "percentage" && form.maximum_discount !== "" ? Number(form.maximum_discount) : null,
      minimum_order_amount: form.minimum_order_amount !== "" ? Number(form.minimum_order_amount) : null,
      usage_limit: form.usage_limit !== "" ? Number(form.usage_limit) : null,
      usage_limit_per_user: form.usage_limit_per_user !== "" ? Number(form.usage_limit_per_user) : null,
      starts_at: form.starts_at || null, expires_at: form.expires_at || null, is_active: form.is_active,
    };
    setSaving(true);
    try { await onSave(data, coupon?.coupon_id); onClose(); }
    catch (err) { setError(err.uiMessage || err.message || uiMessage("Không thể lưu mã giảm giá.", "Unable to save the coupon.")); }
    finally { setSaving(false); }
  };

  return <Overlay title={editing ? t("Chỉnh sửa {code}", "Edit {code}", { code: coupon.code }) : t("Tạo mã giảm giá mới", "Create new coupon")} onClose={saving ? () => {} : onClose}>
    <form onSubmit={save} className="min-h-0 flex-1 overflow-y-auto">
      <div className="space-y-5 p-5 sm:p-6">
        {used && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><Info size={16} className="mr-2 inline-block"/>{t("Mã đã có lượt sử dụng. Không được sửa mã, mức giảm hoặc điều kiện đơn tối thiểu để bảo vệ lịch sử; vẫn có thể thay đổi thời hạn, giới hạn lượt và bật/tắt.", "This coupon has been used. Its code, discount and minimum order cannot change. Dates, limits and active status may still be updated.")}</div>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Mã voucher", "Voucher code")} required hint={t("Tự động viết hoa; ví dụ SPORTHUB10", "Automatically capitalized; for example SPORTHUB10")}>
            <input value={form.code} onChange={(e) => change("code", e.target.value.toUpperCase())} className={`${inputClass} font-mono font-bold uppercase tracking-wide`} maxLength={50} required disabled={used} placeholder="SPORTHUB10"/>
          </Field>
          <Field label={t("Tên chương trình", "Campaign name")} required><input value={form.coupon_name} onChange={(e) => change("coupon_name", e.target.value)} className={inputClass} maxLength={150} required placeholder={t("Ưu đãi chào thành viên", "Welcome offer")}/></Field>
        </div>
        <Field label={t("Mô tả", "Description")}><textarea rows={2} value={form.description} onChange={(e) => change("description", e.target.value)} className={inputClass} maxLength={500} placeholder={t("Điều kiện và thông tin khuyến mãi", "Promotion details and terms")}/></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Hình thức giảm", "Discount type")} required>
            <AdminSelect aria-label={t('Hình thức giảm', 'Discount type')} value={form.discount_type} onChange={(e) => { change("discount_type", e.target.value); change("maximum_discount", ""); }} className={inputClass} disabled={used}>
              <option value="percentage">{t("Giảm theo phần trăm (%)", "Percentage discount (%)")}</option><option value="fixed">{t("Giảm số tiền cố định (VND)", "Fixed amount discount (VND)")}</option>
            </AdminSelect>
          </Field>
          <Field label={form.discount_type === "percentage" ? t("Phần trăm giảm (%)", "Discount percentage (%)") : t("Giá trị giảm (₫)", "Discount amount (₫)")} required>
            <input type="number" min="0.01" max={form.discount_type === "percentage" ? 100 : 9999999999} step="0.01" required value={form.discount_value} onChange={(e) => change("discount_value", e.target.value)} disabled={used} className={inputClass}/>
          </Field>
          {form.discount_type === "percentage" && <Field label={t("Giảm tối đa (₫)", "Maximum discount (₫)")} hint={t("Để trống nếu không giới hạn", "Leave blank for no limit")}><input type="number" min="0.01" step="0.01" value={form.maximum_discount} onChange={(e) => change("maximum_discount", e.target.value)} disabled={used} className={inputClass} placeholder={t("Không giới hạn", "Unlimited")}/></Field>}
          <Field label={t("Giá trị đơn tối thiểu (₫)", "Minimum order amount (₫)")} hint={t("Áp dụng cho giá trị hàng hóa trước phí vận chuyển", "Applies to merchandise value before shipping fees")}><input type="number" min="0" step="0.01" value={form.minimum_order_amount} onChange={(e) => change("minimum_order_amount", e.target.value)} disabled={used} className={inputClass} placeholder={t("Không yêu cầu", "Not required")}/></Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Tổng số lượt được dùng", "Total usage limit")} hint={t("Để trống nghĩa là không giới hạn", "Leave blank for unlimited usage")}><input type="number" min="1" step="1" value={form.usage_limit} onChange={(e) => change("usage_limit", e.target.value)} className={inputClass} placeholder={t("Không giới hạn", "Unlimited")}/></Field>
          <Field label={t("Số lượt mỗi thành viên", "Uses per member")} hint={t("Để trống nghĩa là không giới hạn", "Leave blank for unlimited usage")}><input type="number" min="1" step="1" value={form.usage_limit_per_user} onChange={(e) => change("usage_limit_per_user", e.target.value)} className={inputClass} placeholder={t("Không giới hạn", "Unlimited")}/></Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Bắt đầu lúc", "Starts at")} hint={t("Theo thời gian máy chủ", "Server time")}><input type="datetime-local" value={form.starts_at} onChange={(e) => change("starts_at", e.target.value)} className={inputClass}/></Field>
          <Field label={t("Kết thúc lúc", "Ends at")} hint={t("Theo thời gian máy chủ", "Server time")}><input type="datetime-local" value={form.expires_at} onChange={(e) => change("expires_at", e.target.value)} className={inputClass}/></Field>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <input type="checkbox" checked={form.is_active} onChange={(e) => change("is_active", e.target.checked)} className="h-4 w-4 accent-blue-600" />
          <span><span className="block text-sm font-bold text-slate-800">{t("Cho phép sử dụng mã", "Enable coupon")}</span><span className="text-xs text-slate-500">{t("Chỉ áp dụng khi thời gian và lượt dùng đều hợp lệ.", "Applies only when dates and usage limits allow.")}</span></span>
        </label>
      </div>
      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
        <button type="button" className={secondaryBtn} onClick={onClose} disabled={saving}>{t("Hủy bỏ", "Cancel")}</button>
        <button type="submit" className={primaryBtn} disabled={saving}>{saving ? <LoaderCircle size={16} className="animate-spin"/> : <Check size={16}/>} {editing ? t("Lưu thay đổi", "Save changes") : t("Tạo mã giảm giá", "Create coupon")}</button>
      </footer>
    </form>
  </Overlay>;
}

function Details({ couponId, onClose, onEdit }) {
  const { t, locale } = useAdminLocale();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    request(`/${couponId}`, { signal: controller.signal }).then(setData).catch((err) => {
      if (err.name !== "AbortError") setError(err.uiMessage || err.message);
    });
    return () => controller.abort();
  }, [couponId]);
  const coupon = data?.coupon;
  const history = data?.recent_usages || [];
  return <Overlay title={t("Chi tiết mã giảm giá", "Coupon details")} onClose={onClose} width="max-w-xl">
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
      {!coupon && !error && <div className="flex justify-center p-12"><LoaderCircle className="animate-spin text-blue-600"/></div>}
      {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{t(error)}</div>}
      {coupon && <>
        <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-900 p-5 text-white">
          <div className="flex items-center justify-between gap-2"><Gift size={24}/><Pill value={coupon.effective_status}/></div>
          <h3 className="mt-4 break-all font-mono text-2xl font-black tracking-wide">{coupon.code}</h3>
          <p className="mt-1 text-sm text-blue-100">{coupon.coupon_name}</p>
          <p className="mt-4 text-xl font-black">{coupon.discount_type === "percentage" ? `${formatPercent(coupon.discount_value, locale)}%` : formatMoney(coupon.discount_value, locale)}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {[
            [t("Giảm tối đa", "Maximum discount"), coupon.maximum_discount != null ? formatMoney(coupon.maximum_discount, locale) : t("Không giới hạn", "Unlimited")],
            [t("Đơn tối thiểu", "Minimum order"), coupon.minimum_order_amount != null ? formatMoney(coupon.minimum_order_amount, locale) : t("Không yêu cầu", "Not required")],
            [t("Lượt đã sử dụng", "Redemptions"), formatNumber(coupon.used_count, locale)],
            [t("Giới hạn tổng", "Total limit"), coupon.usage_limit != null ? formatNumber(coupon.usage_limit, locale) : t("Không giới hạn", "Unlimited")],
            [t("Giới hạn/người", "Limit per member"), coupon.usage_limit_per_user != null ? formatNumber(coupon.usage_limit_per_user, locale) : t("Không giới hạn", "Unlimited")],
            [t("Tạo ngày", "Created at"), datetime(coupon.created_at, locale)],
            [t("Bắt đầu", "Starts"), datetime(coupon.starts_at, locale)],
            [t("Kết thúc", "Ends"), datetime(coupon.expires_at, locale)],
          ].map(([name, value]) => <div key={name} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-xs text-slate-500">{name}</p><p className="mt-1 font-semibold text-slate-900">{value}</p></div>)}
        </div>
        {coupon.description && <div><h4 className="text-sm font-bold text-slate-800">{t("Mô tả", "Description")}</h4><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{coupon.description}</p></div>}
        <div><h4 className="mb-2 text-sm font-bold text-slate-800">{t("10 lượt dùng gần nhất", "10 most recent redemptions")}</h4>
          {history.length ? <div className="overflow-hidden rounded-xl border border-slate-200">
            {history.map((row) => <div key={`${row.order_id}-${row.used_at}`} className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5 text-xs last:border-b-0">
              <div><p className="font-semibold text-slate-800">#{row.order_number || row.order_id}</p><p className="text-slate-500">{datetime(row.used_at, locale)}</p></div>
              <span className="font-bold text-emerald-700">−{formatMoney(row.discount_amount, locale)}</span>
            </div>)}
          </div> : <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">{t("Chưa ghi nhận lượt sử dụng.", "No redemptions yet.")}</p>}
        </div>
      </>}
    </div>
    {coupon && <div className="border-t border-slate-100 bg-white p-4 text-right"><button className={primaryBtn} onClick={() => { onClose(); onEdit(coupon); }}><Pencil size={16}/> {t("Chỉnh sửa", "Edit")}</button></div>}
  </Overlay>;
}

export default function AdminCoupons() {
  const { t, locale } = useAdminLocale();
  const FILTERS = createFilters(t);
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, scheduled: 0, expired: 0, exhausted: 0, inactive: 0 });
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 0, limit: 10 });
  const [searchText, setSearchText] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(undefined); // undefined closed, null new, object edit
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setKeyword(searchText.trim()); }, 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const query = new URLSearchParams({ page: String(page), limit: String(limit), status });
    if (keyword) query.set("q", keyword);
    request(`?${query.toString()}`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setItems(Array.isArray(result.coupons) ? result.coupons : []);
      setSummary(result.summary || {});
      setPagination(result.pagination || { page, total: 0, total_pages: 0, limit });
      setLoading(false);
    }).catch((err) => {
      if (controller.signal.aborted) return;
      setItems([]);
      setError(err.status === 401 ? uiMessage("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", "Your session has expired. Please sign in again.") : err.status === 403 ? uiMessage("Tài khoản không có quyền quản trị hoặc phiên xác thực không hợp lệ.", "This account lacks admin access or the session is invalid.") : err.uiMessage || err.message);
      setLoading(false);
    });
    return () => controller.abort();
  }, [page, limit, keyword, status, tick]);

  const refresh = useCallback(() => setTick((current) => current + 1), []);
  const resetFilters = () => { setSearchText(""); setKeyword(""); setStatus("all"); setPage(1); };
  const saveCoupon = async (data, couponId) => {
    if (couponId) await mutation(`/${couponId}`, "PUT", data);
    else await mutation("", "POST", data);
    setNotice(couponId ? uiMessage("Đã cập nhật mã giảm giá thành công.", "Coupon updated successfully.") : uiMessage("Đã tạo mã giảm giá thành công.", "Coupon created successfully."));
    setError("");
    if (!couponId && page !== 1) setPage(1);
    else refresh();
  };
  const toggleCoupon = async (coupon) => {
    const next = !Number(coupon.is_active);
    const verb = next ? t("bật", "enable") : t("tắt", "disable");
    if (!window.confirm(t("Bạn có chắc chắn muốn {verb} mã {code}?", "Are you sure you want to {verb} coupon {code}?", { verb, code: coupon.code }))) return;
    setBusyId(coupon.coupon_id); setError(""); setNotice("");
    try { await mutation(`/${coupon.coupon_id}/status`, "PATCH", { is_active: next }); setNotice(next ? uiMessage("Đã bật mã {code}.", "Coupon {code} enabled.", { code: coupon.code }) : uiMessage("Đã tắt mã {code}.", "Coupon {code} disabled.", { code: coupon.code })); refresh(); }
    catch (err) { setError(err.uiMessage || err.message); }
    finally { setBusyId(null); }
  };
  const removeCoupon = async (coupon) => {
    if (Number(coupon.used_count) > 0) { setError(uiMessage("Mã đã có lịch sử sử dụng. Hãy tắt mã thay vì xóa.", "This coupon has redemption history. Disable it instead of deleting it.")); return; }
    if (!window.confirm(t("Xóa vĩnh viễn mã {code}? Chỉ mã chưa được dùng mới có thể xóa.", "Permanently delete coupon {code}? Only unused coupons can be deleted.", { code: coupon.code }))) return;
    setBusyId(coupon.coupon_id); setError(""); setNotice("");
    try { await mutation(`/${coupon.coupon_id}`, "DELETE"); setNotice(uiMessage("Đã xóa mã {code}.", "Coupon {code} deleted.", { code: coupon.code })); if (items.length === 1 && page > 1) setPage(page - 1); else refresh(); }
    catch (err) { setError(err.uiMessage || err.message); }
    finally { setBusyId(null); }
  };
  const copyCoupon = async (code) => {
    try { await navigator.clipboard.writeText(code); setNotice(uiMessage("Đã sao chép mã {code}.", "Coupon {code} copied.", { code })); }
    catch { setError(uiMessage("Không thể sao chép tự động. Hãy chọn và sao chép mã thủ công.", "Unable to copy automatically. Select and copy the code manually.")); }
  };
  const paginationText = useMemo(() => {
    if (!pagination.total) return t("0 mã", "0 coupons");
    return t("{start}–{end} / {total} mã", "{start}–{end} / {total} coupons", { start: formatNumber((page - 1) * limit + 1, locale), end: formatNumber(Math.min(page * limit, pagination.total), locale), total: formatNumber(pagination.total, locale) });
  }, [page, limit, pagination.total, locale, t]);

  return <div className="mx-auto max-w-[1600px] space-y-6 text-slate-900">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700"><Gift size={15}/> {t("Thương mại / Ưu đãi", "Commerce / Promotions")}</div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{t("Quản lý mã giảm giá", "Coupon management")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("Thiết lập, theo dõi và kiểm soát các chương trình khuyến mãi cho đơn hàng sản phẩm SportHub.", "Create, monitor and manage promotions for SportHub product orders.")}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={refresh} className={secondaryBtn} disabled={loading} title={t("Tải lại dữ liệu", "Reload data")}><RefreshCw size={17} className={loading ? "animate-spin" : ""}/> {t("Làm mới", "Refresh")}</button>
        <button type="button" onClick={() => setEditor(null)} className={primaryBtn}><Plus size={18}/> {t("Tạo mã mới", "Create coupon")}</button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard label={t("Tổng số mã", "Total coupons")} value={summary.total} icon={TicketPercent} subtitle={t("Tất cả chương trình", "All campaigns")}/>
      <StatCard label={t("Đang áp dụng", "Active")} value={summary.active} icon={CheckCircle2} tone="green" subtitle={t("Đủ điều kiện sử dụng", "Available for redemption")}/>
      <StatCard label={t("Sắp bắt đầu", "Scheduled")} value={summary.scheduled} icon={CalendarDays} tone="violet" subtitle={t("Đã được lên lịch", "Scheduled campaigns")}/>
      <StatCard label={t("Đã hết hạn / hết lượt", "Expired / exhausted")} value={(summary.expired || 0) + (summary.exhausted || 0)} icon={Clock3} tone="amber" subtitle={t("Cần kiểm tra gia hạn", "Review for renewal")}/>
    </div>

    {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"><span className="flex items-center gap-2"><CheckCircle2 size={17}/>{t(notice)}</span><button aria-label={t("Đóng thông báo", "Dismiss notification")} onClick={() => setNotice("")}><X size={16}/></button></div>}
    {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span className="flex items-start gap-2"><TriangleAlert size={18} className="shrink-0"/>{t(error)}</span><button aria-label={t("Đóng thông báo lỗi", "Dismiss error")} onClick={() => setError("")}><X size={16}/></button></div>}

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div><h2 className="font-bold text-slate-900">{t("Danh sách mã giảm giá", "Coupon list")}</h2><p className="mt-0.5 text-xs text-slate-500">{t("Tìm kiếm, lọc và thực hiện thao tác quản lý.", "Search, filter and manage coupons.")}</p></div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block sm:w-72"><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={t("Tên hoặc mã giảm giá...", "Coupon name or code...")} aria-label={t("Tìm mã giảm giá", "Find coupons")} className={`${inputClass} pl-9`}/></label>
          <AdminSelect aria-label={t("Lọc trạng thái", "Filter status")} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={`${inputClass} sm:w-44`}>{FILTERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</AdminSelect>
        </div>
      </div>
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[910px] border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500"><tr>
            <th className="px-5 py-4">{t("Mã & chương trình", "Code & campaign")}</th><th className="px-4 py-4">{t("Mức ưu đãi", "Discount value")}</th><th className="px-4 py-4">{t("Lượt dùng", "Uses")}</th><th className="px-4 py-4">{t("Thời gian", "Time")}</th><th className="px-4 py-4">{t("Trạng thái", "Status")}</th><th className="px-5 py-4 text-right">{t("Thao tác", "Actions")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? Array.from({ length: 5 }, (_, index) => <tr key={`skeleton-${index}`}>{Array.from({ length: 6 }, (_, i) => <td key={i} className="px-5 py-5"><div className="h-4 w-4/5 animate-pulse rounded bg-slate-100"/></td>)}</tr>)
            : items.map((coupon) => {
              const hasLimit = coupon.usage_limit != null;
              const percent = hasLimit && Number(coupon.usage_limit) > 0 ? Math.min(100, Number(coupon.used_count) / Number(coupon.usage_limit) * 100) : 0;
              return <tr key={coupon.coupon_id} className="transition hover:bg-slate-50/80">
                <td className="max-w-[250px] px-5 py-4 align-middle">
                  <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Tag size={19}/></span>
                    <div className="min-w-0"><button type="button" className="flex max-w-full items-center gap-1.5 break-all text-left font-mono text-sm font-black text-blue-700 hover:underline" onClick={() => copyCoupon(coupon.code)} title={t("Sao chép mã", "Copy coupon code")}>{coupon.code}<Copy size={12} className="shrink-0"/></button>
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-800" title={coupon.coupon_name}>{coupon.coupon_name}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-4"><div className="whitespace-nowrap font-extrabold text-slate-900">{coupon.discount_type === "percentage" ? `${formatPercent(coupon.discount_value, locale)}%` : formatMoney(coupon.discount_value, locale)}</div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{coupon.discount_type === "percentage" && coupon.maximum_discount !== null ? t("Tối đa {amount}", "Up to {amount}", { amount: formatMoney(coupon.maximum_discount, locale) }) : coupon.minimum_order_amount !== null ? t("Từ {amount}", "From {amount}", { amount: formatMoney(coupon.minimum_order_amount, locale) }) : t("Không có mức tối thiểu", "No minimum amount")}</p>
                </td>
                <td className="px-4 py-4"><span className="text-xs font-bold tabular-nums text-slate-700">{formatNumber(coupon.used_count, locale)} / {hasLimit ? formatNumber(coupon.usage_limit, locale) : "∞"}</span>
                  <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${percent}%` }}/></div>
                </td>
                <td className="px-4 py-4 text-xs text-slate-600"><p>{datetime(coupon.starts_at, locale)}</p><p className="mt-1 text-slate-400">{t("đến", "to")} {datetime(coupon.expires_at, locale)}</p></td>
                <td className="px-4 py-4"><Pill value={coupon.effective_status}/></td>
                <td className="px-5 py-4"><div className="flex items-center justify-end gap-1">
                  <button title={t("Xem chi tiết", "View details")} aria-label={t("Xem {code}", "View {code}", { code: coupon.code })} onClick={() => setDetailId(coupon.coupon_id)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Eye size={17}/></button>
                  <button title={t("Chỉnh sửa", "Edit")} aria-label={t("Sửa {code}", "Edit {code}", { code: coupon.code })} onClick={() => setEditor(coupon)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Pencil size={17}/></button>
                  <button disabled={busyId === coupon.coupon_id} title={Number(coupon.is_active) ? t("Tắt mã", "Disable coupon") : t("Bật mã", "Enable coupon")} aria-label={Number(coupon.is_active) ? t("Tắt {code}", "Disable {code}", { code: coupon.code }) : t("Bật {code}", "Enable {code}", { code: coupon.code })} onClick={() => toggleCoupon(coupon)} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-40"><ToggleLeft size={19}/></button>
                  <button disabled={busyId === coupon.coupon_id || Number(coupon.used_count) > 0} title={Number(coupon.used_count) > 0 ? t("Mã đã sử dụng: hãy tắt thay vì xóa", "Used coupon: disable instead of deleting") : t("Xóa mã chưa sử dụng", "Delete unused coupon")} aria-label={t("Xóa {code}", "Delete {code}", { code: coupon.code })} onClick={() => removeCoupon(coupon)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30"><Trash2 size={17}/></button>
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {!loading && !error && items.length === 0 && <EmptyState onReset={resetFilters}/>}
      {!loading && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-xs text-slate-500"><span>{paginationText}</span>
        <div className="flex items-center gap-2"><label htmlFor="coupon-page-size" className="hidden sm:block">{t("Mỗi trang", "Per page")}</label><AdminSelect id="coupon-page-size" value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></AdminSelect>
          <button type="button" aria-label={t("Trang trước", "Previous")} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 p-2 disabled:opacity-30"><ArrowLeft size={15}/></button>
          <span className="whitespace-nowrap tabular-nums">{page} / {Math.max(1, pagination.total_pages || 0)}</span>
          <button type="button" aria-label={t("Trang sau", "Next")} onClick={() => setPage((p) => Math.min(p + 1, Math.max(1, pagination.total_pages)))} disabled={page >= (pagination.total_pages || 1)} className="rounded-lg border border-slate-200 p-2 disabled:opacity-30"><ArrowRight size={15}/></button>
        </div>
      </div>}
    </section>
    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900"><ShieldCheck size={18} className="shrink-0"/><span>{t("Chỉ tài khoản Admin được quản lý mã. Mã đã được sử dụng không thể xóa để tránh mất lịch sử ưu đãi. Các mã được áp dụng tại checkout sản phẩm theo điều kiện backend.", "Only admins can manage coupons. Used coupons cannot be deleted to preserve history. The backend validates coupons at checkout.")}</span></div>
    {editor !== undefined && <Editor coupon={editor} onClose={() => setEditor(undefined)} onSave={saveCoupon}/>}
    {detailId !== null && <Details couponId={detailId} onClose={() => setDetailId(null)} onEdit={setEditor}/>}
  </div>;
}
