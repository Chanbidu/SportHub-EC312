import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, ArrowRight, Banknote, CheckCircle2, ChevronLeft,
  ChevronRight, ClipboardList, Clock3, CreditCard, FilterX, LoaderCircle,
  Package2, RefreshCcw, RotateCcw, Search, ShoppingBag, Truck, UserRound, X,
} from "lucide-react";

/**
 * SportHub - Admin Orders, Giai đoạn 2.
 * Dùng trong <AdminLayout> và sau <AdminRoute>, không render Header/Footer khách hàng.
 * API phản hồi từ AdminOrderController.php đi kèm.
 */
const uiMessage = (vi, en, params) => ({ vi, en, params });

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const PAGE_SIZE = 10;


const createOrderStatuses = (t) => ({
  pending: { label: t("Chờ xử lý", "Pending"), tone: "amber" },
  confirmed: { label: t("Đã xác nhận", "Confirmed"), tone: "sky" },
  processing: { label: t("Đang xử lý", "Processing"), tone: "sky" },
  packing: { label: t("Đang đóng gói", "Packing"), tone: "indigo" },
  shipping: { label: t("Đang giao", "Shipping"), tone: "violet" },
  delivered: { label: t("Đã giao", "Delivered"), tone: "emerald" },
  completed: { label: t("Hoàn thành", "Completed"), tone: "emerald" },
  cancelled: { label: t("Đã hủy", "Cancelled"), tone: "rose" },
  refunded: { label: t("Đã hoàn tiền", "Refunded"), tone: "slate" },
  failed: { label: t("Thất bại", "Failed"), tone: "rose" },
});
const createPaymentStatuses = (t) => ({
  unpaid: { label: t("Chưa thanh toán", "Unpaid"), tone: "slate" },
  pending: { label: t("Chờ thanh toán", "Awaiting payment"), tone: "amber" },
  paid: { label: t("Đã thanh toán", "Paid"), tone: "emerald" },
  partially_refunded: { label: t("Hoàn một phần", "Partially refunded"), tone: "amber" },
  refunded: { label: t("Đã hoàn tiền", "Refunded"), tone: "slate" },
  failed: { label: t("Thanh toán lỗi", "Payment failed"), tone: "rose" },
});
const createTypeNames = (t) => ({
  product: t("Đơn sản phẩm", "Product order"), booking: t("Đơn đặt sân", "Court booking"), mixed: t("Đơn kết hợp", "Mixed order"),
});
const TONES = {
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

const safeNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const formatMoney = (value, locale) => new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(safeNumber(value));
const formatNumber = (value, locale) => new Intl.NumberFormat(locale).format(safeNumber(value));
const formatDate = (input, locale) => {
  if (!input) return "—";
  const value = String(input).trim();
  // DATETIME / TIMESTAMP từ MySQL không có timezone: chỉ hiển thị lịch giờ đã lưu.
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (match && !/Z$|[+-]\d{2}:?\d{2}$/.test(value)) {
    const datePart = locale === "en-US" ? `${match[2]}/${match[3]}/${match[1]}` : `${match[3]}/${match[2]}/${match[1]}`;
    return `${match[4]}:${match[5]} · ${datePart}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
};

function StatusBadge({ value, type = "order" }) {
  const { t } = useAdminLocale();
  const item = (type === "payment" ? createPaymentStatuses(t) : createOrderStatuses(t))[value];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONES[item?.tone || "slate"]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {item?.label || String(value || t("Không rõ", "Unknown"))}
    </span>
  );
}

function StatCard({ title, value, icon: Icon, iconStyle = "text-blue-700 bg-blue-50", isLoading }) {
  const { locale } = useAdminLocale();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          {isLoading ? (
            <div className="mt-4 h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{formatNumber(value, locale)}</p>
          )}
        </div>
        <div className={`rounded-xl p-2.5 ${iconStyle}`}><Icon size={21} /></div>
      </div>
    </div>
  );
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    method: "GET",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) {
    const displayMessage = response.status === 401
      ? uiMessage("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", "Your session has expired. Please sign in again.")
      : response.status === 403 && !payload.message
        ? uiMessage("Bạn không có quyền truy cập.", "You do not have access.")
        : payload.message || uiMessage("Yêu cầu thất bại (HTTP {status}).", "Request failed (HTTP {status}).", { status: response.status });
    const error = new Error(adminMessage(displayMessage));
    error.uiMessage = displayMessage;
    error.status = response.status;
    throw error;
  }
  return payload.data || {};
}

function DetailRow({ title, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
      <dt className="shrink-0 text-sm text-slate-500">{title}</dt>
      <dd className="max-w-[65%] break-words text-right text-sm font-medium text-slate-800">{children ?? "—"}</dd>
    </div>
  );
}

function OrderDetail({ orderId, onClose, onChanged }) {
  const { t, locale } = useAdminLocale();
  const ORDER_STATUSES = createOrderStatuses(t);
  const TYPE_NAMES = createTypeNames(t);
  const transactionStatuses = {
    ...createPaymentStatuses(t),
    processing: { label: t('Đang xử lý', 'Processing') },
    success: { label: t('Thành công', 'Successful') },
    cancelled: { label: t('Đã hủy', 'Cancelled') },
  };
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [txCodeInput, setTxCodeInput] = useState("");
  const [txNoteInput, setTxNoteInput] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const busy = saving || confirmingPayment;

  useEffect(() => {
    if (!orderId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setDetail(null);
    setError("");
    request(`/admin/orders/${encodeURIComponent(orderId)}`, { signal: controller.signal })
      .then((data) => setDetail(data))
      .catch((err) => { if (err.name !== "AbortError") setError(err.uiMessage || err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [orderId, reloadKey]);

  useEffect(() => {
    if (!orderId) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, orderId, busy]);

  const advanceStatus = async () => {
    if (!detail?.order || !detail?.next_status || busy) return;
    const oldStatus = detail.order.status;
    const next = detail.next_status;
    if (!window.confirm(t("Chuyển đơn #{number} từ “{current}” sang “{next}”?", "Move order #{number} from “{current}” to “{next}”?", { number: detail.order.order_number, current: ORDER_STATUSES[oldStatus]?.label || oldStatus, next: ORDER_STATUSES[next]?.label || next }))) return;

    setSaving(true);
    setNotice("");
    setError("");
    try {
      const csrf = await request("/admin/orders/csrf");
      await request(`/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PATCH",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({ status: next, expected_status: oldStatus }),
      });
      setNotice(uiMessage("Đã cập nhật trạng thái đơn hàng.", "Order status updated."));
      setReloadKey((x) => x + 1);
      onChanged();
    } catch (err) {
      setError(err.uiMessage || err.message || uiMessage("Không thể cập nhật đơn hàng.", "Unable to update the order."));
      if (err.status === 409) setReloadKey((x) => x + 1);
    } finally {
      setSaving(false);
    }
  };

  const confirmManualPayment = async () => {
    if (!detail?.order || !detail?.can_confirm_payment || busy) return;
    const methodLabel = String(detail.order.payment_method || "").toUpperCase() || "COD";
    if (!window.confirm(t(
      "Xác nhận đã thu đủ {amount} ({method}) cho đơn #{number}?",
      "Confirm receipt of {amount} ({method}) for order #{number}?",
      { amount: formatMoney(detail.order.total_amount, locale), method: methodLabel, number: detail.order.order_number },
    ))) return;

    setConfirmingPayment(true);
    setNotice("");
    setError("");
    try {
      const csrf = await request("/admin/orders/csrf");
      await request(`/admin/orders/${encodeURIComponent(orderId)}/confirm-payment`, {
        method: "POST",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({
          transaction_code: txCodeInput.trim(),
          note: txNoteInput.trim(),
        }),
      });
      setTxCodeInput("");
      setTxNoteInput("");
      setNotice(uiMessage("Đã xác nhận thanh toán đơn hàng thành công.", "Order payment confirmed successfully."));
      setReloadKey((x) => x + 1);
      onChanged();
    } catch (err) {
      setError(err.uiMessage || err.message || uiMessage("Không thể xác nhận thanh toán lúc này.", "Unable to confirm payment right now."));
      if (err.status === 409) setReloadKey((x) => x + 1);
    } finally {
      setConfirmingPayment(false);
    }
  };

  const order = detail?.order;
  const items = Array.isArray(detail?.items) ? detail.items : [];
  const transactions = Array.isArray(detail?.transactions) ? detail.transactions : [];
  const returnRequests = Array.isArray(detail?.return_requests) ? detail.return_requests : [];
  const next = detail?.next_status;
  const canConfirmPayment = Boolean(detail?.can_confirm_payment);
  const paymentBlockReason = detail?.payment_block_reason || null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-6" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="admin-order-dialog-title" className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-600">{t("Chi tiết đơn hàng", "Order details")}</p>
            <h2 id="admin-order-dialog-title" className="mt-1 text-xl font-bold text-slate-900">{order?.order_number ? `#${order.order_number}` : t("Đơn hàng #{id}", "Order #{id}", { id: orderId })}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("Đóng chi tiết", "Close details")} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X size={21} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 px-5 py-5 sm:px-6">
          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={20} /> {t("Đang tải chi tiết đơn hàng...", "Loading order details...")}</div>
          ) : !order ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{t(error) || t("Không tìm thấy thông tin đơn hàng.", "Order information not found.")}</div>
          ) : (
            <div className="space-y-4">
              {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{t(notice)}</div>}
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{t(error)}</div>}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><ShoppingBag size={17} /> {t("Thông tin đơn hàng", "Order information")}</h3>
                  <dl>
                    <DetailRow title={t("Mã đơn", "Order number")}>#{order.order_number}</DetailRow>
                    <DetailRow title={t("Loại đơn", "Order type")}>{TYPE_NAMES[order.order_type] || order.order_type}</DetailRow>
                    <DetailRow title={t("Ngày đặt", "Order date")}>{formatDate(order.created_at, locale)}</DetailRow>
                    <DetailRow title={t("Trạng thái", "Status")}><StatusBadge value={order.status} /></DetailRow>
                    <DetailRow title={t("Thanh toán", "Payment")}><StatusBadge value={order.payment_status} type="payment" /></DetailRow>
                    <DetailRow title={t("Phương thức", "Method")}>{order.payment_method?.toUpperCase() || "—"}</DetailRow>
                  </dl>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><UserRound size={17} /> {t("Khách hàng & giao hàng", "Customer & shipping")}</h3>
                  <dl>
                    <DetailRow title={t("Khách hàng", "Customer")}>{[order.first_name, order.last_name].filter(Boolean).join(" ") || order.shipping_recipient_name}</DetailRow>
                    <DetailRow title="Email">{order.email}</DetailRow>
                    <DetailRow title={t("Người nhận", "Recipient")}>{order.shipping_recipient_name}</DetailRow>
                    <DetailRow title={t("Điện thoại", "Phone")}>{order.shipping_phone}</DetailRow>
                    <DetailRow title={t("Địa chỉ", "Address")}>{[order.shipping_address_line, order.shipping_ward, order.shipping_district, order.shipping_province].filter(Boolean).join(", ")}</DetailRow>
                  </dl>
                </div>
              </div>
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Package2 size={17} /> {t("Sản phẩm trong đơn ({count})", "Order items ({count})", { count: formatNumber(items.length, locale) })}</h3>
                {items.length ? (
                  <div className="space-y-3">
                    {items.map((item) => (
                      <div key={item.order_item_id} className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                          {item.image_url ? <img src={item.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Package2 size={20} className="text-slate-400" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                          <p className="text-xs text-slate-500">{item.variant_name || item.sku} · {t("SL:", "Qty:")} {formatNumber(item.quantity, locale)}</p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-slate-900">{formatMoney(item.total_amount, locale)}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-slate-500">{t("Không có sản phẩm vật lý trong đơn này.", "No physical products in this order.")}</p>}
              </section>
              <div className="grid gap-4 sm:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 text-sm font-bold text-slate-900">{t("Tổng kết thanh toán", "Payment summary")}</h3>
                  <dl>
                    <DetailRow title={t("Tạm tính", "Subtotal")}>{formatMoney(order.subtotal_amount, locale)}</DetailRow>
                    <DetailRow title={t("Giảm giá", "Discount")}>{formatMoney(order.discount_amount, locale)}</DetailRow>
                    <DetailRow title={t("Phí vận chuyển", "Shipping")}>{formatMoney(order.shipping_fee, locale)}</DetailRow>
                    <DetailRow title={t("Đã thanh toán", "Paid")}>{formatMoney(order.paid_amount, locale)}</DetailRow>
                    <DetailRow title={t("Đã hoàn", "Refunded")}>{formatMoney(order.refund_amount, locale)}</DetailRow>
                    <DetailRow title={t("Tổng đơn", "Order total")}>{formatMoney(order.total_amount, locale)}</DetailRow>
                  </dl>
                </section>
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><CreditCard size={17} /> {t("Lịch sử giao dịch", "Transaction history")}</h3>
                  {transactions.length === 0 ? <p className="text-sm text-slate-500">{t("Chưa có giao dịch thanh toán.", "No payment transactions yet.")}</p> : (
                    <div className="space-y-3">
                      {transactions.map((tx) => (
                        <div key={tx.transaction_id} className="border-b border-slate-100 pb-2 text-sm last:border-0">
                          <div className="flex justify-between gap-3 font-medium text-slate-800"><span>{tx.payment_method?.toUpperCase() || t("Giao dịch", "Transactions")}</span><span>{formatMoney(tx.amount, locale)}</span></div>
                          <div className="mt-1 flex justify-between gap-2 text-xs text-slate-500"><span>{transactionStatuses[tx.status]?.label || tx.status}</span><span>{formatDate(tx.paid_at || tx.created_at, locale)}</span></div>
                          {tx.transaction_code && <p className="mt-1 truncate text-[11px] font-mono text-slate-400" title={tx.transaction_code}>{tx.transaction_code}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
              {returnRequests.length > 0 && (
                <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950"><RotateCcw size={16} /> {t("Yêu cầu đổi trả / hoàn tiền ({count})", "Return / refund requests ({count})", { count: formatNumber(returnRequests.length, locale) })}</h3>
                    <Link to="/admin/returns" onClick={onClose} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">
                      {t("Mở trang xử lý đổi trả", "Open returns management")} <ArrowRight size={13} />
                    </Link>
                  </div>
                  <div className="mt-3 space-y-2">
                    {returnRequests.map((rr) => {
                      const rrStatusLabel = {
                        pending: t("Chờ duyệt", "Pending review"),
                        approved: t("Đã duyệt", "Approved"),
                        shipping_back: t("Đang gửi trả", "Shipping back"),
                        received: t("Đã nhận hàng hoàn", "Received"),
                        processing: t("Đang xử lý", "Processing"),
                        completed: t("Hoàn tất", "Completed"),
                        rejected: t("Đã từ chối", "Rejected"),
                        cancelled: t("Đã hủy", "Cancelled"),
                      }[rr.status] || rr.status;
                      return (
                        <div key={rr.return_request_id} className="rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800">
                            <span>#{rr.return_request_id} · {rr.request_type === "exchange" ? t("Đổi hàng", "Exchange") : rr.request_type === "refund" ? t("Hoàn tiền", "Refund") : t("Trả hàng", "Return")}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">{rrStatusLabel}</span>
                          </div>
                          <p className="mt-1 text-slate-600">{rr.reason_description}</p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              {canConfirmPayment && (
                <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-950"><Banknote size={17} /> {t("Đối soát & xác nhận thanh toán thủ công", "Manual payment reconciliation")}</h3>
                  <p className="mt-1 text-xs leading-5 text-emerald-900">
                    {t(
                      "Dùng sau khi xác nhận đã nhận tiền mặt COD hoặc chuyển khoản VietQR. Hệ thống sẽ ghi nhận giao dịch thanh toán và mở khóa bước xử lý tiếp theo.",
                      "Use after confirming COD cash collection or VietQR/bank transfer receipt. This records a payment transaction and unlocks the next fulfillment step.",
                    )}
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      maxLength={150}
                      value={txCodeInput}
                      onChange={(e) => setTxCodeInput(e.target.value)}
                      disabled={busy}
                      placeholder={t("Mã tham chiếu / biên lai (tùy chọn)", "Reference / receipt code (optional)")}
                      className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      maxLength={500}
                      value={txNoteInput}
                      onChange={(e) => setTxNoteInput(e.target.value)}
                      disabled={busy}
                      placeholder={t("Ghi chú đối soát (tùy chọn)", "Reconciliation note (optional)")}
                      className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={confirmManualPayment}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {confirmingPayment ? <LoaderCircle size={15} className="animate-spin" /> : <Banknote size={15} />}
                      {t("Xác nhận đã thu tiền ({amount})", "Confirm payment ({amount})", { amount: formatMoney(order.total_amount, locale) })}
                    </button>
                  </div>
                </section>
              )}
              <section className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <h3 className="text-sm font-bold text-blue-950">{t("Xử lý trạng thái", "Status workflow")}</h3>
                {next ? (
                  <p className="mt-1 text-sm text-blue-900">{t("Bước tiếp theo hợp lệ:", "Next allowed step:")} <strong>{ORDER_STATUSES[next]?.label || next}</strong>.</p>
                ) : paymentBlockReason === "prepaid_shipping_requires_payment" ? (
                  <p className="mt-1 text-sm text-amber-800">{t("Đơn trả trước cần được xác nhận thanh toán trước khi chuyển sang trạng thái Đang giao.", "Prepaid orders must be confirmed as paid before moving to Shipping.")}</p>
                ) : paymentBlockReason === "completion_requires_payment" ? (
                  <p className="mt-1 text-sm text-amber-800">{t("Cần xác nhận đã thu tiền (COD / chuyển khoản) trước khi chuyển đơn sang Hoàn thành.", "Confirm payment receipt (COD / transfer) before marking this order Completed.")}</p>
                ) : (
                  <p className="mt-1 text-sm text-blue-900">{t("Không có bước chuyển trạng thái an toàn tiếp theo trong chức năng này.", "No further safe status transition is available here.")}</p>
                )}
                <p className="mt-1 text-xs text-blue-700">{t("Cập nhật trạng thái giao vận tách riêng với đối soát thanh toán và đổi trả hoàn tiền.", "Fulfillment status updates are kept separate from payment reconciliation and return refunds.")}</p>
              </section>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{t("Đóng", "Close")}</button>
          {order && next && (
            <button type="button" disabled={busy} onClick={advanceStatus} className="inline-flex items-center gap-2 rounded-lg bg-[#123a82] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b2b64] disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={17} />}
              {t("Chuyển sang {status}", "Move to {status}", { status: ORDER_STATUSES[next]?.label || next })}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default function AdminOrders() {
  const { t, locale } = useAdminLocale();
  const ORDER_STATUSES = createOrderStatuses(t);
  const PAYMENT_STATUSES = createPaymentStatuses(t);
  const TYPE_NAMES = createTypeNames(t);
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [orderType, setOrderType] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
  const [summary, setSummary] = useState({ total: 0, pending: 0, processing: 0, shipping: 0, finished: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(keyword.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const filters = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    if (paymentStatus) params.set("payment_status", paymentStatus);
    if (orderType) params.set("order_type", orderType);
    return params.toString();
  }, [page, search, status, paymentStatus, orderType]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request(`/admin/orders?${filters}`, { signal: controller.signal })
      .then((data) => {
        setRows(Array.isArray(data.orders) ? data.orders : []);
        setPagination(data.pagination || { page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
        setSummary(data.summary || { total: 0, pending: 0, processing: 0, shipping: 0, finished: 0 });
      })
      .catch((err) => { if (err.name !== "AbortError") setError(err.uiMessage || err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, reloadKey]);

  const resetFilters = () => {
    setKeyword(""); setSearch(""); setStatus(""); setPaymentStatus(""); setOrderType(""); setPage(1);
  };
  const filterChange = (setter) => (event) => { setter(event.target.value); setPage(1); };
  const reload = useCallback(() => setReloadKey((x) => x + 1), []);
  const closeDetail = useCallback(() => setDetailId(null), []);
  const pages = Math.max(1, safeNumber(pagination.total_pages));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-8 text-slate-900">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-blue-700"><ClipboardList size={14} /> {t("SportHub / Bán hàng", "SportHub / Commerce")}</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{t("Quản lý đơn hàng", "Order management")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">{t("Theo dõi đơn mua sản phẩm, thanh toán và tiến độ giao hàng trên hệ thống.", "Track product orders, payments and fulfillment progress.")}</p>
        </div>
        <button type="button" onClick={reload} disabled={loading} className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          <RefreshCcw size={16} className={loading ? "animate-spin" : ""} /> {t("Làm mới danh sách", "Refresh list")}
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title={t("Tổng đơn hàng", "Total orders")} value={summary.total} icon={ShoppingBag} iconStyle="bg-blue-50 text-blue-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Chờ xử lý", "Pending")} value={summary.pending} icon={Clock3} iconStyle="bg-amber-50 text-amber-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Đang chuẩn bị", "Preparing")} value={summary.processing} icon={Package2} iconStyle="bg-indigo-50 text-indigo-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Đang giao", "Shipping")} value={summary.shipping} icon={Truck} iconStyle="bg-violet-50 text-violet-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Đã giao / hoàn tất", "Delivered / completed")} value={summary.finished} icon={CheckCircle2} iconStyle="bg-emerald-50 text-emerald-700" isLoading={loading && !rows.length} />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative block flex-1">
              <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <span className="sr-only">{t("Tìm mã đơn, email hoặc tên người nhận", "Search order ID, email or recipient")}</span>
              <input type="search" maxLength={120} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={t("Tìm mã đơn, email hoặc tên người nhận...", "Search order ID, email or recipient...")} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100" />
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="sr-only" htmlFor="admin-filter-status">{t("Trạng thái đơn hàng", "Order status")}</label>
              <AdminSelect id="admin-filter-status" value={status} onChange={filterChange(setStatus)} className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500">
                <option value="">{t("Mọi trạng thái", "All statuses")}</option>
                {Object.entries(ORDER_STATUSES).map(([value, info]) => <option key={value} value={value}>{info.label}</option>)}
              </AdminSelect>
              <label className="sr-only" htmlFor="admin-filter-payment">{t("Thanh toán", "Payment")}</label>
              <AdminSelect id="admin-filter-payment" value={paymentStatus} onChange={filterChange(setPaymentStatus)} className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500">
                <option value="">{t("Mọi thanh toán", "All payments")}</option>
                {Object.entries(PAYMENT_STATUSES).map(([value, info]) => <option key={value} value={value}>{info.label}</option>)}
              </AdminSelect>
              <label className="sr-only" htmlFor="admin-filter-type">{t("Loại đơn", "Order type")}</label>
              <AdminSelect id="admin-filter-type" value={orderType} onChange={filterChange(setOrderType)} className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500">
                <option value="">{t("Tất cả loại đơn", "All order types")}</option>
                {Object.entries(TYPE_NAMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </AdminSelect>
            </div>
            <button type="button" title={t("Xóa bộ lọc", "Clear filters")} onClick={resetFilters} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"><FilterX size={17} /> {t("Xóa lọc", "Clear filters")}</button>
          </div>
        </div>

        {error && (
          <div role="alert" className="m-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertCircle size={19} className="shrink-0" /> <span className="flex-1">{t(error)}</span>
            <button type="button" onClick={reload} className="font-bold underline underline-offset-2">{t("Thử lại", "Retry")}</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">{t("Đơn hàng", "Orders")}</th>
                <th className="px-5 py-4 font-semibold">{t("Khách hàng", "Customers")}</th>
                <th className="px-5 py-4 font-semibold">{t("Tổng tiền", "Total")}</th>
                <th className="px-5 py-4 font-semibold">{t("Trạng thái", "Status")}</th>
                <th className="px-5 py-4 font-semibold">{t("Thanh toán", "Payment")}</th>
                <th className="px-5 py-4 text-right font-semibold">{t("Chi tiết", "Details")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500"><LoaderCircle size={22} className="mx-auto mb-3 animate-spin text-blue-600" /> {t("Đang tải đơn hàng...", "Loading orders...")}</td></tr>
              ) : error && !rows.length ? (
                <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500">{t("Không thể tải danh sách đơn hàng.", "Unable to load the order list.")}</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500"><ShoppingBag className="mx-auto mb-3 text-slate-300" size={32} />{t("Không tìm thấy đơn hàng phù hợp.", "No matching orders found.")}</td></tr>
              ) : rows.map((order) => (
                <tr key={order.order_id} className="transition-colors hover:bg-blue-50/40">
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">#{order.order_number}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(order.created_at, locale)}</p>
                    <p className="mt-1 text-xs text-slate-400">{TYPE_NAMES[order.order_type] || order.order_type}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-800">{[order.first_name, order.last_name].filter(Boolean).join(" ") || order.shipping_recipient_name || t("Khách hàng", "Customer")}</p>
                    <p className="mt-1 max-w-56 truncate text-xs text-slate-500" title={order.email}>{order.email}</p>
                  </td>
                  <td className="px-5 py-4 font-bold text-slate-900">{formatMoney(order.total_amount, locale)}</td>
                  <td className="px-5 py-4"><StatusBadge value={order.status} /></td>
                  <td className="px-5 py-4"><StatusBadge value={order.payment_status} type="payment" /></td>
                  <td className="px-5 py-4 text-right">
                    <button type="button" onClick={() => setDetailId(order.order_id)} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 font-semibold text-blue-700 hover:bg-blue-50">{t("Xem", "View")} <ArrowRight size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">{t("Có {total} đơn phù hợp bộ lọc · Trang {page}/{pages}", "{total} matching orders · Page {page}/{pages}", { total: formatNumber(pagination.total, locale), page: formatNumber(pagination.page, locale), pages: formatNumber(pages, locale) })}</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft size={16} /> {t("Trước", "Previous")}</button>
            <button type="button" disabled={loading || page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">{t("Sau", "Next")} <ChevronRight size={16} /></button>
          </div>
        </div>
      </section>
      <p className="text-xs leading-5 text-slate-500">{t("Trạng thái đơn được cập nhật theo thứ tự xử lý. Chức năng này không thay thế quy trình xác thực thanh toán, hủy đơn, hoàn tiền hoặc hoàn tồn kho.", "Order status follows the fulfillment process. This feature does not replace payment verification, cancellation, refunds or stock restoration.")}</p>
      {detailId && <OrderDetail orderId={detailId} onClose={closeDetail} onChanged={reload} />}
    </div>
  );
}
