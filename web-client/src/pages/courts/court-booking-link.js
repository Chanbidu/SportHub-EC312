/** The query selects an existing owned booking; it never supplies booking data. */
export function readCourtBookingLink(search) {
  const values = new URLSearchParams(search).getAll('booking_id');
  if (!values.length) return { requested: false, bookingId: null, invalid: false };
  if (values.length !== 1 || !/^[1-9]\d*$/.test(values[0])) return { requested: true, bookingId: null, invalid: true };
  const bookingId = Number(values[0]);
  return Number.isSafeInteger(bookingId)
    ? { requested: true, bookingId, invalid: false }
    : { requested: true, bookingId: null, invalid: true };
}

export function findLinkedCourtBooking(rows, link) {
  if (!Array.isArray(rows) || !link?.bookingId || link.invalid) return null;
  return rows.find(row => row && String(row.booking_id) === String(link.bookingId)) || null;
}
