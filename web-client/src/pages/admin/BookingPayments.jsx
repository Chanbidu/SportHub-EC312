import React, { useCallback, useEffect, useState } from "react";
import { Banknote, Mail, RefreshCw, Search } from "lucide-react";
import { useAdminLocale } from "../../layout/admin-locale.js";
import AdminInfoTip from "../../layout/AdminInfoTip.jsx";
import BookingFinanceDialog from "./BookingFinanceDialog.jsx";

const API = "/api";
const PAYMENT_ERRORS = {
  "Không tải được giao dịch.": "Could not load transactions.",
  "Không gửi được email.": "Could not send the email.",
  "Không gửi được email. Kiểm tra cấu hình SMTP.": "Could not send the email. Check the SMTP configuration.",
  "Không thể kết nối với máy chủ.": "Could not connect to the server.",
  "Bạn không có quyền thực hiện thao tác này.": "You do not have permission to perform this action.",
};
const dateTime = (value, locale) => {
  if (!value) return "—";
  const text = String(value).replace(" ", "T");
  const parsed = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text}+07:00`);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString(locale, { timeZone: "Asia/Ho_Chi_Minh" });
};

export default function BookingPayments() {
  const { locale, t } = useAdminLocale();
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 });
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedBooking, setSelectedBooking] = useState(null);

  const loadPayments = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${API}/admin/booking-payments`, { credentials: "include" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.message || "Không tải được giao dịch.");
      setPayments(result.data || []);
    } catch (err) { setError(err instanceof TypeError ? "Không thể kết nối với máy chủ." : err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadPayments(); }, [loadPayments]);

  const retryEmail = async (paymentId) => {
    setBusyId(paymentId); setNotice(""); setError("");
    try {
      const response = await fetch(`${API}/admin/booking-payments/${paymentId}/retry-email`, { method: "POST", credentials: "include" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.message || "Không gửi được email.");
      setNotice({ vi: "Đã gửi lại biên nhận cho giao dịch #{id}.", en: "Receipt resent for transaction #{id}.", params: { id: paymentId } }); await loadPayments();
    } catch (err) { setError(err instanceof TypeError ? "Không thể kết nối với máy chủ." : err.message); }
    finally { setBusyId(null); }
  };

  const filtered = payments.filter((payment) => `${payment.booking_id} ${payment.transfer_code} ${payment.email}`.toLowerCase().includes(query.toLowerCase()));
  const statusLabel = { unpaid: t("Chưa thu tiền", "Unpaid"), paid: t("Đã thanh toán", "Paid"), pending: t("Chờ thanh toán", "Pending payment"), expired: t("Hết hạn", "Expired"), needs_review: t("Cần kiểm tra", "Needs review") };

  return <div className="mx-auto w-full max-w-[1580px] space-y-5 pb-8 text-slate-800">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">{t("Thanh toán đặt sân", "Court booking payments")}</h1>
          <AdminInfoTip label={t("Quy tắc ghi nhận thanh toán sân", "Court payment rules")}>
            {t("Đặt sân tiền mặt chưa thu không tính vào doanh thu. Hủy lịch không tự hoàn tiền; các khoản hoàn VNPay Demo lưu riêng và không trừ vào thực thu.", "Uncollected cash bookings do not count as revenue. Cancellation does not auto-refund; VNPay Demo refunds do not reduce actual cash flow.")}
          </AdminInfoTip>
        </div>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">{t("Thu tiền mặt tại sân, đối soát VNPay và xử lý khoản hoàn.", "Collect cash at the court, reconcile VNPay and process refunds.")}</p>
      </div>
      <button type="button" onClick={loadPayments} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} />{t("Làm mới", "Refresh")}</button>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{t(error, PAYMENT_ERRORS[error])}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{t(notice)}</div>}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div className="relative w-full max-w-md">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label={t("Tìm giao dịch thanh toán", "Search payment transactions")} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Tìm mã booking, mã chuyển khoản hoặc email...", "Search booking ID, transfer code or email...")} className="w-full py-2 pl-9 pr-3 text-sm" />
        </div>
        <span className="text-xs font-semibold text-slate-500">{filtered.length} {t("giao dịch", "transactions")}</span>
      </div>
      {loading ? <div role="status" className="p-10 text-center text-sm text-slate-500">{t("Đang tải giao dịch...", "Loading transactions...")}</div> : filtered.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">{t("Chưa có giao dịch đặt sân phù hợp.", "No matching court booking transactions.")}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-4 py-3">{t("Booking / sân", "Booking / court")}</th><th scope="col" className="px-4 py-3">{t("Khách hàng", "Customer")}</th><th scope="col" className="px-4 py-3">{t("Số tiền", "Amount")}</th><th scope="col" className="px-4 py-3">{t("Giao dịch", "Transaction")}</th><th scope="col" className="px-4 py-3">Email</th><th scope="col" className="px-4 py-3">{t("Ngày", "Date")}</th><th scope="col" className="px-4 py-3 text-right">{t("Thao tác", "Actions")}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{filtered.map((payment) => <tr key={payment.payment_id} className="align-top hover:bg-slate-50/70">
          <td className="px-4 py-4"><strong>#{payment.booking_id}</strong><div data-admin-translate="off" className="mt-1 text-xs text-slate-500">{payment.court_name}</div><div className="mt-1 text-[11px] text-slate-400">{dateTime(payment.start_time, locale)}</div></td>
          <td className="px-4 py-4 text-xs">{payment.email}</td>
          <td className="px-4 py-4"><strong className="font-bold tabular-nums text-slate-900">{money.format(Number(payment.amount))}</strong><div className="mt-1 text-xs text-slate-500">{payment.payment_method === "cash" ? t("Tiền mặt · POS giả lập", "Cash · simulated POS") : payment.payment_method === "vnpay" ? "VNPay Sandbox" : t("Chuyển khoản", "Bank transfer")}</div>{payment.collected_by && <div className="mt-1 text-xs text-slate-500">Admin #{payment.collected_by}</div>}</td>
          <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${payment.status === "paid" ? "bg-emerald-100 text-emerald-800" : payment.status === "needs_review" ? "bg-amber-100 text-amber-800" : payment.status === "expired" ? "bg-slate-100 text-slate-600" : "bg-blue-50 text-blue-700"}`}>{statusLabel[payment.status] || payment.status}</span><div data-admin-translate="off" className="mt-2 text-[10px] text-slate-500">{payment.transfer_code}</div>{payment.transfer_reference && <div className="mt-1 text-[10px] text-slate-400">{t("Mã tham chiếu:", "Reference:")} {payment.transfer_reference}</div>}</td>
          <td className="px-4 py-4 whitespace-nowrap"><span className={`inline-flex items-center gap-1.5 text-xs ${payment.email_status === "sent" ? "text-emerald-700" : payment.email_status === "failed" ? "text-red-700" : "text-slate-500"}`}><Mail size={13} />{payment.email_status === "sent" ? t("Đã gửi", "Sent") : payment.email_status === "failed" ? t("Gửi lỗi", "Failed") : t("Chờ gửi", "Pending")}</span>{payment.email_error && <div className="mt-1 max-w-44 whitespace-normal break-words text-[10px] text-red-600">{t(payment.email_error)}</div>}</td>
          <td className="px-4 py-4 whitespace-nowrap text-xs text-slate-500">{dateTime(payment.paid_at || payment.created_at, locale)}</td>
          <td className="px-4 py-4 text-right whitespace-nowrap"><div className="inline-flex flex-col items-end gap-1.5"><button type="button" onClick={() => setSelectedBooking(payment.booking_id)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-50"><Banknote size={13} />{payment.payment_method === "cash" && ["unpaid", "pending"].includes(payment.status) ? t("Thu tiền / kiểm tra", "Collect / review") : t("Chi tiết / hoàn tiền", "Details / refunds")}</button>{payment.status === "paid" && payment.email_status !== "sent" && <button type="button" disabled={busyId === payment.payment_id} onClick={() => retryEmail(payment.payment_id)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"><RefreshCw size={12} className={busyId === payment.payment_id ? "animate-spin" : ""} />{busyId === payment.payment_id ? t("Đang gửi...", "Sending...") : t("Gửi lại email", "Resend email")}</button>}</div></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {selectedBooking != null && <BookingFinanceDialog key={selectedBooking} bookingId={selectedBooking} onClose={() => setSelectedBooking(null)} onUpdated={loadPayments} />}
  </div>;
}
