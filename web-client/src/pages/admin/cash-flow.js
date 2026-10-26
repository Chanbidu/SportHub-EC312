export const CASH_FLOW_SOURCES = ['all', 'products', 'courts', 'court_cash', 'court_vnpay', 'court_transfer'];
export const CASH_FLOW_GROUPS = ['day', 'week', 'month'];
export const CASH_FLOW_MONEY_KEYS = ['productPayments', 'courtCash', 'courtVnpay', 'courtTransfer', 'totalPayments', 'refunds', 'netCashFlow'];

function dateNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : NaN;
}

/** Validate calendar dates before sending a filter; return a user-facing error code. */
export function cashFlowFilterError(filters) {
  const from = dateNumber(filters?.from_date);
  const to = dateNumber(filters?.to_date);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 'invalid_date';
  if (from > to) return 'date_order';
  if ((to - from) / 86_400_000 >= 366) return 'date_range';
  if (!CASH_FLOW_GROUPS.includes(filters.group_by) || !CASH_FLOW_SOURCES.includes(filters.source)) return 'invalid_filter';
  return '';
}

export function defaultCashFlowFilters(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const start = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 12, 1));
  return { from_date: start.toISOString().slice(0, 10), to_date: `${parts.year}-${parts.month}-${parts.day}`, group_by: 'month', source: 'all' };
}

const moneyValue = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '')
  && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= Number.MAX_SAFE_INTEGER ? Number(value) : NaN;
const approximately = (a, b) => Math.abs(a - b) <= 0.021;

function normalizeMoney(row) {
  if (!row || typeof row !== 'object') return null;
  const result = Object.fromEntries(CASH_FLOW_MONEY_KEYS.map(key => [key, moneyValue(row[key])]));
  if (!Object.values(result).every(Number.isFinite)
    || CASH_FLOW_MONEY_KEYS.some(key => key !== 'netCashFlow' && result[key] < 0)
    || !approximately(result.totalPayments, result.productPayments + result.courtCash + result.courtVnpay + result.courtTransfer)
    || !approximately(result.netCashFlow, result.totalPayments - result.refunds)) return null;
  return result;
}

/** Reject product-cohort reports or inconsistent money instead of drawing invented receipts. */
export function normalizeCashFlow(report, requestedFilters) {
  if (!report || report.scope !== 'all_customers' || report.currency !== 'VND'
    || report.timezone !== 'Asia/Ho_Chi_Minh' || report.basis !== 'cash_event_date'
    || cashFlowFilterError(report.filters) || !Array.isArray(report.buckets) || report.buckets.length < 1
    || report.buckets.length > 366 || !report.demoRefunds || report.demoRefunds.excluded !== true) return null;
  if (requestedFilters && Object.keys(requestedFilters).some(key => report.filters[key] !== requestedFilters[key])) return null;
  const buckets = [];
  let previous = '';
  for (const row of report.buckets) {
    const normalized = normalizeMoney(row);
    if (!normalized || !Number.isFinite(dateNumber(row.periodStart)) || !Number.isFinite(dateNumber(row.periodEnd))
      || row.periodStart > row.periodEnd || previous && dateNumber(row.periodStart) - dateNumber(previous) !== 86_400_000) return null;
    previous = row.periodEnd;
    buckets.push({ ...normalized, periodStart: row.periodStart, periodEnd: row.periodEnd });
  }
  if (buckets[0].periodStart !== report.filters.from_date || buckets.at(-1).periodEnd !== report.filters.to_date) return null;
  const totals = normalizeMoney(report.totals);
  if (!totals || CASH_FLOW_MONEY_KEYS.some(key => !approximately(totals[key], buckets.reduce((sum, row) => sum + row[key], 0)))) return null;
  const demoAmount = moneyValue(report.demoRefunds.amount);
  const demoCount = moneyValue(report.demoRefunds.count);
  if (!Number.isFinite(demoAmount) || demoAmount < 0 || !Number.isInteger(demoCount) || demoCount < 0) return null;
  const reviewAmount = moneyValue(report.reviewPayments?.amount ?? 0);
  const reviewCount = moneyValue(report.reviewPayments?.count ?? 0);
  if (!Number.isFinite(reviewAmount) || reviewAmount < 0 || !Number.isInteger(reviewCount) || reviewCount < 0) return null;
  return {
    ...report, buckets, totals,
    demoRefunds: { amount: demoAmount, count: demoCount, excluded: true },
    reviewPayments: { amount: reviewAmount, count: reviewCount },
    limitations: Array.isArray(report.limitations) ? report.limitations.filter(item => typeof item === 'string') : [],
  };
}
