export const COURT_BOOKINGS_CHANGE_EVENT = 'zosan:court-bookings-change';

function dateTime(value) {
  if (typeof value !== 'string' || !value) return NaN;
  const raw = value.replace(' ', 'T');
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}+07:00`);
}

/** One upcoming, confirmed reservation counts once, independent of product quantity. */
export function activeCartBookings(rows, now = Date.now()) {
  if (!Array.isArray(rows) || !Number.isFinite(now)) return [];
  const unique = new Map();
  for (const row of rows) {
    if (!row || !(typeof row.booking_id === 'number' || typeof row.booking_id === 'string' && /^[1-9]\d*$/.test(row.booking_id))) continue;
    const id = Number(row.booking_id);
    const start = dateTime(row.start_time);
    const end = dateTime(row.end_time);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isFinite(start) || !Number.isFinite(end)
      || end <= start || end <= now || !['confirmed', 'checked_in'].includes(row.status)) continue;
    const paid = row.payment_status === 'paid';
    const cashUnpaid = row.status === 'confirmed' && row.payment_method === 'cash' && ['unpaid', 'pending'].includes(row.payment_status);
    if (!paid && !cashUnpaid) continue;
    const rawAmount = row.amount ?? row.quoted_amount;
    const amount = (typeof rawAmount === 'number' || typeof rawAmount === 'string' && rawAmount.trim() !== '') ? Number(rawAmount) : NaN;
    unique.set(id, { ...row, booking_id: id, amount: Number.isFinite(amount) && amount >= 0 ? amount : null });
  }
  return [...unique.values()].sort((left, right) => dateTime(left.start_time) - dateTime(right.start_time) || left.booking_id - right.booking_id);
}

export function combinedCartCounts(productQuantity, bookings) {
  const quantity = Number(productQuantity);
  const productCount = Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0;
  const bookingCount = Array.isArray(bookings) ? bookings.length : 0;
  return { productCount, bookingCount, totalCount: productCount + bookingCount };
}
