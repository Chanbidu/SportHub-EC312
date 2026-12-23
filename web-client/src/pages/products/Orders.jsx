import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CreditCard, MapPin, Package, RefreshCw, RotateCcw, ShieldCheck, ShoppingBag, X, XCircle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import Header from '../components/header.jsx';
import Footer from '../components/footer.jsx';
import ChatBox from '../components/ChatBox.jsx';
import PaymentInstructions from './components/PaymentInstructions.jsx';
import OrderTrackingTimeline from './components/OrderTrackingTimeline.jsx';
import ReturnRequestModal from './components/ReturnRequestModal.jsx';
import { formatOrderDate, formatOrderMoney, getOrderActions, getOrderPaymentStatus, getOrderStatus, orderMessage, useOrderLocale } from './orders-ui.js';
import './style/orders.css';

const PAGE_SIZE = 20;
const STATUS_FILTERS = ['pending', 'confirmed', 'processing', 'packing', 'shipping', 'delivered', 'completed', 'cancelled', 'refunded', 'failed'];
const message = (vi, en) => ({ vi, en });

function OrderThumbnail({ item }) {
  const [failed, setFailed] = useState(false);
  return <div className="orders-item-image">
    {item.image_url && !failed ? <img src={item.image_url} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Package size={23} aria-hidden="true" />}
  </div>;
}

function StatePanel({ icon: Icon = Package, title, children, action, error = false }) {
  return <div className={`orders-state${error ? ' is-error' : ''}`} role={error ? 'alert' : undefined}>
    <span className="orders-state-icon"><Icon size={29} aria-hidden="true" /></span>
    <h2>{title}</h2><p>{children}</p>{action && <div className="orders-state-action">{action}</div>}
  </div>;
}

function getRefundStripInfo(summary, locale, t) {
  if (!summary || !summary.status) return null;
  const st = String(summary.status).toLowerCase();
  const confirm = String(summary.confirmStatus || '').toLowerCase();
  const typeText = summary.type === 'exchange' ? t('Đổi hàng', 'Exchange') : summary.type === 'refund' ? t('Hoàn tiền', 'Refund') : t('Trả hàng', 'Return');
  const amount = Number(summary.refundAmount) || 0;
  const amountText = amount > 0 ? formatOrderMoney(amount, locale) : '';

  if (st === 'pending') {
    return { tone: 'info', badge: t('Chờ Admin duyệt', 'Pending review'), text: t('{type} #{id} đang chờ Admin kiểm duyệt.', '{type} #{id} is awaiting admin review.', { type: typeText, id: summary.id }) };
  }
  if (st === 'needs_info') {
    return { tone: 'warning', badge: t('Cần bổ sung thông tin', 'Action required'), text: t('Admin yêu cầu bạn bổ sung thông tin nhận hoàn{note}.', 'Admin requested more details{note}.', { note: summary.adminNote ? `: “${summary.adminNote}”` : '' }) };
  }
  if (st === 'approved' || st === 'shipping_back' || st === 'received' || st === 'processing') {
    const badgeMap = {
      approved: t('Admin đã duyệt', 'Approved'),
      shipping_back: t('Đang gửi trả hàng', 'Shipping back'),
      received: t('Kho đã nhận hàng', 'Item received'),
      processing: t('Đang xử lý hoàn', 'Processing'),
    };
    const text = st === 'approved'
      ? (amountText
        ? t('Admin đã duyệt hoàn {amount} · Đang tiến hành chi hoàn cho bạn.', 'Admin approved {amount} refund · Payout in progress.', { amount: amountText })
        : t('Admin đã duyệt yêu cầu #{id} của bạn.', 'Admin approved your request #{id}.', { id: summary.id }))
      : t('Yêu cầu #{id} đang được Admin xử lý tiếp.', 'Request #{id} is being processed by Admin.', { id: summary.id });
    return { tone: 'info', badge: badgeMap[st], text };
  }
  if (st === 'completed') {
    if (amount > 0 && confirm === 'pending') {
      return {
        tone: 'success',
        badge: t('Đã chi hoàn · Chờ bạn xác nhận', 'Refund sent · Confirm receipt'),
        text: t('Admin đã chi hoàn {amount}{ref}. Bấm để xác nhận đã nhận tiền.', 'Admin issued {amount}{ref}. Click to confirm receipt.', { amount: amountText, ref: summary.reference ? ` (Mã GD: ${summary.reference})` : '' }),
      };
    }
    if (confirm === 'disputed') {
      return { tone: 'warning', badge: t('Đang đối soát lại', 'Under re-verification'), text: t('Admin đang kiểm tra đối soát lại khoản hoàn cho bạn.', 'Admin is re-verifying your refund transfer.') };
    }
    if (confirm === 'confirmed' || amount > 0) {
      return { tone: 'success', badge: t('Đã hoàn tiền thành công', 'Refund completed'), text: amountText ? t('Hoàn tất chi hoàn {amount}.', 'Completed refund of {amount}.', { amount: amountText }) : t('Yêu cầu đã hoàn tất.', 'Request completed.') };
    }
    return { tone: 'success', badge: t('Hoàn tất', 'Completed'), text: t('Yêu cầu #{id} đã hoàn tất.', 'Request #{id} completed.', { id: summary.id }) };
  }
  if (st === 'rejected') {
    return { tone: 'danger', badge: t('Từ chối', 'Rejected'), text: t('Yêu cầu #{id} bị từ chối{note}.', 'Request #{id} was rejected{note}.', { id: summary.id, note: summary.adminNote ? `: “${summary.adminNote}”` : '' }) };
  }
  return { tone: 'muted', badge: t('Đã hủy', 'Cancelled'), text: t('Yêu cầu #{id} đã hủy.', 'Request #{id} cancelled.', { id: summary.id }) };
}

function RefundProgressSteps({ rr, t }) {
  const st = String(rr.status || '').toLowerCase();
  if (st === 'rejected' || st === 'cancelled') return null;
  const confirm = String(rr.customer_confirm_status || '').toLowerCase();
  const hasMoney = Number(rr.refund_amount) > 0 || rr.request_type === 'refund';
  const stepIndex =
    st === 'completed'
      ? (confirm === 'confirmed' ? 4 : 3)
      : ['approved', 'shipping_back', 'received', 'processing'].includes(st)
        ? 2
        : 1;
  const steps = hasMoney
    ? [
        { key: 1, label: t('Đã gửi yêu cầu', 'Submitted') },
        { key: 2, label: st === 'needs_info' ? t('Cần bổ sung', 'Info needed') : t('Admin đã duyệt', 'Approved') },
        { key: 3, label: t('Đã chi hoàn', 'Refund issued') },
        { key: 4, label: confirm === 'disputed' ? t('Đang đối soát', 'Disputed') : t('Đã nhận tiền', 'Received') },
      ]
    : [
        { key: 1, label: t('Đã gửi yêu cầu', 'Submitted') },
        { key: 2, label: st === 'needs_info' ? t('Cần bổ sung', 'Info needed') : t('Admin đã duyệt', 'Approved') },
        { key: 3, label: t('Đang xử lý', 'Processing') },
        { key: 4, label: t('Hoàn tất', 'Completed') },
      ];
  return (
    <ol className="zosan-refund-steps" aria-label={t('Tiến trình xử lý hoàn tiền', 'Refund progress')}>
      {steps.map((step) => {
        const done = stepIndex > step.key || (stepIndex === 4 && step.key === 4);
        const current = stepIndex === step.key && !done;
        const warn = (st === 'needs_info' && step.key === 2) || (confirm === 'disputed' && step.key === 4);
        return (
          <li key={step.key} className={`zosan-refund-step${done ? ' is-done' : ''}${current ? ' is-current' : ''}${warn ? ' is-warn' : ''}`}>
            <span className="zosan-refund-step-dot">{done ? '✓' : step.key}</span>
            <span className="zosan-refund-step-label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ReturnRequestItem({ rr, orderPaymentMethod, locale, t, onUpdated }) {
  const [resubmitOpen, setResubmitOpen] = useState(rr.status === 'needs_info');
  const [channel, setChannel] = useState(rr.refund_channel || (orderPaymentMethod === 'vnpay' ? 'vnpay' : 'bank_transfer'));
  const [bankName, setBankName] = useState(rr.bank_name || '');
  const [bankAccount, setBankAccount] = useState(rr.bank_account_number || '');
  const [bankHolder, setBankHolder] = useState(rr.bank_account_holder || '');
  const [desc, setDesc] = useState(rr.reason_description || '');
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeNote, setDisputeNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const typeLabel = rr.request_type === 'exchange' ? t('Đổi hàng', 'Exchange') : rr.request_type === 'refund' ? t('Hoàn tiền', 'Refund') : t('Trả hàng', 'Return');
  const statusLabel = {
    pending: t('Chờ Admin duyệt', 'Pending review'),
    needs_info: t('Cần bổ sung thông tin', 'More info needed'),
    approved: t('Đã duyệt', 'Approved'),
    rejected: t('Từ chối', 'Rejected'),
    shipping_back: t('Đang gửi trả', 'Shipping back'),
    received: t('Đã nhận hàng hoàn', 'Received'),
    processing: t('Đang xử lý', 'Processing'),
    completed: t('Đã chi hoàn / Hoàn tất', 'Completed'),
    cancelled: t('Đã hủy', 'Cancelled'),
  }[rr.status] || rr.status;

  const handleResubmit = async (e) => {
    e.preventDefault();
    if (busy || desc.trim().length < 5) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/return-requests/${rr.return_request_id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          reason_description: desc.trim(),
          refund_channel: channel,
          bank_name: channel === 'bank_transfer' ? bankName.trim() : '',
          bank_account_number: channel === 'bank_transfer' ? bankAccount.trim() : '',
          bank_account_holder: channel === 'bank_transfer' ? bankHolder.trim() : '',
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.message || t('Không thể gửi bổ sung.', 'Could not submit additional details.'));
      setResubmitOpen(false);
      setMsg({ tone: 'ok', text: json.message });
      onUpdated?.();
    } catch (err) {
      setMsg({ tone: 'err', text: err.message });
    } finally { setBusy(false); }
  };

  const handleConfirm = async (decision) => {
    if (busy) return;
    if (decision === 'disputed' && disputeNote.trim().length < 3) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/return-requests/${rr.return_request_id}/confirm`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ decision, note: decision === 'disputed' ? disputeNote.trim() : '' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.message || t('Không thể gửi xác nhận.', 'Could not submit confirmation.'));
      setDisputeOpen(false);
      setDisputeNote('');
      setMsg({ tone: 'ok', text: json.message });
      onUpdated?.();
    } catch (err) {
      setMsg({ tone: 'err', text: err.message });
    } finally { setBusy(false); }
  };

  return (
    <div className={`zosan-return-card is-${rr.status}`}>
      <div className="zosan-return-card-head">
        <span><RotateCcw size={14} /> <strong>{typeLabel} #{rr.return_request_id}</strong></span>
        <span className={`zosan-return-status-badge is-${rr.status}`}>{statusLabel}</span>
      </div>
      <RefundProgressSteps rr={rr} t={t} />
      <div className="zosan-return-card-body">
        {rr.status === 'approved' && (
          <p className="zosan-return-next-hint">
            {t('Admin đã duyệt yêu cầu của bạn và đang tiến hành bước chi hoàn (VNPay hoặc chuyển khoản ngân hàng). Ngay khi chi hoàn xong, mã giao dịch đối chiếu và nút xác nhận đã nhận tiền sẽ xuất hiện tại đây.', 'Admin approved your request and is preparing payout (VNPay or bank transfer). Once issued, the transfer reference and receipt confirmation buttons will appear here.')}
          </p>
        )}
        {Number(rr.refund_amount) > 0 && <p>{t('Số tiền hoàn:', 'Refund amount:')} <strong>{formatOrderMoney(rr.refund_amount, locale)}</strong></p>}
        {rr.bank_name && <p>{t('Tài khoản nhận:', 'Bank account:')} <strong>{rr.bank_name}</strong> · {rr.bank_account_number} · {rr.bank_account_holder}</p>}
        {rr.refund_reference && <p>{t('Mã giao dịch hoàn:', 'Refund reference:')} <code>{rr.refund_reference}</code></p>}
        {rr.admin_note && <p className="zosan-return-admin-reply"><strong>{t('Phản hồi từ Admin:', 'Admin response:')}</strong> {rr.admin_note}</p>}
      </div>

      {rr.status === 'needs_info' && (
        <div className="zosan-return-interact">
          {!resubmitOpen ? (
            <button type="button" className="orders-button is-primary" onClick={() => setResubmitOpen(true)}>
              {t('Bổ sung thông tin & gửi lại', 'Update info & resubmit')}
            </button>
          ) : (
            <form onSubmit={handleResubmit} className="zosan-return-resubmit-form">
              <div className="zosan-p5-radio-row">
                {orderPaymentMethod === 'vnpay' && (
                  <button type="button" className={channel === 'vnpay' ? 'is-active' : ''} onClick={() => setChannel('vnpay')}>VNPay</button>
                )}
                <button type="button" className={channel === 'bank_transfer' ? 'is-active' : ''} onClick={() => setChannel('bank_transfer')}>{t('Chuyển khoản ngân hàng', 'Bank transfer')}</button>
              </div>
              {channel === 'bank_transfer' && (
                <div className="zosan-p5-bank-grid">
                  <input type="text" required placeholder={t('Tên ngân hàng *', 'Bank name *')} value={bankName} onChange={e => setBankName(e.target.value)} />
                  <input type="text" required placeholder={t('Số tài khoản *', 'Account number *')} value={bankAccount} onChange={e => setBankAccount(e.target.value)} />
                  <input type="text" required className="is-full" placeholder={t('Tên chủ tài khoản *', 'Account holder *')} value={bankHolder} onChange={e => setBankHolder(e.target.value)} />
                </div>
              )}
              <textarea rows={2} required minLength={5} value={desc} onChange={e => setDesc(e.target.value)} placeholder={t('Cập nhật thông tin phản hồi Admin...', 'Update details for Admin...')} />
              <div className="zosan-return-btn-row">
                <button type="submit" className="orders-button is-primary" disabled={busy}>{busy ? t('Đang gửi...', 'Sending...') : t('Gửi lại cho Admin', 'Resubmit')}</button>
                <button type="button" className="orders-button is-secondary" disabled={busy} onClick={() => setResubmitOpen(false)}>{t('Đóng', 'Close')}</button>
              </div>
            </form>
          )}
        </div>
      )}

      {rr.status === 'completed' && Number(rr.refund_amount) > 0 && rr.customer_confirm_status === 'pending' && (
        <div className="zosan-return-interact">
          <p className="zosan-return-prompt">{t('Admin đã chi hoàn khoản tiền trên. Vui lòng xác nhận khi bạn đã nhận được tiền:', 'Admin issued your refund. Please confirm once received:')}</p>
          <div className="zosan-return-btn-row">
            <button type="button" className="orders-button is-primary" disabled={busy} onClick={() => handleConfirm('confirmed')}><CheckCircle2 size={15} /> {t('Đã nhận được tiền', 'Confirm received')}</button>
            <button type="button" className="orders-button is-danger" disabled={busy} onClick={() => setDisputeOpen(v => !v)}><AlertCircle size={15} /> {t('Chưa nhận được / Báo đối soát', 'Not received / Dispute')}</button>
          </div>
          {disputeOpen && (
            <div className="zosan-return-resubmit-form">
              <textarea rows={2} value={disputeNote} onChange={e => setDisputeNote(e.target.value)} placeholder={t('Mô tả chi tiết để Admin kiểm tra đối soát lại...', 'Describe issue for admin verification...')} />
              <button type="button" className="orders-button is-danger" disabled={busy || disputeNote.trim().length < 3} onClick={() => handleConfirm('disputed')}>
                {busy ? t('Đang gửi...', 'Sending...') : t('Gửi báo đối soát cho Admin', 'Send dispute')}
              </button>
            </div>
          )}
        </div>
      )}

      {rr.status === 'completed' && rr.customer_confirm_status === 'confirmed' && (
        <p className="zosan-return-confirmed"><CheckCircle2 size={14} /> {t('Bạn đã xác nhận nhận đủ tiền hoàn.', 'Receipt confirmed.')}</p>
      )}
      {rr.status === 'completed' && rr.customer_confirm_status === 'disputed' && (
        <p className="zosan-return-disputed"><AlertCircle size={14} /> {t('Đang chờ Admin đối soát lại: “{note}”', 'Awaiting admin re-verification: “{note}”', { note: rr.customer_confirm_note })}</p>
      )}
      {msg && <p className={msg.tone === 'err' ? 'zosan-return-disputed' : 'zosan-return-confirmed'}>{msg.text}</p>}
    </div>
  );
}

function OrderCard({ order, expanded, detail, detailLoading, detailError, cancelling, actionsDisabled, cardRef, onToggle, onRetry, onCancel, onPay, onRequestReturn, onRefreshDetail }) {
  const { locale, t } = useOrderLocale();
  const detailsId = useId();
  const current = detail || order;
  const status = getOrderStatus(current.status, t);
  const payment = getOrderPaymentStatus(current.payment_status, t);
  const { canPay, canCancel } = getOrderActions(current);
  const returnRequests = Array.isArray(detail?.return_requests) ? detail.return_requests : [];
  const latestReturn = returnRequests[0]
    ? {
        id: returnRequests[0].return_request_id,
        type: returnRequests[0].request_type,
        status: returnRequests[0].status,
        refundAmount: returnRequests[0].refund_amount,
        reference: returnRequests[0].refund_reference,
        adminNote: returnRequests[0].admin_note,
        confirmStatus: returnRequests[0].customer_confirm_status,
      }
    : order.latest_return_status
      ? {
          id: order.latest_return_request_id,
          type: order.latest_return_type,
          status: order.latest_return_status,
          refundAmount: order.latest_return_refund_amount,
          reference: order.latest_return_reference,
          adminNote: order.latest_return_admin_note,
          confirmStatus: order.latest_return_confirm_status,
        }
      : null;
  const refundStrip = getRefundStripInfo(latestReturn, locale, t);
  const activeStatuses = ['pending', 'needs_info', 'approved', 'shipping_back', 'received', 'processing'];
  const hasActiveReturn = returnRequests.some((rr) => activeStatuses.includes(String(rr?.status || '').toLowerCase()))
    || activeStatuses.includes(String(order.latest_return_status || '').toLowerCase());
  const statusLower = String(current.status || '').toLowerCase();
  const payLower = String(current.payment_status || '').toLowerCase();
  const isPaidUnshipped = (current.order_type || 'product') === 'product'
    && ['pending', 'confirmed', 'processing', 'packing'].includes(statusLower)
    && ['paid', 'partially_refunded'].includes(payLower)
    && !hasActiveReturn;
  const canReturn = (current.order_type || 'product') === 'product'
    && ['shipping', 'delivered', 'completed'].includes(statusLower)
    && !hasActiveReturn;
  const items = Array.isArray(detail?.items) ? detail.items : [];
  const address = [detail?.shipping_address_line, detail?.shipping_ward, detail?.shipping_district, detail?.shipping_province].filter(Boolean).join(', ');
  const method = { cod: t('Thanh toán khi nhận hàng', 'Cash on delivery'), vnpay: 'VNPAY', vietqr: 'VietQR', qr: 'VietQR', bank_transfer: t('Chuyển khoản', 'Bank transfer') }[current.payment_method] || current.payment_method;

  return <article ref={cardRef} className={`orders-card${expanded ? ' is-expanded' : ''}`} aria-label={t('Đơn hàng {id}', 'Order {id}', { id: order.order_number })}>
    <div className="orders-card-header">
      <div className="orders-card-identity">
        <span className="orders-package-icon"><Package size={22} aria-hidden="true" /></span>
        <div className="orders-card-info">
          <div className="orders-card-title"><h2>#{order.order_number}</h2><span className={`orders-badge is-${status.tone}`}>{status.label}</span></div>
          <div className="orders-card-meta"><span><CalendarDays size={14} aria-hidden="true" /><time dateTime={String(order.created_at || '').replace(' ', 'T')}>{formatOrderDate(order.created_at, locale)}</time></span><span className={`orders-payment-state is-${payment.tone}`}><i aria-hidden="true" />{payment.label}</span></div>
        </div>
      </div>
      <div className="orders-card-total"><span>{t('Tổng thanh toán', 'Order total')}</span><strong>{formatOrderMoney(current.total_amount, locale)}</strong></div>
    </div>
    {refundStrip && (
      <button type="button" className={`orders-refund-strip is-${refundStrip.tone}`} onClick={onToggle}>
        <span className="orders-refund-strip-badge"><RotateCcw size={13} aria-hidden="true" /> {refundStrip.badge}</span>
        <span className="orders-refund-strip-text">{refundStrip.text}</span>
        <span className="orders-refund-strip-cta">{expanded ? t('Thu gọn', 'Hide') : t('Xem tiến độ', 'Track')}</span>
      </button>
    )}
    <div className="orders-card-toolbar">
      <span className="orders-payment-method"><CreditCard size={15} aria-hidden="true" />{method || t('Chưa cập nhật', 'Not available')}</span>
      <button type="button" className="orders-detail-toggle" aria-expanded={expanded} aria-controls={detailsId} onClick={onToggle}>
        {expanded ? t('Thu gọn', 'Show less') : t('Xem chi tiết', 'View details')}<ChevronDown size={16} className={expanded ? 'is-open' : ''} aria-hidden="true" />
      </button>
    </div>
    <div id={detailsId} hidden={!expanded} className="orders-detail">
      {expanded && (detailLoading ? <div className="orders-detail-loading" role="status"><RefreshCw size={19} className="orders-spinning" aria-hidden="true" />{t('Đang tải chi tiết đơn hàng...', 'Loading order details...')}</div>
        : detailError ? <div className="orders-detail-error" role="alert"><AlertCircle size={20} aria-hidden="true" /><div><strong>{t('Chưa tải được chi tiết', 'Could not load order details')}</strong><p>{orderMessage(detailError, t)}</p></div><button type="button" className="orders-button is-secondary" onClick={onRetry}>{t('Thử lại', 'Try again')}</button></div>
          : detail ? <>
            <OrderTrackingTimeline order={detail} />
            <div className="orders-detail-title"><ShoppingBag size={17} aria-hidden="true" /><h3>{t('Sản phẩm đã mua', 'Your items')}</h3><span>{items.length}</span></div>
            <div className="orders-items">{items.length ? items.map((item, index) => <div className="orders-item" key={item.order_item_id ?? index}>
              <OrderThumbnail item={item} />
              <div className="orders-item-info"><strong>{item.product_name || t('Sản phẩm', 'Product')}</strong>{item.variant_name && <span>{item.variant_name}</span>}<span>{t('Số lượng: {quantity}', 'Quantity: {quantity}', { quantity: item.quantity })}</span></div>
              <strong className="orders-item-price">{formatOrderMoney(item.total_amount ?? Number(item.unit_price) * Number(item.quantity), locale)}</strong>
            </div>) : <p className="orders-muted">{t('Không có thông tin sản phẩm trong đơn này.', 'Item details are not available for this order.')}</p>}</div>
            <div className="orders-detail-grid">
              <section className="orders-delivery"><div className="orders-detail-title"><MapPin size={17} aria-hidden="true" /><h3>{t('Thông tin giao hàng', 'Delivery details')}</h3></div>
                <strong>{detail.shipping_recipient_name || '—'}</strong>{detail.shipping_phone && <span>{detail.shipping_phone}</span>}<p>{address || t('Chưa có địa chỉ giao hàng.', 'No delivery address available.')}</p>{detail.notes && <p className="orders-notes"><b>{t('Ghi chú:', 'Note:')}</b> {detail.notes}</p>}
              </section>
              <section className="orders-summary" aria-label={t('Chi tiết thanh toán', 'Payment summary')}>
                {detail.subtotal_amount != null && <div><span>{t('Tạm tính', 'Subtotal')}</span><strong>{formatOrderMoney(detail.subtotal_amount, locale)}</strong></div>}
                {Number(detail.discount_amount) > 0 && <div className="orders-discount"><span>{t('Giảm giá', 'Discount')}{detail.coupon_code ? ` · ${detail.coupon_code}` : ''}</span><strong>−{formatOrderMoney(detail.discount_amount, locale)}</strong></div>}
                {detail.shipping_fee != null && <div><span>{t('Phí vận chuyển', 'Shipping')}</span><strong>{formatOrderMoney(detail.shipping_fee, locale)}</strong></div>}
                {Number(detail.tax_amount) > 0 && <div><span>{t('Thuế', 'Tax')}</span><strong>{formatOrderMoney(detail.tax_amount, locale)}</strong></div>}
                <div className="orders-summary-total"><span>{t('Tổng thanh toán', 'Order total')}</span><strong>{formatOrderMoney(detail.total_amount ?? order.total_amount, locale)}</strong></div>
              </section>
            </div>
            {returnRequests.length > 0 && (
              <div className="zosan-return-pills">
                {returnRequests.map((rr) => (
                  <ReturnRequestItem
                    key={rr.return_request_id}
                    rr={rr}
                    orderPaymentMethod={current.payment_method}
                    locale={locale}
                    t={t}
                    onUpdated={onRefreshDetail}
                  />
                ))}
              </div>
            )}
            {(canPay || canCancel || canReturn || isPaidUnshipped) && <div className="orders-actions">
              {canCancel && <button type="button" className="orders-button is-danger" disabled={actionsDisabled} onClick={onCancel}>{cancelling ? <RefreshCw size={16} className="orders-spinning" aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}{cancelling ? t('Đang hủy...', 'Cancelling...') : t('Hủy đơn hàng', 'Cancel order')}</button>}
              {isPaidUnshipped && <button type="button" className="orders-button is-danger" disabled={actionsDisabled} onClick={() => onRequestReturn({ ...current, __cancelRefund: true })}><RotateCcw size={16} aria-hidden="true" />{t('Hủy & yêu cầu hoàn tiền', 'Cancel & request refund')}</button>}
              {canReturn && <button type="button" className="orders-button is-secondary" disabled={actionsDisabled} onClick={() => onRequestReturn(current)}><RotateCcw size={16} aria-hidden="true" />{t('Đổi trả / Hoàn tiền', 'Return / Refund')}</button>}
              {canPay && <button type="button" className="orders-button is-primary" disabled={actionsDisabled} onClick={() => onPay(current)}><CreditCard size={16} aria-hidden="true" />{t('Thanh toán đơn hàng', 'Pay for order')}</button>}
            </div>}
          </> : null)}
    </div>
  </article>;
}

function PaymentModal({ order, onClose, fallbackFocusRef }) {
  const { t } = useOrderLocale();
  const dialogRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const previousFocus = document.activeElement;
    const fallbackFocus = fallbackFocusRef?.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('button')?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key !== 'Tab') return;
      const controls = [...(dialogRef.current?.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]') || [])];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
      else fallbackFocus?.focus({ preventScroll: true });
    };
  }, [onClose, fallbackFocusRef]);
  return <div className="orders-payment-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className="orders-payment-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="orders-modal-heading"><div><span className="orders-eyebrow">{t('THANH TOÁN', 'PAYMENT')}</span><h2 id={titleId}>{t('Đơn hàng #{id}', 'Order #{id}', { id: order.order_number })}</h2></div><button type="button" className="orders-icon-button" onClick={onClose} aria-label={t('Đóng thanh toán', 'Close payment')}><X size={21} /></button></div>
      <PaymentInstructions key={order.order_id} order={order} />
    </section>
  </div>;
}

export default function Orders() {
  const { language, t } = useOrderLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedOrderIdParam = Number(searchParams.get('order_id') || 0);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, total_pages: 1 });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [orderDetails, setOrderDetails] = useState({});
  const [detailLoading, setDetailLoading] = useState({});
  const [detailErrors, setDetailErrors] = useState({});
  const [cancellingId, setCancellingId] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [qrModalOrder, setQrModalOrder] = useState(null);
  const [returnModalOrder, setReturnModalOrder] = useState(null);
  const listRequest = useRef(null);
  const detailRequests = useRef(new Map());
  const actionLock = useRef(false);
  const mounted = useRef(false);
  const headingRef = useRef(null);
  const expandedOrderRef = useRef(null);
  const linkedCardRef = useRef(null);
  const autoExpandedLinkRef = useRef(0);

  const fetchOrders = useCallback(async ({ silent = false } = {}) => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    if (!silent) {
      setLoading(true);
      setError(null);
      setAuthRequired(false);
    }
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
      if (statusFilter) params.set('status', statusFilter);
      const response = await fetch(`/api/orders?${params}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: controller.signal });
      const payload = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (response.status === 401) { setAuthRequired(true); setOrders([]); return; }
      if (!response.ok || payload?.success !== true || !Array.isArray(payload?.data?.orders)) throw new Error(payload?.message || '');
      const totalPages = Math.max(1, Number(payload.data.pagination?.total_pages) || 1);
      if (page > totalPages) { setPage(totalPages); return; }
      setOrders(payload.data.orders);
      setPagination({ total: Number(payload.data.pagination?.total) || payload.data.orders.length, total_pages: totalPages });
    } catch (failure) {
      if (!controller.signal.aborted && !silent) setError(failure.message || message('Không thể tải danh sách đơn hàng. Vui lòng thử lại.', 'Could not load your orders. Please try again.'));
    } finally {
      if (!controller.signal.aborted && !silent) setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { fetchOrders(); return () => listRequest.current?.abort(); }, [fetchOrders]);
  useEffect(() => {
    mounted.current = true;
    const requests = detailRequests.current;
    return () => { mounted.current = false; for (const controller of requests.values()) controller.abort(); };
  }, []);
  useEffect(() => { document.title = t('Đơn hàng của tôi - SportHub', 'My orders - SportHub'); }, [t]);
  useEffect(() => { expandedOrderRef.current = expandedOrderId; }, [expandedOrderId]);

  const loadDetail = useCallback(async (orderId, { force = false } = {}) => {
    if (!force && detailRequests.current.has(orderId)) return;
    if (force && detailRequests.current.has(orderId)) {
      detailRequests.current.get(orderId).abort();
      detailRequests.current.delete(orderId);
    }
    const controller = new AbortController();
    detailRequests.current.set(orderId, controller);
    if (!force) setDetailLoading(current => ({ ...current, [orderId]: true }));
    setDetailErrors(current => ({ ...current, [orderId]: null }));
    try {
      const response = await fetch(`/api/orders/${orderId}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: controller.signal });
      const payload = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok || payload?.success !== true || !payload?.data) throw new Error(payload?.message || '');
      setOrderDetails(current => ({ ...current, [orderId]: payload.data }));
    } catch (failure) {
      if (!controller.signal.aborted && !force) setDetailErrors(current => ({ ...current, [orderId]: failure.message || message('Không thể tải chi tiết đơn hàng. Vui lòng thử lại.', 'Could not load order details. Please try again.') }));
    } finally {
      if (detailRequests.current.get(orderId) === controller) detailRequests.current.delete(orderId);
      if (!controller.signal.aborted) setDetailLoading(current => ({ ...current, [orderId]: false }));
    }
  }, []);

  // Auto-open deep-linked order from notification (/orders?order_id=123)
  useEffect(() => {
    if (!linkedOrderIdParam || loading || !orders.length) return;
    const match = orders.find(o => Number(o.order_id) === linkedOrderIdParam);
    if (match && autoExpandedLinkRef.current !== linkedOrderIdParam) {
      autoExpandedLinkRef.current = linkedOrderIdParam;
      setExpandedOrderId(match.order_id);
      loadDetail(match.order_id, { force: true });
      window.setTimeout(() => {
        linkedCardRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [linkedOrderIdParam, loading, orders, loadDetail]);

  // Live auto-sync when switching back from another tab (e.g., Admin approved refund)
  useEffect(() => {
    let lastSync = 0;
    const silentSync = () => {
      const now = Date.now();
      if (now - lastSync < 2000) return;
      lastSync = now;
      fetchOrders({ silent: true });
      if (expandedOrderRef.current) {
        loadDetail(expandedOrderRef.current, { force: true });
      }
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') silentSync(); };
    window.addEventListener('focus', silentSync);
    window.addEventListener('zosan:finance-change', silentSync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', silentSync);
      window.removeEventListener('zosan:finance-change', silentSync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchOrders, loadDetail]);

  const invalidateDetails = useCallback(() => {
    for (const controller of detailRequests.current.values()) controller.abort();
    detailRequests.current.clear();
    setOrderDetails({}); setDetailLoading({}); setDetailErrors({}); setExpandedOrderId(null);
  }, []);
  const refreshOrders = useCallback(() => { invalidateDetails(); fetchOrders(); }, [fetchOrders, invalidateDetails]);
  const closePayment = useCallback(() => { setQrModalOrder(null); refreshOrders(); }, [refreshOrders]);

  const handleCancelOrder = async order => {
    if (actionLock.current || !getOrderActions(order).canCancel) return;
    if (!window.confirm(t('Bạn có chắc chắn muốn hủy đơn #{id}?', 'Are you sure you want to cancel order #{id}?', { id: order.order_number }))) return;
    actionLock.current = true; setCancellingId(order.order_id); setActionMessage(null);
    try {
      const response = await fetch(`/api/orders/${order.order_id}/cancel`, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json' } });
      const payload = await response.json().catch(() => null);
      if (!mounted.current) return;
      if (!response.ok || payload?.success !== true) throw new Error(payload?.message || '');
      setActionMessage({ type: 'success', text: message('Đã hủy đơn hàng thành công.', 'Order cancelled successfully.') });
      window.dispatchEvent(new CustomEvent('zosan:orders-change'));
      refreshOrders();
    } catch (failure) {
      if (mounted.current) setActionMessage({ type: 'error', text: failure.message || message('Không thể hủy đơn hàng. Vui lòng thử lại.', 'Could not cancel the order. Please try again.') });
    } finally { actionLock.current = false; if (mounted.current) setCancellingId(null); }
  };

  return <>
    <Header />
    <main className="zosan-orders-page" lang={language}>
      <div className="orders-container">
        <nav className="orders-topbar" aria-label={t('Điều hướng đơn hàng', 'Order navigation')}><Link to="/products"><ArrowLeft size={16} aria-hidden="true" />{t('Quay lại cửa hàng', 'Back to shop')}</Link><span>SportHub / {t('Tài khoản', 'Account')}</span></nav>
        <header className="orders-heading"><div><span className="orders-eyebrow">{t('MUA SẮM CÙNG SPORTHUB', 'YOUR SPORTHUB PURCHASES')}</span><h1 ref={headingRef} tabIndex={-1}>{t('Đơn hàng của tôi', 'My orders')}</h1><p>{t('Theo dõi đơn hàng, thông tin giao nhận và thanh toán của bạn.', 'Track your orders, delivery details and payments in one place.')}</p></div><span className="orders-heading-icon"><ShoppingBag size={31} aria-hidden="true" /></span></header>
        {actionMessage && <div className={`orders-notice is-${actionMessage.type === 'success' ? 'success' : 'danger'}`} role={actionMessage.type === 'success' ? 'status' : 'alert'}>{actionMessage.type === 'success' ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}<span>{orderMessage(actionMessage.text, t)}</span><button type="button" onClick={() => setActionMessage(null)} aria-label={t('Đóng thông báo', 'Dismiss message')}><X size={17} /></button></div>}
        {!authRequired && <div className="orders-list-toolbar"><p>{loading ? t('Lịch sử mua hàng', 'Purchase history') : t('{count} đơn hàng', '{count} orders', { count: pagination.total })}</p><div><label className="orders-filter"><span className="orders-sr-only">{t('Lọc trạng thái đơn hàng', 'Filter order status')}</span><select disabled={cancellingId !== null} value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1); invalidateDetails(); }}><option value="">{t('Tất cả trạng thái', 'All statuses')}</option>{STATUS_FILTERS.map(status => <option key={status} value={status}>{getOrderStatus(status, t).label}</option>)}</select></label><button type="button" className="orders-button is-secondary" disabled={loading || cancellingId !== null} onClick={refreshOrders}><RefreshCw size={16} className={loading ? 'orders-spinning' : ''} aria-hidden="true" />{t('Làm mới', 'Refresh')}</button></div></div>}
        {loading ? <div className="orders-loading" role="status" aria-live="polite"><RefreshCw size={27} className="orders-spinning" aria-hidden="true" /><p>{t('Đang tải danh sách đơn hàng...', 'Loading your orders...')}</p></div>
          : authRequired ? <StatePanel icon={ShieldCheck} title={t('Đăng nhập để xem đơn hàng', 'Sign in to view your orders')} action={<Link className="orders-button is-primary" to="/">{t('Về trang chủ đăng nhập', 'Go home to sign in')}<ArrowRight size={16} /></Link>}>{t('Đăng nhập tài khoản SportHub để xem lịch sử mua sắm và quản lý đơn hàng của bạn.', 'Sign in to your SportHub account to view your purchases and manage orders.')}</StatePanel>
            : error ? <StatePanel icon={AlertCircle} error title={t('Chưa tải được đơn hàng', 'Unable to load orders')} action={<button type="button" className="orders-button is-primary" onClick={refreshOrders}><RefreshCw size={16} />{t('Thử lại', 'Try again')}</button>}>{orderMessage(error, t)}</StatePanel>
              : orders.length === 0 ? <StatePanel icon={ShoppingBag} title={statusFilter ? t('Không có đơn hàng phù hợp', 'No matching orders') : t('Bạn chưa có đơn hàng nào', 'Your first order starts here')} action={statusFilter ? <button type="button" className="orders-button is-secondary" onClick={() => { setStatusFilter(''); setPage(1); }}>{t('Xóa bộ lọc', 'Clear filter')}</button> : <Link className="orders-button is-primary" to="/products">{t('Khám phá sản phẩm', 'Explore products')}<ArrowRight size={16} /></Link>}>{statusFilter ? t('Thử chọn trạng thái khác để xem các đơn hàng của bạn.', 'Choose another status to find your orders.') : t('Khám phá sản phẩm thể thao và tìm món đồ phù hợp cho buổi tập tiếp theo.', 'Discover sports gear for your next training session.')}</StatePanel>
                : <><div className="orders-list">{orders.map(order => <OrderCard key={order.order_id} order={order} cardRef={linkedOrderIdParam === Number(order.order_id) ? linkedCardRef : undefined} expanded={expandedOrderId === order.order_id} detail={orderDetails[order.order_id]} detailLoading={detailLoading[order.order_id]} detailError={detailErrors[order.order_id]} cancelling={cancellingId === order.order_id} actionsDisabled={cancellingId !== null} onToggle={() => { const expand = expandedOrderId !== order.order_id; setExpandedOrderId(expand ? order.order_id : null); if (expand) { loadDetail(order.order_id, { force: true }); } else if (linkedOrderIdParam === Number(order.order_id)) { setSearchParams(prev => { const n = new URLSearchParams(prev); n.delete('order_id'); return n; }, { replace: true }); } }} onRetry={() => loadDetail(order.order_id, { force: true })} onRefreshDetail={() => { loadDetail(order.order_id, { force: true }); fetchOrders({ silent: true }); }} onCancel={() => handleCancelOrder(orderDetails[order.order_id] || order)} onPay={setQrModalOrder} onRequestReturn={setReturnModalOrder} />)}</div>
                  <div className="orders-pagination"><span>{t('Hiển thị {from}–{to} trong {total} đơn hàng', 'Showing {from}–{to} of {total} orders', { from: (page - 1) * PAGE_SIZE + 1, to: Math.min(page * PAGE_SIZE, pagination.total), total: pagination.total })}</span><div><button type="button" className="orders-icon-button" disabled={page <= 1 || cancellingId !== null} onClick={() => { setPage(current => current - 1); invalidateDetails(); }} aria-label={t('Trang trước', 'Previous page')}><ChevronLeft size={18} /></button><span>{page} / {pagination.total_pages}</span><button type="button" className="orders-icon-button" disabled={page >= pagination.total_pages || cancellingId !== null} onClick={() => { setPage(current => current + 1); invalidateDetails(); }} aria-label={t('Trang sau', 'Next page')}><ChevronRight size={18} /></button></div></div></>}
        <p className="orders-footer-note"><ShieldCheck size={15} aria-hidden="true" />{t('Trạng thái thanh toán được cập nhật khi giao dịch được xác nhận.', 'Payment status updates when your transaction is confirmed.')}</p>
      </div>
      {qrModalOrder && <PaymentModal order={qrModalOrder} onClose={closePayment} fallbackFocusRef={headingRef} />}
      {returnModalOrder && (
        <ReturnRequestModal
          order={returnModalOrder}
          isCancelRefund={Boolean(returnModalOrder.__cancelRefund)}
          onClose={() => setReturnModalOrder(null)}
          onSubmitted={() => {
            fetchOrders({ silent: true });
            if (returnModalOrder?.order_id) {
              loadDetail(returnModalOrder.order_id, { force: true });
            }
          }}
        />
      )}
    </main>
    <Footer /><ChatBox />
  </>;
}
