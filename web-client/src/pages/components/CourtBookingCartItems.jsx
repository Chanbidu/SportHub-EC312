import { CalendarDays, ChevronRight } from 'lucide-react';

/** Court photos are display-only; reject executable or ambiguous URL schemes. */
function courtBookingCartImage(value) {
  if (typeof value !== 'string') return '';
  const image = value.trim();
  if (!image || [...image].some(character => character.charCodeAt(0) <= 32 || ['\\', '<', '>'].includes(character)) || image.startsWith('//')) return '';
  if (/^https?:\/\//i.test(image)) {
    try {
      const url = new URL(image);
      return url.username || url.password ? '' : url.href;
    } catch { return ''; }
  }
  if (image.includes(':')) return '';
  return image.startsWith('/') ? image : `/${image}`;
}

function courtDate(value) {
  if (typeof value !== 'string' || !value) return null;
  const raw = value.replace(' ', 'T');
  const parsed = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}+07:00`);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function bookingSchedule(booking, locale) {
  const start = courtDate(booking.start_time);
  const end = courtDate(booking.end_time);
  if (!start || !end) return '—';
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${date.format(start)} · ${time.format(start)} – ${time.format(end)}`;
}

function bookingAmount(value, locale) {
  const amount = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(amount) && amount >= 0
    ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount) : '—';
}

export default function CourtBookingCartItems({ bookings, language = 'vi', onSelect }) {
  if (!Array.isArray(bookings) || !bookings.length) return null;
  const english = language === 'en';
  const locale = english ? 'en-US' : 'vi-VN';
  const title = english ? 'Booked courts' : 'Lịch sân đã đặt';
  return <section className="zosan-cart-bookings" aria-label={title}>
    <div className="zosan-cart-preview-count zosan-cart-bookings-heading"><strong>{bookings.length}</strong><span>{english ? `court booking${bookings.length === 1 ? '' : 's'}` : 'lịch sân đã đặt'}</span></div>
    <div className="zosan-cart-booking-list">{bookings.map(booking => {
      const image = courtBookingCartImage(booking.image_url);
      const name = booking.court_name || (english ? 'Sports court' : 'Sân thể thao');
      const paid = booking.payment_status === 'paid';
      const method = booking.payment_method === 'cash' ? (english ? 'Cash at court' : 'Tiền mặt tại sân')
        : booking.payment_method === 'vnpay' ? 'VNPay' : (english ? 'Bank transfer' : 'Chuyển khoản');
      const payment = paid ? (english ? 'Paid' : 'Đã thanh toán')
        : booking.payment_method === 'cash' ? (english ? 'Cash not collected' : 'Chưa thu tiền') : (english ? 'Unpaid' : 'Chưa thanh toán');
      return <button type="button" className="zosan-cart-preview-item zosan-cart-booking-item" key={booking.booking_id}
        onClick={() => onSelect?.(booking.booking_id)}
        aria-label={`${english ? 'View booked court details' : 'Xem chi tiết sân đã đặt'}: ${name}, #${booking.booking_id}`}>
        <span className="zosan-cart-preview-item-image zosan-cart-booking-image"><CalendarDays size={23} strokeWidth={1.5} aria-hidden="true" />
          {image && <img src={image} alt="" loading="lazy" onError={event => { event.currentTarget.style.display = 'none'; }} />}
        </span>
        <span className="zosan-cart-preview-item-info zosan-cart-booking-info">
          <strong>{name}</strong><small>#{booking.booking_id} · {bookingSchedule(booking, locale)}</small>
          <span className="zosan-cart-booking-payment"><b>{bookingAmount(booking.amount, locale)}</b><span className={paid ? 'is-paid' : 'is-unpaid'}>{method} · {payment}</span></span>
        </span>
        <ChevronRight className="zosan-cart-booking-arrow" size={15} aria-hidden="true" />
      </button>;
    })}</div>
  </section>;
}
