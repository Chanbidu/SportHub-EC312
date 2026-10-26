import assert from 'node:assert/strict';
import test from 'node:test';
import { cashFlowFilterError, defaultCashFlowFilters, normalizeCashFlow } from './cash-flow.js';

const amounts = overrides => ({
  productPayments: 0, courtCash: 0, courtVnpay: 0, courtTransfer: 0, totalPayments: 0, refunds: 0, netCashFlow: 0,
  ...overrides,
});
const report = () => ({
  scope: 'all_customers', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh', basis: 'cash_event_date',
  filters: { from_date: '2026-10-25', to_date: '2026-10-26', group_by: 'day', source: 'all' },
  buckets: [
    { periodStart: '2026-10-25', periodEnd: '2026-10-25', ...amounts({ courtCash: 200000, courtVnpay: 300000, totalPayments: 500000, netCashFlow: 500000 }) },
    { periodStart: '2026-10-26', periodEnd: '2026-10-26', ...amounts({ refunds: 300000, netCashFlow: -300000 }) },
  ],
  totals: amounts({ courtCash: 200000, courtVnpay: 300000, totalPayments: 500000, refunds: 300000, netCashFlow: 200000 }),
  demoRefunds: { amount: 100000, count: 1, excluded: true },
});

test('a later refund can produce negative daily cash flow without changing the original receipt', () => {
  const result = normalizeCashFlow(report());
  assert.equal(result.buckets[0].netCashFlow, 500000);
  assert.equal(result.buckets[1].netCashFlow, -300000);
  assert.equal(result.totals.netCashFlow, 200000);
  assert.equal(result.demoRefunds.amount, 100000);
});

test('do not draw legacy sales cohorts, stale filters, paid liabilities or inconsistent totals', () => {
  assert.equal(normalizeCashFlow({ ...report(), basis: 'payment_month' }), null);
  assert.equal(normalizeCashFlow(report(), { ...report().filters, source: 'court_cash' }), null);
  for (const change of [
    { refunds: 400000 }, { netCashFlow: 0 }, { courtCash: true }, { courtVnpay: null },
    { totalPayments: Infinity }, { refunds: -1 }, { productPayments: '' },
  ]) {
    const input = report();
    Object.assign(input.totals, change);
    assert.equal(normalizeCashFlow(input), null);
  }
  assert.equal(normalizeCashFlow({ ...report(), demoRefunds: { amount: 1, count: 1, excluded: false } }), null);
});

test('require continuous valid event dates and finite refund metadata', () => {
  const input = report();
  input.buckets[1].periodStart = '2026-10-27';
  input.buckets[1].periodEnd = '2026-10-27';
  assert.equal(normalizeCashFlow(input), null);
  const invalidDate = report();
  invalidDate.buckets[0].periodStart = '2026-02-30';
  assert.equal(normalizeCashFlow(invalidDate), null);
  assert.equal(normalizeCashFlow({ ...report(), buckets: [] }), null);
  assert.equal(normalizeCashFlow({ ...report(), reviewPayments: { count: 1, amount: Infinity } }), null);
  assert.equal(normalizeCashFlow({ ...report(), demoRefunds: { count: 1.5, amount: 1, excluded: true } }), null);
});

test('calendar, range and source filters match server limits and Vietnam dates', () => {
  assert.equal(cashFlowFilterError(report().filters), '');
  assert.equal(cashFlowFilterError({ ...report().filters, from_date: '2026-02-30' }), 'invalid_date');
  assert.equal(cashFlowFilterError({ ...report().filters, from_date: '2026-10-27' }), 'date_order');
  assert.equal(cashFlowFilterError({ ...report().filters, from_date: '2025-10-25', to_date: '2026-10-26' }), 'date_range');
  assert.equal(cashFlowFilterError({ ...report().filters, from_date: '2025-10-26', to_date: '2026-10-26' }), '');
  assert.equal(cashFlowFilterError({ ...report().filters, source: 'unpaid' }), 'invalid_filter');
  assert.deepEqual(defaultCashFlowFilters(new Date('2026-10-25T18:00:00Z')), {
    from_date: '2025-11-01', to_date: '2026-10-26', group_by: 'month', source: 'all',
  });
});
