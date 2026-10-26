import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsClient, normalizeSettings, normalizeSettingsSessions, normalizeClearedHistory, validSettingsExport, SETTINGS_DEFAULTS, settingsErrorText } from './settings-client.js';

const response = (data, status = 200, success = true) => ({ ok: status < 400, status, json: async () => ({ success, data }) });

test('saved settings need every supported field and a real boolean', () => {
  assert.deepEqual(normalizeSettings(SETTINGS_DEFAULTS), SETTINGS_DEFAULTS);
  for (const value of [null, {}, { ...SETTINGS_DEFAULTS, reduce_motion: '0' }, { ...SETTINGS_DEFAULTS, theme: 'pink' }, { ...SETTINGS_DEFAULTS, contact_permission: 'public' }]) assert.equal(normalizeSettings(value), null);
});

test('session metadata uses actual server fields and never treats the string zero as current', () => {
  const rows = normalizeSettingsSessions([{ device_name: 'Desktop', browser_name: 'Firefox', is_current: '0' }, { user_agent: 'Agent', is_current: 1 }]);
  assert.equal(rows[0].device, 'Desktop'); assert.equal(rows[0].browser, 'Firefox'); assert.equal(rows[0].is_current, false);
  assert.equal(rows[1].browser, 'Agent'); assert.equal(rows[1].is_current, true);
  assert.equal(normalizeSettingsSessions([null]), null);
});

test('a mutation obtains the account CSRF token before sending the exact requested values', async () => {
  const calls = []; const client = createSettingsClient(async (url, init) => {
    calls.push({ url, ...init }); return response(init.method === 'GET' ? { csrf_token: 'a'.repeat(64) } : { settings: SETTINGS_DEFAULTS });
  });
  await client.request('', { method: 'PATCH', body: { theme: 'dark' } });
  assert.equal(calls.length, 2); assert.equal(calls[0].method, 'GET');
  assert.equal(calls[1].headers['X-CSRF-Token'], 'a'.repeat(64)); assert.equal(calls[1].credentials, 'include');
  assert.deepEqual(JSON.parse(calls[1].body), { theme: 'dark' });
});

test('missing security tokens never allow a mutation', async () => {
  let calls = 0; const client = createSettingsClient(async () => { calls++; return response({ settings: SETTINGS_DEFAULTS }); });
  await assert.rejects(client.request('', { method: 'DELETE' }), error => error.status === 403);
  assert.equal(calls, 1);
});

test('an expired session is reported and clears the old security token', async () => {
  const calls = []; let expired = false;
  const client = createSettingsClient(async (_, init) => {
    calls.push(init.method); return expired ? response({}, 401, false) : response({ csrf_token: 'b'.repeat(64) });
  });
  await client.request(); expired = true;
  await assert.rejects(client.request('', { method: 'PUT' }), error => error.status === 401);
  await assert.rejects(client.request('', { method: 'PUT' }), error => error.status === 401);
  assert.deepEqual(calls, ['GET', 'PUT', 'GET']);
});

test('malformed success responses are errors and writes are not automatically retried', async () => {
  let writes = 0; const client = createSettingsClient(async (_, init) => {
    if (init.method === 'GET') return response({ csrf_token: 'c'.repeat(64) });
    writes++; throw new TypeError('Network unavailable');
  });
  await assert.rejects(client.request('/logout-all', { method: 'POST' }), TypeError); assert.equal(writes, 1);
  await assert.rejects(createSettingsClient(async () => response(null)).request());
});

test('English and Vietnamese errors describe failed actions without reporting success', () => {
  assert.match(settingsErrorText({ status: 401 }, 'en'), /Sign in/);
  assert.match(settingsErrorText({ status: 403 }, 'vi'), /xác thực/);
  assert.equal(settingsErrorText({ message_en: 'A clear error.' }, 'en'), 'A clear error.');
});

test('history deletion needs a confirmed real count, including an honest zero', () => {
  assert.equal(normalizeClearedHistory({ processed: true, deleted_count: 0 }), 0);
  assert.equal(normalizeClearedHistory({ processed: true, deleted_count: '3' }), 3);
  for (const value of [{ processed: false, deleted_count: 3 }, ...[null, false, '', -1, 1.5].map(deleted_count => ({ processed: true, deleted_count }))]) assert.equal(normalizeClearedHistory(value), null);
});

test('an empty or incomplete export must never be downloaded as a successful backup', () => {
  const exported = { export_version: '2.0', exported_at: '2026-10-27T10:00:00+07:00', profile: { user_id: 1 }, settings: SETTINGS_DEFAULTS };
  assert.equal(validSettingsExport(exported), true);
  for (const value of [{}, { ...exported, profile: {} }, { ...exported, settings: {} }, { ...exported, exported_at: 'invalid' }]) assert.equal(validSettingsExport(value), false);
});
