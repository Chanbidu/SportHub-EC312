import assert from 'node:assert/strict';
import test from 'node:test';
import { courtPaymentOutcome, normalizeCourtQuote, parseCourtSelection, sandboxCourtPaymentUrl } from './court-checkout.js';

test('slot selection preserves minutes and rejects invalid dates or durations', () => {
  const selection = parseCourtSelection('court_id=2&date=2026-10-26&start_time=16%3A30&duration_hours=2');
  assert.equal(selection.endTime, '18:30');
  for (const query of [
    'court_id=2&date=2026-02-30&start_time=16:00',
    'court_id=2&date=2026-10-26&start_time=16:00&duration_hours=1.5',
    'court_id=2&date=2026-10-26&start_time=23:30&duration_hours=2',
    'court_id=-2&date=2026-10-26&start_time=16:00',
  ]) assert.equal(parseCourtSelection(query), null);
});

test('only a reconciled server quote may be submitted as a booking price', () => {
  const quote = { currency: 'VND', amount: '300000', available: true, breakdown: [
    { amount: 100000, price_per_hour: 100000 }, { amount: 200000, price_per_hour: 200000 },
  ] };
  assert.equal(normalizeCourtQuote(quote).amount, 300000);
  assert.equal(normalizeCourtQuote({ ...quote, amount: 200000 }), null);
  assert.equal(normalizeCourtQuote({ ...quote, amount: Infinity }), null);
  assert.equal(normalizeCourtQuote({ ...quote, currency: 'USD' }), null);
  assert.equal(normalizeCourtQuote({ ...quote, breakdown: [{ amount: null, price_per_hour: 100000 }, { amount: 300000, price_per_hour: 200000 }] }), null);
  assert.equal(normalizeCourtQuote({ ...quote, available: 'true' }).available, false);
});

test('checkout redirects only to the HTTPS VNPay sandbox payment page', () => {
  assert.ok(sandboxCourtPaymentUrl('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_Amount=100000'));
  assert.ok(sandboxCourtPaymentUrl('https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?vnp_Amount=100000'));
  for (const url of [
    'https://sandbox.vnpayment.vn.attacker.example/paymentv2/vpcpay.html',
    'https://sandbox.vnpaytest.vn.attacker.example/paymentv2/vpcpay.html',
    'http://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    'http://sandbox.vnpaytest.vn/paymentv2/vpcpay.html',
    'https://sandbox.vnpayment.vn@attacker.example/paymentv2/vpcpay.html',
    'https://sandbox.vnpayment.vn/paymentv2/../other', 'javascript:alert(1)', '/payment-result',
  ]) assert.equal(sandboxCourtPaymentUrl(url), null);
});

test('success query strings and accepted callbacks cannot mark a booking paid', () => {
  assert.equal(courtPaymentOutcome({ vnp_ResponseCode: '00', success: true }), 'pending');
  assert.equal(courtPaymentOutcome({ payment_status: 'pending', booking_status: 'confirmed' }), 'pending');
  assert.equal(courtPaymentOutcome({ payment_status: 'paid', booking_status: 'confirmed' }), 'paid');
  assert.equal(courtPaymentOutcome({ payment_status: 'paid', booking_status: 'expired' }), 'review');
  assert.equal(courtPaymentOutcome({ payment_status: 'needs_review', booking_status: 'cancelled' }), 'review');
  assert.equal(courtPaymentOutcome({ payment_status: 'failed', booking_status: 'pending' }), 'failed');
});
