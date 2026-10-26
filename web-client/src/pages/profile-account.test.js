import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_PROFILE_ADDRESS, notifyProfileUpdated, profileAddress, profileAddressError, profileAvatarError, profileDate, profileNameError, profileOrders, profilePasswordError, profileRequest, profileText } from './profile-account.js';

test('order history reads the actual orders envelope and rejects malformed responses', () => {
  const rows = [{ order_id: 12, total_amount: '150000.00', status: 'paid' }];
  assert.deepEqual(profileOrders({ orders: rows, pagination: { total: 1 } }), rows);
  assert.deepEqual(profileOrders({ orders: [] }), []);
  for (const data of [rows, null, {}, { orders: {} }, { orders: [{ order_id: 1, total_amount: 'bad', status: 'pending' }] }, { orders: [{ order_id: -1 }] }]) assert.equal(profileOrders(data), null);
});

test('avatar selection follows the server image type and 1.5 MiB limit', () => {
  assert.equal(profileAvatarError({ type: 'image/webp', size: 1572864 }), '');
  assert.equal(profileAvatarError({ type: 'image/jpeg', size: 1572865 }), 'Ảnh đại diện tối đa 1,5 MiB.');
  assert.equal(profileAvatarError({ type: 'image/svg+xml', size: 20 }), 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.');
  assert.equal(profileAvatarError({ type: 'image/png', size: 0 }), 'Ảnh đại diện đang rỗng.');
});

test('profile names and UTF-8 passwords are validated before a request is sent', () => {
  assert.equal(profileNameError('  An ', ' Nguyễn '), '');
  assert.equal(profileNameError(' ', 'Nguyễn'), 'Vui lòng nhập đầy đủ họ và tên.');
  assert.equal(profileNameError('A'.repeat(101), 'Nguyễn'), 'Họ hoặc tên không được vượt quá 100 ký tự.');
  assert.equal(profilePasswordError('old-password','new-password','new-password'), '');
  assert.equal(profilePasswordError('same-password','same-password','same-password'), 'Mật khẩu mới phải khác mật khẩu hiện tại.');
  assert.equal(profilePasswordError('old-password','a'.repeat(72),'a'.repeat(72)), '');
  assert.equal(profilePasswordError('old-password','é'.repeat(37),'é'.repeat(37)), 'Mật khẩu mới tối đa 72 byte UTF-8.');
  assert.equal(profilePasswordError('old-password','new-password','wrong'), 'Mật khẩu xác nhận không khớp.');
});

test('default shipping address can be omitted or cleared but cannot be partly saved', () => {
  assert.deepEqual(profileAddress(null), EMPTY_PROFILE_ADDRESS);
  assert.equal(profileAddressError({ ...EMPTY_PROFILE_ADDRESS }), '');
  assert.equal(profileAddressError(profileAddress({ address_line: '123 Đường A' })), 'Địa chỉ giao hàng cần số nhà/đường, tỉnh/thành và số điện thoại.');
  const valid = profileAddress({ address_line: '123 Đường A', province: 'Hà Nội', phone_number: '0901234567' });
  assert.equal(profileAddressError(valid), '');
  assert.equal(profileAddressError({ ...valid, phone_number: '........' }), 'Số điện thoại giao hàng chưa hợp lệ.');
  assert.equal(profileAddressError({ ...valid, phone_number: '090.123.4567' }), 'Số điện thoại giao hàng chưa hợp lệ.');
  assert.equal(profileAddressError({ ...valid, phone_number: '++84901234567' }), 'Số điện thoại giao hàng chưa hợp lệ.');
  assert.equal(profileAddressError({ ...valid, ward: 'A'.repeat(151) }), 'Địa chỉ giao hàng quá dài.');
});

test('dates use Vietnam time and messages switch between Vietnamese and English', () => {
  assert.equal(profileDate('not-a-date','vi-VN'), '—');
  assert.equal(profileDate('2026-10-27 10:30:00','en-US'), profileDate('2026-10-27T10:30:00Z','en-US'));
  assert.equal(profileDate('2026-10-26 18:30:00','en-US'), profileDate('2026-10-27T01:30:00+07:00','en-US'));
  assert.equal(profileText('Lưu thay đổi','en'), 'Save changes');
  assert.equal(profileText({ vi: 'Lỗi xác thực', en: 'Authentication error' },'en'), 'Authentication error');
  assert.equal(profileText({ vi: 'Lỗi xác thực', en: 'Authentication error' },'vi'), 'Lỗi xác thực');
});

test('profile writes send credentials and CSRF without corrupting multipart uploads', async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ success: true, data: { user_id: 1 } }) }; };
  try {
    const file = new FormData(); file.append('avatar_file', new Blob(['image'], { type: 'image/png' }), 'photo.png');
    await profileRequest('/avatar',{ method: 'POST', csrfToken: 'csrf-value', body: file });
    assert.equal(calls[0].url, '/api/profile/avatar');
    assert.equal(calls[0].options.credentials, 'include');
    assert.equal(calls[0].options.headers['X-CSRF-Token'], 'csrf-value');
    assert.equal(calls[0].options.headers['Content-Type'], undefined);
    assert.equal(calls[0].options.body, file);
    globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ success: false, message: 'Xác thực Google', message_en: 'Google verification needed', data: { code: 'google_reauth_required' } }) });
    await assert.rejects(profileRequest('/delete'), error => error.status === 403 && error.code === 'google_reauth_required' && error.messageEn === 'Google verification needed');
  } finally { globalThis.fetch = previousFetch; }
});

test('successful profile changes notify the event that the website header actually listens to', () => {
  const previousWindow = globalThis.window;
  const events = [];
  globalThis.window = { dispatchEvent: event => events.push(event) };
  try {
    notifyProfileUpdated({ user_id: 1, first_name: 'An' });
    assert.deepEqual(events.map(event => event.type), ['zosan:user-updated','zosan:auth-change']);
    assert.equal(events[1].detail.first_name, 'An');
    assert.equal(events[1].detail.source, 'profile');
    notifyProfileUpdated(null);
    assert.equal(events.at(-1).detail, null);
  } finally { globalThis.window = previousWindow; }
});
