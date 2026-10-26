import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Banknote, CheckCircle2, History, LoaderCircle, RefreshCw, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { announceFinanceChange, bookingFinanceApi, financeDate, financeError } from './booking-finance.js';
import './booking-finance.css';

const EVENT_LABELS = {
  cash_collected: ['Đã thu tiền mặt', 'Cash collected'],
  payment_received: ['Đã nhận thanh toán', 'Payment received'],
  vnpay_paid: ['VNPay đã xác thực', 'VNPay verified'],
  vnpay_received: ['Đã nhận tiền VNPay', 'VNPay payment received'],
  booking_cancelled: ['Đã hủy lịch đặt', 'Booking cancelled'],
  booking_created: ['Đã tạo lịch đặt', 'Booking created'],
  status_changed: ['Đã cập nhật lịch đặt', 'Booking status updated'],
  booking_status_changed: ['Đã cập nhật lịch đặt', 'Booking status updated'],
  cash_refunded: ['Đã ghi nhận trả tiền mặt', 'Cash refund recorded'],
  refund_completed: ['Đã ghi nhận hoàn tiền', 'Refund recorded'],
  refund_demo_completed: ['Hoàn tiền Demo', 'Demo refund'],
  demo_refund_completed: ['Hoàn tiền Demo', 'Demo refund'],
  refund_demo: ['Hoàn tiền Demo', 'Demo refund'],
  payment_failed: ['Thanh toán thất bại', 'Payment failed'],
};

export default function BookingFinancePanel({ bookingId, onUpdated, onBusy }) {
  const { locale, language, t } = useAdminLocale();
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState(null);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const locked = useRef(false);
  const mounted = useRef(false);
  const current = state?.bookingId === bookingId && state?.revision === revision ? state : null;
  const data = current?.data;
  const loading = !current;
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { onBusy?.(busy); return () => onBusy?.(false); }, [busy, onBusy]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    bookingFinanceApi(`/admin/bookings/${bookingId}/finance`, { signal: controller.signal })
      .then(result => { if (active) setState({ bookingId, revision, data: result }); })
      .catch(err => { if (active) setState({ bookingId, revision, error: err }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [bookingId, revision]);

  const start = action => { setIntent(action); setReason(''); setAcknowledged(false); setError(null); setNotice(''); };
  const perform = async event => {
    event.preventDefault();
    if (!data || !intent || locked.current || !acknowledged || (intent !== 'collect-cash' && reason.trim().length < 3)) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      const csrf = await bookingFinanceApi('/admin/bookings/csrf');
      const body = intent === 'refund' ? { mode: data.actions.refund_mode, reason: reason.trim() } : { reason: reason.trim() };
      await bookingFinanceApi(`/admin/bookings/${bookingId}/${intent}`, {
        method: 'POST', headers: { 'X-CSRF-Token': csrf.csrf_token }, body: JSON.stringify(body),
      });
      announceFinanceChange();
      if (mounted.current) {
        setNotice(intent === 'refund' && body.mode === 'demo' ? 'demo' : 'success');
        setIntent(null); setRevision(value => value + 1); onUpdated?.();
      }
    } catch (err) {
      if (mounted.current) {
        setError(err);
        if (err.status === 409 || err.code === 'outcome_unknown') { setIntent(null); setRevision(value => value + 1); }
        if (err.status === 409) onUpdated?.();
      }
    } finally { locked.current = false; onBusy?.(false); if (mounted.current) setBusy(false); }
  };

  const payment = data?.payment;
  const actions = data?.actions || {};
  const eligibility = data?.eligibility;
  const policy = data?.refund_policy;
  const demo = actions.refund_mode === 'demo';
  const method = payment?.payment_method === 'cash' ? t('Tiền mặt tại sân · POS giả lập', 'Cash at court · simulated POS') : payment?.payment_method === 'vnpay' ? 'VNPay Sandbox' : t('Chuyển khoản', 'Bank transfer');

  return <section className="sh-booking-finance" aria-label={t('Thu tiền và hoàn tiền đặt sân', 'Court collection and refunds')} aria-busy={busy || loading}>
    <div className="sh-finance-title"><h3><Banknote size={18} />{t('Thu tiền & hoàn tiền', 'Collections & refunds')}</h3><button type="button" onClick={() => setRevision(value => value + 1)} disabled={busy || loading} aria-label={t('Tải lại thanh toán', 'Refresh payment')}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button></div>
    {loading ? <p role="status"><LoaderCircle size={16} className="animate-spin" /> {t('Đang kiểm tra giao dịch…', 'Checking transaction…')}</p> : current?.error ? <div className="sh-finance-alert" role="alert">{financeError(current.error, language, t)}</div> : data && <>
      <dl className="sh-finance-facts">
        <div><dt>{t('Phương thức', 'Method')}</dt><dd>{method}</dd></div>
        <div><dt>{t('Số tiền giao dịch', 'Transaction amount')}</dt><dd>{money(payment?.amount)}</dd></div>
        <div><dt>{t('Thanh toán', 'Payment')}</dt><dd>{payment?.status === 'paid' ? t('Đã thanh toán', 'Paid') : payment?.status === 'needs_review' ? t('Đã nhận tiền · cần đối soát', 'Money received · review required') : ['unpaid', 'pending'].includes(payment?.status) ? t('Chưa thu tiền', 'Unpaid') : t('Chưa ghi nhận tiền thành công', 'No successful payment recorded')}</dd></div>
        <div><dt>{t('Ngày nhận tiền', 'Received at')}</dt><dd>{financeDate(payment?.paid_at, locale)}</dd></div>
        {payment?.collected_by && <div><dt>{t('Admin xác nhận thu', 'Collected by admin')}</dt><dd>#{payment.collected_by}</dd></div>}
      </dl>
      {policy && <div className="sh-finance-policy"><ShieldCheck size={17} /><div><strong>{t('Chính sách hủy / hoàn', 'Cancellation / refund policy')}{policy.is_demo_policy && <span className="sh-finance-demo">Demo</span>}</strong><p>{t('Hủy trước ít nhất {full} giờ: {fullPercent}%; trước ít nhất {partial} giờ: {percent}%; muộn hơn: 0%. Mốc tính là thời điểm hủy, không phải lúc xử lý hoàn.', 'Cancel at least {full} hours before: {fullPercent}%; at least {partial} hours before: {percent}%; later: 0%. Eligibility uses the cancellation time, not the refund processing time.', { full: policy.full_refund_hours, fullPercent: 100, partial: policy.partial_refund_hours, percent: policy.partial_refund_percent })}</p><p>{t('Hủy lịch không tự hoàn tiền. VNPay chỉ hỗ trợ hoàn Demo ở hệ thống này.', 'Cancellation does not automatically issue a refund. VNPay refunds are Demo only in this system.')}</p></div></div>}
      <div className="sh-finance-actions">
        {actions.can_collect_cash && <button type="button" className="sh-finance-primary" onClick={() => start('collect-cash')} disabled={busy}><Banknote size={16} />{t('Xác nhận đã thu tiền mặt', 'Confirm cash collected')}</button>}
        {actions.can_cancel && <button type="button" onClick={() => start('cancel')} disabled={busy}><X size={16} />{t('Hủy lịch đặt', 'Cancel booking')}</button>}
        {eligibility?.eligible && actions.refund_mode && <button type="button" onClick={() => start('refund')} disabled={busy}><RotateCcw size={16} />{demo ? t('Mô phỏng hoàn tiền · Demo', 'Simulate refund · Demo') : t('Xác nhận trả tiền mặt', 'Confirm cash refund')}</button>}
      </div>
      {actions.can_collect_cash && <p className="sh-finance-muted">{t('Chỉ xác nhận sau khi nhân viên đã thu đủ tiền. Thao tác ghi số tiền phía máy chủ, thời gian và tài khoản Admin vào lịch sử.', 'Confirm only after staff have collected the full amount. The server records the amount, timestamp and admin account in the audit history.')}</p>}
      {data.booking?.status === 'cancelled' && !eligibility?.eligible && !data.refunds?.length && <p className="sh-finance-muted">{t('Không có khoản hoàn đủ điều kiện theo chính sách. Việc hủy không thay đổi tiền đã thu.', 'No refund is eligible under the policy. Cancellation does not change money already received.')}</p>}
      {intent && <form className="sh-finance-confirm" onSubmit={perform}>
        <h4>{intent === 'collect-cash' ? t('Xác nhận thu đủ {amount}', 'Confirm collection of {amount}', { amount: money(payment?.amount) }) : intent === 'cancel' ? t('Xác nhận hủy lịch đặt', 'Confirm booking cancellation') : t('Khoản hoàn: {amount}', 'Refund amount: {amount}', { amount: money(eligibility?.amount) })}</h4>
        <p>{intent === 'collect-cash' ? t('POS giả lập: ghi nhận thủ công việc thu tiền tại sân, không kết nối máy POS hoặc ngân hàng.', 'Simulated POS: manually records cash collected at the court, without a POS device or bank connection.') : intent === 'cancel' ? t('Chỉ hủy lịch. Khoản đã thanh toán được giữ nguyên cho đến khi có hoàn tiền riêng được ghi nhận.', 'Cancels the reservation only. Received money remains unchanged until a separate refund is recorded.') : demo ? t('DEMO: không gửi yêu cầu trả tiền đến VNPay, không chuyển tiền và không trừ khỏi dòng tiền thực thu.', 'DEMO: no refund request is sent to VNPay, no money is transferred, and actual cash flow is unchanged.') : t('Chỉ xác nhận khi đã trả đủ số tiền này cho khách. Khoản hoàn sẽ được ghi nhận và trừ khỏi dòng tiền.', 'Confirm only after this amount has been returned to the customer. The refund will be recorded and deducted from cash flow.')}</p>
        <label>{t('Ghi chú / lý do', 'Note / reason')}<textarea value={reason} onChange={event => setReason(event.target.value)} minLength={intent === 'collect-cash' ? undefined : 3} required={intent !== 'collect-cash'} maxLength={1000} disabled={busy} rows={2} /></label>
        <label className="sh-finance-ack"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} required disabled={busy} /><span>{intent === 'collect-cash' ? t('Tôi xác nhận đã thu đủ tiền mặt từ khách.', 'I confirm that the full cash amount has been collected.') : intent === 'refund' && !demo ? t('Tôi xác nhận đã trả tiền mặt cho khách.', 'I confirm that the cash has been returned to the customer.') : t('Tôi đã đọc và xác nhận thao tác trên.', 'I have reviewed and confirm this action.')}</span></label>
        <div className="sh-finance-actions"><button className="sh-finance-primary" type="submit" disabled={busy || !acknowledged || (intent !== 'collect-cash' && reason.trim().length < 3)}>{busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? t('Đang xử lý…', 'Processing…') : t('Xác nhận', 'Confirm')}</button><button type="button" disabled={busy} onClick={() => setIntent(null)}>{t('Đóng', 'Close')}</button></div>
      </form>}
      {!!data.refunds?.length && <div className="sh-finance-refunds"><h4>{t('Khoản hoàn đã ghi nhận', 'Recorded refunds')}</h4>{data.refunds.map(refund => <div key={refund.refund_id}><strong>{money(refund.amount)}</strong>{Number(refund.is_demo) === 1 ? <span className="sh-finance-demo">{t('Demo · chưa hoàn tiền thật', 'Demo · no actual refund')}</span> : <span>{t('Đã trả tiền mặt', 'Cash returned')}</span>}<small>{financeDate(refund.completed_at || refund.created_at, locale)} · Admin #{refund.created_by}</small><p>{refund.reason}</p></div>)}</div>}
      <details className="sh-finance-history"><summary><History size={16} />{t('Lịch sử giao dịch & thao tác', 'Transaction & action history')} ({data.events?.length || 0})</summary>{data.events?.length ? <ol>{data.events.map(event => <li key={event.event_id}><strong>{t(...(EVENT_LABELS[event.event_type] || [event.event_type, event.event_type]))}</strong>{Number(event.amount) > 0 && <span>{money(event.amount)}</span>}<small>{financeDate(event.created_at, locale)} · {event.actor_user_id ? `${t('Admin / thành viên', 'Admin / member')} #${event.actor_user_id}` : t('Hệ thống xác thực', 'Verified by system')}</small></li>)}</ol> : <p>{t('Giao dịch cũ chưa có lịch sử chi tiết; dữ liệu thanh toán gốc được giữ nguyên.', 'Legacy transactions have no detailed audit history; original payment records are preserved.')}</p>}</details>
    </>}
    {error && <div className="sh-finance-alert" role="alert"><AlertCircle size={16} />{financeError(error, language, t)}</div>}
    {notice && <div className="sh-finance-success" role="status"><CheckCircle2 size={16} />{notice === 'demo' ? t('Đã lưu kết quả Demo. Không có khoản hoàn tiền thực tế.', 'Demo result saved. No actual money was refunded.') : t('Đã ghi nhận thao tác. Dữ liệu dòng tiền đã được cập nhật.', 'Action recorded. Cash flow data has been updated.')}</div>}
  </section>;
}
