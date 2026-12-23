import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CalendarDays, CheckCircle2, Info, LoaderCircle, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import Header from '../components/header.jsx';
import Footer from '../components/footer.jsx';
import ChatBox from '../components/ChatBox.jsx';
import { useLanguage } from '../../i18n';
import { courtApi, courtSportLabel } from './court-checkout.js';
import { findLinkedCourtBooking, readCourtBookingLink } from './court-booking-link.js';
import { bookingFinanceApi, financeDate, financeError } from '../admin/booking-finance.js';
import './courts.css';
import './court-booking-details.css';
import './court-bookings.css';

const STATUS = {
  pending: ['Chờ thanh toán', 'Awaiting payment'], confirmed: ['Đã xác nhận', 'Confirmed'],
  checked_in: ['Đã check-in', 'Checked in'], completed: ['Hoàn thành', 'Completed'],
  cancelled: ['Đã hủy', 'Cancelled'], expired: ['Hết hạn', 'Expired'], no_show: ['Vắng mặt', 'No-show'],
};

const REFUND_REQ_STATUS = {
  pending: ['Chờ Admin duyệt', 'Pending admin review'],
  needs_info: ['Cần bổ sung thông tin', 'More info needed'],
  approved: ['Đã duyệt · chờ chi hoàn', 'Approved · processing payout'],
  completed: ['Đã chi hoàn', 'Refund issued'],
  rejected: ['Bị từ chối', 'Rejected'],
};

const CHANNEL_LABEL = {
  vnpay: ['Hoàn về cổng VNPay', 'Refund to VNPay'],
  bank_transfer: ['Chuyển khoản ngân hàng', 'Bank transfer'],
  cash: ['Nhận tiền mặt tại sân', 'Cash at court'],
};

function BookingCancellation({ bookingId, summary, syncRevision = 0, onChanged }) {
  const { tr, locale, language } = useLanguage();
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const effectiveRev = `${revision}:${syncRevision}`;
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [noticeKey, setNoticeKey] = useState('');

  // 2-way refund request state
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundChannel, setRefundChannel] = useState('bank_transfer');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Customer receipt confirmation / dispute state
  const [showDispute, setShowDispute] = useState(false);
  const [disputeNote, setDisputeNote] = useState('');

  const mounted = useRef(false);
  const lock = useRef(false);
  const data = state?.data ?? null;
  const initialLoading = state === null;
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    courtApi(`/bookings/${bookingId}/finance`, { signal: controller.signal })
      .then(result => {
        if (!active) return;
        setState({ revision: effectiveRev, data: result });
        const rr = result?.refund_request;
        const payMethod = result?.payment?.payment_method;
        if (rr) {
          setRefundChannel(rr.refund_channel || (payMethod === 'vnpay' ? 'vnpay' : 'bank_transfer'));
          setBankName(rr.bank_name || '');
          setBankAccount(rr.bank_account_number || '');
          setBankHolder(rr.bank_account_holder || '');
          setRefundReason(rr.reason || '');
          if (rr.status === 'needs_info') setShowRefundForm(true);
        } else {
          setRefundChannel(payMethod === 'vnpay' ? 'vnpay' : payMethod === 'cash' ? 'cash' : 'bank_transfer');
        }
      })
      .catch(err => { if (active) setState(prev => ({ revision: effectiveRev, data: prev?.data || null, error: err })); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [bookingId, effectiveRev]);

  const cancel = async event => {
    event.preventDefault();
    if (!data?.actions?.can_cancel || lock.current || reason.trim().length < 3) return;
    lock.current = true; setBusy(true); setError(null); setNoticeKey('');
    try {
      const csrf = await bookingFinanceApi('/bookings/csrf');
      await bookingFinanceApi(`/bookings/${bookingId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrf_token },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      window.dispatchEvent(new CustomEvent('zosan:court-bookings-change'));
      if (mounted.current) {
        setConfirm(false);
        setNoticeKey('cancelled');
        setRevision(value => value + 1);
        onChanged();
      }
    } catch (err) {
      if (mounted.current) {
        setError(err);
        if (err.status === 409 || err.code === 'outcome_unknown') { setConfirm(false); setRevision(value => value + 1); }
        if (err.status === 409) onChanged();
      }
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  };

  const submitRefundRequest = async event => {
    event.preventDefault();
    if (lock.current || refundReason.trim().length < 3) return;
    lock.current = true; setBusy(true); setError(null); setNoticeKey('');
    try {
      const csrf = await bookingFinanceApi('/bookings/csrf');
      await bookingFinanceApi(`/bookings/${bookingId}/refund-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrf_token },
        body: JSON.stringify({
          refund_channel: refundChannel,
          bank_name: refundChannel === 'bank_transfer' ? bankName.trim() : '',
          bank_account_number: refundChannel === 'bank_transfer' ? bankAccount.trim() : '',
          bank_account_holder: refundChannel === 'bank_transfer' ? bankHolder.trim() : '',
          reason: refundReason.trim(),
        }),
      });
      if (mounted.current) {
        setShowRefundForm(false);
        setNoticeKey('refund_sent');
        setRevision(value => value + 1);
        onChanged();
      }
    } catch (err) {
      if (mounted.current) setError(err);
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  };

  const confirmReceipt = async (decision) => {
    if (lock.current) return;
    if (decision === 'disputed' && disputeNote.trim().length < 3) return;
    lock.current = true; setBusy(true); setError(null); setNoticeKey('');
    try {
      const csrf = await bookingFinanceApi('/bookings/csrf');
      await bookingFinanceApi(`/bookings/${bookingId}/refund-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrf_token },
        body: JSON.stringify({ decision, note: decision === 'disputed' ? disputeNote.trim() : '' }),
      });
      if (mounted.current) {
        setShowDispute(false);
        setDisputeNote('');
        setNoticeKey(decision === 'confirmed' ? 'receipt_confirmed' : 'receipt_disputed');
        setRevision(value => value + 1);
        onChanged();
      }
    } catch (err) {
      if (mounted.current) setError(err);
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  };

  const notice = noticeKey === 'cancelled'
    ? tr('Đã hủy lịch. Nếu giao dịch đủ điều kiện hoàn tiền, bạn có thể gửi yêu cầu hoàn tiền ngay bên dưới để Admin duyệt.', 'Booking cancelled. If eligible, submit your refund request below for admin review.')
    : noticeKey === 'refund_sent'
      ? tr('Đã gửi yêu cầu hoàn tiền đến Admin. Bạn sẽ nhận thông báo ngay khi Admin phản hồi hoặc chi hoàn.', 'Refund request sent to Admin. You will be notified once reviewed or paid out.')
      : noticeKey === 'receipt_confirmed'
        ? tr('Cảm ơn bạn đã xác nhận đã nhận đủ tiền hoàn!', 'Thank you for confirming receipt of your refund!')
        : noticeKey === 'receipt_disputed'
          ? tr('Đã gửi báo cáo đối soát lại đến Admin. Chúng tôi sẽ kiểm tra và phản hồi sớm nhất.', 'Dispute report sent to Admin for verification.')
          : '';

  const policy = data?.refund_policy;
  const req = data?.refund_request;
  const actions = data?.actions || {};
  const payMethod = data?.payment?.payment_method;
  const channelOptions = payMethod === 'vnpay'
    ? ['vnpay', 'bank_transfer']
    : payMethod === 'cash'
      ? ['cash', 'bank_transfer']
      : ['bank_transfer', 'cash'];

  return <section className="court-mine-finance" aria-label={tr('Chi tiết lịch đặt #{id}', 'Booking #{id} details', { id: bookingId })} aria-busy={busy}>
    {initialLoading ? <p role="status">{tr('Đang kiểm tra chính sách…', 'Checking the policy…')}</p> : state.error && !data ? <p role="alert">{financeError(state.error, language, tr)} <button type="button" onClick={() => setRevision(value => value + 1)}>{tr('Thử lại', 'Retry')}</button></p> : <>
      {data && <dl className="court-mine-detail-facts">
        <div><dt>{tr('Sân đã đặt', 'Booked court')}</dt><dd>{data.booking?.court_name || summary?.court_name}</dd></div>
        <div><dt>{tr('Môn thể thao', 'Sport')}</dt><dd>{summary?.court_type ? courtSportLabel(summary.court_type, language) : '—'}</dd></div>
        <div className="court-mine-detail-address"><dt>{tr('Địa chỉ', 'Address')}</dt><dd>{summary?.address_line || '—'}</dd></div>
        <div><dt>{tr('Bắt đầu', 'Starts at')}</dt><dd>{financeDate(data.booking?.start_time, locale)}</dd></div>
        <div><dt>{tr('Kết thúc', 'Ends at')}</dt><dd>{financeDate(data.booking?.end_time, locale)}</dd></div>
        <div><dt>{tr('Phương thức thanh toán', 'Payment method')}</dt><dd>{payMethod === 'cash' ? tr('Tiền mặt tại sân', 'Cash at court') : payMethod === 'vnpay' ? 'VNPay' : tr('Chuyển khoản', 'Bank transfer')}</dd></div>
        <div><dt>{tr('Ngày ghi nhận thanh toán', 'Payment received at')}</dt><dd>{financeDate(data.payment?.paid_at, locale)}</dd></div>
        {data.booking?.customer_name && <div><dt>{tr('Người đặt', 'Contact name')}</dt><dd>{data.booking.customer_name}</dd></div>}
        {data.booking?.customer_phone && <div><dt>{tr('Số điện thoại liên hệ', 'Contact phone')}</dt><dd>{data.booking.customer_phone}</dd></div>}
        {data.booking?.customer_note && <div className="court-mine-detail-address"><dt>{tr('Ghi chú', 'Note')}</dt><dd>{data.booking.customer_note}</dd></div>}
      </dl>}
      {policy && <div className="court-mine-policy"><ShieldCheck size={18} /><div><strong>{tr('Chính sách hủy / hoàn tiền', 'Cancellation / refund policy')}</strong><p>{tr('Hủy trước ít nhất {full} giờ: 100%; trước ít nhất {partial} giờ: {percent}%; muộn hơn: 0%. Mọi khoản hoàn tiền đều cần Admin kiểm duyệt và xác nhận chi hoàn.', 'Cancel at least {full} hours before: 100%; at least {partial} hours before: {percent}%; later: 0%. All refunds require admin approval.', { full: policy.full_refund_hours, partial: policy.partial_refund_hours, percent: policy.partial_refund_percent })}</p></div></div>}
      {data?.payment?.payment_method === 'cash' && data.payment.status === 'paid' && <p>{tr('Đã được nhân viên xác nhận thu tiền mặt lúc {date}.', 'Staff confirmed cash collection at {date}.', { date: financeDate(data.payment.paid_at, locale) })}</p>}

      {/* Interactive 2-Way Refund Status & Request Flow */}
      {req && (
        <div className={`court-mine-refund-box is-${req.status}`}>
          <div className="court-mine-refund-head">
            <strong><RotateCcw size={15} /> {tr('Yêu cầu hoàn tiền #{id}', 'Refund request #{id}', { id: req.request_id })}</strong>
            <span className={`court-mine-refund-pill is-${req.status}`}>{tr(...(REFUND_REQ_STATUS[req.status] || [req.status, req.status]))}</span>
          </div>
          <p>{tr('Số tiền theo chính sách:', 'Eligible amount:')} <strong>{money(req.requested_amount)}</strong> · {tr(...(CHANNEL_LABEL[req.refund_channel] || [req.refund_channel, req.refund_channel]))}</p>
          {req.bank_name && <p>{tr('Tài khoản nhận:', 'Bank account:')} <strong>{req.bank_name}</strong> · {req.bank_account_number} · {req.bank_account_holder}</p>}
          {req.refund_reference && <p>{tr('Mã giao dịch hoàn tiền:', 'Refund reference:')} <strong className="court-mine-mono">{req.refund_reference}</strong></p>}
          {req.admin_note && <p className="court-mine-admin-note"><strong>{tr('Phản hồi từ Admin:', 'Admin response:')}</strong> {req.admin_note}</p>}

          {actions.can_confirm_receipt && (
            <div className="court-mine-confirm-bar">
              <p>{tr('Admin đã xác nhận chi hoàn khoản tiền trên. Bạn đã nhận được tiền chưa?', 'Admin has issued this refund. Have you received the funds?')}</p>
              <div className="court-mine-confirm-actions">
                <button type="button" className="court-mine-btn-primary" disabled={busy} onClick={() => confirmReceipt('confirmed')}>
                  <CheckCircle2 size={15} /> {tr('Đã nhận được tiền', 'Confirm received')}
                </button>
                <button type="button" className="court-mine-btn-warn" disabled={busy} onClick={() => setShowDispute(v => !v)}>
                  <AlertCircle size={15} /> {tr('Chưa nhận được / Báo đối soát', 'Not received / Dispute')}
                </button>
              </div>
              {showDispute && (
                <div className="court-mine-dispute-box">
                  <label>{tr('Mô tả tình trạng để Admin đối soát lại', 'Describe the issue for admin verification')}
                    <textarea rows={2} value={disputeNote} maxLength={1000} disabled={busy} onChange={e => setDisputeNote(e.target.value)} placeholder={tr('Ví dụ: Đã kiểm tra tài khoản nhưng chưa thấy giao dịch về...', 'Example: Checked my bank account but have not received the transfer...')} />
                  </label>
                  <button type="button" className="court-mine-btn-warn" disabled={busy || disputeNote.trim().length < 3} onClick={() => confirmReceipt('disputed')}>
                    {busy ? tr('Đang gửi…', 'Sending…') : tr('Gửi báo đối soát cho Admin', 'Send dispute to Admin')}
                  </button>
                </div>
              )}
            </div>
          )}

          {req.status === 'completed' && req.customer_confirm_status === 'confirmed' && (
            <p className="court-mine-receipt-ok"><CheckCircle2 size={15} /> {tr('Bạn đã xác nhận nhận đủ tiền hoàn lúc {date}.', 'You confirmed receipt on {date}.', { date: financeDate(req.customer_confirmed_at, locale) })}</p>
          )}
          {req.status === 'completed' && req.customer_confirm_status === 'disputed' && (
            <p className="court-mine-receipt-dispute"><AlertCircle size={15} /> {tr('Đã báo Admin đối soát lại: “{note}”.', 'Reported to Admin for re-verification: “{note}”.', { note: req.customer_confirm_note })}</p>
          )}
        </div>
      )}

      {(actions.can_submit_refund_request || actions.can_resubmit_refund_request) && !showRefundForm && (
        <div className="court-mine-refund-cta">
          <p>{tr('Lịch đã hủy đủ điều kiện hoàn {percent}% ({amount}). Gửi yêu cầu để Admin kiểm duyệt & chi hoàn.', 'Eligible for {percent}% refund ({amount}). Submit a request for admin approval.', { percent: data.eligibility?.percentage, amount: money(data.eligibility?.amount) })}</p>
          <button type="button" className="court-mine-btn-primary" onClick={() => setShowRefundForm(true)}>
            <RotateCcw size={15} /> {actions.can_resubmit_refund_request ? tr('Bổ sung thông tin & gửi lại', 'Update info & resubmit') : tr('Gửi yêu cầu hoàn tiền', 'Request refund')}
          </button>
        </div>
      )}

      {(actions.can_submit_refund_request || actions.can_resubmit_refund_request) && showRefundForm && (
        <form onSubmit={submitRefundRequest} className="court-mine-cancel-form court-mine-refund-form">
          <h4>{actions.can_resubmit_refund_request ? tr('Cập nhật thông tin nhận hoàn tiền', 'Update refund details') : tr('Gửi yêu cầu hoàn tiền ({amount})', 'Request refund ({amount})', { amount: money(data.eligibility?.amount) })}</h4>
          <div className="court-mine-channel-row">
            {channelOptions.map(ch => (
              <button key={ch} type="button" className={refundChannel === ch ? 'is-active' : ''} onClick={() => setRefundChannel(ch)}>
                {tr(...CHANNEL_LABEL[ch])}
              </button>
            ))}
          </div>
          {refundChannel === 'bank_transfer' && (
            <div className="court-mine-bank-grid">
              <label>{tr('Tên ngân hàng *', 'Bank name *')}<input type="text" required maxLength={120} value={bankName} disabled={busy} onChange={e => setBankName(e.target.value)} placeholder={tr('VD: Vietcombank, MB Bank, Techcombank...', 'e.g. Vietcombank, MB Bank, Techcombank...')} /></label>
              <label>{tr('Số tài khoản *', 'Account number *')}<input type="text" required maxLength={64} value={bankAccount} disabled={busy} onChange={e => setBankAccount(e.target.value)} placeholder={tr('VD: 0123456789', 'e.g. 0123456789')} /></label>
              <label className="is-full">{tr('Tên chủ tài khoản (viết hoa không dấu) *', 'Account holder name (uppercase, no accents) *')}<input type="text" required maxLength={120} value={bankHolder} disabled={busy} onChange={e => setBankHolder(e.target.value)} placeholder={tr('VD: NGUYEN VAN A', 'e.g. NGUYEN VAN A')} /></label>
            </div>
          )}
          <label>{tr('Lý do / ghi chú gửi Admin *', 'Reason / note for Admin *')}
            <textarea required minLength={3} maxLength={1000} rows={2} value={refundReason} disabled={busy} onChange={e => setRefundReason(e.target.value)} placeholder={tr('Nêu ngắn gọn lý do hoàn tiền hoặc ghi chú cho Admin...', 'Briefly describe your refund request...')} />
          </label>
          <div>
            <button type="submit" className="court-mine-btn-primary" disabled={busy || refundReason.trim().length < 3 || (refundChannel === 'bank_transfer' && (!bankName.trim() || !bankAccount.trim() || !bankHolder.trim()))}>
              {busy ? tr('Đang gửi…', 'Submitting…') : actions.can_resubmit_refund_request ? tr('Gửi bổ sung cho Admin', 'Resubmit to Admin') : tr('Gửi yêu cầu hoàn tiền', 'Submit refund request')}
            </button>
            <button type="button" disabled={busy} onClick={() => setShowRefundForm(false)}>{tr('Đóng', 'Close')}</button>
          </div>
        </form>
      )}

      {data?.booking?.status === 'cancelled' && !data.eligibility?.eligible && !req && !data.refunds?.length && (
        <p>{tr('Lịch đã hủy. Chưa thu tiền thì không phát sinh khoản hoàn; lịch đã thu áp dụng chính sách tại thời điểm hủy.', 'The booking is cancelled. Unpaid bookings have no refund; paid bookings follow the policy at cancellation time.')}</p>
      )}

      {!req && data?.refunds?.map(refund => <p className="court-mine-refund" key={refund.refund_id}><strong>{money(refund.amount)}</strong> · {tr('Đã ghi nhận hoàn tiền', 'Refund recorded')} · {financeDate(refund.completed_at || refund.created_at, locale)}</p>)}

      {data?.actions?.can_cancel && !confirm && <button type="button" className="court-mine-cancel" onClick={() => setConfirm(true)}>{tr('Hủy lịch đặt', 'Cancel booking')}</button>}
      {confirm && <form onSubmit={cancel} className="court-mine-cancel-form"><p>{tr('Bạn muốn hủy lịch này? Sau khi hủy, nếu đủ điều kiện hoàn tiền bạn có thể gửi yêu cầu để Admin duyệt và chi hoàn.', 'Cancel this booking? If eligible after cancellation, you can submit a refund request for admin approval.')}</p><label>{tr('Lý do hủy', 'Cancellation reason')}<textarea required minLength={3} maxLength={1000} rows={2} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></label><div><button type="submit" disabled={busy || reason.trim().length < 3}>{busy ? tr('Đang hủy…', 'Cancelling…') : tr('Xác nhận hủy lịch', 'Confirm cancellation')}</button><button type="button" onClick={() => setConfirm(false)} disabled={busy}>{tr('Giữ lịch', 'Keep booking')}</button></div></form>}
    </>}
    {error && <p className="court-checkout-error" role="alert">{financeError(error, language, tr)}</p>}
    {notice && <p className="court-mine-receipt-ok" role="status"><CheckCircle2 size={16} /> {notice}</p>}
  </section>;
}

export default function CourtBookings() {
  const { tr, locale, language } = useLanguage();
  const [params, setParams] = useSearchParams();
  const link = readCourtBookingLink(params.toString());
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [hasUpdatedNotice, setHasUpdatedNotice] = useState(false);
  const selectedCard = useRef(null);
  const current = state;
  const refreshing = state?.revision !== revision;
  const linkedBooking = findLinkedCourtBooking(current?.rows, link);
  const selected = linkedBooking ? Number(linkedBooking.booking_id) : null;
  const missingRequestedBooking = link.requested && current && !current.error && (link.invalid || !linkedBooking);
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);

  useEffect(() => {
    document.title = tr('Lịch đặt sân của tôi - SportHub', 'My Court Bookings - SportHub');
  }, [tr]);

  useEffect(() => {
    const controller = new AbortController(); let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    courtApi('/bookings/mine', { signal: controller.signal })
      .then(rows => { if (active) setState({ revision, rows: Array.isArray(rows) ? rows : [] }); })
      .catch(error => { if (active) setState(prev => (prev?.rows ? { ...prev, revision } : { revision, error })); }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [revision]);
  useEffect(() => {
    let lastSync = 0;
    const refreshAccount = () => setRevision(value => value + 1);
    const syncThrottled = () => {
      const now = Date.now();
      if (now - lastSync < 2000) return;
      lastSync = now;
      setRevision(value => value + 1);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') syncThrottled(); };
    window.addEventListener('zosan:auth-change', refreshAccount);
    window.addEventListener('zosan:finance-change', syncThrottled);
    window.addEventListener('focus', syncThrottled);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('zosan:auth-change', refreshAccount);
      window.removeEventListener('zosan:finance-change', syncThrottled);
      window.removeEventListener('focus', syncThrottled);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  useEffect(() => {
    if (!selected || !selectedCard.current) return;
    const card = selectedCard.current;
    card.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    card.focus({ preventScroll: true });
  }, [selected]);
  const toggleDetails = bookingId => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (selected === Number(bookingId)) next.delete('booking_id');
      else next.set('booking_id', String(bookingId));
      return next;
    }, { replace: true });
  };
  return <><Header /><main className="court-checkout-page"><div className="court-checkout-container court-mine-container">
    <div className="court-checkout-topbar"><Link to="/courts"><ArrowLeft size={16} />{tr('Chọn sân', 'Find a court')}</Link><button type="button" disabled={refreshing} onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} />{tr('Làm mới', 'Refresh')}</button></div>
    <header className="court-checkout-heading"><span className="court-checkout-eyebrow">SPORTHUB</span><h1>{tr('Lịch đặt sân của tôi', 'My court bookings')}</h1><p>{tr('Theo dõi lịch, thanh toán, yêu cầu hoàn tiền và phản hồi từ Admin trong cùng một nơi.', 'Track your reservations, payments, refund requests and admin updates in one place.')}</p></header>
    <div className="court-mine-note"><Info size={18} /><p>{tr('Tiền mặt chỉ được tính đã thanh toán khi nhân viên xác nhận thu. Thanh toán VNPay được hệ thống xác thực tự động. Sau khi hủy lịch đủ điều kiện, bạn gửi yêu cầu hoàn tiền ngay tại đây để Admin kiểm duyệt & chi hoàn.', 'Cash is marked paid once staff confirm collection. VNPay payments are verified automatically. After cancelling an eligible booking, submit a refund request here for admin review and payout.')}</p></div>
    {hasUpdatedNotice && <div className="court-mine-note" role="status"><CheckCircle2 size={18} /><p>{tr('Đã cập nhật lịch đặt sân.', 'Booking updated.')}</p></div>}
    {missingRequestedBooking && <div className="court-mine-note" role="alert"><Info size={18} /><p>{link.invalid ? tr('Liên kết lịch đặt không hợp lệ. Bạn có thể chọn một lịch trong danh sách bên dưới.', 'The booking link is invalid. You can select one of your bookings below.') : tr('Không tìm thấy lịch đặt này trong tài khoản của bạn. Hãy kiểm tra tài khoản đăng nhập hoặc chọn một lịch bên dưới.', 'This booking was not found in your account. Check the signed-in account or choose one of your bookings below.')}</p></div>}
    {!current ? <section className="court-checkout-panel court-mine-empty" role="status"><LoaderCircle className="court-checkout-spin" />{tr('Đang tải lịch đặt…', 'Loading bookings…')}</section> : current.error ? <section className="court-checkout-panel court-mine-empty" role="alert"><p>{financeError(current.error, language, tr)}</p>{current.error.status === 401 ? <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('zosan:open-auth', { detail: { mode: 'login' } }))}>{tr('Đăng nhập', 'Sign in')}</button> : <button type="button" onClick={() => setRevision(value => value + 1)}>{tr('Thử lại', 'Retry')}</button>}</section> : !current.rows.length ? <section className="court-checkout-panel court-mine-empty"><CalendarDays size={30} /><p>{tr('Bạn chưa có lịch đặt sân.', 'You have no court bookings yet.')}</p><Link to="/courts">{tr('Đặt sân ngay', 'Book a court')}</Link></section> : <div className="court-mine-list">{current.rows.map(booking => <article ref={selected === Number(booking.booking_id) ? selectedCard : undefined} tabIndex={selected === Number(booking.booking_id) ? -1 : undefined} className={`court-checkout-panel court-mine-card${selected === Number(booking.booking_id) ? ' is-selected' : ''}`} key={booking.booking_id}>
      <div className="court-mine-card-top"><div><small>#{booking.booking_id}</small><h2>{booking.court_name}</h2><p>{financeDate(booking.start_time, locale)} – {financeDate(booking.end_time, locale)}</p></div><span className={`court-mine-status ${booking.status === 'cancelled' || booking.status === 'no_show' ? 'is-muted' : ''}`}>{tr(...(STATUS[booking.status] || [booking.status, booking.status]))}</span></div>
      <div className="court-mine-payment"><strong>{money(booking.amount)}</strong><span>{booking.payment_method === 'cash' ? tr('Tiền mặt tại sân', 'Cash at court') : booking.payment_method === 'vnpay' ? 'VNPay' : tr('Chuyển khoản', 'Bank transfer')}</span><b>{booking.payment_status === 'paid' ? tr('Đã thanh toán', 'Paid') : booking.payment_status === 'needs_review' ? tr('Đã nhận tiền · cần đối soát', 'Money received · review required') : tr('Chưa thanh toán', 'Unpaid')}</b></div>
      {booking.refund_request_status ? (
        <button type="button" className={`court-mine-refund-strip is-${booking.refund_request_status}${booking.refund_confirm_status === 'disputed' ? ' is-needs_info' : ''}`} onClick={() => toggleDetails(booking.booking_id)}>
          <span className={`court-mine-refund-pill is-${booking.refund_request_status}`}>
            <RotateCcw size={13} />{' '}
            {booking.refund_request_status === 'completed' && booking.refund_confirm_status === 'pending'
              ? tr('Đã chi hoàn · Chờ bạn xác nhận', 'Refund sent · Confirm receipt')
              : booking.refund_request_status === 'completed' && booking.refund_confirm_status === 'confirmed'
                ? tr('Đã nhận đủ tiền hoàn', 'Refund confirmed')
                : booking.refund_confirm_status === 'disputed'
                  ? tr('Đang đối soát lại', 'Under re-verification')
                  : tr(...(REFUND_REQ_STATUS[booking.refund_request_status] || [booking.refund_request_status, booking.refund_request_status]))}
          </span>
          <span className="court-mine-refund-strip-text">
            {Number(booking.refund_requested_amount) > 0 ? `${money(booking.refund_requested_amount)}` : ''}
            {booking.refund_reference ? ` · ${tr('Mã GD', 'Ref')}: ${booking.refund_reference}` : ''}
            {booking.refund_request_status === 'needs_info' && booking.refund_admin_note ? ` · ${booking.refund_admin_note}` : ''}
          </span>
          <span className="court-mine-refund-strip-cta">{selected === Number(booking.booking_id) ? tr('Thu gọn', 'Hide') : tr('Xem ngay', 'View')}</span>
        </button>
      ) : Number(booking.refunded_amount) > 0 && (
        <button type="button" className="court-mine-refund-strip is-completed" onClick={() => toggleDetails(booking.booking_id)}>
          <span className="court-mine-refund-pill is-completed">
            <RotateCcw size={13} /> {tr('Đã ghi nhận hoàn tiền', 'Refund recorded')}
          </span>
          <span className="court-mine-refund-strip-text">
            {money(booking.refunded_amount)}
            {booking.direct_refund_reference ? ` · ${tr('Mã GD', 'Ref')}: ${booking.direct_refund_reference}` : ''}
          </span>
          <span className="court-mine-refund-strip-cta">{selected === Number(booking.booking_id) ? tr('Thu gọn', 'Hide') : tr('Xem ngay', 'View')}</span>
        </button>
      )}
      <button className="court-mine-detail" type="button" aria-expanded={selected === Number(booking.booking_id)} onClick={() => toggleDetails(booking.booking_id)}>{selected === Number(booking.booking_id) ? tr('Thu gọn', 'Collapse') : tr('Chi tiết & hoàn tiền', 'Details & refund')}</button>
      {selected === Number(booking.booking_id) && <BookingCancellation key={booking.booking_id} bookingId={booking.booking_id} summary={booking} syncRevision={revision} onChanged={() => { setHasUpdatedNotice(true); setRevision(value => value + 1); }} />}
    </article>)}</div>}
  </div></main><Footer /><ChatBox /></>;
}
