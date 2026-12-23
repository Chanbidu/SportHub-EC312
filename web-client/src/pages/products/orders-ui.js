import { useCallback, useSyncExternalStore } from 'react';
import { getLanguage } from '../../i18n/index.js';

function subscribeLanguage(notify) {
  const onStorage = event => {
    if (event.key === 'zosan_language' || event.key === null) notify();
  };
  window.addEventListener('zosan:language-change', notify);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('zosan:language-change', notify);
    window.removeEventListener('storage', onStorage);
  };
}

export function useOrderLocale() {
  const language = useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
  const t = useCallback((vi, en, params) => {
    if (vi && typeof vi === 'object') return interpolate(language === 'en' ? vi.en ?? vi.vi : vi.vi, vi.params);
    return interpolate(language === 'en' ? en ?? vi : vi, params);
  }, [language]);
  return { language, locale: language === 'en' ? 'en-US' : 'vi-VN', t };
}

function interpolate(value, params) {
  if (typeof value !== 'string' || !params) return value;
  return value.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(params, key) ? String(params[key]) : match);
}

export function formatOrderMoney(value, locale = 'vi-VN') {
  const amount = Number(value);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatOrderDate(value, locale = 'vi-VN') {
  if (!value) return '—';
  const raw = String(value).trim();
  // MySQL TIMESTAMP values from /api/orders are serialized from a UTC session.
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T00:00:00+07:00`
    : /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(raw)
      ? `${raw.replace(' ', 'T')}Z`
      : /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
        ? raw.replace(' ', 'T')
        : `${raw.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(locale, {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: 'short', year: 'numeric',
  });
}

export function getOrderStatus(status, t) {
  const statuses = {
    pending: [t('Chờ xác nhận', 'Awaiting confirmation'), 'warning'],
    confirmed: [t('Đã xác nhận', 'Confirmed'), 'info'],
    processing: [t('Đang xử lý', 'Processing'), 'info'],
    packing: [t('Đang đóng gói', 'Packing'), 'info'],
    shipping: [t('Đang giao hàng', 'Shipping'), 'violet'],
    delivered: [t('Đã giao hàng', 'Delivered'), 'success'],
    completed: [t('Đã hoàn thành', 'Completed'), 'success'],
    cancelled: [t('Đã hủy', 'Cancelled'), 'danger'],
    refunded: [t('Đã hoàn tiền', 'Refunded'), 'muted'],
    failed: [t('Không thành công', 'Failed'), 'danger'],
  };
  const [label, tone] = statuses[status] || [status || t('Chưa cập nhật', 'Not available'), 'muted'];
  return { label, tone };
}

export function getOrderPaymentStatus(status, t) {
  const statuses = {
    paid: [t('Đã thanh toán', 'Paid'), 'success'],
    pending: [t('Chờ xác nhận thanh toán', 'Payment pending'), 'warning'],
    unpaid: [t('Chưa thanh toán', 'Unpaid'), 'warning'],
    failed: [t('Thanh toán chưa thành công', 'Payment failed'), 'danger'],
    partially_refunded: [t('Đã hoàn tiền một phần', 'Partially refunded'), 'muted'],
    refunded: [t('Đã hoàn tiền', 'Refunded'), 'muted'],
  };
  const [label, tone] = statuses[status] || [status || t('Chưa cập nhật', 'Not available'), 'muted'];
  return { label, tone };
}

export function getOrderActions(order) {
  const editable = ['pending', 'confirmed'].includes(order.status);
  const settled = ['paid', 'refunded', 'partially_refunded'].includes(order.payment_status);
  return {
    canCancel: editable && !settled,
    canPay: editable && ['unpaid', 'pending', 'failed'].includes(order.payment_status)
      && ['vnpay', 'vietqr', 'qr', 'bank_transfer'].includes(order.payment_method),
  };
}

export function orderMessage(value, t) {
  if (typeof value !== 'string') return t(value);
  const messages = {
    'Vui lòng đăng nhập': 'Please sign in.',
    'Không tìm thấy đơn hàng': 'Order not found.',
    'Mã đơn hàng không hợp lệ': 'Invalid order ID.',
    'Không thể hủy đơn hàng ở trạng thái này': 'This order can no longer be cancelled.',
    'Chưa tạo được thanh toán VNPAY. Bạn có thể thử lại với đơn này.': 'Could not start VNPAY payment. Please try again for this order.',
    'Địa chỉ cổng thanh toán không hợp lệ.': 'The payment gateway address is invalid.',
    'Chưa kiểm tra được thanh toán.': 'Could not check payment status.',
    'Failed to fetch': 'Could not connect to the server. Please try again.',
  };
  if (value === 'Failed to fetch') return t('Không thể kết nối máy chủ. Vui lòng thử lại.', messages[value]);
  const original = Object.entries(messages).find(([, english]) => english === value);
  if (original) return t(original[0], original[1]);
  if (value === 'Unable to check the payment status.') return t('Chưa kiểm tra được thanh toán.', value);
  return t(value, messages[value]);
}
