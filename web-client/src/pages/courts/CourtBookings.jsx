import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CheckCircle2, Info, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import Header from '../components/header.jsx';
import Footer from '../components/footer.jsx';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { courtApi } from './court-checkout.js';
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

function BookingCancellation({ bookingId, summary, onChanged }) {
  const { t, locale, language } = useAdminLocale();
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const data = state?.revision === revision ? state.data : null;
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    courtApi(`/bookings/${bookingId}/finance`, { signal: controller.signal })
      .then(result => { if (active) setState({ revision, data: result }); })
      .catch(err => { if (active) setState({ revision, error: err }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [bookingId, revision]);
  const cancel = async event => {
    event.preventDefault();
    if (!data?.actions?.can_cancel || lock.current || reason.trim().length < 3) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      const csrf = await bookingFinanceApi('/bookings/csrf');
      await bookingFinanceApi(`/bookings/${bookingId}/cancel`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrf_token }, body: JSON.stringify({ reason: reason.trim() }) });
      window.dispatchEvent(new CustomEvent('zosan:court-bookings-change'));
      if (mounted.current) { setConfirm(false); setNotice(true); setRevision(value => value + 1); onChanged(); }
    } catch (err) { if (mounted.current) { setError(err); if (err.status === 409 || err.code === 'outcome_unknown') { setConfirm(false); setRevision(value => value + 1); } if (err.status === 409) onChanged(); } }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  };
  const policy = data?.refund_policy;
  return <section className="court-mine-finance" aria-label={t('Chi tiết lịch đặt #{id}', 'Booking #{id} details', { id: bookingId })} aria-busy={busy}>
    {state?.revision !== revision ? <p role="status">{t('Đang kiểm tra chính sách…', 'Checking the policy…')}</p> : state.error ? <p role="alert">{financeError(state.error, language, t)} <button type="button" onClick={() => setRevision(value => value + 1)}>{t('Thử lại', 'Retry')}</button></p> : <>
      {data && <dl className="court-mine-detail-facts">
        <div><dt>{t('Sân đã đặt', 'Booked court')}</dt><dd>{data.booking?.court_name || summary?.court_name}</dd></div>
        <div><dt>{t('Môn thể thao', 'Sport')}</dt><dd>{summary?.court_type || '—'}</dd></div>
        <div className="court-mine-detail-address"><dt>{t('Địa chỉ', 'Address')}</dt><dd>{summary?.address_line || '—'}</dd></div>
        <div><dt>{t('Bắt đầu', 'Starts at')}</dt><dd>{financeDate(data.booking?.start_time, locale)}</dd></div>
        <div><dt>{t('Kết thúc', 'Ends at')}</dt><dd>{financeDate(data.booking?.end_time, locale)}</dd></div>
        <div><dt>{t('Phương thức thanh toán', 'Payment method')}</dt><dd>{data.payment?.payment_method === 'cash' ? t('Tiền mặt tại sân', 'Cash at court') : data.payment?.payment_method === 'vnpay' ? 'VNPay Sandbox' : t('Chuyển khoản', 'Bank transfer')}</dd></div>
        <div><dt>{t('Ngày ghi nhận thanh toán', 'Payment received at')}</dt><dd>{financeDate(data.payment?.paid_at, locale)}</dd></div>
        {data.booking?.customer_name && <div><dt>{t('Người đặt', 'Contact name')}</dt><dd>{data.booking.customer_name}</dd></div>}
        {data.booking?.customer_phone && <div><dt>{t('Số điện thoại liên hệ', 'Contact phone')}</dt><dd>{data.booking.customer_phone}</dd></div>}
        {data.booking?.customer_note && <div className="court-mine-detail-address"><dt>{t('Ghi chú', 'Note')}</dt><dd>{data.booking.customer_note}</dd></div>}
      </dl>}
      {policy && <div className="court-mine-policy"><ShieldCheck size={18} /><div><strong>{t('Chính sách hủy / hoàn', 'Cancellation / refund policy')} {policy.is_demo_policy && <span>Demo</span>}</strong><p>{t('Hủy trước ít nhất {full} giờ: 100%; trước ít nhất {partial} giờ: {percent}%; muộn hơn: 0%. Hủy lịch không tự hoàn tiền.', 'Cancel at least {full} hours before: 100%; at least {partial} hours before: {percent}%; later: 0%. Cancellation does not automatically issue a refund.', { full: policy.full_refund_hours, partial: policy.partial_refund_hours, percent: policy.partial_refund_percent })}</p></div></div>}
      {data?.booking?.status === 'cancelled' && <p>{data.eligibility?.eligible ? t('Khoản hoàn theo chính sách: {amount}. Vui lòng liên hệ nhân viên để xử lý riêng. VNPay chỉ hỗ trợ Demo, chưa chuyển tiền hoàn thật.', 'Policy refund: {amount}. Contact staff for separate processing. VNPay refunds are Demo only; no actual money is returned.', { amount: money(data.eligibility.amount) }) : t('Lịch đã hủy. Chưa thu tiền thì không phát sinh khoản hoàn; lịch đã thu áp dụng chính sách tại thời điểm hủy.', 'The booking is cancelled. Unpaid bookings have no refund; paid bookings use the policy at the time of cancellation.')}</p>}
      {data?.payment?.payment_method === 'cash' && data.payment.status === 'paid' && <p>{t('Đã được nhân viên xác nhận thu tiền mặt lúc {date}.', 'Staff confirmed cash collection at {date}.', { date: financeDate(data.payment.paid_at, locale) })}</p>}
      {data?.refunds?.map(refund => <p className="court-mine-refund" key={refund.refund_id}><strong>{money(refund.amount)}</strong> · {Number(refund.is_demo) === 1 ? t('Hoàn Demo · chưa hoàn tiền thật', 'Demo refund · no actual money returned') : t('Đã ghi nhận trả tiền mặt', 'Cash refund recorded')} · {financeDate(refund.completed_at || refund.created_at, locale)}</p>)}
      {data?.actions?.can_cancel && !confirm && <button type="button" className="court-mine-cancel" onClick={() => setConfirm(true)}>{t('Hủy lịch đặt', 'Cancel booking')}</button>}
      {confirm && <form onSubmit={cancel} className="court-mine-cancel-form"><p>{t('Bạn muốn hủy lịch này? Tiền đã thanh toán sẽ giữ nguyên cho đến khi có khoản hoàn riêng. Lịch hủy không thể khôi phục.', 'Cancel this booking? Received money remains unchanged until a separate refund is recorded. Cancellation cannot be undone.')}</p><label>{t('Lý do hủy', 'Cancellation reason')}<textarea required minLength={3} maxLength={1000} rows={2} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></label><div><button type="submit" disabled={busy || reason.trim().length < 3}>{busy ? t('Đang hủy…', 'Cancelling…') : t('Xác nhận hủy lịch', 'Confirm cancellation')}</button><button type="button" onClick={() => setConfirm(false)} disabled={busy}>{t('Giữ lịch', 'Keep booking')}</button></div></form>}
    </>}
    {error && <p className="court-checkout-error" role="alert">{financeError(error, language, t)}</p>}
    {notice && <p role="status"><CheckCircle2 size={16} />{t('Đã hủy lịch. Không có khoản hoàn tự động.', 'Booking cancelled. No automatic refund was issued.')}</p>}
  </section>;
}

export default function CourtBookings() {
  const { t, locale, language } = useAdminLocale();
  const [params, setParams] = useSearchParams();
  const link = readCourtBookingLink(params.toString());
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [pageNotice, setPageNotice] = useState('');
  const selectedCard = useRef(null);
  const current = state?.revision === revision ? state : null;
  const linkedBooking = findLinkedCourtBooking(current?.rows, link);
  const selected = linkedBooking ? Number(linkedBooking.booking_id) : null;
  const missingRequestedBooking = link.requested && current && !current.error && (link.invalid || !linkedBooking);
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);
  useEffect(() => {
    const controller = new AbortController(); let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    courtApi('/bookings/mine', { signal: controller.signal })
      .then(rows => { if (active) setState({ revision, rows: Array.isArray(rows) ? rows : [] }); })
      .catch(error => { if (active) setState({ revision, error }); }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [revision]);
  useEffect(() => {
    const refreshAccount = () => setRevision(value => value + 1);
    window.addEventListener('zosan:auth-change', refreshAccount);
    return () => window.removeEventListener('zosan:auth-change', refreshAccount);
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
    <div className="court-checkout-topbar"><Link to="/courts"><ArrowLeft size={16} />{t('Chọn sân', 'Find a court')}</Link><button type="button" disabled={!current} onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} />{t('Làm mới', 'Refresh')}</button></div>
    <header className="court-checkout-heading"><span className="court-checkout-eyebrow">SPORTHUB</span><h1>{t('Lịch đặt sân của tôi', 'My court bookings')}</h1><p>{t('Theo dõi lịch, thanh toán và chính sách hủy trong cùng một nơi.', 'Track your reservations, payments and cancellation policy in one place.')}</p></header>
    <div className="court-mine-note"><Info size={18} /><p>{t('Tiền mặt chỉ được tính đã thanh toán khi nhân viên xác nhận thu. VNPay được backend xác thực. Hủy lịch không tự hoàn tiền; hoàn VNPay Demo không chuyển tiền thật.', 'Cash is paid only after staff confirm collection. VNPay is verified by the backend. Cancellation does not issue an automatic refund; VNPay Demo refunds do not transfer real money.')}</p></div>
    {pageNotice && <div className="court-mine-note" role="status"><CheckCircle2 size={18} /><p>{pageNotice}</p></div>}
    {missingRequestedBooking && <div className="court-mine-note" role="alert"><Info size={18} /><p>{link.invalid ? t('Liên kết lịch đặt không hợp lệ. Bạn có thể chọn một lịch trong danh sách bên dưới.', 'The booking link is invalid. You can select one of your bookings below.') : t('Không tìm thấy lịch đặt này trong tài khoản của bạn. Hãy kiểm tra tài khoản đăng nhập hoặc chọn một lịch bên dưới.', 'This booking was not found in your account. Check the signed-in account or choose one of your bookings below.')}</p></div>}
    {!current ? <section className="court-checkout-panel court-mine-empty" role="status"><LoaderCircle className="court-checkout-spin" />{t('Đang tải lịch đặt…', 'Loading bookings…')}</section> : current.error ? <section className="court-checkout-panel court-mine-empty" role="alert"><p>{financeError(current.error, language, t)}</p>{current.error.status === 401 ? <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('zosan:open-auth', { detail: { mode: 'login' } }))}>{t('Đăng nhập', 'Sign in')}</button> : <button type="button" onClick={() => setRevision(value => value + 1)}>{t('Thử lại', 'Retry')}</button>}</section> : !current.rows.length ? <section className="court-checkout-panel court-mine-empty"><CalendarDays size={30} /><p>{t('Bạn chưa có lịch đặt sân.', 'You have no court bookings yet.')}</p><Link to="/courts">{t('Đặt sân ngay', 'Book a court')}</Link></section> : <div className="court-mine-list">{current.rows.map(booking => <article ref={selected === Number(booking.booking_id) ? selectedCard : undefined} tabIndex={selected === Number(booking.booking_id) ? -1 : undefined} className={`court-checkout-panel court-mine-card${selected === Number(booking.booking_id) ? ' is-selected' : ''}`} key={booking.booking_id}>
      <div className="court-mine-card-top"><div><small>#{booking.booking_id}</small><h2>{booking.court_name}</h2><p>{financeDate(booking.start_time, locale)} – {financeDate(booking.end_time, locale)}</p></div><span className={`court-mine-status ${booking.status === 'cancelled' || booking.status === 'no_show' ? 'is-muted' : ''}`}>{t(...(STATUS[booking.status] || [booking.status, booking.status]))}</span></div>
      <div className="court-mine-payment"><strong>{money(booking.amount)}</strong><span>{booking.payment_method === 'cash' ? t('Tiền mặt tại sân', 'Cash at court') : booking.payment_method === 'vnpay' ? 'VNPay Sandbox' : t('Chuyển khoản', 'Bank transfer')}</span><b>{booking.payment_status === 'paid' ? t('Đã thanh toán', 'Paid') : booking.payment_status === 'needs_review' ? t('Đã nhận tiền · cần đối soát', 'Money received · review required') : t('Chưa thanh toán', 'Unpaid')}</b></div>
      <button className="court-mine-detail" type="button" aria-expanded={selected === Number(booking.booking_id)} onClick={() => toggleDetails(booking.booking_id)}>{selected === Number(booking.booking_id) ? t('Thu gọn', 'Collapse') : t('Chi tiết & chính sách hủy', 'Details & cancellation policy')}</button>
      {selected === Number(booking.booking_id) && <BookingCancellation key={booking.booking_id} bookingId={booking.booking_id} summary={booking} onChanged={() => { setPageNotice(t('Đã hủy lịch. Không có khoản hoàn tự động.', 'Booking cancelled. No automatic refund was issued.')); setRevision(value => value + 1); }} />}
    </article>)}</div>}
  </div></main><Footer /></>;
}
