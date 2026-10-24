import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdminSelectPosition } from './admin-select-position.js';

const screen = { width: 1280, height: 800 };

test('a short Customers menu stays next to the trigger when opening upward', () => {
  const rect = { left: 300, top: 700, bottom: 740, width: 220 };
  const result = getAdminSelectPosition(rect, 132, screen);
  assert.equal(result.top + 134, rect.top - 7);
  assert.equal(result.left, rect.left);
});

test('prefer below when the actual menu fits, even when a 290px estimate would not', () => {
  const rect = { left: 300, top: 580, bottom: 620, width: 220 };
  assert.equal(getAdminSelectPosition(rect, 132, screen).top, rect.bottom + 7);
});

test('a narrow phone viewport clamps the menu width and both horizontal edges', () => {
  const result = getAdminSelectPosition({ left: 240, top: 200, bottom: 240, width: 400 }, 150, { width: 320, height: 568 });
  assert.equal(result.left, 8);
  assert.equal(result.width, 304);
});

test('long menus scroll inside the remaining screen space', () => {
  const rect = { left: 20, top: 180, bottom: 220, width: 240 };
  const result = getAdminSelectPosition(rect, 1200, { width: 375, height: 400 });
  assert.equal(result.maxHeight, 165);
  assert.ok(result.top >= 8);
  assert.ok(result.top + result.maxHeight <= 392);
});

test('zoom and the mobile keyboard use the visible viewport offsets', () => {
  const viewport = { width: 280, height: 300, offsetLeft: 40, offsetTop: 120 };
  const result = getAdminSelectPosition({ left: 300, top: 350, bottom: 390, width: 200 }, 180, viewport);
  assert.ok(result.left >= 48);
  assert.ok(result.left + result.width <= 312);
  assert.ok(result.top >= 128);
  assert.ok(result.top + 182 <= 412);
});

test('a modal trigger on the right edge never sends the menu offscreen', () => {
  const result = getAdminSelectPosition({ left: 1190, top: 400, bottom: 440, width: 80 }, 90, screen);
  assert.equal(result.width, 180);
  assert.equal(result.left, 1092);
});
