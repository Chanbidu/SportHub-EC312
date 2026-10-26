import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCartBookings, combinedCartCounts } from './cart-bookings.js';

const now = Date.parse('2026-10-26T16:30:00+07:00');
const cash = { booking_id: 1, start_time: '2026-10-26 16:00:00', end_time: '2026-10-26 18:00:00', status: 'confirmed', payment_method: 'cash', payment_status: 'unpaid', amount: '220000.00' };

test('two products and one confirmed court produce three entries including a booking-only cart', () => {
  const bookings = activeCartBookings([cash], now);
  assert.deepEqual(combinedCartCounts(2, bookings), { productCount: 2, bookingCount: 1, totalCount: 3 });
  assert.deepEqual(combinedCartCounts(0, bookings), { productCount: 0, bookingCount: 1, totalCount: 1 });
  assert.equal(bookings[0].payment_status, 'unpaid');
  assert.equal(bookings[0].amount, 220000);
});

test('ongoing courts stay visible until the end and duplicate booking IDs count once', () => {
  const playing = { ...cash, booking_id: '2', status: 'checked_in', payment_status: 'paid' };
  assert.deepEqual(activeCartBookings([cash, { ...cash, booking_id: '1' }, playing], now).map(row => row.booking_id), [1, 2]);
  assert.equal(activeCartBookings([cash], Date.parse('2026-10-26T18:00:00+07:00')).length, 0);
  assert.equal(activeCartBookings([{ ...cash, payment_status: 'pending' }], now).length, 1);
});

test('pending, failed, reviewed or cancelled VNPay reservations never add a successful court entry', () => {
  const vnpay = { ...cash, payment_method: 'vnpay', payment_status: 'paid' };
  assert.equal(activeCartBookings([vnpay], now).length, 1);
  for (const payment_status of ['pending', 'unpaid', 'expired', 'failed', 'needs_review']) assert.equal(activeCartBookings([{ ...vnpay, payment_status }], now).length, 0);
  for (const status of ['pending', 'cancelled', 'expired', 'completed', 'no_show']) assert.equal(activeCartBookings([{ ...vnpay, status }], now).length, 0);
});

test('malformed IDs and times are excluded without inventing prices from null values', () => {
  for (const booking_id of [null, true, 0, -1, '1x', 1.5]) assert.equal(activeCartBookings([{ ...cash, booking_id }], now).length, 0);
  assert.equal(activeCartBookings([{ ...cash, end_time: 'invalid' }], now).length, 0);
  assert.equal(activeCartBookings([{ ...cash, end_time: cash.start_time }], now).length, 0);
  assert.equal(activeCartBookings([{ ...cash, amount: null }], now)[0].amount, null);
});
