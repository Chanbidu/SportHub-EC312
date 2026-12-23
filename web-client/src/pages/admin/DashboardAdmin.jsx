import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAdminLocale } from "../../layout/admin-locale.js";
import AdminInfoTip from "../../layout/AdminInfoTip.jsx";
import SalesPerformanceChart from "./SalesPerformanceChart.jsx";
import CashFlowChart from "./CashFlowChart.jsx";
import { normalizeSalesPerformance } from "./dashboard-sales.js";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  LoaderCircle,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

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
  pending: "#d97706",
  confirmed: "#2563eb",
  processing: "#3b82f6",
  packing: "#64748b",
  shipping: "#0284c7",
  delivered: "#0d9488",
  completed: "#16a34a",
  cancelled: "#94a3b8",
  refunded: "#e11d48",
  failed: "#dc2626",
};
const EXTRA_COLORS = ["#1d4ed8", "#0284c7", "#0d9488", "#d97706", "#64748b"];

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

function normalizeDashboard(payload) {
  if (!payload || typeof payload !== "object" || !payload.stats || typeof payload.stats !== "object") {
    throw new Error("API Dashboard trả về cấu trúc dữ liệu không hợp lệ.");
  }
  const stats = payload.stats;
  return {
    stats: {
      totalRevenueValue: valueOrZero(stats.totalRevenueValue),
      courtRevenueValue: valueOrZero(stats.courtRevenueValue),
      combinedNetRevenueValue: valueOrZero(stats.combinedNetRevenueValue ?? stats.totalRevenueValue),
      totalRefundedValue: valueOrZero(stats.totalRefundedValue),
      productRefundedValue: valueOrZero(stats.productRefundedValue),
      courtRefundedValue: valueOrZero(stats.courtRefundedValue),
      newOrders: valueOrZero(stats.newOrders),
      totalCustomers: valueOrZero(stats.totalCustomers),
      totalStock: valueOrZero(stats.totalStock),
      physicalStock: valueOrZero(stats.physicalStock),
      reservedStock: valueOrZero(stats.reservedStock),
      totalProducts: valueOrZero(stats.totalProducts),
      lowStockVariants: valueOrZero(stats.lowStockVariants),
      pendingReturns: valueOrZero(stats.pendingReturns),
      pendingBookingRefunds: valueOrZero(stats.pendingBookingRefunds),
      disputedRefunds: valueOrZero(stats.disputedRefunds),
      disputedReturns: valueOrZero(stats.disputedReturns),
      disputedBookingRefunds: valueOrZero(stats.disputedBookingRefunds),
      pendingPosts: valueOrZero(stats.pendingPosts),
    },
    salesPerformance: normalizeSalesPerformance(payload.salesPerformance),
    revenueData: Array.isArray(payload.revenueData)
      ? payload.revenueData.map((row, index) => ({
          month: String(row?.month || index + 1),
          yearMonth: String(row?.yearMonth || ""),
          revenue: valueOrZero(row?.revenue),
          orders: valueOrZero(row?.orders),
        }))
      : [],
    orderStatusData: Array.isArray(payload.orderStatusData)
      ? payload.orderStatusData
          .map((row, index) => ({
            status: String(row?.status || `status-${index}`),
            name: String(row?.name || row?.status || ""),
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
    <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`} {...props}>
      {children}
    </section>
  );
}

function KpiCard({ icon: Icon, label, value, subline, href, linkLabel, infoTip, alert = false }) {
  return (
    <DashboardCard className="flex flex-col justify-between p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-500">
            <span>{label}</span>
            {infoTip}
          </div>
          <div className={`mt-2 break-words text-[clamp(1.35rem,2.1vw,1.75rem)] font-extrabold leading-tight tracking-[-0.03em] tabular-nums ${alert ? "text-amber-700" : "text-slate-900"}`}>
            {value}
          </div>
        </div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${alert ? "border-amber-200 bg-amber-50 text-amber-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
          <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-xs text-slate-500">{subline}</span>
        {href && (
          <Link to={href} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">
            {linkLabel} <ArrowRight size={12} aria-hidden="true" />
          </Link>
        )}
      </div>
    </DashboardCard>
  );
}

function StatusTooltip({ active, payload }) {
  const { t } = useAdminLocale();
  const { integer } = useDashboardFormat();
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg">
      <p className="text-xs font-semibold text-slate-700">{item?.name}</p>
      <p className="text-sm font-bold text-slate-900">{t("{count} đơn", "{count} orders", { count: integer(item?.value) })}</p>
    </div>
  );
}

function EmptyChart({ icon: Icon, title, description }) {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
        <Icon size={24} aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-[260px] text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}

function LoadingDashboard() {
  const { t } = useAdminLocale();
  return (
    <div className="animate-pulse space-y-5" aria-busy="true" role="status" aria-label={t("Đang tải dữ liệu Dashboard", "Loading dashboard data")}>
      <div className="h-9 w-56 rounded-lg bg-slate-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="h-[420px] rounded-2xl border border-slate-200 bg-white xl:col-span-3" />
        <div className="h-[420px] rounded-2xl border border-slate-200 bg-white xl:col-span-2" />
      </div>
    </div>
  );
}

export default function DashboardAdmin() {
  const { t } = useAdminLocale();
  const { integer, money, formatTime } = useDashboardFormat();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [chartTab, setChartTab] = useState("cashflow");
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
        const authError = new Error(
          response.status === 401
            ? "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại."
            : "Tài khoản hiện tại không có quyền quản trị SportHub.",
        );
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
    const onFinanceChange = () => loadDashboard();
    window.addEventListener("zosan:booking-finance-change", onFinanceChange);
    window.addEventListener("zosan:finance-change", onFinanceChange);
    return () => {
      window.removeEventListener("zosan:booking-finance-change", onFinanceChange);
      window.removeEventListener("zosan:finance-change", onFinanceChange);
      requestRef.current?.abort();
    };
  }, [loadDashboard]);

  const statusSummary = useMemo(() => {
    const items = (dashboard?.orderStatusData || []).map((item) => ({
      ...item,
      name: ORDER_STATUS_LABELS[item.status]
        ? t(...ORDER_STATUS_LABELS[item.status])
        : item.name
          ? t(item.name)
          : t("Khác", "Other"),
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
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><ShieldAlert size={28} /></span>
          <h1 className="text-xl font-extrabold text-slate-900">{t("Không thể truy cập Dashboard", "Dashboard access unavailable")}</h1>
          <p className="mt-2.5 text-sm leading-6 text-slate-600">{errorText}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/" className="inline-flex min-h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">{t("Về trang chủ", "Back to home")}</Link>
            <button type="button" onClick={() => loadDashboard({ initial: true })} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><RefreshCw size={15} /> {t("Kiểm tra lại", "Check again")}</button>
          </div>
        </DashboardCard>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <DashboardCard className="mx-auto mt-12 max-w-xl p-8 text-center" role="alert">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><AlertCircle size={24} /></div>
        <h1 className="text-lg font-bold text-slate-900">{t("Chưa tải được dữ liệu tổng quan", "Could not load overview data")}</h1>
        <p className="mt-2 text-sm text-slate-600">{errorText || t("Hệ thống chưa có dữ liệu phản hồi.", "The system has not returned any data.")}</p>
        <button type="button" onClick={() => loadDashboard({ initial: true })} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"><RefreshCw size={15} /> {t("Tải lại", "Reload")}</button>
      </DashboardCard>
    );
  }

  const hasLowStock = stats.lowStockVariants > 0;
  const hasPending = stats.newOrders > 0;
  const hasPendingReturns = stats.pendingReturns > 0;
  const hasPendingBookingRefunds = stats.pendingBookingRefunds > 0;
  const hasDisputedReturns = stats.disputedReturns > 0;
  const hasDisputedBookingRefunds = stats.disputedBookingRefunds > 0;
  const hasPendingPosts = stats.pendingPosts > 0;
  const anyAttention = hasPending || hasLowStock || hasPendingReturns || hasPendingBookingRefunds || hasDisputedReturns || hasDisputedBookingRefunds || hasPendingPosts;
  const lastUpdated = formatTime(dashboard.updatedAt);

  const queueItems = [
    {
      label: t("Đơn hàng chờ xác nhận", "Orders awaiting confirmation"),
      count: stats.newOrders,
      active: hasPending,
      tone: "amber",
      href: "/admin/orders",
      cta: t("Xử lý", "Process"),
      icon: Clock3,
    },
    {
      label: t("Yêu cầu đổi trả & hoàn sản phẩm", "Product return & refund requests"),
      count: stats.pendingReturns,
      active: hasPendingReturns,
      tone: "blue",
      href: "/admin/returns",
      cta: t("Xét duyệt", "Review"),
      icon: RotateCcw,
    },
    {
      label: t("Hoàn tiền đặt sân chờ duyệt", "Pending court refund requests"),
      count: stats.pendingBookingRefunds,
      active: hasPendingBookingRefunds,
      tone: "blue",
      href: "/admin/booking-payments?filter=pending_refund",
      cta: t("Duyệt hoàn", "Review"),
      icon: CreditCard,
    },
    {
      label: t("Bài viết cộng đồng chờ duyệt", "Community posts awaiting review"),
      count: stats.pendingPosts,
      active: hasPendingPosts,
      tone: "amber",
      href: "/admin/community",
      cta: t("Kiểm duyệt", "Moderate"),
      icon: FileText,
    },
    {
      label: t("Biến thể sắp hết hàng", "Low-stock product variants"),
      count: stats.lowStockVariants,
      active: hasLowStock,
      tone: "rose",
      href: "/admin/products",
      cta: t("Kiểm kho", "Inventory"),
      icon: Package,
    },
  ];

  const opsShortcuts = [
    { icon: Activity, label: t("Lịch & đơn đặt sân", "Court bookings"), detail: t("Check-in, xác nhận lịch và theo dõi ca sân", "Check-ins, schedule & active court sessions"), href: "/admin/bookings" },
    { icon: CreditCard, label: t("Đối soát thanh toán sân", "Court payment reconciliation"), detail: t("Thu tiền mặt tại sân, kiểm tra VNPay & hoàn tiền", "Cash collection, VNPay & refund logs"), href: "/admin/booking-payments" },
    { icon: FileText, label: t("Kiểm duyệt cộng đồng", "Community moderation"), detail: t("Duyệt bài viết mới và quản lý nội dung", "Approve new posts & moderate articles"), href: "/admin/community" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1580px] space-y-5 pb-6">
      {/* Compact Single Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
              {t("Tổng quan SportHub", "SportHub overview")}
            </h1>
            <AdminInfoTip label={t("Nguồn số liệu tổng quan", "Data notes")}>
              <p className="m-0">
                {t(
                  "Dữ liệu đọc trực tiếp từ sổ cái thanh toán. Doanh thu thuần tính tổng thực thu sản phẩm & đặt sân đã xác nhận thanh toán sau khi trừ các khoản đã chi hoàn thực tế (đồng bộ với Dòng tiền tổng hợp).",
                  "Live metrics read directly from the payment ledger. Net revenue counts confirmed product & court payments less actual completed refunds (synced with Combined cash flow).",
                )}
              </p>
            </AdminInfoTip>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Clock3 size={13} aria-hidden="true" />
            {t("Đồng bộ lúc {time}", "Synced at {time}", { time: lastUpdated })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDashboard()}
          disabled={refreshing}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60"
        >
          {refreshing ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
          {refreshing ? t("Đang đồng bộ...", "Syncing...") : t("Làm mới", "Refresh")}
        </button>
      </div>

      {/* Refresh Error */}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertCircle className="shrink-0" size={16} aria-hidden="true" />
          <span className="min-w-0 flex-1 font-medium">
            {errorText} ({t("Hiển thị dữ liệu lúc {time}", "Showing snapshot from {time}", { time: lastUpdated })})
          </span>
          <button type="button" onClick={() => loadDashboard()} className="rounded-md bg-white px-2.5 py-1 text-xs font-bold hover:bg-amber-100">{t("Thử lại", "Retry")}</button>
        </div>
      )}

      {/* Tier 1: Compact Action Strip (only highlights real items needing attention) */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
        {anyAttention ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
              <AlertTriangle size={14} className="text-amber-600" aria-hidden="true" />
              {t("Cần xử lý:", "Action needed:")}
            </span>
            {hasPending && (
              <Link to="/admin/orders" className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100">
                {integer(stats.newOrders)} {t("đơn chờ duyệt", "pending orders")} <ArrowRight size={12} />
              </Link>
            )}
            {hasPendingReturns && (
              <Link to="/admin/returns" className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100">
                {integer(stats.pendingReturns)} {t("đổi trả/hoàn SP chờ duyệt", "pending product refunds")} <ArrowRight size={12} />
              </Link>
            )}
            {hasPendingBookingRefunds && (
              <Link to="/admin/booking-payments?filter=pending_refund" className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 font-semibold text-violet-700 hover:bg-violet-100">
                {integer(stats.pendingBookingRefunds)} {t("hoàn tiền sân chờ duyệt", "pending court refunds")} <ArrowRight size={12} />
              </Link>
            )}
            {hasDisputedReturns && (
              <Link to="/admin/returns?disputed=1" className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100">
                {integer(stats.disputedReturns)} {t("hoàn SP khách báo đối soát", "disputed product refunds")} <ArrowRight size={12} />
              </Link>
            )}
            {hasDisputedBookingRefunds && (
              <Link to="/admin/booking-payments?filter=disputed" className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100">
                {integer(stats.disputedBookingRefunds)} {t("hoàn sân khách báo đối soát", "disputed court refunds")} <ArrowRight size={12} />
              </Link>
            )}
            {hasPendingPosts && (
              <Link to="/admin/community" className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100">
                {integer(stats.pendingPosts)} {t("bài viết chờ duyệt", "pending posts")} <ArrowRight size={12} />
              </Link>
            )}
            {hasLowStock && (
              <Link to="/admin/products" className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100">
                {integer(stats.lowStockVariants)} {t("biến thể tồn thấp", "low-stock variants")} <ArrowRight size={12} />
              </Link>
            )}
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
            <CheckCircle2 size={14} aria-hidden="true" />
            {t("Hệ thống ổn định — không có đơn tồn đọng, yêu cầu hoàn tiền hay cảnh báo hết kho.", "All clear — no pending queues, refund requests or low-stock alerts.")}
          </span>
        )}
      </div>

      {/* Tier 2: 4 Consolidated KPIs (replaces redundant 4 KPIs + 4 MiniStats) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Wallet}
          label={t("Doanh thu thuần", "Net revenue")}
          value={money(stats.combinedNetRevenueValue)}
          subline={
            <span className={stats.totalRefundedValue > 0 ? "font-semibold text-rose-600" : ""}>
              {t("Đã hoàn: {amount}", "Refunded: {amount}", {
                amount: stats.totalRefundedValue > 0 ? `−${money(stats.totalRefundedValue)}` : money(0),
              })}
            </span>
          }
          href="/admin/returns"
          linkLabel={t("Hoàn tiền", "Refunds")}
          infoTip={
            <AdminInfoTip label={t("Chi tiết doanh thu & hoàn tiền", "Revenue & refund breakdown")}>
              {t(
                "Sản phẩm (thuần): {prod} · Đặt sân (thuần): {court} · Tổng tiền đã hoàn: {ref} (Sản phẩm {prodRef} + Sân {courtRef}).",
                "Products (net): {prod} · Courts (net): {court} · Total refunded: {ref} (Products {prodRef} + Courts {courtRef}).",
                {
                  prod: money(stats.totalRevenueValue),
                  court: money(stats.courtRevenueValue),
                  ref: money(stats.totalRefundedValue),
                  prodRef: money(stats.productRefundedValue),
                  courtRef: money(stats.courtRefundedValue),
                },
              )}
            </AdminInfoTip>
          }
        />
        <KpiCard
          icon={ShoppingBag}
          label={t("Đơn chờ xử lý", "Pending orders")}
          value={integer(stats.newOrders)}
          alert={hasPending}
          subline={t("{count} yêu cầu đổi trả", "{count} pending returns", { count: integer(stats.pendingReturns) })}
          href="/admin/orders"
          linkLabel={t("Đơn hàng", "Orders")}
        />
        <KpiCard
          icon={Boxes}
          label={t("Tồn kho khả dụng", "Available stock")}
          value={integer(stats.totalStock)}
          alert={hasLowStock}
          subline={t("{products} SP · Vật lý {phys} · Giữ {res}", "{products} items · On hand {phys} · Held {res}", {
            products: integer(stats.totalProducts),
            phys: integer(stats.physicalStock),
            res: integer(stats.reservedStock),
          })}
          href="/admin/products"
          linkLabel={t("Kho hàng", "Inventory")}
        />
        <KpiCard
          icon={Users}
          label={t("Khách hàng hoạt động", "Active customers")}
          value={integer(stats.totalCustomers)}
          subline={t("Tài khoản đang hoạt động", "Active member accounts")}
          href="/admin/customers"
          linkLabel={t("Khách hàng", "Customers")}
        />
      </div>

      {/* Tier 3: Unified Tabbed Financial Panel + Order Status Breakdown */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <DashboardCard className="min-w-0 overflow-hidden xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <div className="sh-seg-tabs" role="tablist" aria-label={t("Chọn báo cáo tài chính", "Select financial report")}>
              <button
                type="button"
                role="tab"
                aria-selected={chartTab === "cashflow"}
                className={`sh-seg-tab ${chartTab === "cashflow" ? "is-active" : ""}`}
                onClick={() => setChartTab("cashflow")}
              >
                {t("Dòng tiền tổng hợp", "Combined cash flow")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chartTab === "sales"}
                className={`sh-seg-tab ${chartTab === "sales" ? "is-active" : ""}`}
                onClick={() => setChartTab("sales")}
              >
                {t("Doanh thu sản phẩm", "Product revenue")}
              </button>
            </div>
            <Link to="/admin/booking-payments" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">
              {t("Đối soát thanh toán sân", "Court payments")} <ArrowRight size={13} />
            </Link>
          </div>
          <div className="sh-chart-embedded">
            {chartTab === "cashflow" ? (
              <CashFlowChart embedded refreshToken={dashboard.updatedAt || ""} />
            ) : (
              <SalesPerformanceChart embedded performance={dashboard.salesPerformance} />
            )}
          </div>
        </DashboardCard>

        <DashboardCard className="flex min-w-0 flex-col p-5 xl:col-span-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-slate-900">{t("Trạng thái đơn hàng", "Order status")}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{t("Phân bố đơn sản phẩm hiện tại", "Current product order breakdown")}</p>
            </div>
            <Link to="/admin/orders" className="text-xs font-semibold text-blue-700 hover:underline">
              {t("Chi tiết", "Details")}
            </Link>
          </div>

          {statusSummary.total === 0 ? (
            <div className="mt-4 flex-1">
              <EmptyChart icon={ShoppingBag} title={t("Chưa có đơn hàng", "No orders yet")} description={t("Biểu đồ sẽ cập nhật ngay khi có đơn hàng mới.", "Chart updates automatically as orders arrive.")} />
            </div>
          ) : (
            <>
              <div className="relative mx-auto my-3 h-[220px] w-full max-w-[340px]" aria-label={t("Biểu đồ tròn phân bố đơn hàng", "Order distribution pie chart")}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie data={statusSummary.items} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={66} outerRadius={92} paddingAngle={2} stroke="none">
                      {statusSummary.items.map((item, index) => (
                        <Cell key={item.status} fill={STATUS_COLORS[item.status] || EXTRA_COLORS[index % EXTRA_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<StatusTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-400">{t("Tổng đơn", "Total")}</span>
                  <strong className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">{integer(statusSummary.total)}</strong>
                </div>
              </div>
              <div className="mt-auto max-h-[220px] divide-y divide-slate-100 overflow-y-auto pr-1">
                {statusSummary.items.map((item, index) => (
                  <div key={item.status} className="flex items-center gap-2.5 py-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[item.status] || EXTRA_COLORS[index % EXTRA_COLORS.length] }} />
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700" title={item.name}>{item.name}</span>
                    <span className="font-bold tabular-nums text-slate-900">{integer(item.value)}</span>
                    <span className="w-10 text-right tabular-nums text-slate-400">{Math.round((item.value / statusSummary.total) * 100)}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </DashboardCard>
      </div>

      {/* Tier 4: Compact Action Queues & O2O Operations (Zero duplicate sidebar noise) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <DashboardCard className="overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14.5px] font-bold text-slate-900">{t("Hàng đợi vận hành", "Operational queues")}</h2>
            {!anyAttention && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 size={12} /> {t("Ổn định", "Clear")}
              </span>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {queueItems.map(({ label, count, active, tone, href, cta, icon: Icon }) => {
              const badgeStyle = !active
                ? "bg-slate-100 text-slate-500"
                : tone === "amber"
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : tone === "rose"
                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                    : "bg-blue-50 text-blue-700 border border-blue-200";
              return (
                <div key={href + label} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="truncate text-[13px] font-semibold text-slate-800">{label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className={`inline-flex min-w-[34px] justify-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${badgeStyle}`}>
                      {integer(count)}
                    </span>
                    <Link to={href} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">
                      {cta} <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </DashboardCard>

        <DashboardCard className="overflow-hidden xl:col-span-2">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14.5px] font-bold text-slate-900">{t("Sân thể thao & Nội dung", "Venues & Content")}</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {opsShortcuts.map(({ icon: Icon, label, detail, href }) => (
              <Link key={href} to={href} className="group flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-[13px] font-semibold text-slate-800 group-hover:text-blue-700">{label}</strong>
                  <span className="block truncate text-xs text-slate-500">{detail}</span>
                </span>
                <ArrowRight size={15} className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-700" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </DashboardCard>
      </div>
    </div>
  );
}
