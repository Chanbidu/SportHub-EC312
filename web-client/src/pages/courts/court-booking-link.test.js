import assert from 'node:assert/strict';
import test from 'node:test';
import { findLinkedCourtBooking, readCourtBookingLink } from './court-booking-link.js';

test('deep links accept a single positive booking ID and preserve unrelated filters', () => {
  assert.deepEqual(readCourtBookingLink('booking_id=42&other=value'), { requested: true, bookingId: 42, invalid: false });
  assert.deepEqual(readCourtBookingLink('other=value'), { requested: false, bookingId: null, invalid: false });
  for (const value of ['', '-1', '0', '1.5', '01', '42abc', '9007199254740992', '%20', '1&booking_id=2']) {
    assert.equal(readCourtBookingLink(`booking_id=${value}`).invalid, true, value);
  }
});

test('a URL can only select a booking present in the authenticated server list', () => {
  const owned = [{ booking_id: '42', court_name: 'Sân đã đặt' }, { booking_id: 7 }];
  assert.equal(findLinkedCourtBooking(owned, readCourtBookingLink('booking_id=42')), owned[0]);
  assert.equal(findLinkedCourtBooking(owned, readCourtBookingLink('booking_id=999')), null);
  assert.equal(findLinkedCourtBooking(null, readCourtBookingLink('booking_id=42')), null);
  assert.equal(findLinkedCourtBooking(owned, readCourtBookingLink('booking_id=42&booking_id=7')), null);
});
