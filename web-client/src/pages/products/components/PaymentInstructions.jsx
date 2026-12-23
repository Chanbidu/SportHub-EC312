import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, RefreshCw } from 'lucide-react';
import { tr as translate, useLanguage } from '../../../i18n';
import { formatOrderMoney, getOrderPaymentStatus, orderMessage } from '../orders-ui.js';
import './payment-instructions.css';

export async function openVnpay(orderId) {
  const res = await fetch('/api/checkout', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ order_id: orderId, payment_method: 'vnpay' }),
  });
  const data = await res.json();
  if (!res.ok || data?.success !== true || !data.data?.payment_url) {
    throw new Error(
      data?.message ||
        translate(
          'Chưa tạo được thanh toán VNPAY. Bạn có thể thử lại với đơn này.',
          'Could not start VNPAY payment. Please try again for this order.'
        )
    );
  }
  const url = new URL(data.data.payment_url);
  if (url.protocol !== 'https:') {
    throw new Error(
      translate(
        'Địa chỉ cổng thanh toán không hợp lệ.',
        'The payment gateway address is invalid.'
      )
    );
  }
  window.location.assign(url.href);
}

export default function PaymentInstructions({ order, initialError = '' }) {
  const { locale, tr } = useLanguage();
  const [current, setCurrent] = useState(order);
  const [bank, setBank] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialError);
  const [bankLoading, setBankLoading] = useState(true);
  const inFlight = useRef(false);
  useEffect(() => { if (initialError) setMessage(initialError); }, [initialError]);
  useEffect(() => {
    let active = true;
    fetch('/api/checkout/payment-options', { credentials: 'include', cache: 'no-store' })
      .then(res => res.json()).then(data => { if (active) setBank(data?.success ? data.data?.bank_transfer : null); })
      .catch(() => {}).finally(() => { if (active) setBankLoading(false); });
    return () => { active = false; };
  }, []);
  const check = async () => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.order_id}`, { credentials: 'include', cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || tr('Chưa kiểm tra được thanh toán.', 'Unable to check the payment status.'));
      setCurrent(data.data);
      setMessage(data.data.payment_status === 'paid' ? { kind: 'paid' } : { kind: 'updated' });
    } catch (error) { setMessage(error.message); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const pay = async () => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMessage('');
    try { await openVnpay(current.order_id); }
    catch (error) { setMessage(error.message); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const renderMessage = (msg) => {
    if (!msg) return '';
    if (typeof msg === 'string') return orderMessage(msg, tr);
    if (msg.kind === 'paid') {
      return tr('Shop đã xác nhận thanh toán.', 'The shop has confirmed your payment.');
    }
    if (msg.kind === 'updated') {
      return tr(
        'Trạng thái đã được cập nhật. Nếu bạn vừa chuyển khoản, vui lòng chờ shop đối soát.',
        'The status has been updated. If you just made a transfer, please allow time for the shop to verify it.'
      );
    }
    return tr(msg.vi || '', msg.en || msg.vi || '');
  };
  const settled = ['paid', 'refunded', 'partially_refunded'].includes(current.payment_status);
  const payable = !settled && ['pending', 'confirmed'].includes(current.status || 'pending');
  const transfer = ['vietqr', 'qr', 'bank_transfer'].includes(current.payment_method);
  const status = getOrderPaymentStatus(current.payment_status, tr);
  const money = formatOrderMoney(current.total_amount, locale);
  const qr = bank ? `https://img.vietqr.io/image/${bank.bin}-${bank.account}-compact2.png?amount=${Math.round(Number(current.total_amount))}&addInfo=${encodeURIComponent(current.order_number)}&accountName=${encodeURIComponent(bank.account_name)}` : null;
  return <section className="zosan-payment-panel" aria-label={tr('Thanh toán đơn hàng', 'Order payment')} aria-busy={busy}>
    <div className="payment-instructions-status">
      <span>{tr('Trạng thái thanh toán', 'Payment status')}</span>
      <strong className={`payment-instructions-badge is-${status.tone}`}>{status.label}</strong>
    </div>
    {message && <p role="status" className="zosan-payment-message">{renderMessage(message)}</p>}
    {payable && current.payment_method === 'vnpay' && <>
      <p>{tr('Thanh toán', 'Pay')} <strong>{money}</strong> {tr('qua VNPAY. Kết quả sẽ được hệ thống xác minh sau khi bạn quay lại shop.', 'via VNPAY. Your payment will be verified when you return to the shop.')}</p>
      <button type="button" className="zosan-btn-primary" disabled={busy} onClick={pay}>
        {busy ? <RefreshCw size={17} className="payment-instructions-spinner" aria-hidden="true" /> : <CreditCard size={17} aria-hidden="true" />}
        {busy ? tr('Đang xử lý…', 'Processing…') : tr('Thanh toán qua VNPAY', 'Pay with VNPAY')}
      </button>
    </>}
    {payable && transfer && (bankLoading ? <p role="status">{tr('Đang tải thông tin chuyển khoản…', 'Loading bank transfer details…')}</p> : bank ? <>
      <div className="vietqr-content-grid">
        <div className="vietqr-qr-wrapper"><img className="vietqr-qr-img" src={qr} alt={`${tr('Chuyển khoản cho đơn', 'Bank transfer for order')} ${current.order_number}`} /></div>
        <dl className="vietqr-info-table">
          {[[tr('Ngân hàng', 'Bank'), bank.bank_name], [tr('Tài khoản', 'Account number'), bank.account], [tr('Chủ tài khoản', 'Account holder'), bank.account_name], [tr('Số tiền', 'Amount'), money], [tr('Nội dung', 'Transfer reference'), current.order_number]].map(([label, value]) => <div className="payment-instructions-row" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
      <p>{tr('Chuyển đúng số tiền và nội dung. Shop xác nhận sau khi đối soát; nút kiểm tra bên dưới chỉ đọc trạng thái đơn hàng.', 'Use the exact amount and transfer reference. The shop will confirm payment after verification; the button below only checks the current order status.')}</p>
    </> : <p>{tr('Shop chưa cung cấp thông tin chuyển khoản. Vui lòng liên hệ shop, không chuyển tiền vào tài khoản khác.', 'Bank transfer details are not available. Please contact the shop and do not transfer to another account.')}</p>)}
    {!settled && current.payment_method === 'cod' && <p>{tr('Bạn thanh toán khi nhận hàng.', 'Pay when your order is delivered.')}</p>}
    {!payable && !settled && <p>{tr('Đơn hàng hiện không cho phép thanh toán thêm.', 'This order cannot accept further payments.')}</p>}
    <button type="button" className="zosan-btn-secondary" disabled={busy} onClick={check}>
      <RefreshCw size={17} className={busy ? 'payment-instructions-spinner' : undefined} aria-hidden="true" />
      {busy ? tr('Đang kiểm tra…', 'Checking…') : tr('Kiểm tra trạng thái thanh toán', 'Check payment status')}
    </button>
  </section>;
}
