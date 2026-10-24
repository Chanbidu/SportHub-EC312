import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSalesPerformance } from './dashboard-sales.js';

const report = () => ({
  scope: 'all_customers', currency: 'VND', basis: 'payment_month',
  months: Array.from({ length: 12 }, (_, index) => ({
    yearMonth: `${index < 2 ? 2025 : 2026}-${String(index < 2 ? index + 11 : index - 1).padStart(2, '0')}`,
    paidRevenue: 0, refunds: 0, netRevenue: 0, orders: 0,
  })),
});

test('a full refund remains visible as paid sales and refunds even when net revenue is zero', () => {
  const input = report();
  input.months[11] = { yearMonth: '2026-10', paidRevenue: '250000', refunds: '250000', netRevenue: '0', orders: '2' };
  const result = normalizeSalesPerformance(input);
  assert.deepEqual(result.months[11], { yearMonth: '2026-10', paidRevenue: 250000, refunds: 250000, netRevenue: 0, orders: 2 });
  assert.equal(result.months.length, 12);
});

test('reject legacy data instead of inventing a paid or refund breakdown', () => {
  assert.equal(normalizeSalesPerformance(null), null);
  assert.equal(normalizeSalesPerformance({ revenueData: [{ revenue: 200 }] }), null);
  assert.equal(normalizeSalesPerformance({ ...report(), scope: 'current_user' }), null);
});

test('invalid or inconsistent money cannot produce a misleading chart', () => {
  for (const values of [
    { paidRevenue: 100, refunds: 20, netRevenue: 100 },
    { paidRevenue: 100, refunds: 200, netRevenue: -100 },
    { paidRevenue: null }, { refunds: undefined }, { netRevenue: Infinity },
    { paidRevenue: -10 }, { orders: 1.5 },
  ]) {
    const input = report();
    Object.assign(input.months[5], values);
    assert.equal(normalizeSalesPerformance(input), null);
  }
});

test('sort actual months and reject duplicate, missing or malformed months', () => {
  const input = report();
  assert.equal(normalizeSalesPerformance({ ...input, months: [...input.months].reverse() }).months[0].yearMonth, '2025-11');
  assert.equal(normalizeSalesPerformance({ ...input, months: input.months.slice(1) }), null);
  input.months[5].yearMonth = input.months[4].yearMonth;
  assert.equal(normalizeSalesPerformance(input), null);
  input.months[5].yearMonth = '2026-13';
  assert.equal(normalizeSalesPerformance(input), null);
  input.months[5].yearMonth = '2027-04';
  assert.equal(normalizeSalesPerformance(input), null);
});
