export const courtMoney = value => new Intl.NumberFormat('vi-VN', {
  style: 'currency', currency: 'VND', maximumFractionDigits: 0,
}).format(value);

/** URL parameters select a slot, never its price or payment outcome. */
export function parseCourtSelection(query) {
  const params = new URLSearchParams(query);
  const courtId = Number(params.get('court_id'));
  const date = params.get('date') || '';
  const startTime = params.get('start_time') || '';
  const durationHours = Number(params.get('duration_hours') || 1);
  if (!Number.isSafeInteger(courtId) || courtId <= 0
    || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
    || !Number.isInteger(durationHours) || durationHours < 1 || durationHours > 12) return null;
  const calendarDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return null;
  const endMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3)) + durationHours * 60;
  if (endMinutes > 24 * 60) return null;
  return {
    courtId, date, startTime, durationHours,
    endTime: `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`,
  };
}

export function normalizeCourtQuote(data) {
  if (!data || data.currency !== 'VND' || !Array.isArray(data.breakdown) || !data.breakdown.length) return null;
  const number = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) ? Number(value) : NaN;
  const amount = number(data.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const breakdown = data.breakdown.map(row => ({ ...row, amount: number(row?.amount), price_per_hour: number(row?.price_per_hour) }));
  if (breakdown.some(row => !Number.isSafeInteger(row.amount) || row.amount < 0
    || !Number.isSafeInteger(row.price_per_hour) || row.price_per_hour <= 0)
    || breakdown.reduce((sum, row) => sum + row.amount, 0) !== amount) return null;
  return { ...data, amount, breakdown, available: data.available === true };
}

/** Only the configured test gateway may receive a checkout redirect. */
export function sandboxCourtPaymentUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const allowedOrigin = url.origin === 'https://sandbox.vnpayment.vn' || url.origin === 'https://sandbox.vnpaytest.vn';
    return allowedOrigin && !url.username && !url.password
      && url.pathname === '/paymentv2/vpcpay.html' ? url.href : null;
  } catch { return null; }
}

/** Input must be a server-verified payment report, never VNPay query parameters. */
export function courtPaymentOutcome(report) {
  if (!report || typeof report !== 'object') return 'pending';
  const payment = report.payment_status || report.status;
  const booking = report.booking_status;
  if (payment === 'needs_review') return 'review';
  if (payment === 'paid') return ['confirmed', 'checked_in', 'completed'].includes(booking) ? 'paid' : 'review';
  if (['failed', 'cancelled', 'expired'].includes(payment) || ['cancelled', 'expired'].includes(booking)) return 'failed';
  return 'pending';
}

export async function courtApi(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'include', cache: 'no-store', ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error('Không đọc được phản hồi từ máy chủ. Vui lòng thử lại.'); }
  if (!response.ok || payload?.success !== true) {
    const error = new Error(payload?.message || 'Không thể xử lý yêu cầu lúc này.');
    error.status = response.status;
    error.data = payload?.data;
    throw error;
  }
  return payload.data;
}
