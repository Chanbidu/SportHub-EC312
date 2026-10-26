import assert from 'node:assert/strict';
import test from 'node:test';
import { announceCourtBooking, courtBookingNotice, COURT_BOOKING_NOTICE_EVENT } from './court-booking-notice.js';

test('cash confirmation produces a booking notice without claiming that cash was collected', () => {
  assert.deepEqual(courtBookingNotice({ booking_id: '12', payment_method: 'cash', status: 'confirmed', payment_status: 'unpaid' }), { bookingId: 12, kind: 'booking_confirmed' });
  assert.equal(courtBookingNotice({ booking_id: 12, payment_method: 'cash', status: 'pending', payment_status: 'unpaid' }), null);
});

test('only a server-verified VNPay payment with a confirmed usable booking produces a paid notice', () => {
  const report = { booking_id: 13, payment_method: 'vnpay', payment_status: 'paid', booking_status: 'confirmed' };
  assert.deepEqual(courtBookingNotice(report), { bookingId: 13, kind: 'booking_paid' });
  for (const payment_status of ['pending', 'expired', 'failed', 'needs_review']) {
    assert.equal(courtBookingNotice({ ...report, payment_status }), null);
  }
  assert.equal(courtBookingNotice({ ...report, booking_status: 'cancelled' }), null);
  assert.equal(courtBookingNotice({ booking_id: 13, payment_method: 'vnpay', vnp_ResponseCode: '00', success: true }), null);
  for (const booking_id of [null, true, '', 0, -1, 1.5, '13abc']) assert.equal(courtBookingNotice({ ...report, booking_id }), null);
});

test('rechecking the same successful booking emits once and never dispatches a cart mutation', () => {
  const events = [];
  const values = new Map();
  const target = { dispatchEvent: event => events.push(event), sessionStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } };
  const previous = globalThis.CustomEvent;
  globalThis.CustomEvent ??= class CustomEvent extends Event { constructor(type, options) { super(type); this.detail = options.detail; } };
  try {
    const report = { booking_id: 22001, payment_method: 'vnpay', status: 'paid', booking_status: 'confirmed' };
    assert.equal(announceCourtBooking(report, target), true);
    assert.equal(announceCourtBooking(report, target), false);
    assert.equal(events.length, 1);
    assert.equal(events[0].type, COURT_BOOKING_NOTICE_EVENT);
    assert.equal(events[0].detail.kind, 'booking_paid');
    assert.equal(announceCourtBooking({ ...report, booking_id: 22002, status: 'pending' }, target), false);
    assert.equal(events.length, 1);
  } finally { if (previous === undefined) delete globalThis.CustomEvent; }
});

test('stored IDs only suppress duplicates and blocked storage does not break a successful checkout', () => {
  const previous = globalThis.CustomEvent;
  globalThis.CustomEvent ??= class CustomEvent extends Event { constructor(type, options) { super(type); this.detail = options.detail; } };
  const report = { booking_id: 23001, payment_method: 'cash', status: 'confirmed', payment_status: 'unpaid' };
  let events = 0;
  try {
    const stored = { dispatchEvent: () => { events++; }, sessionStorage: { getItem: () => '["23001:booking_confirmed"]' } };
    assert.equal(announceCourtBooking(report, stored), false);
    assert.equal(events, 0);
    const blocked = { dispatchEvent: () => { events++; }, get sessionStorage() { throw new Error('storage disabled'); } };
    assert.equal(announceCourtBooking({ ...report, booking_id: 23002 }, blocked), true);
    assert.equal(announceCourtBooking({ ...report, booking_id: 23002 }, blocked), false);
    assert.equal(events, 1);
  } finally { if (previous === undefined) delete globalThis.CustomEvent; }
});
