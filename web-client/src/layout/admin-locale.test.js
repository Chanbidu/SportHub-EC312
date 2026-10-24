import assert from 'node:assert/strict';
import test from 'node:test';
import { adminTr, adminMessage, applyLanguage, applyTheme, readLanguage, readTheme, resolveTheme, LANGUAGE_EVENT, THEME_EVENT } from './admin-locale.js';

const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
globalThis.window = new EventTarget();
window.matchMedia = () => ({ matches: true });
const attributes = new Map();
const classes = new Set();
globalThis.document = { documentElement: {
  setAttribute: (key, value) => attributes.set(key, value),
  classList: { toggle: (key, enabled) => { if (enabled) classes.add(key); else classes.delete(key); } },
} };

test('explicit UI messages interpolate parameters and can switch language while displayed', () => {
  const notice = { vi: 'Đã lưu sân {name}.', en: 'Court {name} saved.', params: { name: 'Sân A' } };
  assert.equal(adminTr(notice, 'en'), 'Court Sân A saved.');
  assert.equal(adminTr(notice, 'vi'), 'Đã lưu sân Sân A.');
});

test('the existing website language key and event drive Admin messages', () => {
  let detail;
  window.addEventListener(LANGUAGE_EVENT, event => { detail = event.detail; }, { once: true });
  applyLanguage('en');
  assert.equal(readLanguage(), 'en');
  assert.equal(values.get('zosan_language'), 'en');
  assert.equal(detail, 'en');
  assert.equal(adminMessage('Lưu'), 'Save');
  applyLanguage('vi');
  assert.equal(adminMessage('Lưu'), 'Lưu');
});

test('known API errors translate in both directions and unknown data stays unchanged', () => {
  const source = 'Không thể tắt biến thể mặc định.';
  const english = adminTr(source, 'en');
  assert.equal(english, 'The default variant cannot be disabled.');
  assert.equal(adminTr(english, 'vi'), source);
  assert.equal(adminTr('Tên khách hàng tùy ý', 'en'), 'Tên khách hàng tùy ý');
  assert.equal(adminTr('COURT-123', 'en'), 'COURT-123');
});

test('theme preferences retain system mode, set the resolved website theme and publish both event names', () => {
  const events = [];
  const onEvent = event => events.push([event.type, event.detail]);
  window.addEventListener(THEME_EVENT, onEvent);
  window.addEventListener('zosan-theme-change', onEvent);
  applyTheme('system');
  assert.equal(readTheme(), 'system');
  assert.equal(resolveTheme('system'), 'dark');
  assert.equal(attributes.get('data-theme'), 'dark');
  assert.ok(classes.has('theme-dark'));
  assert.deepEqual(events, [[THEME_EVENT, 'system'], ['zosan-theme-change', 'system']]);
  applyTheme('light');
  assert.equal(attributes.get('data-theme'), 'light');
  assert.equal(classes.has('theme-dark'), false);
  window.removeEventListener(THEME_EVENT, onEvent);
  window.removeEventListener('zosan-theme-change', onEvent);
});

test('blocked storage falls back without breaking the UI', () => {
  const storage = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readLanguage(), 'vi');
  assert.equal(readTheme(), 'system');
  assert.doesNotThrow(() => applyTheme('dark'));
  assert.doesNotThrow(() => applyLanguage('en'));
  globalThis.localStorage = storage;
});
