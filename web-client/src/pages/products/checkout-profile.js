const text = value => typeof value === 'string' ? value.trim() : '';

/** Saved shipping details fill empty fields; a slow response never replaces user edits. */
export function prefillShippingProfile(previous, user) {
  if (!user || typeof user !== 'object') return previous;
  const address = user.default_shipping_address && typeof user.default_shipping_address === 'object' ? user.default_shipping_address : {};
  const saved = {
    recipient_name: text(address.recipient_name) || text(user.full_name) || [text(user.first_name), text(user.last_name)].filter(Boolean).join(' '),
    phone: text(address.phone_number) || text(user.phone_number) || text(user.phone),
    address_line: text(address.address_line), ward: text(address.ward), district: text(address.district), province: text(address.province),
  };
  return { ...previous, ...Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, previous[key] || value])) };
}
