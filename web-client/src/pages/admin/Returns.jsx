import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import AdminSelect from "../../layout/AdminSelect.jsx";
import VnpaySandboxRefundModal from "./VnpaySandboxRefundModal.jsx";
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
  needs_info: { label: t("Cần khách bổ sung", "More info needed"), tone: "amber" },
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
    error.fallbackRecommended = Boolean(payload?.data?.fallback_recommended);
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

function DetailRow({ title, children, nowrap = false, fullTitle }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="shrink-0 whitespace-nowrap text-[13px] text-slate-500">{title}</dt>
      <dd
        title={fullTitle}
        className={`min-w-0 flex-1 text-right text-[13px] font-semibold text-slate-800 ${
          nowrap ? "truncate whitespace-nowrap tabular-nums" : "break-words"
        }`}
      >
        {children ?? "—"}
      </dd>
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
  const [refundChannel, setRefundChannel] = useState("bank_transfer");
  const [refundRef, setRefundRef] = useState("");
  const [fallbackSuggested, setFallbackSuggested] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [disputeNote, setDisputeNote] = useState("");
  const [disputeRef, setDisputeRef] = useState("");
  const [sandboxSession, setSandboxSession] = useState(null);
  const [sandboxError, setSandboxError] = useState("");
  const [pendingSubmitPayload, setPendingSubmitPayload] = useState(null);

  useEffect(() => {
    if (!returnId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setFallbackSuggested(false);
    request(`/admin/returns/${encodeURIComponent(returnId)}`, { signal: controller.signal })
      .then((data) => {
        setDetail(data);
        const rr = data.return_request;
        const allowed = Array.isArray(data.allowed_transitions) ? data.allowed_transitions : [];
        const preferredStatus =
          rr?.status === "approved" && rr?.request_type === "refund" && allowed.includes("completed")
            ? "completed"
            : (allowed[0] || "");
        setTargetStatus(preferredStatus);
        const maxRef = safeNumber(data.max_refundable);
        const currentRef = safeNumber(rr?.refund_amount);
        if (currentRef > 0) {
          setRefundAmount(String(currentRef));
        } else if (rr?.request_type !== "exchange" && maxRef > 0) {
          setRefundAmount(String(maxRef));
        } else {
          setRefundAmount("0");
        }
        const defaultChannel = rr?.refund_channel || (rr?.payment_method === "vnpay" ? "vnpay" : "bank_transfer");
        setRefundChannel(defaultChannel);
        setRefundRef(rr?.refund_reference || "");
        setDisputeRef(rr?.refund_reference || "");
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
      if (event.key === "Escape" && !saving && !sandboxSession) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, returnId, saving, sandboxSession]);

  const rr = detail?.return_request;
  const orderItems = Array.isArray(detail?.order_items) ? detail.order_items : [];
  const returnItems = Array.isArray(detail?.return_items) ? detail.return_items : [];
  const allowedTransitions = Array.isArray(detail?.allowed_transitions) ? detail.allowed_transitions : [];
  const maxRefundable = safeNumber(detail?.max_refundable);
  const isNegativeTarget = targetStatus === "rejected" || targetStatus === "cancelled";
  const submitButtonLabel = {
    approved: t("Duyệt", "Approve"),
    needs_info: t("Yêu cầu bổ sung", "Request info"),
    rejected: t("Từ chối", "Reject"),
    shipping_back: t("Đang gửi trả", "Shipping back"),
    received: t("Đã nhận hàng hoàn", "Mark received"),
    processing: t("Đang xử lý", "Mark processing"),
    completed: safeNumber(refundAmount) > 0 ? t("Xác nhận chi hoàn", "Confirm payout") : t("Hoàn tất", "Complete"),
    cancelled: t("Hủy yêu cầu", "Cancel request"),
  }[targetStatus] || (RETURN_STATUSES[targetStatus]?.label || targetStatus);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rr || !targetStatus || saving) return;

    const trimmedNote = adminNote.trim();
    if ((targetStatus === "rejected" || targetStatus === "needs_info") && trimmedNote.length < 3) {
      setError(
        targetStatus === "needs_info"
          ? uiMessage("Vui lòng nhập nội dung cần khách bổ sung (tối thiểu 3 ký tự).", "Please specify what info the customer needs to update (min 3 characters).")
          : uiMessage("Vui lòng nhập lý do từ chối yêu cầu (tối thiểu 3 ký tự).", "Please enter a rejection reason (at least 3 characters)."),
      );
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
    if (targetStatus === "completed" && parsedRefund > 0 && refundChannel === "bank_transfer" && refundRef.trim().length < 3) {
      setError(uiMessage("Vui lòng nhập mã giao dịch chuyển khoản hoàn tiền (tối thiểu 3 ký tự).", "Please enter the bank transfer reference code (min 3 characters)."));
      return;
    }

    const isVnpayPayout = targetStatus === "completed" && parsedRefund > 0 && refundChannel === "vnpay";
    const statusLabel = RETURN_STATUSES[targetStatus]?.label || targetStatus;
    if (
      !isVnpayPayout &&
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

    const requestBody = {
      expected_status: rr.status,
      status: targetStatus,
      refund_amount: parsedRefund,
      ...(targetStatus === "completed" && parsedRefund > 0
        ? { refund_channel: refundChannel, refund_reference: refundRef.trim() }
        : {}),
      admin_note: trimmedNote,
    };

    setSaving(true);
    setError("");
    setNotice("");
    setFallbackSuggested(false);
    try {
      const csrf = await request("/admin/returns/csrf");
      const result = await request(`/admin/returns/${encodeURIComponent(returnId)}/status`, {
        method: "PATCH",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify(requestBody),
      });
      if (result?.sandbox_verification_required && result?.sandbox_session) {
        setPendingSubmitPayload(requestBody);
        setSandboxError("");
        setSandboxSession(result.sandbox_session);
        return;
      }
      window.dispatchEvent(new CustomEvent("zosan:finance-change"));
      setNotice(uiMessage("Đã cập nhật yêu cầu thành công. Số liệu Tổng quan & Biểu đồ doanh thu đã được đồng bộ.", "Request updated. Dashboard & revenue charts synced."));
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (err) {
      setError(err.uiMessage || err.message || uiMessage("Không thể cập nhật yêu cầu đổi trả.", "Unable to update the return request."));
      if (err.fallbackRecommended) setFallbackSuggested(true);
      if (err.status === 409) setReloadKey((k) => k + 1);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSandboxOtp = async (challengeId, otpCode) => {
    if (!pendingSubmitPayload || saving) return;
    setSaving(true);
    setSandboxError("");
    try {
      const csrf = await request("/admin/returns/csrf");
      const result = await request(`/admin/returns/${encodeURIComponent(returnId)}/status`, {
        method: "PATCH",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({
          ...pendingSubmitPayload,
          sandbox_challenge_id: challengeId,
          sandbox_otp: otpCode,
        }),
      });
      setSandboxSession(null);
      setPendingSubmitPayload(null);
      setSandboxError("");
      window.dispatchEvent(new CustomEvent("zosan:finance-change"));
      const refVi = result?.refund_reference ? ` (Mã GD: ${result.refund_reference})` : "";
      const refEn = result?.refund_reference ? ` (Ref: ${result.refund_reference})` : "";
      setNotice(
        uiMessage(
          `VNPay Sandbox đã xác nhận hoàn tiền thành công${refVi}. Tổng quan, Biểu đồ doanh thu & trang Đơn hàng của khách đã được đồng bộ.`,
          `VNPay Sandbox refund confirmed${refEn}. Dashboard, revenue chart & customer orders synced.`,
        ),
      );
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (err) {
      setSandboxError(err.uiMessage || err.message || uiMessage("Xác thực OTP VNPay Sandbox thất bại.", "VNPay Sandbox OTP verification failed."));
      if (err.status === 409 || err.status === 410) {
        setReloadKey((k) => k + 1);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResolveDispute = async (e) => {
    e.preventDefault();
    if (!rr || saving || disputeNote.trim().length < 3) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const csrf = await request("/admin/returns/csrf");
      await request(`/admin/returns/${encodeURIComponent(returnId)}/resolve-dispute`, {
        method: "POST",
        headers: { "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({ admin_note: disputeNote.trim(), refund_reference: disputeRef.trim() }),
      });
      window.dispatchEvent(new CustomEvent("zosan:finance-change"));
      setDisputeNote("");
      setNotice(uiMessage("Đã gửi thông tin đối soát lại cho khách hàng.", "Re-verification details sent to customer."));
      setReloadKey((k) => k + 1);
      onChanged();
    } catch (err) {
      setError(err.uiMessage || err.message || uiMessage("Không thể cập nhật đối soát.", "Unable to update dispute."));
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
      <section role="dialog" aria-modal="true" aria-labelledby="admin-return-dialog-title" className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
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
              {error && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                  <p className="m-0">{t(error)}</p>
                  {fallbackSuggested && refundChannel === "vnpay" && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefundChannel("bank_transfer");
                        setFallbackSuggested(false);
                        setError("");
                        window.setTimeout(() => {
                          const input = document.getElementById("admin-return-ref-input");
                          input?.scrollIntoView?.({ behavior: "smooth", block: "center" });
                          input?.focus?.();
                        }, 60);
                      }}
                      className="mt-2 inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                    >
                      {t("Chuyển sang Hoàn chuyển khoản ngân hàng ngay", "Switch to Bank Transfer fallback now")}
                    </button>
                  )}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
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
                    <DetailRow title={t("Ngày gửi", "Requested at")} nowrap>{formatDate(rr.requested_at, locale)}</DetailRow>
                    <DetailRow title={t("Số tiền hoàn", "Refund amount")} nowrap>{formatMoney(rr.refund_amount, locale)}</DetailRow>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <UserRound size={16} /> {t("Đơn hàng & khách hàng", "Order & customer")}
                  </h3>
                  <dl>
                    <DetailRow title={t("Mã đơn", "Order")} nowrap fullTitle={`#${rr.order_number}`}>#{rr.order_number}</DetailRow>
                    <DetailRow title={t("Khách hàng", "Customer")} nowrap>{[rr.first_name, rr.last_name].filter(Boolean).join(" ") || rr.shipping_recipient_name}</DetailRow>
                    <DetailRow title="Email" nowrap fullTitle={rr.email}>{rr.email}</DetailRow>
                    <DetailRow title={t("Tổng đơn", "Order total")} nowrap>{formatMoney(rr.order_total_amount, locale)}</DetailRow>
                    <DetailRow title={t("Đã thu / Có thể hoàn", "Paid / Refundable")} nowrap>
                      {formatMoney(rr.order_paid_amount, locale)} / <strong className="text-emerald-700">{formatMoney(maxRefundable, locale)}</strong>
                    </DetailRow>
                  </dl>
                </div>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">{t("Mô tả & thông tin nhận hoàn của khách hàng", "Customer description & refund details")}</h3>
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{rr.reason_description || "—"}</p>
                {(rr.refund_channel || rr.bank_name || rr.refund_reference) && (
                  <div className="mt-3 grid gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700">
                    {rr.refund_channel && <p className="m-0"><strong>{t("Kênh nhận hoàn:", "Refund channel:")}</strong> {rr.refund_channel === "vnpay" ? "VNPay" : rr.refund_channel === "bank_transfer" ? t("Chuyển khoản ngân hàng", "Bank transfer") : t("Tiền mặt", "Cash")}</p>}
                    {rr.bank_name && <p className="m-0"><strong>{t("Tài khoản ngân hàng:", "Bank account:")}</strong> {rr.bank_name} · <code>{rr.bank_account_number}</code> · {rr.bank_account_holder}</p>}
                    {rr.refund_reference && <p className="m-0"><strong>{t("Mã GD hoàn tiền:", "Refund reference:")}</strong> <code>{rr.refund_reference}</code></p>}
                  </div>
                )}
                {rr.status === "completed" && rr.customer_confirm_status === "confirmed" && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 size={15} /> {t("Khách hàng đã xác nhận nhận đủ tiền hoàn.", "Customer confirmed receipt of refund.")}
                  </p>
                )}
                {rr.status === "completed" && rr.customer_confirm_status === "disputed" && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <p className="m-0 font-bold">{t("Khách báo chưa nhận được tiền hoàn:", "Customer reported missing refund:")}</p>
                    <p className="mt-1 m-0">“{rr.customer_confirm_note}”</p>
                    <form onSubmit={handleResolveDispute} className="mt-3 space-y-2">
                      <input
                        type="text"
                        value={disputeRef}
                        onChange={(e) => setDisputeRef(e.target.value)}
                        placeholder={t("Cập nhật mã giao dịch đối soát (nếu có)...", "Updated reference code (optional)...")}
                        className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                      <textarea
                        rows={2}
                        required
                        minLength={3}
                        value={disputeNote}
                        onChange={(e) => setDisputeNote(e.target.value)}
                        placeholder={t("Nhập phản hồi đối soát gửi lại cho khách (VD: Đã kiểm tra lệnh FT..., tiền đang xử lý liên ngân hàng)...", "Enter verification reply for customer...")}
                        className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                      <button type="submit" disabled={saving || disputeNote.trim().length < 3} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                        {t("Gửi thông tin đối soát lại cho khách", "Send verification reply to customer")}
                      </button>
                    </form>
                  </div>
                )}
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
                  {targetStatus === "completed" && Number(refundAmount) > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="admin-return-channel-select" className="mb-1 block text-xs font-semibold text-slate-700">
                          {t("Kênh chi hoàn thực tế", "Payout channel")}
                        </label>
                        <AdminSelect
                          id="admin-return-channel-select"
                          value={refundChannel}
                          onChange={(e) => {
                            setRefundChannel(e.target.value);
                            setFallbackSuggested(false);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                        >
                          {rr?.payment_method === "vnpay" && (
                            <option value="vnpay">{t("Hoàn qua Cổng VNPay Sandbox (xác thực OTP)", "VNPay Sandbox Refund Gateway (OTP)")}</option>
                          )}
                          <option value="bank_transfer">{t("Chuyển khoản ngân hàng (kèm mã GD)", "Bank transfer (with ref)")}</option>
                          <option value="cash">{t("Tiền mặt", "Cash")}</option>
                        </AdminSelect>
                      </div>
                      <div>
                        <label htmlFor="admin-return-ref-input" className="mb-1 block text-xs font-semibold text-slate-700">
                          {refundChannel === "bank_transfer"
                            ? t("Mã giao dịch chuyển khoản *", "Transfer reference code *")
                            : t("Mã tham chiếu (nếu có)", "Reference code (optional)")}
                        </label>
                        <input
                          id="admin-return-ref-input"
                          type="text"
                          maxLength={120}
                          disabled={saving || refundChannel === "vnpay"}
                          value={refundChannel === "vnpay" ? "" : refundRef}
                          onChange={(e) => setRefundRef(e.target.value)}
                          placeholder={refundChannel === "vnpay" ? t("Tự động lấy từ cổng VNPay", "Returned automatically by VNPay") : t("VD: FT26122399881", "e.g. FT26122399881")}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                  )}
                  <div>
                    <label htmlFor="admin-return-note-input" className="mb-1 block text-xs font-semibold text-slate-700">
                      {targetStatus === "rejected"
                        ? t("Lý do từ chối (bắt buộc) *", "Rejection reason (required) *")
                        : targetStatus === "needs_info"
                          ? t("Nội dung yêu cầu khách bổ sung (bắt buộc) *", "Info requested from customer (required) *")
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
                    {targetStatus === "approved"
                      ? t(
                          "Bước 1 — Duyệt yêu cầu sẽ thông báo ngay cho khách hàng trên trang Đơn hàng & chuông thông báo. Bước 2 — Sau khi duyệt, chọn Hoàn tất để chi hoàn (VNPay API hoặc mã GD chuyển khoản) và cập nhật doanh thu Tổng quan.",
                          "Step 1 — Approving notifies the customer immediately on My Orders & notifications. Step 2 — Next, select Completed to issue the payout and update Dashboard revenue.",
                        )
                      : t(
                          "Khi chuyển sang Hoàn tất với số tiền hoàn > 0, hệ thống tự động cập nhật số tiền hoàn trên đơn hàng, thông báo mã GD cho khách và ghi nhận giảm doanh thu ròng trên Tổng quan.",
                          "Moving to Completed with a positive refund amount automatically updates the order refund balance, notifies the customer with the reference code, and updates Dashboard net revenue.",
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
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                targetStatus === "rejected" ? "bg-rose-600 hover:bg-rose-700" : "bg-[#123a82] hover:bg-[#0b2b64]"
              }`}
            >
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : targetStatus === "rejected" ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
              {submitButtonLabel}
            </button>
          )}
        </div>
      </section>
      {sandboxSession && (
        <VnpaySandboxRefundModal
          session={sandboxSession}
          submitting={saving}
          error={sandboxError}
          onConfirm={handleConfirmSandboxOtp}
          onCancel={() => {
            if (saving) return;
            setSandboxSession(null);
            setPendingSubmitPayload(null);
            setSandboxError("");
          }}
        />
      )}
    </div>
  );
}

export default function AdminReturns() {
  const { t, locale } = useAdminLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const RETURN_STATUSES = createReturnStatuses(t);
  const REQUEST_TYPES = createRequestTypes(t);
  const REASON_CODES = createReasonCodes(t);

  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [requestType, setRequestType] = useState("");
  const [disputedOnly, setDisputedOnly] = useState(() => searchParams.get("disputed") === "1");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
  const [summary, setSummary] = useState({ total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0, disputed: 0 });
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
    if (disputedOnly) params.set("disputed", "1");
    return params.toString();
  }, [page, search, status, requestType, disputedOnly]);

  const toggleDisputedOnly = () => {
    const next = !disputedOnly;
    setDisputedOnly(next);
    setPage(1);
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      if (next) updated.set("disputed", "1");
      else updated.delete("disputed");
      return updated;
    }, { replace: true });
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request(`/admin/returns?${filters}`, { signal: controller.signal })
      .then((data) => {
        setRows(Array.isArray(data.returns) ? data.returns : []);
        setPagination(data.pagination || { page: 1, total_pages: 1, total: 0, limit: PAGE_SIZE });
        setSummary(data.summary || { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0, disputed: 0 });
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
    setDisputedOnly(false);
    setPage(1);
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      updated.delete("disputed");
      return updated;
    }, { replace: true });
  };
  const reload = useCallback(() => setReloadKey((x) => x + 1), []);
  const closeDetail = useCallback(() => setDetailId(null), []);
  const pages = Math.max(1, safeNumber(pagination.total_pages));

  return (
    <div className="mx-auto w-full max-w-[1580px] space-y-5 pb-8 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-950 sm:text-[26px]">{t("Đổi trả & Hoàn tiền", "Returns & refunds")}</h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {t("Xét duyệt đổi size, trả hàng và đồng bộ hoàn tiền cho đơn sản phẩm.", "Review size exchanges, returns and order refund syncing.")}
          </p>
        </div>
        <button type="button" onClick={reload} disabled={loading} className="inline-flex h-9 w-fit items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          <RefreshCcw size={15} className={loading ? "animate-spin" : ""} /> {t("Làm mới", "Refresh")}
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title={t("Tổng yêu cầu", "Total requests")} value={summary.total} icon={RotateCcw} iconStyle="bg-slate-100 text-slate-600" isLoading={loading && !rows.length} />
        <StatCard title={t("Chờ duyệt", "Pending review")} value={summary.pending} icon={Clock3} iconStyle="bg-amber-50 text-amber-700" isLoading={loading && !rows.length} />
        <StatCard title={t("Đang xử lý", "In progress")} value={summary.in_progress} icon={Package2} iconStyle="bg-blue-50 text-blue-700" isLoading={loading && !rows.length} />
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
            {(disputedOnly || Number(summary.disputed) > 0) && (
              <button
                type="button"
                onClick={toggleDisputedOnly}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  disputedOnly
                    ? "border-rose-600 bg-rose-600 text-white"
                    : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                }`}
              >
                <AlertCircle size={16} />
                {t("Khách báo đối soát", "Disputed")} ({safeNumber(summary.disputed)})
              </button>
            )}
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
                <th className="px-4 py-4 font-semibold whitespace-nowrap">{t("Yêu cầu / Đơn hàng", "Request / Order")}</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">{t("Khách hàng", "Customer")}</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">{t("Loại & Lý do", "Type & Reason")}</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">{t("Hoàn tiền", "Refund")}</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">{t("Trạng thái", "Status")}</th>
                <th className="px-4 py-4 text-right font-semibold whitespace-nowrap">{t("Thao tác", "Action")}</th>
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
                    <td className="px-4 py-4 whitespace-nowrap">
                      <p className="font-bold text-slate-900">#{row.return_request_id} · #{row.order_number}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(row.requested_at, locale)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-800 whitespace-nowrap">{[row.first_name, row.last_name].filter(Boolean).join(" ") || row.shipping_recipient_name || t("Khách hàng", "Customer")}</p>
                      <p className="mt-1 max-w-48 truncate text-xs text-slate-500" title={row.email}>{row.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      <Badge item={REQUEST_TYPES[row.request_type]} fallback={row.request_type} />
                      <p className="mt-1.5 max-w-56 truncate text-xs text-slate-600" title={row.reason_description}>
                        {REASON_CODES[row.reason_code] || row.reason_code}: {row.reason_description}
                      </p>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <p className="font-bold text-slate-900 tabular-nums">{formatMoney(row.refund_amount, locale)}</p>
                      <p className="mt-0.5 text-xs text-slate-400 tabular-nums">{t("Đơn:", "Order:")} {formatMoney(row.order_total_amount, locale)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge item={RETURN_STATUSES[row.status]} fallback={row.status} />
                        {row.customer_confirm_status === "disputed" && (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                            {t("Khách báo đối soát", "Disputed")}
                          </span>
                        )}
                        {row.customer_confirm_status === "confirmed" && (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            {t("Đã nhận hoàn", "Confirmed")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailId(row.return_request_id)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        <span>{t("Xử lý", "Review")}</span>
                        <ArrowRight size={15} className="shrink-0" />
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
