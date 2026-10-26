import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingFinanceApi, financeError } from './booking-finance.js';

test('a lost mutation response is uncertain and must not be retried automatically', async () => {
  const previous = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new TypeError('connection interrupted after submission'); };
  try {
    await assert.rejects(bookingFinanceApi('/admin/bookings/1/collect-cash', { method: 'POST', body: '{}' }), error => {
      assert.equal(error.code, 'outcome_unknown');
      assert.match(financeError(error, 'en', (_vi, en) => en), /not automatically retried/);
      return true;
    });
    assert.equal(requests, 1);
  } finally { globalThis.fetch = previous; }
});

test('an aborted request or an unreadable successful response cannot imply a failed cash collection', async () => {
  const previous = globalThis.fetch;
  try {
    for (const reply of [
      async () => { throw new DOMException('Timed out', 'AbortError'); },
      async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('connection closed'); } }),
    ]) {
      globalThis.fetch = reply;
      await assert.rejects(bookingFinanceApi('/admin/bookings/1/refund', { method: 'POST', body: '{}' }), { code: 'outcome_unknown' });
    }
  } finally { globalThis.fetch = previous; }
});

test('known access denials remain denials and are localized without claiming a payment succeeded', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ success: false, message: 'Không có quyền.' }) });
  try {
    await assert.rejects(bookingFinanceApi('/admin/bookings/1/collect-cash', { method: 'POST' }), error => {
      assert.equal(error.status, 403);
      assert.equal(error.code, undefined);
      assert.match(financeError(error, 'en', (_vi, en) => en), /Access denied/);
      return true;
    });
  } finally { globalThis.fetch = previous; }
});

test('successful finance calls return only the backend result and keep session and CSRF headers', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/admin/bookings/1/collect-cash');
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers['X-CSRF-Token'], 'test-csrf');
    assert.equal(options.headers['Content-Type'], 'application/json');
    return { ok: true, status: 200, json: async () => ({ success: true, data: { payment_status: 'paid', amount: 100000 } }) };
  };
  try {
    assert.deepEqual(await bookingFinanceApi('/admin/bookings/1/collect-cash', { method: 'POST', headers: { 'X-CSRF-Token': 'test-csrf' }, body: '{}' }), { payment_status: 'paid', amount: 100000 });
  } finally { globalThis.fetch = previous; }
});
