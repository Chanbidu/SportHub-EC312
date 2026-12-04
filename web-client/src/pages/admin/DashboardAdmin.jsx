import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAdminLocale } from "../../layout/admin-locale.js";
import SalesPerformanceChart from "./SalesPerformanceChart.jsx";
import CashFlowChart from "./CashFlowChart.jsx";
import { normalizeSalesPerformance } from "./dashboard-sales.js";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  LayoutDashboard,
  LoaderCircle,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

/**
 * SportHub Admin Dashboard
 * -------------------------------------------------------------------------
 * API: GET /api/admin/dashboard
 * Backend: server-api/controllers/AdminDashboardController.php (nhánh dev).
 *
 * Dữ liệu được lấy từ server, không sử dụng mock data hoặc số tăng trưởng giả.
 * totalRevenueValue = doanh thu từ đơn đã thanh toán, đã giao/hoàn thành,
 *                     sau khi trừ tiền hoàn.
 * newOrders         = số đơn hàng trạng thái pending (KHÔNG phải số đơn hôm nay).
 * totalCustomers    = người dùng role member và chưa bị khóa.
 * totalStock        = lượng tồn khả dụng (đã trừ lượng giữ chỗ).
 * revenueData       = giữ nguyên báo cáo 6 tháng theo quy tắc KPI cũ.
 * salesPerformance  = 12 tháng thanh toán của tất cả khách hàng,
 *                     tách tiền đã thu, tiền đã/phải hoàn được duyệt và tiền ròng.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const DASHBOARD_API = `${API_BASE}/admin/dashboard`;

const DASHBOARD_ERRORS = {
  "API Dashboard trả về cấu trúc dữ liệu không hợp lệ.": "The dashboard API returned an invalid data structure.",
  "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.": "Your session is invalid or expired. Please sign in again.",
  "Tài khoản hiện tại không có quyền quản trị SportHub.": "Your account does not have SportHub administrator access.",
  "Không thể kết nối với máy chủ.": "Could not connect to the server.",
  "Không thể tải dữ liệu Dashboard.": "Could not load dashboard data.",
};
const ORDER_STATUS_LABELS = {
  pending: ["Chờ xử lý", "Pending"],
  confirmed: ["Đã xác nhận", "Confirmed"],
  processing: ["Đang xử lý", "Processing"],
  packing: ["Đang đóng gói", "Packing"],
  shipping: ["Đang giao", "Shipping"],
  delivered: ["Đã giao", "Delivered"],
  completed: ["Hoàn thành", "Completed"],
  cancelled: ["Đã hủy", "Cancelled"],
  refunded: ["Hoàn tiền", "Refunded"],
  failed: ["Thất bại", "Failed"],
};

const STATUS_COLORS = {
  pending: "#f59e0b",
  confirmed: "#60a5fa",
  processing: "#6366f1",
  packing: "#8b5cf6",
  shipping: "#0ea5e9",
  delivered: "#14b8a6",
  completed: "#16a34a",
  cancelled: "#94a3b8",
  refunded: "#fb7185",
  failed: "#ef4444",
};
const EXTRA_COLORS = ["#2563eb", "#9333ea", "#14b8a6", "#eab308", "#f97316"];

const valueOrZero = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};
function useDashboardFormat() {
  const { locale, t } = useAdminLocale();
  const fmtNumber = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const fmtCurrency = new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 });
  const integer = (value) => fmtNumber.format(valueOrZero(value));
  return {
    integer,
    money: (value) => fmtCurrency.format(valueOrZero(value)),
    formatTime: (value) => {
      const parsed = value ? new Date(value) : null;
      if (!parsed || Number.isNaN(parsed.getTime())) return t("Chưa có thông tin", "Not available");
      return parsed.toLocaleString(locale, {
        hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
      });
    },
  };
}

/** Chuẩn hóa đúng schema của API; không đổi nghĩa các trường backend. */
function normalizeDashboard(payload) {
  if (!payload || typeof payload !== "object" || !payload.stats || typeof payload.stats !== "object") {
    throw new Error("API Dashboard trả về cấu trúc dữ liệu không hợp lệ.");
  }
  const stats = payload.stats;
  return {
    stats: {
      totalRevenueValue: valueOrZero(stats.totalRevenueValue),
      newOrders: valueOrZero(stats.newOrders),
      totalCustomers: valueOrZero(stats.totalCustomers),
      totalStock: valueOrZero(stats.totalStock),
      physicalStock: valueOrZero(stats.physicalStock),
      reservedStock: valueOrZero(stats.reservedStock),
      totalProducts: valueOrZero(stats.totalProducts),
      lowStockVariants: valueOrZero(stats.lowStockVariants),
      pendingReturns: valueOrZero(stats.pendingReturns),
    },
    salesPerformance: normalizeSalesPerformance(payload.salesPerformance),
    revenueData: Array.isArray(payload.revenueData)
      ? payload.revenueData.map((row, index) => ({
          month: String(row?.month || `Tháng ${index + 1}`),
          yearMonth: String(row?.yearMonth || ""),
          revenue: valueOrZero(row?.revenue),
          orders: valueOrZero(row?.orders),
        }))
      : [],
    orderStatusData: Array.isArray(payload.orderStatusData)
      ? payload.orderStatusData
          .map((row, index) => ({
            status: String(row?.status || `status-${index}`),
            name: String(row?.name || row?.status || "Khác"),
            value: valueOrZero(row?.value),
          }))
          .filter((row) => row.value > 0)
      : [],
    updatedAt: typeof payload.updatedAt === "string" ? payload.updatedAt : null,
    revenueRule: typeof payload.revenueRule === "string" ? payload.revenueRule : "",
  };
}

function DashboardCard({ children, className = "", ...props }) {
  return (
    <section className={`rounded-[22px] border border-slate-200/85 bg-white shadow-[0_10px_35px_rgba(15,23,42,0.035)] ${className}`} {...props}>
      {children}
    </section>
  );
}

function MetricCard({ icon: Icon, label, value, note, variant = "blue", href, footer }) {
  const { t } = useAdminLocale();
  const themes = {
    blue: "bg-blue-50 text-blue-600 ring-blue-100",
    green: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    purple: "bg-violet-50 text-violet-600 ring-violet-100",
    amber: "bg-amber-50 text-amber-600 ring-amber-100",
  };
  return (
    <DashboardCard className="group relative flex min-h-[176px] flex-col overflow-hidden p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-slate-500">{label}</p>
          <div className="mt-2 break-words text-[clamp(1.4rem,2.3vw,1.85rem)] font-extrabold leading-tight tracking-[-0.035em] text-slate-900 tabular-nums">
            {value}
          </div>
        </div>
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ${themes[variant] || themes.blue}`}>
          <Icon size={23} strokeWidth={2.1} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-auto pt-5">
        <p className="text-xs leading-relaxed text-slate-500">{note}</p>
        {href && (
          <Link to={href} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 transition hover:gap-2 hover:text-blue-700 focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {footer || t("Xem chi tiết", "View details")} <ArrowRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>
    </DashboardCard>
  );
}

function MiniStat({ icon: Icon, label, value, danger = false, href }) {
  const inside = (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-sm transition-colors hover:border-blue-200">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? "bg-amber-50 text-amber-600" : "bg-slate-100 text-slate-600"}`}>
        <Icon size={19} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500">{label}</p>
        <p className={`text-lg font-bold tabular-nums ${danger ? "text-amber-700" : "text-slate-800"}`}>{value}</p>
      </div>
      {href && <ArrowRight size={15} className="shrink-0 text-slate-400" aria-hidden="true" />}
    </div>
  );
  return href ? <Link to={href} className="rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">{inside}</Link> : inside;
}

function StatusTooltip({ active, payload }) {
  const { t } = useAdminLocale();
  const { integer } = useDashboardFormat();
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xl">
      <p className="text-xs font-semibold text-slate-700">{item?.name}</p>
      <p className="text-sm font-bold text-slate-900">{t("{count} đơn", "{count} orders", { count: integer(item?.value) })}</p>
    </div>
  );
}

function EmptyChart({ icon: Icon, title, description }) {
  return (
    <div className="flex h-full min-h-[235px] flex-col items-center justify-center px-6 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon size={27} aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-[290px] text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}

function LoadingDashboard() {
  const { t } = useAdminLocale();
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" role="status" aria-label={t("Đang tải dữ liệu Dashboard", "Loading dashboard data")}>
      <div className="space-y-2"><div className="h-8 w-56 rounded-lg bg-slate-200" /><div className="h-4 w-80 max-w-full rounded bg-slate-200" /></div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-44 rounded-[22px] border border-slate-200 bg-white p-5">
            <div className="h-4 w-28 rounded bg-slate-100" /><div className="mt-5 h-8 w-36 rounded bg-slate-200" />
            <div className="mt-8 h-3 w-full rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5"><div className="h-[350px] rounded-[22px] bg-white xl:col-span-3" /><div className="h-[350px] rounded-[22px] bg-white xl:col-span-2" /></div>
      <span className="sr-only">{t("Đang tải thông tin tổng quan SportHub", "Loading the SportHub overview")}</span>
    </div>
  );
}

const ACTION_LINKS = [
  { icon: ShoppingBag, label: ["Quản lý đơn hàng", "Order management"], caption: ["Xử lý giao vận & đối soát thanh toán", "Fulfillment & payment reconciliation"], path: "/admin/orders", tone: "bg-amber-50 text-amber-600" },
  { icon: RotateCcw, label: ["Đổi trả & Hoàn tiền", "Returns & refunds"], caption: ["Duyệt yêu cầu hậu mãi", "Review after-sales requests"], path: "/admin/returns", tone: "bg-rose-50 text-rose-600" },
  { icon: Package, label: ["Sản phẩm & kho", "Products & inventory"], caption: ["Danh sách và tồn kho", "Product list and stock"], path: "/admin/products", tone: "bg-blue-50 text-blue-600" },
  { icon: CreditCard, label: ["Thanh toán sân", "Court payments"], caption: ["Giao dịch đặt sân", "Court booking transactions"], path: "/admin/booking-payments", tone: "bg-emerald-50 text-emerald-600" },
  { icon: FileText, label: ["Bài viết cộng đồng", "Community posts"], caption: ["Kiểm duyệt nội dung", "Content moderation"], path: "/admin/community", tone: "bg-violet-50 text-violet-600" },
];

export default function DashboardAdmin() {
  const { t } = useAdminLocale();
  const { integer, money, formatTime } = useDashboardFormat();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const requestRef = useRef(null);

  const loadDashboard = useCallback(async ({ initial = false } = {}) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError("");

    try {
      const response = await fetch(DASHBOARD_API, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
      const json = await response.json().catch(() => null);
      if (response.status === 401 || response.status === 403) {
        const authError = new Error(response.status === 401
          ? "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại."
          : "Tài khoản hiện tại không có quyền quản trị SportHub.");
        authError.accessDenied = true;
        throw authError;
      }
      if (!response.ok || !json?.success) {
        throw new Error(json?.message || `Không thể tải Dashboard (HTTP ${response.status}).`);
      }
      const normalized = normalizeDashboard(json.data);
      if (!controller.signal.aborted) {
        setDashboard(normalized);
        setDenied(false);
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause?.accessDenied) {
        setDenied(true);
        setDashboard(null);
      }
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Không thể kết nối với máy chủ.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDashboard({ initial: true });
    return () => requestRef.current?.abort();
  }, [loadDashboard]);

  const statusSummary = useMemo(() => {
    const items = (dashboard?.orderStatusData || []).map((item) => ({
      ...item,
      name: ORDER_STATUS_LABELS[item.status] ? t(...ORDER_STATUS_LABELS[item.status]) : item.name,
    }));
    const total = items.reduce((sum, item) => sum + item.value, 0);
    return { items, total };
  }, [dashboard, t]);
  const stats = dashboard?.stats;
  const httpError = /^Không thể tải Dashboard \(HTTP (\d+)\)\.$/.exec(error);
  const errorText = httpError
    ? t("Không thể tải Dashboard (HTTP {status}).", "Could not load the dashboard (HTTP {status}).", { status: httpError[1] })
    : t(error, DASHBOARD_ERRORS[error]);

  if (loading && !dashboard) return <LoadingDashboard />;

  if (denied) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-2">
        <DashboardCard className="w-full max-w-lg p-7 text-center sm:p-10" role="alert">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><ShieldAlert size={30} /></span>
          <h1 className="text-xl font-extrabold text-slate-900">{t("Không thể truy cập Dashboard", "Dashboard access unavailable")}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">{errorText}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/" className="inline-flex min-h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">{t("Về trang chủ", "Back to home")}</Link>
            <button type="button" onClick={() => loadDashboard({ initial: true })} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><RefreshCw size={15} /> {t("Kiểm tra lại", "Check again")}</button>
          </div>
        </DashboardCard>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <DashboardCard className="mx-auto mt-12 max-w-xl p-8 text-center" role="alert">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><AlertCircle size={28} /></div>
        <h1 className="text-lg font-bold text-slate-900">{t("Chưa tải được dữ liệu tổng quan", "Could not load overview data")}</h1>
        <p className="mt-2 text-sm text-slate-600">{errorText || t("Hệ thống chưa có dữ liệu phản hồi.", "The system has not returned any data.")}</p>
        <button type="button" onClick={() => loadDashboard({ initial: true })} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><RefreshCw size={16} /> {t("Tải lại", "Reload")}</button>
      </DashboardCard>
    );
  }

  const hasLowStock = stats.lowStockVariants > 0;
  const hasPending = stats.newOrders > 0;
  const hasPendingReturns = stats.pendingReturns > 0;
  const lastUpdated = formatTime(dashboard.updatedAt);

  return (
    <div className="mx-auto w-full max-w-[1660px] space-y-6 pb-8 sm:space-y-7">
      {/* Heading + refresh */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-blue-600">
            <LayoutDashboard size={15} aria-hidden="true" /> {t("TRUNG TÂM ĐIỀU HÀNH", "OPERATIONS CENTER")}
          </div>
          <h1 className="text-[27px] font-extrabold tracking-tight text-slate-900 sm:text-[32px]">{t("Tổng quan SportHub", "SportHub overview")}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{t("Theo dõi dòng tiền sản phẩm, đặt sân, khách hàng và hàng tồn kho bằng dữ liệu từ hệ thống.", "Monitor product and court cash flow, customers and inventory using platform data.")}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400"><Clock3 size={13} aria-hidden="true" /> {t("Cập nhật lần cuối: {time}", "Last updated: {time}", { time: lastUpdated })}</p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard()}
          disabled={refreshing}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60"
        >
          {refreshing ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
          {refreshing ? t("Đang đồng bộ...", "Syncing...") : t("Làm mới dữ liệu", "Refresh data")}
        </button>
      </div>

      {/* Refresh error: retain previously verified data, but disclose stale state */}
      {error && (
        <div role="alert" className="flex flex-wrap items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-amber-800">
          <AlertCircle className="mt-0.5 shrink-0" size={19} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{t("Chưa cập nhật được dữ liệu mới", "Could not refresh the latest data")}</p>
            <p className="mt-1 text-xs leading-5">{errorText} {t("Dashboard đang hiển thị dữ liệu lấy thành công trước đó ({time}).", "The dashboard is showing the last successfully loaded data ({time}).", { time: lastUpdated })}</p>
          </div>
          <button type="button" onClick={() => loadDashboard()} className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-bold hover:bg-amber-100">{t("Thử lại", "Try again")}</button>
        </div>
      )}

      {/* KPIs: meanings are derived from AdminDashboardController.php */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={Wallet} variant="blue" label={t("Doanh thu sản phẩm đã ghi nhận", "Recognized product revenue")} value={money(stats.totalRevenueValue)} note={t("Lũy kế đơn sản phẩm đã thanh toán và giao/hoàn thành, trừ tiền hoàn. Dòng tiền sản phẩm và sân được trình bày ở biểu đồ bên dưới.", "Cumulative paid and delivered/completed product orders, less refunds. Combined product and court cash flow appears in the chart below.")} />
        <MetricCard icon={ShoppingBag} variant="amber" label={t("Đơn chờ xử lý", "Pending orders")} value={integer(stats.newOrders)} note={t("Số đơn hiện có trạng thái chờ xử lý (pending).", "Orders currently awaiting processing (pending).")} href="/admin/orders" footer={t("Quản lý đơn hàng", "Manage orders")} />
        <MetricCard icon={Users} variant="purple" label={t("Khách hàng hoạt động", "Active customers")} value={integer(stats.totalCustomers)} note={t("Tài khoản thành viên chưa bị khóa.", "Member accounts that are not suspended.")} />
        <MetricCard icon={Boxes} variant="green" label={t("Tồn kho có thể bán", "Available stock")} value={integer(stats.totalStock)} note={t("Số lượng có thể bán sau khi trừ hàng đã giữ.", "Sellable stock after reserved quantities are deducted.")} href="/admin/products" footer={t("Quản lý tồn kho", "Manage inventory")} />
      </div>

      {/* Secondary stock counts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat icon={Package} label={t("Sản phẩm đang quản lý", "Managed products")} value={integer(stats.totalProducts)} href="/admin/products" />
        <MiniStat icon={Boxes} label={t("Tồn kho vật lý", "Physical stock")} value={integer(stats.physicalStock)} />
        <MiniStat icon={Activity} label={t("Hàng đang giữ", "Reserved stock")} value={integer(stats.reservedStock)} />
        <MiniStat icon={AlertTriangle} label={t("Biến thể tồn thấp", "Low-stock variants")} value={integer(stats.lowStockVariants)} danger={hasLowStock} href="/admin/products" />
      </div>

      <CashFlowChart refreshToken={dashboard.updatedAt || ""} />

      {/* Legacy product payment cohorts and order fulfillment remain separate from cash flow. */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <SalesPerformanceChart performance={dashboard.salesPerformance} />

        <DashboardCard className="min-w-0 p-5 sm:p-6 xl:col-span-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg"><ShoppingBag size={19} className="text-violet-600" aria-hidden="true" /> {t("Trạng thái đơn hàng", "Order status")}</h2>
            <p className="mt-1.5 text-xs text-slate-500">{t("Phân bố tất cả đơn hàng theo trạng thái hiện tại.", "Distribution of all orders by their current status.")}</p>
          </div>
          {statusSummary.total === 0 ? (
            <div className="mt-5 h-[320px]"><EmptyChart icon={ShoppingBag} title={t("Chưa có đơn hàng", "No orders yet")} description={t("Khi có đơn hàng, biểu đồ và tỷ trọng từng trạng thái sẽ tự động cập nhật.", "The chart and status breakdown update automatically when orders are placed.")} /></div>
          ) : (
            <>
              <div className="relative mx-auto mt-1 h-[246px] w-full max-w-[380px]" aria-label={t("Biểu đồ tròn phân bố đơn hàng", "Order distribution pie chart")}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie data={statusSummary.items} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={73} outerRadius={101} paddingAngle={2} stroke="none">
                      {statusSummary.items.map((item, index) => <Cell key={item.status} fill={STATUS_COLORS[item.status] || EXTRA_COLORS[index % EXTRA_COLORS.length]} />)}
                    </Pie>
                    <Tooltip content={<StatusTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">{t("Tổng đơn", "Total orders")}</span>
                  <strong className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{integer(statusSummary.total)}</strong>
                </div>
              </div>
              <div className="mt-2 max-h-[210px] space-y-3 overflow-y-auto pr-1 [scrollbar-width:thin]">
                {statusSummary.items.map((item, index) => (
                  <div key={item.status} className="flex items-center gap-2.5 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[item.status] || EXTRA_COLORS[index % EXTRA_COLORS.length] }} />
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-600" title={item.name}>{item.name}</span>
                    <span className="font-bold tabular-nums text-slate-900">{integer(item.value)}</span>
                    <span className="w-11 text-right tabular-nums text-slate-400">{Math.round((item.value / statusSummary.total) * 100)}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </DashboardCard>
      </div>

      {/* Operational alerts and live routes only */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <DashboardCard className="p-5 sm:p-6 xl:col-span-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><AlertTriangle size={19} className="text-amber-500" aria-hidden="true" /> {t("Cần chú ý", "Attention required")}</h2>
              <p className="mt-1 text-xs text-slate-500">{t("Các chỉ số có thể cần được xử lý trong hệ thống.", "Metrics that may require attention in the system.")}</p>
            </div>
            {!hasPending && !hasLowStock && !hasPendingReturns && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"><CheckCircle2 size={13} /> {t("Ổn định", "All clear")}</span>}
          </div>
          <div className="mt-5 space-y-3">
            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${hasPending ? "border-amber-200 bg-amber-50/70" : "border-slate-100 bg-slate-50"}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${hasPending ? "bg-amber-100 text-amber-700" : "bg-white text-slate-500"}`}><Clock3 size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800">{hasPending ? t("{count} đơn hàng đang chờ xử lý", "{count} orders awaiting processing", { count: integer(stats.newOrders) }) : t("Không có đơn hàng đang chờ xử lý", "No orders awaiting processing")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("Tính theo trạng thái pending trong bảng đơn hàng, không phải số đơn tạo trong ngày.", "Based on orders currently marked pending, regardless of their creation date.")}</p>
                {hasPending && <Link to="/admin/orders" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">{t("Mở danh sách đơn hàng", "Open orders list")} <ArrowRight size={13} /></Link>}
              </div>
            </div>
            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${hasPendingReturns ? "border-blue-200 bg-blue-50/70" : "border-slate-100 bg-slate-50"}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${hasPendingReturns ? "bg-blue-100 text-blue-700" : "bg-white text-slate-500"}`}><RotateCcw size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800">{hasPendingReturns ? t("{count} yêu cầu đổi trả / hoàn tiền chờ duyệt", "{count} return/refund requests awaiting review", { count: integer(stats.pendingReturns) }) : t("Không có yêu cầu đổi trả chờ duyệt", "No pending return requests")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("Duyệt yêu cầu đổi size, trả hàng hoặc hoàn tiền của khách hàng trong mục Đổi trả & Hoàn tiền.", "Review customer exchange, return and refund requests in Returns & refunds.")}</p>
                {hasPendingReturns && <Link to="/admin/returns" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">{t("Xử lý yêu cầu đổi trả", "Review return requests")} <ArrowRight size={13} /></Link>}
              </div>
            </div>
            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${hasLowStock ? "border-rose-200 bg-rose-50/70" : "border-slate-100 bg-slate-50"}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${hasLowStock ? "bg-rose-100 text-rose-600" : "bg-white text-slate-500"}`}><Package size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800">{hasLowStock ? t("{count} biến thể đang tồn thấp", "{count} variants with low stock", { count: integer(stats.lowStockVariants) }) : t("Không có biến thể ở mức tồn thấp", "No variants with low stock")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("Được xác định theo ngưỡng low_stock_threshold của từng biến thể sản phẩm.", "Based on the low_stock_threshold configured for each product variant.")}</p>
                {hasLowStock && <Link to="/admin/products" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">{t("Kiểm tra kho", "Check inventory")} <ArrowRight size={13} /></Link>}
              </div>
            </div>
          </div>
        </DashboardCard>

        <DashboardCard className="p-5 sm:p-6 xl:col-span-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900"><CalendarDays size={19} className="text-blue-600" aria-hidden="true" /> {t("Truy cập nhanh", "Quick access")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("Các khu vực quản trị đã được kết nối với trang frontend.", "Open the connected administration pages.")}</p>
          </div>
          <div className="mt-5 space-y-3">
            {ACTION_LINKS.map(({ icon: Icon, label, caption, path, tone }) => (
              <Link key={path} to={path} className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 transition hover:border-blue-200 hover:bg-blue-50/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={20} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block truncate text-sm text-slate-800">{t(...label)}</strong><span className="mt-0.5 block text-xs text-slate-500">{t(...caption)}</span></span>
                <ArrowRight size={16} className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-600" aria-hidden="true" />
              </Link>
            ))}
          </div>
          <p className="mt-5 rounded-xl bg-blue-50 px-3 py-2.5 text-[11px] leading-5 text-blue-700">{t("Dòng tiền sân bao gồm khoản thu đã xác nhận và khoản hoàn đã ghi nhận. Mở Thanh toán sân để xác nhận thu tiền mặt hoặc xem lịch sử giao dịch.", "Court cash flow includes confirmed receipts and recorded refund payouts. Open Court payments to confirm cash receipt or review transaction history.")}</p>
        </DashboardCard>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400"><ShieldAlert size={13} /> {t("Số liệu được truy xuất từ tài khoản Admin đang đăng nhập. Trang này chỉ hiển thị dữ liệu và không tự thay đổi đơn hàng, tồn kho hay giao dịch.", "Metrics are loaded for your signed-in administrator account. This page displays data without changing orders, inventory or transactions.")}</p>
    </div>
  );
}
