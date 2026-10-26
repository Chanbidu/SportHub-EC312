import { courtPaymentOutcome } from './court-checkout.js';

export const COURT_BOOKING_NOTICE_EVENT = 'zosan:court-booking-confirmed';
const SEEN_KEY = 'zosan_court_booking_notices_seen';
const seen = new Set();

/** Accept a backend booking/payment report, never a gateway query string. */
export function courtBookingNotice(report) {
  if (!report || typeof report !== 'object') return null;
  const rawId = report.booking_id;
  if (!(typeof rawId === 'number' || typeof rawId === 'string' && /^[1-9]\d*$/.test(rawId))) return null;
  const bookingId = Number(rawId);
  if (!Number.isSafeInteger(bookingId) || bookingId < 1) return null;
  if (report.payment_method === 'cash' && report.status === 'confirmed'
    && ['unpaid', 'pending'].includes(report.payment_status)) {
    return { bookingId, kind: 'booking_confirmed' };
  }
  if (report.payment_method === 'vnpay' && courtPaymentOutcome(report) === 'paid') {
    return { bookingId, kind: 'booking_paid' };
  }
  return null;
}

/** Session storage remembers only displayed IDs; it never creates a notification. */
export function announceCourtBooking(report, target = typeof window === 'undefined' ? null : window) {
  const notice = courtBookingNotice(report);
  if (!notice || !target) return false;
  const key = `${notice.bookingId}:${notice.kind}`;
  if (seen.has(key)) return false;
  let stored = [];
  try {
    const parsed = JSON.parse(target.sessionStorage.getItem(SEEN_KEY) || '[]');
    if (Array.isArray(parsed)) stored = parsed.filter(value => typeof value === 'string').slice(-100);
  } catch { /* A blocked storage API must not interrupt checkout. */ }
  if (stored.includes(key)) { seen.add(key); return false; }
  target.dispatchEvent(new CustomEvent(COURT_BOOKING_NOTICE_EVENT, { detail: notice }));
  seen.add(key);
  if (seen.size > 100) seen.delete(seen.values().next().value);
  try { target.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...stored, key].slice(-100))); }
  catch { /* In-memory deduplication is sufficient when storage is unavailable. */ }
  return true;
}
