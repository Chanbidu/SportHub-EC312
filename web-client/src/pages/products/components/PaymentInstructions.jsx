import React, { useEffect, useRef, useState } from 'react';

export async function openVnpay(orderId) {
  const res = await fetch('/api/checkout', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ order_id: orderId, payment_method: 'vnpay' }),
  });
  const data = await res.json();
  if (!res.ok || data?.success !== true || !data.data?.payment_url) {
    throw new Error(data?.message || 'Chưa tạo được thanh toán VNPAY. Bạn có thể thử lại với đơn này.');
  }
  const url = new URL(data.data.payment_url);
  if (url.protocol !== 'https:') throw new Error('Địa chỉ cổng thanh toán không hợp lệ.');
  window.location.assign(url.href);
}

export default function PaymentInstructions({ order, initialError = '' }) {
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
      if (!res.ok || !data.success) throw new Error(data.message || 'Chưa kiểm tra được thanh toán.');
      setCurrent(data.data);
      setMessage(data.data.payment_status === 'paid' ? 'Shop đã xác nhận thanh toán.' : 'Trạng thái đã được cập nhật. Nếu bạn vừa chuyển khoản, vui lòng chờ shop đối soát.');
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
  const settled = ['paid', 'refunded', 'partially_refunded'].includes(current.payment_status);
  const payable = !settled && ['pending', 'confirmed'].includes(current.status || 'pending');
  const transfer = ['vietqr', 'qr', 'bank_transfer'].includes(current.payment_method);
  const labels = { paid: 'Đã thanh toán', refunded: 'Đã hoàn tiền', partially_refunded: 'Đã hoàn tiền một phần', unpaid: 'Chưa thanh toán', pending: 'Chờ xác nhận', failed: 'Chưa thanh toán thành công' };
  const money = new Intl.NumberFormat('vi-VN').format(Number(current.total_amount || 0));
  const qr = bank ? `https://img.vietqr.io/image/${bank.bin}-${bank.account}-compact2.png?amount=${Math.round(Number(current.total_amount))}&addInfo=${encodeURIComponent(current.order_number)}&accountName=${encodeURIComponent(bank.account_name)}` : null;
  return <section className="zosan-payment-panel" aria-label="Thanh toán đơn hàng">
    <div className="summary-row"><span>Trạng thái thanh toán</span><strong>{labels[current.payment_status] || 'Chờ xác nhận'}</strong></div>
    {message && <p role="status" className="zosan-payment-message">{message}</p>}
    {payable && current.payment_method === 'vnpay' && <>
      <p>Thanh toán {money}đ qua VNPAY. Kết quả sẽ được hệ thống xác minh sau khi bạn quay lại shop.</p>
      <button type="button" className="zosan-btn-primary" disabled={busy} onClick={pay}>{busy ? 'Đang xử lý…' : 'Thanh toán qua VNPAY'}</button>
    </>}
    {payable && transfer && (bankLoading ? <p>Đang tải thông tin chuyển khoản…</p> : bank ? <>
      <div className="vietqr-content-grid">
        <div className="vietqr-qr-wrapper"><img className="vietqr-qr-img" src={qr} alt={`Chuyển khoản cho đơn ${current.order_number}`} /></div>
        <div className="vietqr-info-table">
          {[["Ngân hàng", bank.bank_name], ["Tài khoản", bank.account], ["Chủ tài khoản", bank.account_name], ["Số tiền", `${money}đ`], ["Nội dung", current.order_number]].map(([label,value]) => <div className="summary-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
      </div>
      <p>Chuyển đúng số tiền và nội dung. Shop xác nhận sau khi đối soát; nút kiểm tra bên dưới chỉ đọc trạng thái đơn hàng.</p>
    </> : <p>Shop chưa cung cấp thông tin chuyển khoản. Vui lòng liên hệ shop, không chuyển tiền vào tài khoản khác.</p>)}
    {!settled && current.payment_method === 'cod' && <p>Bạn thanh toán khi nhận hàng.</p>}
    {!payable && !settled && <p>Đơn hàng hiện không cho phép thanh toán thêm.</p>}
    <button type="button" className="zosan-btn-secondary" disabled={busy} onClick={check}>{busy ? 'Đang kiểm tra…' : 'Kiểm tra trạng thái thanh toán'}</button>
  </section>;
}
