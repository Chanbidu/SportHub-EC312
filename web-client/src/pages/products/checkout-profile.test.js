import assert from 'node:assert/strict';
import test from 'node:test';
import { prefillShippingProfile } from './checkout-profile.js';

test('the default profile address fills the actual checkout shipping fields', () => {
  const filled = prefillShippingProfile({ recipient_name: '', phone: '', address_line: '', ward: '', district: '', province: '', notes: 'Keep notes' }, {
    full_name: 'Account name', phone_number: '0911111111', default_shipping_address: { recipient_name: 'Recipient', phone_number: '0922222222', address_line: '12 Test street', ward: 'Ward', district: 'District', province: 'City' },
  });
  assert.deepEqual(filled, { recipient_name: 'Recipient', phone: '0922222222', address_line: '12 Test street', ward: 'Ward', district: 'District', province: 'City', notes: 'Keep notes' });
});
test('late profile data does not overwrite shipping information entered by the customer', () => {
  const previous = { recipient_name: 'Typed name', phone: '0933333333', address_line: 'Typed address', province: 'Typed city', notes: 'Typed notes' };
  const result = prefillShippingProfile(previous, { full_name: 'Saved name', default_shipping_address: { recipient_name: 'Saved recipient', phone_number: '0911111111', address_line: 'Saved address', province: 'Saved city' } });
  for (const key of Object.keys(previous)) assert.equal(result[key], previous[key]);
  assert.equal(prefillShippingProfile(previous, null), previous);
});
