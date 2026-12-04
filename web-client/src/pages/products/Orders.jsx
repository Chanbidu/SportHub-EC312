import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CreditCard, MapPin, Package, RefreshCw, RotateCcw, ShieldCheck, ShoppingBag, X, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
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

function OrderCard({ order, expanded, detail, detailLoading, detailError, cancelling, actionsDisabled, onToggle, onRetry, onCancel, onPay, onRequestReturn }) {
  const { locale, t } = useOrderLocale();
  const detailsId = useId();
  const current = detail || order;
  const status = getOrderStatus(current.status, t);
  const payment = getOrderPaymentStatus(current.payment_status, t);
  const { canPay, canCancel } = getOrderActions(current);
  const returnRequests = Array.isArray(detail?.return_requests) ? detail.return_requests : [];
  const hasActiveReturn = returnRequests.some((rr) => ['pending', 'approved', 'shipping_back', 'received', 'processing'].includes(String(rr?.status || '').toLowerCase()));
  const canReturn = (current.order_type || 'product') === 'product'
    && ['shipping', 'delivered', 'completed'].includes(String(current.status || '').toLowerCase())
    && !hasActiveReturn;
  const items = Array.isArray(detail?.items) ? detail.items : [];
  const address = [detail?.shipping_address_line, detail?.shipping_ward, detail?.shipping_district, detail?.shipping_province].filter(Boolean).join(', ');
  const method = { cod: t('Thanh toán khi nhận hàng', 'Cash on delivery'), vnpay: 'VNPAY', vietqr: 'VietQR', qr: 'VietQR', bank_transfer: t('Chuyển khoản', 'Bank transfer') }[current.payment_method] || current.payment_method;

  return <article className="orders-card" aria-label={t('Đơn hàng {id}', 'Order {id}', { id: order.order_number })}>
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
                {returnRequests.map((rr) => {
                  const typeLabel = rr.request_type === 'exchange'
                    ? t('Đổi hàng', 'Exchange')
                    : rr.request_type === 'refund'
                      ? t('Hoàn tiền', 'Refund')
                      : t('Trả hàng', 'Return');
                  const statusLabel = {
                    pending: t('Chờ duyệt', 'Pending review'),
                    approved: t('Đã duyệt', 'Approved'),
                    rejected: t('Từ chối', 'Rejected'),
                    shipping_back: t('Đang gửi trả', 'Shipping back'),
                    received: t('Đã nhận hàng hoàn', 'Received'),
                    processing: t('Đang xử lý', 'Processing'),
                    completed: t('Hoàn tất', 'Completed'),
                    cancelled: t('Đã hủy', 'Cancelled'),
                  }[rr.status] || rr.status || t('Chờ duyệt', 'Pending');
                  return (
                    <div key={rr.return_request_id} className="zosan-return-pill">
                      <RotateCcw size={13} />
                      <span>
                        <strong>{typeLabel}</strong> · {statusLabel}
                        {Number(rr.refund_amount) > 0 ? ` · ${t('Hoàn', 'Refund')} ${formatOrderMoney(rr.refund_amount, locale)}` : ''}
                        {rr.admin_note ? ` — ${rr.admin_note}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {(canPay || canCancel || canReturn) && <div className="orders-actions">
              {canCancel && <button type="button" className="orders-button is-danger" disabled={actionsDisabled} onClick={onCancel}>{cancelling ? <RefreshCw size={16} className="orders-spinning" aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}{cancelling ? t('Đang hủy...', 'Cancelling...') : t('Hủy đơn hàng', 'Cancel order')}</button>}
              {canReturn && <button type="button" className="orders-button is-secondary" disabled={actionsDisabled} onClick={() => onRequestReturn(current)}><RotateCcw size={16} aria-hidden="true" />{t('Đổi trả / Bảo hành', 'Return / Warranty')}</button>}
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

  const fetchOrders = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true); setError(null); setAuthRequired(false);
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
      if (!controller.signal.aborted) setError(failure.message || message('Không thể tải danh sách đơn hàng. Vui lòng thử lại.', 'Could not load your orders. Please try again.'));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { fetchOrders(); return () => listRequest.current?.abort(); }, [fetchOrders]);
  useEffect(() => {
    mounted.current = true;
    const requests = detailRequests.current;
    return () => { mounted.current = false; for (const controller of requests.values()) controller.abort(); };
  }, []);
  useEffect(() => { document.title = t('Đơn hàng của tôi - SportHub', 'My orders - SportHub'); }, [t]);

  const loadDetail = async orderId => {
    if (detailRequests.current.has(orderId)) return;
    const controller = new AbortController();
    detailRequests.current.set(orderId, controller);
    setDetailLoading(current => ({ ...current, [orderId]: true }));
    setDetailErrors(current => ({ ...current, [orderId]: null }));
    try {
      const response = await fetch(`/api/orders/${orderId}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: controller.signal });
      const payload = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok || payload?.success !== true || !payload?.data) throw new Error(payload?.message || '');
      setOrderDetails(current => ({ ...current, [orderId]: payload.data }));
    } catch (failure) {
      if (!controller.signal.aborted) setDetailErrors(current => ({ ...current, [orderId]: failure.message || message('Không thể tải chi tiết đơn hàng. Vui lòng thử lại.', 'Could not load order details. Please try again.') }));
    } finally {
      if (detailRequests.current.get(orderId) === controller) detailRequests.current.delete(orderId);
      if (!controller.signal.aborted) setDetailLoading(current => ({ ...current, [orderId]: false }));
    }
  };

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
                : <><div className="orders-list">{orders.map(order => <OrderCard key={order.order_id} order={order} expanded={expandedOrderId === order.order_id} detail={orderDetails[order.order_id]} detailLoading={detailLoading[order.order_id]} detailError={detailErrors[order.order_id]} cancelling={cancellingId === order.order_id} actionsDisabled={cancellingId !== null} onToggle={() => { const expand = expandedOrderId !== order.order_id; setExpandedOrderId(expand ? order.order_id : null); if (expand && !orderDetails[order.order_id]) loadDetail(order.order_id); }} onRetry={() => loadDetail(order.order_id)} onCancel={() => handleCancelOrder(orderDetails[order.order_id] || order)} onPay={setQrModalOrder} onRequestReturn={setReturnModalOrder} />)}</div>
                  <div className="orders-pagination"><span>{t('Hiển thị {from}–{to} trong {total} đơn hàng', 'Showing {from}–{to} of {total} orders', { from: (page - 1) * PAGE_SIZE + 1, to: Math.min(page * PAGE_SIZE, pagination.total), total: pagination.total })}</span><div><button type="button" className="orders-icon-button" disabled={page <= 1 || cancellingId !== null} onClick={() => { setPage(current => current - 1); invalidateDetails(); }} aria-label={t('Trang trước', 'Previous page')}><ChevronLeft size={18} /></button><span>{page} / {pagination.total_pages}</span><button type="button" className="orders-icon-button" disabled={page >= pagination.total_pages || cancellingId !== null} onClick={() => { setPage(current => current + 1); invalidateDetails(); }} aria-label={t('Trang sau', 'Next page')}><ChevronRight size={18} /></button></div></div></>}
        <p className="orders-footer-note"><ShieldCheck size={15} aria-hidden="true" />{t('Trạng thái thanh toán được cập nhật khi giao dịch được xác nhận.', 'Payment status updates when your transaction is confirmed.')}</p>
      </div>
      {qrModalOrder && <PaymentModal order={qrModalOrder} onClose={closePayment} fallbackFocusRef={headingRef} />}
      {returnModalOrder && (
        <ReturnRequestModal
          order={returnModalOrder}
          onClose={() => setReturnModalOrder(null)}
          onSubmitted={() => {
            if (returnModalOrder?.order_id) {
              loadDetail(returnModalOrder.order_id);
            }
          }}
        />
      )}
    </main>
    <Footer /><ChatBox />
  </>;
}
