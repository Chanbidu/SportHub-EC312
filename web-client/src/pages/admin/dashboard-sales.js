/** Accept only the all-customer payment-cohort report, never substitute legacy revenue. */
export function normalizeSalesPerformance(report) {
  if (!report || report.scope !== 'all_customers' || report.currency !== 'VND'
    || report.basis !== 'payment_month' || !Array.isArray(report.months) || report.months.length !== 12) return null;

  const months = [];
  const seen = new Set();
  const amount = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
    && Number.isFinite(Number(value)) ? Number(value) : NaN;

  for (const row of report.months) {
    if (!row || !/^\d{4}-(0[1-9]|1[0-2])$/.test(row.yearMonth) || seen.has(row.yearMonth)) return null;
    const paidRevenue = amount(row.paidRevenue);
    const refunds = amount(row.refunds);
    const netRevenue = amount(row.netRevenue);
    const orders = amount(row.orders);
    if (![paidRevenue, refunds, netRevenue, orders].every(Number.isFinite)
      || paidRevenue < 0 || refunds < 0 || refunds > paidRevenue || netRevenue < 0
      || orders < 0 || !Number.isInteger(orders)
      || Math.abs(netRevenue - (paidRevenue - refunds)) > 0.011) return null;
    seen.add(row.yearMonth);
    months.push({ yearMonth: row.yearMonth, paidRevenue, refunds, netRevenue, orders });
  }

  months.sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
  for (let index = 1; index < months.length; index++) {
    const [year, month] = months[index - 1].yearMonth.split('-').map(Number);
    const expected = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
    if (months[index].yearMonth !== expected) return null;
  }

  return {
    scope: report.scope,
    currency: report.currency,
    basis: report.basis,
    months,
    legacyPaymentDateCount: Math.max(0, Number(report.legacyPaymentDateCount) || 0),
  };
}
