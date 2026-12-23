import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Banknote, CheckCircle2, History, LoaderCircle, MessageSquareWarning, RefreshCw, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { announceFinanceChange, bookingFinanceApi, financeDate, financeError } from './booking-finance.js';
import VnpaySandboxRefundModal from './VnpaySandboxRefundModal.jsx';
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
  refund_completed: ['Đã hoàn tiền mặt', 'Cash refund recorded'],
  vnpay_refund_completed: ['Đã hoàn tiền qua VNPay API', 'VNPay API refund completed'],
  bank_transfer_refund_completed: ['Đã hoàn chuyển khoản ngân hàng', 'Bank transfer refund completed'],
  refund_requested: ['Khách gửi yêu cầu hoàn tiền', 'Customer submitted refund request'],
  refund_resubmitted: ['Khách bổ sung thông tin hoàn tiền', 'Customer updated refund info'],
  refund_needs_info: ['Admin yêu cầu khách bổ sung', 'Admin requested more info'],
  refund_rejected: ['Admin từ chối yêu cầu hoàn', 'Admin rejected refund request'],
  refund_customer_confirmed: ['Khách xác nhận đã nhận tiền hoàn', 'Customer confirmed receipt'],
  refund_customer_disputed: ['Khách báo chưa nhận được tiền', 'Customer reported dispute'],
  refund_dispute_resolved: ['Admin đối soát lại khoản hoàn', 'Admin resolved dispute'],
  refund_demo: ['Đối soát hoàn tiền', 'Refund reconciled'],
  payment_failed: ['Thanh toán thất bại', 'Payment failed'],
};

const REQ_STATUS_LABELS = {
  pending: ['Chờ Admin duyệt', 'Pending review'],
  needs_info: ['Đang chờ khách bổ sung', 'Waiting for customer info'],
  approved: ['Đã duyệt', 'Approved'],
  completed: ['Đã chi hoàn', 'Refund issued'],
  rejected: ['Đã từ chối', 'Rejected'],
};

const CHANNEL_LABELS = {
  vnpay: ['Hoàn qua Cổng VNPay Sandbox (xác thực OTP)', 'VNPay Sandbox Refund Gateway (OTP)'],
  bank_transfer: ['Chuyển khoản ngân hàng (kèm mã GD)', 'Bank transfer (with reference)'],
  cash: ['Trả tiền mặt trực tiếp tại sân', 'Cash refund at court'],
};

export default function BookingFinancePanel({ bookingId, onUpdated, onBusy }) {
  const { locale, language, t } = useAdminLocale();
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState(null);
  const [payoutMode, setPayoutMode] = useState('bank_transfer');
  const [refundRef, setRefundRef] = useState('');
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [sandboxSession, setSandboxSession] = useState(null);
  const [sandboxError, setSandboxError] = useState(null);
  const [pendingRefundPayload, setPendingRefundPayload] = useState(null);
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
      .then(result => {
        if (!active) return;
        setState({ bookingId, revision, data: result });
        const allowed = result?.actions?.allowed_refund_modes || [];
        const preferred = result?.refund_request?.refund_channel;
        if (preferred && allowed.includes(preferred)) setPayoutMode(preferred);
        else if (allowed.length) setPayoutMode(allowed[0]);
      })
      .catch(err => { if (active) setState({ bookingId, revision, error: err }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [bookingId, revision]);

  const start = action => {
    setIntent(action);
    setReason('');
    setRefundRef(action === 'resolve_dispute' ? (data?.refund_request?.refund_reference || '') : '');
    setAcknowledged(false);
    setError(null);
    setNotice(null);
  };

  const perform = async event => {
    event.preventDefault();
    if (!data || !intent || locked.current) return;
    if (intent === 'collect-cash' && !acknowledged) return;
    if (intent === 'refund' && (!acknowledged || reason.trim().length < 3 || (payoutMode === 'bank_transfer' && refundRef.trim().length < 3))) return;
    if (['cancel', 'needs_info', 'rejected', 'resolve_dispute'].includes(intent) && reason.trim().length < 3) return;

    locked.current = true; setBusy(true); setError(null); setNotice(null);
    try {
      const csrf = await bookingFinanceApi('/admin/bookings/csrf');
      const headers = { 'X-CSRF-Token': csrf.csrf_token };
      if (intent === 'refund') {
        const refundPayload = {
          mode: payoutMode,
          reason: reason.trim(),
          refund_reference: refundRef.trim(),
        };
        const res = await bookingFinanceApi(`/admin/bookings/${bookingId}/refund`, {
          method: 'POST',
          headers,
          body: JSON.stringify(refundPayload),
        });
        if (res?.sandbox_verification_required && res?.sandbox_session) {
          if (mounted.current) {
            setPendingRefundPayload(refundPayload);
            setSandboxError(null);
            setSandboxSession(res.sandbox_session);
          }
          return;
        }
        announceFinanceChange();
        if (mounted.current) {
          setNotice({ vi: 'Đã xác nhận chi hoàn tiền thành công. Số liệu Tổng quan & Biểu đồ dòng tiền đã được cập nhật.', en: 'Refund recorded. Dashboard KPIs and cash flow chart have been updated.' });
        }
      } else if (['needs_info', 'rejected', 'resolve_dispute'].includes(intent)) {
        await bookingFinanceApi(`/admin/bookings/${bookingId}/refund-review`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            decision: intent,
            note: reason.trim(),
            refund_reference: intent === 'resolve_dispute' ? refundRef.trim() : undefined,
          }),
        });
        announceFinanceChange();
        if (mounted.current) {
          setNotice(intent === 'needs_info'
            ? { vi: 'Đã gửi yêu cầu bổ sung thông tin cho khách hàng.', en: 'Requested updated info from the customer.' }
            : intent === 'rejected'
              ? { vi: 'Đã từ chối yêu cầu hoàn tiền và thông báo cho khách.', en: 'Refund request rejected and customer notified.' }
              : { vi: 'Đã gửi thông tin đối soát lại cho khách hàng.', en: 'Dispute verification sent back to customer.' });
        }
      } else {
        await bookingFinanceApi(`/admin/bookings/${bookingId}/${intent}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ reason: reason.trim(), note: reason.trim() }),
        });
        announceFinanceChange();
        if (mounted.current) {
          setNotice({ vi: 'Đã ghi nhận thao tác. Dữ liệu dòng tiền đã được cập nhật.', en: 'Action recorded. Cash flow data has been updated.' });
        }
      }
      if (mounted.current) {
        setIntent(null);
        setRevision(value => value + 1);
        onUpdated?.();
      }
    } catch (err) {
      if (mounted.current) {
        setError(err);
        if (err.status === 409 || err.code === 'outcome_unknown') { setIntent(null); setRevision(value => value + 1); }
        if (err.status === 409) onUpdated?.();
      }
    } finally { locked.current = false; onBusy?.(false); if (mounted.current) setBusy(false); }
  };

  const confirmSandboxOtp = async (challengeId, otpCode) => {
    if (!pendingRefundPayload || locked.current) return;
    locked.current = true; setBusy(true); setSandboxError(null);
    try {
      const csrf = await bookingFinanceApi('/admin/bookings/csrf');
      const res = await bookingFinanceApi(`/admin/bookings/${bookingId}/refund`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf.csrf_token },
        body: JSON.stringify({
          ...pendingRefundPayload,
          sandbox_challenge_id: challengeId,
          sandbox_otp: otpCode,
        }),
      });
      announceFinanceChange();
      if (mounted.current) {
        setSandboxSession(null);
        setPendingRefundPayload(null);
        setSandboxError(null);
        setIntent(null);
        const refVi = res?.refund_reference ? ` (Mã GD: ${res.refund_reference})` : '';
        const refEn = res?.refund_reference ? ` (Ref: ${res.refund_reference})` : '';
        setNotice({
          vi: `VNPay Sandbox đã xác nhận hoàn tiền thành công${refVi}. Số liệu Tổng quan & Biểu đồ dòng tiền đã được cập nhật.`,
          en: `VNPay Sandbox refund confirmed${refEn}. Dashboard KPIs and cash flow chart updated.`,
        });
        setRevision(value => value + 1);
        onUpdated?.();
      }
    } catch (err) {
      if (mounted.current) {
        setSandboxError(err);
        if (err.status === 409) {
          setSandboxSession(null);
          setIntent(null);
          setRevision(value => value + 1);
          onUpdated?.();
        }
      }
    } finally { locked.current = false; onBusy?.(false); if (mounted.current) setBusy(false); }
  };

  const booking = data?.booking;
  const payment = data?.payment;
  const actions = data?.actions || {};
  const eligibility = data?.eligibility;
  const policy = data?.refund_policy;
  const req = data?.refund_request;
  const allowedModes = actions.allowed_refund_modes || [];
  const method = payment?.payment_method === 'cash' ? t('Tiền mặt tại sân', 'Cash at court') : payment?.payment_method === 'vnpay' ? 'VNPay' : t('Chuyển khoản', 'Bank transfer');

  const parseVnDate = value => {
    if (!value) return null;
    const raw = String(value).replace(' ', 'T');
    const parsed = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}+07:00`);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  };
  const cancelLeadSummary = (() => {
    if (!booking?.start_time || !booking?.cancelled_at) return null;
    const start = parseVnDate(booking.start_time);
    const cancelled = parseVnDate(booking.cancelled_at);
    if (!start || !cancelled) return null;
    const diffMin = Math.round((start.getTime() - cancelled.getTime()) / 60000);
    if (diffMin <= 0) return t('sau khi đã qua giờ bắt đầu', 'after the start time had passed');
    const hours = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    if (hours > 0 && mins > 0) return t('chỉ còn {hours} giờ {mins} phút trước giờ đá', 'only {hours}h {mins}m before start time', { hours, mins });
    if (hours > 0) return t('còn {hours} giờ trước giờ đá', '{hours}h before start time', { hours });
    return t('chỉ còn {mins} phút trước giờ đá', 'only {mins}m before start time', { mins });
  })();
  const isCancelledIneligible = Boolean(
    data
    && ['cancelled', 'expired'].includes(booking?.status)
    && !eligibility?.eligible
    && !data.refunds?.length
  );
  const wasPaidBeforeCancel = Boolean(payment && ['paid', 'needs_review'].includes(payment.status) && payment.paid_at);

  return <section className="sh-booking-finance" aria-label={t('Thu tiền và hoàn tiền đặt sân', 'Court collection and refunds')} aria-busy={busy || loading}>
    <div className="sh-finance-title"><h3><Banknote size={18} />{t('Thu tiền & hoàn tiền 2 chiều', 'Collections & 2-way refunds')}</h3><button type="button" onClick={() => setRevision(value => value + 1)} disabled={busy || loading} aria-label={t('Tải lại thanh toán', 'Refresh payment')}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button></div>
    {loading ? <p role="status"><LoaderCircle size={16} className="animate-spin" /> {t('Đang kiểm tra giao dịch…', 'Checking transaction…')}</p> : current?.error ? <div className="sh-finance-alert" role="alert">{financeError(current.error, language, t)}</div> : data && <>
      <dl className="sh-finance-facts">
        <div><dt>{t('Phương thức', 'Method')}</dt><dd>{method}</dd></div>
        <div><dt>{t('Số tiền giao dịch', 'Transaction amount')}</dt><dd>{money(payment?.amount)}</dd></div>
        <div><dt>{t('Thanh toán', 'Payment')}</dt><dd>{payment?.status === 'paid' ? t('Đã thanh toán', 'Paid') : payment?.status === 'needs_review' ? t('Đã nhận tiền · cần đối soát', 'Money received · review required') : ['unpaid', 'pending'].includes(payment?.status) ? t('Chưa thu tiền', 'Unpaid') : t('Chưa ghi nhận tiền thành công', 'No successful payment recorded')}</dd></div>
        <div><dt>{t('Ngày nhận tiền', 'Received at')}</dt><dd>{financeDate(payment?.paid_at, locale)}</dd></div>
        {payment?.collected_by && <div><dt>{t('Admin xác nhận thu', 'Collected by admin')}</dt><dd>#{payment.collected_by}</dd></div>}
      </dl>

      {/* Customer Refund Request Card */}
      {req && (
        <div className={`sh-finance-req-card is-${req.status}${req.customer_confirm_status === 'disputed' ? ' is-disputed' : ''}`}>
          <div className="sh-finance-req-head">
            <strong><RotateCcw size={15} /> {t('Yêu cầu hoàn tiền của khách #{id}', 'Customer refund request #{id}', { id: req.request_id })}</strong>
            <span className="sh-finance-req-pill">{t(...(REQ_STATUS_LABELS[req.status] || [req.status, req.status]))}</span>
          </div>
          <p>{t('Mức đề nghị:', 'Eligible amount:')} <strong>{money(req.requested_amount)}</strong> · {t('Kênh khách chọn:', 'Chosen channel:')} <strong>{req.refund_channel === 'vnpay' ? 'VNPay' : req.refund_channel === 'bank_transfer' ? t('Chuyển khoản ngân hàng', 'Bank transfer') : req.refund_channel === 'cash' ? t('Tiền mặt', 'Cash') : req.refund_channel}</strong></p>
          {req.bank_name && <p>{t('Thông tin STK khách:', 'Customer bank details:')} <strong>{req.bank_name}</strong> · <code>{req.bank_account_number}</code> · <strong>{req.bank_account_holder}</strong></p>}
          <p>{t('Lý do khách gửi:', 'Customer reason:')} {req.reason}</p>
          {req.refund_reference && <p>{t('Mã GD hoàn:', 'Refund reference:')} <code>{req.refund_reference}</code></p>}
          {req.customer_confirm_status === 'confirmed' && <p className="sh-finance-confirm-ok"><CheckCircle2 size={14} /> {t('Khách đã xác nhận nhận đủ tiền hoàn.', 'Customer confirmed receipt.')}</p>}
          {req.customer_confirm_status === 'disputed' && <p className="sh-finance-confirm-dispute"><AlertTriangle size={14} /> {t('Khách báo chưa nhận được tiền:', 'Customer reported missing refund:')} “{req.customer_confirm_note}”</p>}
        </div>
      )}

      {policy && <div className="sh-finance-policy"><ShieldCheck size={17} /><div><strong>{t('Chính sách hủy / hoàn', 'Cancellation / refund policy')}</strong><p>{t('Hủy trước {full}h: 100%; trước {partial}h: {percent}%; muộn hơn: 0%. Mọi khoản hoàn đã duyệt chi đều được trừ trực tiếp vào Dòng tiền thuần trên Tổng quan.', 'Cancel {full}h+ ahead: 100%; {partial}h+ ahead: {percent}%; later: 0%. Every approved payout deducts directly from net cash flow on the Overview dashboard.', { full: policy.full_refund_hours, partial: policy.partial_refund_hours, percent: policy.partial_refund_percent })}</p></div></div>}

      {isCancelledIneligible && (
        <div className="sh-finance-ineligible" role="status">
          <AlertCircle size={16} />
          <div>
            <strong>
              {wasPaidBeforeCancel
                ? t('Không đủ điều kiện hoàn tiền theo chính sách (Mức hoàn: 0%)', 'Not eligible for refund under policy (Refund rate: 0%)')
                : t('Không phát sinh khoản hoàn (chưa thu tiền)', 'No refund applicable (unpaid booking)')}
            </strong>
            <p>
              {wasPaidBeforeCancel && booking?.cancelled_at
                ? t(
                  'Lịch đặt được hủy lúc {cancelledAt} ({leadText}), chưa đạt mốc tối thiểu {partial} giờ trước giờ bắt đầu nên hệ thống không mở nút duyệt hoàn.',
                  'Booking was cancelled at {cancelledAt} ({leadText}), below the minimum {partial}h threshold before start time, so no refund approval button is shown.',
                  {
                    cancelledAt: financeDate(booking.cancelled_at, locale),
                    leadText: cancelLeadSummary || t('muộn hơn mốc quy định', 'past the policy cutoff'),
                    partial: policy?.partial_refund_hours ?? 6,
                  },
                )
                : (eligibility?.reason ? t(eligibility.reason) : t('Giao dịch này không đủ điều kiện hoàn tiền theo chính sách hiện hành.', 'This transaction is not eligible for refund under the current policy.'))}
            </p>
            {booking?.cancellation_reason && (
              <p className="sh-finance-ineligible-note">
                {t('Lý do hủy của khách:', 'Customer cancellation reason:')} “{booking.cancellation_reason}”
              </p>
            )}
          </div>
        </div>
      )}

      <div className="sh-finance-actions">
        {actions.can_collect_cash && <button type="button" className="sh-finance-primary" onClick={() => start('collect-cash')} disabled={busy}><Banknote size={16} />{t('Xác nhận đã thu tiền mặt', 'Confirm cash collected')}</button>}
        {actions.can_cancel && <button type="button" onClick={() => start('cancel')} disabled={busy}><X size={16} />{t('Hủy lịch đặt', 'Cancel booking')}</button>}
        {eligibility?.eligible && allowedModes.length > 0 && <button type="button" className="sh-finance-primary" onClick={() => start('refund')} disabled={busy}><RotateCcw size={16} />{t('Duyệt & Chi hoàn ({amount})', 'Approve & Refund ({amount})', { amount: money(eligibility.amount) })}</button>}
        {actions.can_review_refund_request && <button type="button" onClick={() => start('needs_info')} disabled={busy}><MessageSquareWarning size={15} />{t('Yêu cầu bổ sung', 'Request info')}</button>}
        {actions.can_review_refund_request && <button type="button" onClick={() => start('rejected')} disabled={busy}><X size={15} />{t('Từ chối hoàn', 'Reject refund')}</button>}
        {actions.can_resolve_dispute && <button type="button" className="sh-finance-primary" onClick={() => start('resolve_dispute')} disabled={busy}><CheckCircle2 size={15} />{t('Gửi đối soát lại cho khách', 'Resolve dispute')}</button>}
      </div>

      {intent && <form className="sh-finance-confirm" onSubmit={perform}>
        <h4>{intent === 'collect-cash' ? t('Xác nhận thu đủ {amount}', 'Confirm collection of {amount}', { amount: money(payment?.amount) })
          : intent === 'cancel' ? t('Xác nhận hủy lịch đặt', 'Confirm booking cancellation')
          : intent === 'needs_info' ? t('Yêu cầu khách bổ sung thông tin hoàn tiền', 'Ask customer for updated refund info')
          : intent === 'rejected' ? t('Từ chối yêu cầu hoàn tiền', 'Reject refund request')
          : intent === 'resolve_dispute' ? t('Đối soát lại khiếu nại chưa nhận tiền', 'Resolve customer receipt dispute')
          : t('Duyệt & Chi hoàn: {amount}', 'Approve & Issue Refund: {amount}', { amount: money(eligibility?.amount) })}</h4>

        {intent === 'refund' && (
          <>
            <p>{t('Chọn kênh chi hoàn thực tế. Sau khi hoàn tất, tiền hoàn sẽ cộng vào Tổng tiền đã hoàn và kéo đường Dòng tiền thuần trên Tổng quan đi xuống tương ứng.', 'Choose payout channel. Once completed, total refunds increase and net cash flow on Overview updates immediately.')}</p>
            <div className="sh-finance-mode-list">
              {allowedModes.map(mode => (
                <button key={mode} type="button" className={payoutMode === mode ? 'is-selected' : ''} disabled={busy} onClick={() => { setPayoutMode(mode); setError(null); }}>
                  {t(...(CHANNEL_LABELS[mode] || [mode, mode]))}
                </button>
              ))}
            </div>
            {payoutMode === 'bank_transfer' && (
              <label>{t('Mã giao dịch chuyển khoản / biên lai *', 'Bank transfer reference code *')}
                <input type="text" required minLength={3} maxLength={120} value={refundRef} disabled={busy} onChange={e => setRefundRef(e.target.value)} placeholder={t('VD: FT26122399881', 'e.g. FT26122399881')} />
              </label>
            )}
          </>
        )}

        {intent === 'resolve_dispute' && (
          <label>{t('Mã giao dịch đối soát (cập nhật nếu có)', 'Updated transfer/gateway reference (optional)')}
            <input type="text" maxLength={120} value={refundRef} disabled={busy} onChange={e => setRefundRef(e.target.value)} placeholder={t('VD: FT26122399881', 'e.g. FT26122399881')} />
          </label>
        )}

        <label>{intent === 'needs_info' ? t('Nội dung cần khách bổ sung *', 'What info should customer update? *') : intent === 'rejected' ? t('Lý do từ chối *', 'Rejection reason *') : t('Ghi chú / lý do *', 'Note / reason *')}
          <textarea value={reason} onChange={event => setReason(event.target.value)} minLength={intent === 'collect-cash' ? undefined : 3} required={intent !== 'collect-cash'} maxLength={1000} disabled={busy} rows={2} placeholder={intent === 'needs_info' ? t('Ví dụ: Số tài khoản chưa khớp tên chủ tài khoản, vui lòng kiểm tra và gửi lại...', 'Example: Account number does not match holder name...') : ''} />
        </label>

        {(intent === 'collect-cash' || intent === 'refund') && (
          <label className="sh-finance-ack">
            <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} required disabled={busy} />
            <span>{intent === 'collect-cash'
              ? t('Tôi xác nhận đã thu đủ tiền mặt từ khách.', 'I confirm full cash amount was collected.')
              : payoutMode === 'vnpay'
                ? t('Tôi xác nhận gửi lệnh hoàn tiền thực tế sang API VNPay Sandbox và trừ khỏi dòng tiền.', 'I confirm sending this refund request to VNPay Sandbox API and updating cash flow.')
                : t('Tôi xác nhận đã chuyển khoản / trả đủ tiền cho khách; ghi nhận hoàn vào sổ cái & Tổng quan.', 'I confirm funds have been transferred/returned to the customer and should deduct from net cash flow.')}</span>
          </label>
        )}

        <div className="sh-finance-actions">
          <button className="sh-finance-primary" type="submit" disabled={busy || ((intent === 'collect-cash' || intent === 'refund') && !acknowledged) || (intent !== 'collect-cash' && reason.trim().length < 3) || (intent === 'refund' && payoutMode === 'bank_transfer' && refundRef.trim().length < 3)}>
            {busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? t('Đang xử lý…', 'Processing…') : t('Xác nhận', 'Confirm')}
          </button>
          <button type="button" disabled={busy} onClick={() => setIntent(null)}>{t('Đóng', 'Close')}</button>
        </div>
      </form>}

      {!!data.refunds?.length && <div className="sh-finance-refunds"><h4>{t('Khoản hoàn đã ghi nhận trên sổ cái', 'Recorded ledger refunds')}</h4>{data.refunds.map(refund => <div key={refund.refund_id}><strong>{money(refund.amount)}</strong> · <span>{refund.refund_channel === 'vnpay' ? 'VNPay API' : refund.refund_channel === 'bank_transfer' ? t('Chuyển khoản ngân hàng', 'Bank transfer') : t('Tiền mặt', 'Cash')}</span>{refund.refund_reference && <span> · <code>{refund.refund_reference}</code></span>}<small>{financeDate(refund.completed_at || refund.created_at, locale)} · Admin #{refund.created_by}</small><p>{refund.reason}</p></div>)}</div>}
      <details className="sh-finance-history"><summary><History size={16} />{t('Lịch sử giao dịch & thao tác', 'Transaction & action history')} ({data.events?.length || 0})</summary>{data.events?.length ? <ol>{data.events.map(event => <li key={event.event_id}><strong>{t(...(EVENT_LABELS[event.event_type] || [event.event_type, event.event_type]))}</strong>{Number(event.amount) > 0 && <span>{money(event.amount)}</span>}<small>{financeDate(event.created_at, locale)} · {event.actor_user_id ? `#${event.actor_user_id}` : t('Hệ thống', 'System')}</small></li>)}</ol> : <p>{t('Chưa có lịch sử chi tiết.', 'No detailed history yet.')}</p>}</details>
    </>}
    {error && (
      <div className="sh-finance-alert" role="alert">
        <AlertCircle size={16} />
        <div>
          <p style={{ margin: 0 }}>{financeError(error, language, t)}</p>
          {error.fallbackRecommended && intent === 'refund' && payoutMode === 'vnpay' && allowedModes.includes('bank_transfer') && (
            <button type="button" className="sh-finance-fallback-btn" onClick={() => { setPayoutMode('bank_transfer'); setError(null); }}>
              {t('Chuyển sang Hoàn chuyển khoản ngân hàng ngay', 'Switch to Bank Transfer fallback now')}
            </button>
          )}
        </div>
      </div>
    )}
    {notice && <div className="sh-finance-success" role="status"><CheckCircle2 size={16} />{t(notice)}</div>}
    {sandboxSession && (
      <VnpaySandboxRefundModal
        session={sandboxSession}
        submitting={busy}
        error={sandboxError ? financeError(sandboxError, language, t) : ''}
        onConfirm={confirmSandboxOtp}
        onCancel={() => {
          if (busy) return;
          setSandboxSession(null);
          setPendingRefundPayload(null);
          setSandboxError(null);
        }}
      />
    )}
  </section>;
}
