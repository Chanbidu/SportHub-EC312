import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FilterX,
  LoaderCircle,
  Package2,
  RefreshCcw,
  RotateCcw,
  Search,
  ShoppingBag,
  UserRound,
  X,
  XCircle,
} from "lucide-react";

const uiMessage = (vi, en, params) => ({ vi, en, params });
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const PAGE_SIZE = 10;

const TONES = {
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

const createReturnStatuses = (t) => ({
  pending: { label: t("Chờ duyệt", "Pending review"), tone: "amber" },
  approved: { label: t("Đã duyệt", "Approved"), tone: "sky" },
  shipping_back: { label: t("Đang gửi trả hàng", "Shipping back"), tone: "violet" },
  received: { label: t("Đã nhận hàng hoàn", "Returned item received"), tone: "indigo" },
  processing: { label: t("Đang xử lý đổi/hoàn", "Processing"), tone: "indigo" },
  completed: { label: t("Hoàn tất", "Completed"), tone: "emerald" },
  rejected: { label: t("Đã từ chối", "Rejected"), tone: "rose" },
  cancelled: { label: t("Đã hủy", "Cancelled"), tone: "slate" },
});

const createRequestTypes = (t) => ({
  exchange: { label: t("Đổi hàng / đổi size", "Exchange"), tone: "sky" },
  return: { label: t("Trả hàng", "Return"), tone: "violet" },
  refund: { label: t("Bảo hành / Hoàn tiền", "Warranty / Refund"), tone: "amber" },
});

const createReasonCodes = (t) => ({
  wrong_size: t("Chưa vừa size / đổi thông số", "Wrong size / specs"),
  damaged: t("Hư hại khi vận chuyển", "Damaged in transit"),
  defective: t("Lỗi kỹ thuật nhà sản xuất", "Manufacturing defect"),
  not_as_described: t("Không đúng mô tả / sai mẫu", "Not as described"),
  other: t("Lý do khác", "Other"),
});

const safeNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const formatMoney = (value, locale) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(safeNumber(value));
const formatNumber = (value, locale) => new Intl.NumberFormat(locale).format(safeNumber(value));
const formatDate = (input, locale) => {
  if (!input) return "—";
  const value = String(input).trim();
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (match && !/Z$|[+-]\d{2}:?\d{2}$/.test(value)) {
    const datePart = locale === "en-US" ? `${match[2]}/${match[3]}/${match[1]}` : `${match[3]}/${match[2]}/${match[1]}`;
    return `${match[4]}:${match[5]} · ${datePart}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
};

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
    const displayMessage =
      response.status === 401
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

function Badge({ item, fallback }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONES[item?.tone || "slate"]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {item?.label || fallback}
    </span>
  );
}

function StatCard({ title, value, icon: Icon, iconStyle, isLoading }) {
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
        <div className={`rounded-xl p-2.5 ${iconStyle}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function DetailRow({ title, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="shrink-0 text-sm text-slate-500">{title}</dt>
      <dd className="max-w-[65%] break-words text-right text-sm font-medium text-slate-800">{children ?? "—"}</dd>
    </div>
  );
}

function ReturnDetailModal({ returnId, onClose, onChanged }) {
  const { t, locale } = useAdminLocale();
  const RETURN_STATUSES = createReturnStatuses(t);
  const REQUEST_TYPES = createRequestTypes(t);
  const REASON_CODES = createReasonCodes(t);

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [targetStatus, setTargetStatus] = useState("");
  const [refundAmount, setRefundAmount] = useState("0");
  const [adminNote, setAdminNote] = useState("");

  useEffect(() => {
    if (!returnId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request(`/admin/returns/${encodeURIComponent(returnId)}`, { signal: controller.signal })
      .then((data) => {
        setDetail(data);
        const rr = data.return_request;
        const allowed = Array.isArray(data.allowed_transitions) ? data.allowed_transitions : [];
        setTargetStatus(allowed[0] || "");
        const maxRef = safeNumber(data.max_refundable);
        const currentRef = safeNumber(rr?.refund_amount);
        if (currentRef > 0) {
          setRefundAmount(String(currentRef));
        } else if (rr?.request_type !== "exchange" && maxRef > 0) {
          setRefundAmount(String(maxRef));
        } else {
          setRefundAmount("0");
        }
        setAdminNote(rr?.admin_note || "");
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.uiMessage || err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [returnId, reloadKey]);

  useEffect(() => {
    if (!returnId) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, returnId, saving]);

  const rr = detail?.return_request;
  const orderItems = Array.isArray(detail?.order_items) ? detail.order_items : [];
  const returnItems = Array.isArray(detail?.return_items) ? detail.return_items : [];
  const allowedTransitions = Array.isArray(detail?.allowed_transitions) ? detail.allowed_transitions : [];
  const maxRefundable = safeNumber(detail?.max_refundable);
  const isNegativeTarget = targetStatus === "rejected" || targetStatus === "cancelled";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rr || !targetStatus || saving) return;

    const trimmedNote = adminNote.trim();
    if (targetStatus === "rejected" && trimmedNote.length < 3) {
      setError(uiMessage("Vui lòng nhập lý do từ chối yêu cầu (tối thiểu 3 ký tự).", "Please enter a rejection reason (at least 3 characters)."));
      return;
    }
    const rawRefund = String(refundAmount ?? "").trim();
    let parsedRefund = 0;
    if (!isNegativeTarget && maxRefundable > 0) {
      if (rawRefund === "" || !Number.isFinite(Number(rawRefund))) {
        setError(uiMessage("Số tiền hoàn không hợp lệ.", "Invalid refund amount."));
        return;
      }
      parsedRefund = Number(rawRefund);
      if (parsedRefund < 0) {
        setError(uiMessage("Số tiền hoàn không thể âm.", "Refund amount cannot be negative."));
        return;
      }
      if (parsedRefund > maxRefundable + 0.001) {
        setError(uiMessage("Số tiền hoàn vượt quá số tiền có thể hoàn của đơn hàng.", "Refund amount exceeds the order refundable balance."));
        return;
      }
    }

    const statusLabel = RETURN_STATUSES[targetStatus]?.label || targetStatus;
    if (
      !window.confirm(
        t(
          "Cập nhật yêu cầu #{id} (đơn #{order}) sang “{status}”?",
          "Update request #{id} (order #{order}) to “{status}”?",
          { id: rr.return_request_id, order: rr.order_number, status: statusLabel },
        ),
      )
    ) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const csrf = await request("/admin/returns/csrf");
      await request(`/admin/returns/${encodeURIComponent(returnId)}/status`, {
        method: "PATCH",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({
          expected_status: rr.status,
          status: targetStatus,
          refund_amount: parsedRefund,
          admin_note: trimmedNote,
        }),
      });
      setNotice(uiMessage("Đã cập nhật yêu cầu đổi trả thành công.", "Return request updated successfully."));
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (err) {
      setError(err.uiMessage || err.message || uiMessage("Không thể cập nhật yêu cầu đổi trả.", "Unable to update the return request."));
      if (err.status === 409) setReloadKey((k) => k + 1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="admin-return-dialog-title" className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-600">{t("Xử lý yêu cầu đổi trả / hoàn tiền", "Return & refund processing")}</p>
            <h2 id="admin-return-dialog-title" className="mt-1 text-xl font-bold text-slate-900">
              {rr ? `#${rr.return_request_id} · #${rr.order_number}` : t("Yêu cầu #{id}", "Request #{id}", { id: returnId })}
            </h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={t("Đóng chi tiết", "Close details")} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50">
            <X size={21} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 px-5 py-5 sm:px-6">
          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500">
              <LoaderCircle className="animate-spin" size={20} /> {t("Đang tải chi tiết yêu cầu...", "Loading request details...")}
            </div>
          ) : !rr ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {t(error) || t("Không tìm thấy yêu cầu đổi trả.", "Return request not found.")}
            </div>
          ) : (
            <div className="space-y-4">
              {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{t(notice)}</div>}
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{t(error)}</div>}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <RotateCcw size={16} /> {t("Thông tin yêu cầu", "Request details")}
                  </h3>
                  <dl>
                    <DetailRow title={t("Loại yêu cầu", "Request type")}>
                      <Badge item={REQUEST_TYPES[rr.request_type]} fallback={rr.request_type} />
                    </DetailRow>
                    <DetailRow title={t("Trạng thái", "Status")}>
                      <Badge item={RETURN_STATUSES[rr.status]} fallback={rr.status} />
                    </DetailRow>
                    <DetailRow title={t("Lý do chính", "Primary reason")}>{REASON_CODES[rr.reason_code] || rr.reason_code || "—"}</DetailRow>
                    <DetailRow title={t("Ngày gửi", "Requested at")}>{formatDate(rr.requested_at, locale)}</DetailRow>
                    <DetailRow title={t("Số tiền hoàn", "Refund amount")}>{formatMoney(rr.refund_amount, locale)}</DetailRow>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <UserRound size={16} /> {t("Đơn hàng & khách hàng", "Order & customer")}
                  </h3>
                  <dl>
                    <DetailRow title={t("Mã đơn", "Order")}>#{rr.order_number}</DetailRow>
                    <DetailRow title={t("Khách hàng", "Customer")}>{[rr.first_name, rr.last_name].filter(Boolean).join(" ") || rr.shipping_recipient_name}</DetailRow>
                    <DetailRow title="Email">{rr.email}</DetailRow>
                    <DetailRow title={t("Tổng đơn", "Order total")}>{formatMoney(rr.order_total_amount, locale)}</DetailRow>
                    <DetailRow title={t("Đã thu / Có thể hoàn", "Paid / Refundable")}>
                      {formatMoney(rr.order_paid_amount, locale)} / <strong className="text-emerald-700">{formatMoney(maxRefundable, locale)}</strong>
                    </DetailRow>
                  </dl>
                </div>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">{t("Mô tả của khách hàng", "Customer description")}</h3>
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{rr.reason_description || "—"}</p>
                {rr.admin_note && (
                  <p className="mt-3 text-xs text-slate-500">
                    <strong>{t("Ghi chú xử lý hiện tại:", "Current admin note:")}</strong> {rr.admin_note}
                    {rr.processed_at ? ` (${formatDate(rr.processed_at, locale)})` : ""}
                  </p>
                )}
              </section>

              {returnItems.length > 0 && (
                <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-950">
                    <RotateCcw size={16} /> {t("Sản phẩm yêu cầu đổi trả ({count})", "Requested return items ({count})", { count: formatNumber(returnItems.length, locale) })}
                  </h3>
                  <div className="space-y-2">
                    {returnItems.map((ri) => (
                      <div key={ri.return_item_id} className="flex items-start justify-between gap-3 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">{ri.product_name}</p>
                          <p className="text-slate-500">{ri.variant_name || ri.sku} · {t("SL đổi trả:", "Return qty:")} {formatNumber(ri.quantity, locale)}</p>
                          {ri.reason && <p className="mt-1 text-slate-600">{ri.reason}</p>}
                        </div>
                        <span className="shrink-0 font-semibold text-slate-800">{formatMoney(safeNumber(ri.unit_price) * safeNumber(ri.quantity), locale)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {orderItems.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Package2 size={16} /> {t("Sản phẩm trong đơn ({count})", "Order items ({count})", { count: formatNumber(orderItems.length, locale) })}
                  </h3>
                  <div className="space-y-2.5">
                    {orderItems.map((item) => (
                      <div key={item.order_item_id} className="flex items-center gap-3 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                          {item.image_url ? <img src={item.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Package2 size={18} className="text-slate-400" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                          <p className="text-xs text-slate-500">{item.variant_name || item.sku} · {t("SL:", "Qty:")} {formatNumber(item.quantity, locale)}</p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-slate-900">{formatMoney(item.total_amount, locale)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {allowedTransitions.length > 0 ? (
                <form id="admin-return-action-form" onSubmit={handleSubmit} className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-blue-950">{t("Cập nhật quyết định xử lý", "Update decision")}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="admin-return-status-select" className="mb-1 block text-xs font-semibold text-slate-700">
                        {t("Trạng thái tiếp theo", "Next status")}
                      </label>
                      <AdminSelect
                        id="admin-return-status-select"
                        value={targetStatus}
                        onChange={(e) => setTargetStatus(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                      >
                        {allowedTransitions.map((st) => (
                          <option key={st} value={st}>
                            {RETURN_STATUSES[st]?.label || st}
                          </option>
                        ))}
                      </AdminSelect>
                    </div>
                    <div>
                      <label htmlFor="admin-return-refund-input" className="mb-1 block text-xs font-semibold text-slate-700">
                        {t("Số tiền hoàn (VND · tối đa {max})", "Refund amount (VND · max {max})", { max: formatMoney(maxRefundable, locale) })}
                      </label>
                      <input
                        id="admin-return-refund-input"
                        type="number"
                        min={0}
                        max={maxRefundable}
                        step="any"
                        disabled={saving || isNegativeTarget || maxRefundable <= 0}
                        value={isNegativeTarget ? "0" : refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="admin-return-note-input" className="mb-1 block text-xs font-semibold text-slate-700">
                      {targetStatus === "rejected"
                        ? t("Lý do từ chối (bắt buộc) *", "Rejection reason (required) *")
                        : t("Ghi chú phản hồi cho khách hàng", "Response note for customer")}
                    </label>
                    <textarea
                      id="admin-return-note-input"
                      rows={3}
                      maxLength={1000}
                      disabled={saving}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder={t(
                        "Ví dụ: Đã duyệt yêu cầu đổi size 42, vui lòng gửi sản phẩm về kho ZoSan trong 5 ngày...",
                        "Example: Approved exchange to size 42, please ship back within 5 days...",
                      )}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    />
                  </div>
                  <p className="text-xs text-blue-800">
                    {t(
                      "Khi chuyển sang Hoàn tất với số tiền hoàn > 0, hệ thống tự động cập nhật số tiền hoàn trên đơn hàng và ghi nhận giao dịch hoàn tiền vào sổ dòng tiền.",
                      "Moving to Completed with a positive refund amount automatically updates the order refund balance and logs a refund transaction.",
                    )}
                  </p>
                </form>
              ) : (
                <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                  {t("Yêu cầu này đã ở trạng thái kết thúc và không thể chuyển tiếp.", "This request is in a terminal state and can no longer be transitioned.")}
                </section>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            {t("Đóng", "Close")}
          </button>
          {rr && allowedTransitions.length > 0 && (
            <button
              type="submit"
              form="admin-return-action-form"
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                targetStatus === "rejected" ? "bg-rose-600 hover:bg-rose-700" : "bg-[#123a82] hover:bg-[#0b2b64]"
              }`}
            >
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : targetStatus === "rejected" ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
              {t("Lưu quyết định ({status})", "Save decision ({status})", { status: RETURN_STATUSES[targetStatus]?.label || targetStatus })}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default function AdminReturns() {
  const { t, locale } = useAdminLocale();
  const RETURN_STATUSES = createReturnStatuses(t);
  const REQUEST_TYPES = createRequestTypes(t);
  const REASON_CODES = createReasonCodes(t);

  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [requestType, setRequestType] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
  const [summary, setSummary] = useState({ total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailId, setDetailId] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(keyword.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const filters = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    if (requestType) params.set("request_type", requestType);
    return params.toString();
  }, [page, search, status, requestType]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request(`/admin/returns?${filters}`, { signal: controller.signal })
      .then((data) => {
        setRows(Array.isArray(data.returns) ? data.returns : []);
        setPagination(data.pagination || { page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
        setSummary(data.summary || { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 });
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.uiMessage || err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey]);

  const resetFilters = () => {
    setKeyword("");
    setSearch("");
    setStatus("");
    setRequestType("");
    setPage(1);
  };
  const reload = useCallback(() => setReloadKey((x) => x + 1), []);
  const closeDetail = useCallback(() => setDetailId(null), []);
  const pages = Math.max(1, safeNumber(pagination.total_pages));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-8 text-slate-900">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-blue-700">
            <RotateCcw size={14} /> {t("SportHub / Hậu mãi", "SportHub / After-sales")}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{t("Quản lý đổi trả & hoàn tiền", "Returns & refunds management")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            {t("Tiếp nhận, xét duyệt và đồng bộ hoàn tiền cho các yêu cầu đổi size, trả hàng và bảo hành từ khách hàng.", "Review, approve or reject customer return, exchange and refund requests with order financial sync.")}
          </p>
        </div>
        <button type="button" onClick={reload} disabled={loading} className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          <RefreshCcw size={16} className={loading ? "animate-spin" : ""} /> {t("Làm mới danh sách", "Refresh list")}
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title={t("Tổng yêu cầu", "Total requests")} value={summary.total} icon={RotateCcw} iconStyle="bg-blue-50 text-blue-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Chờ duyệt", "Pending review")} value={summary.pending} icon={Clock3} iconStyle="bg-amber-50 text-amber-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Đang xử lý", "In progress")} value={summary.in_progress} icon={Package2} iconStyle="bg-indigo-50 text-indigo-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Hoàn tất", "Completed")} value={summary.completed} icon={CheckCircle2} iconStyle="bg-emerald-50 text-emerald-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Từ chối / Hủy", "Rejected / Cancelled")} value={summary.rejected} icon={XCircle} iconStyle="bg-rose-50 text-rose-700" isLoading={loading && !rows.length} />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative block flex-1">
              <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <span className="sr-only">{t("Tìm mã đơn, email hoặc mô tả lý do", "Search order ID, email or description")}</span>
              <input
                type="search"
                maxLength={120}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t("Tìm mã đơn, email, tên người nhận hoặc lý do...", "Search order ID, email, recipient or reason...")}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="sr-only" htmlFor="admin-returns-filter-status">{t("Lọc trạng thái đổi trả", "Filter return status")}</label>
              <AdminSelect
                id="admin-returns-filter-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="">{t("Mọi trạng thái", "All statuses")}</option>
                {Object.entries(RETURN_STATUSES).map(([value, info]) => (
                  <option key={value} value={value}>
                    {info.label}
                  </option>
                ))}
              </AdminSelect>
              <label className="sr-only" htmlFor="admin-returns-filter-type">{t("Lọc loại yêu cầu", "Filter request type")}</label>
              <AdminSelect
                id="admin-returns-filter-type"
                value={requestType}
                onChange={(e) => {
                  setRequestType(e.target.value);
                  setPage(1);
                }}
                className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="">{t("Mọi loại yêu cầu", "All request types")}</option>
                {Object.entries(REQUEST_TYPES).map(([value, info]) => (
                  <option key={value} value={value}>
                    {info.label}
                  </option>
                ))}
              </AdminSelect>
            </div>
            <button type="button" onClick={resetFilters} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              <FilterX size={17} /> {t("Xóa lọc", "Clear filters")}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="m-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertCircle size={19} className="shrink-0" /> <span className="flex-1">{t(error)}</span>
            <button type="button" onClick={reload} className="font-bold underline underline-offset-2">{t("Thử lại", "Retry")}</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">{t("Yêu cầu / Đơn hàng", "Request / Order")}</th>
                <th className="px-5 py-4 font-semibold">{t("Khách hàng", "Customer")}</th>
                <th className="px-5 py-4 font-semibold">{t("Loại & Lý do", "Type & Reason")}</th>
                <th className="px-5 py-4 font-semibold">{t("Hoàn tiền", "Refund")}</th>
                <th className="px-5 py-4 font-semibold">{t("Trạng thái", "Status")}</th>
                <th className="px-5 py-4 text-right font-semibold">{t("Thao tác", "Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center text-slate-500">
                    <LoaderCircle size={22} className="mx-auto mb-3 animate-spin text-blue-600" /> {t("Đang tải yêu cầu đổi trả...", "Loading return requests...")}
                  </td>
                </tr>
              ) : error && !rows.length ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center text-slate-500">{t("Không thể tải danh sách yêu cầu đổi trả.", "Unable to load return requests.")}</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center text-slate-500">
                    <ShoppingBag className="mx-auto mb-3 text-slate-300" size={32} />
                    {t("Chưa có yêu cầu đổi trả / hoàn tiền phù hợp.", "No matching return or refund requests found.")}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.return_request_id} className="transition-colors hover:bg-blue-50/40">
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">#{row.return_request_id} · #{row.order_number}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(row.requested_at, locale)}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-800">{[row.first_name, row.last_name].filter(Boolean).join(" ") || row.shipping_recipient_name || t("Khách hàng", "Customer")}</p>
                      <p className="mt-1 max-w-52 truncate text-xs text-slate-500" title={row.email}>{row.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <Badge item={REQUEST_TYPES[row.request_type]} fallback={row.request_type} />
                      <p className="mt-1.5 max-w-64 truncate text-xs text-slate-600" title={row.reason_description}>
                        {REASON_CODES[row.reason_code] || row.reason_code}: {row.reason_description}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">{formatMoney(row.refund_amount, locale)}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{t("Đơn:", "Order:")} {formatMoney(row.order_total_amount, locale)}</p>
                    </td>
                    <td className="px-5 py-4">
                      <Badge item={RETURN_STATUSES[row.status]} fallback={row.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailId(row.return_request_id)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        {t("Xử lý", "Review")} <ArrowRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            {t("Có {total} yêu cầu phù hợp · Trang {page}/{pages}", "{total} matching requests · Page {page}/{pages}", {
              total: formatNumber(pagination.total, locale),
              page: formatNumber(pagination.page, locale),
              pages: formatNumber(pages, locale),
            })}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
              <ChevronLeft size={16} /> {t("Trước", "Previous")}
            </button>
            <button type="button" disabled={loading || page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
              {t("Sau", "Next")} <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {detailId && <ReturnDetailModal returnId={detailId} onClose={closeDetail} onChanged={reload} />}
    </div>
  );
}
