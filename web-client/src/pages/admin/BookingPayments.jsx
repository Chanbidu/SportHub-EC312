import React, { useCallback, useEffect, useState } from "react";
import { Mail, RefreshCw, Search } from "lucide-react";

const API = "/api";
const money = new Intl.NumberFormat("vi-VN");
const dateTime = (value) => value ? new Date(value.replace(" ", "T") + (value.includes("+") ? "" : "+07:00")).toLocaleString("vi-VN") : "—";

export default function BookingPayments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPayments = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${API}/admin/booking-payments`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không tải được giao dịch.");
      setPayments(result.data || []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadPayments(); }, [loadPayments]);

  const retryEmail = async (paymentId) => {
    setBusyId(paymentId); setNotice(""); setError("");
    try {
      const response = await fetch(`${API}/admin/booking-payments/${paymentId}/retry-email`, { method: "POST", credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không gửi được email.");
      setNotice(`Đã gửi lại biên nhận cho giao dịch #${paymentId}.`); await loadPayments();
    } catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };

  const filtered = payments.filter((payment) => `${payment.booking_id} ${payment.transfer_code} ${payment.email}`.toLowerCase().includes(query.toLowerCase()));
  const statusLabel = { paid: "Đã thanh toán", pending: "Chờ thanh toán", expired: "Hết hạn", needs_review: "Cần kiểm tra" };

  return <div className="space-y-5 text-slate-800">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold tracking-[.18em] text-emerald-700">ĐẶT SÂN · ĐỐI SOÁT</p><h1 className="mt-2 text-2xl font-bold">Thanh toán đặt sân</h1><p className="mt-1 text-sm text-slate-500">Giao dịch tự xác nhận từ webhook và trạng thái email biên nhận.</p></div>
      <button onClick={loadPayments} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50"><RefreshCw size={15} />Làm mới</button>
    </div>
    {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm"><Search size={17} className="text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã booking, mã chuyển khoản hoặc email" className="w-full border-0 bg-transparent text-sm outline-none" /></div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {loading ? <div className="p-10 text-center text-sm text-slate-500">Đang tải giao dịch...</div> : filtered.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">Chưa có giao dịch đặt sân phù hợp.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Booking / sân</th><th className="px-4 py-3">Khách hàng</th><th className="px-4 py-3">Số tiền</th><th className="px-4 py-3">Giao dịch</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Ngày</th><th className="px-4 py-3">Thao tác</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{filtered.map((payment) => <tr key={payment.payment_id} className="align-top hover:bg-slate-50/70">
          <td className="px-4 py-4"><strong>#{payment.booking_id}</strong><div className="mt-1 text-xs text-slate-500">{payment.court_name}</div><div className="mt-1 text-[11px] text-slate-400">{dateTime(payment.start_time)}</div></td>
          <td className="px-4 py-4 text-xs">{payment.email}</td>
          <td className="px-4 py-4 font-bold text-emerald-800">{money.format(Number(payment.amount))} ₫</td>
          <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${payment.status === "paid" ? "bg-emerald-100 text-emerald-800" : payment.status === "needs_review" ? "bg-amber-100 text-amber-800" : payment.status === "expired" ? "bg-slate-100 text-slate-600" : "bg-blue-50 text-blue-700"}`}>{statusLabel[payment.status] || payment.status}</span><div className="mt-2 text-[10px] text-slate-500">{payment.transfer_code}</div>{payment.transfer_reference && <div className="mt-1 text-[10px] text-slate-400">Ref: {payment.transfer_reference}</div>}</td>
          <td className="px-4 py-4"><span className={`inline-flex items-center gap-1.5 text-xs ${payment.email_status === "sent" ? "text-emerald-700" : payment.email_status === "failed" ? "text-red-700" : "text-slate-500"}`}><Mail size={13} />{payment.email_status === "sent" ? "Đã gửi" : payment.email_status === "failed" ? "Gửi lỗi" : "Chờ gửi"}</span>{payment.email_error && <div className="mt-1 max-w-44 text-[10px] text-red-600">{payment.email_error}</div>}</td>
          <td className="px-4 py-4 text-xs text-slate-500">{dateTime(payment.paid_at || payment.created_at)}</td>
          <td className="px-4 py-4">{payment.status === "paid" && payment.email_status !== "sent" && <button disabled={busyId === payment.payment_id} onClick={() => retryEmail(payment.payment_id)} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"><RefreshCw size={12} />Gửi lại email</button>}</td>
        </tr>)}</tbody>
      </table></div>}
    </div>
  </div>;
}
