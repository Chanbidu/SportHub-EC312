import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAdminLocale } from '../../layout/admin-locale.js';
import BookingFinancePanel from './BookingFinancePanel.jsx';

export default function BookingFinanceDialog({ bookingId, onClose, onUpdated }) {
  const { t } = useAdminLocale();
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, []);
  const onKeyDown = event => {
    if (event.key === 'Escape' && !busy) onClose();
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), summary, [tabindex="0"]')].filter(element => element.getClientRects().length);
    const first = controls[0]; const last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[3px] sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section ref={dialog} tabIndex={-1} onKeyDown={onKeyDown} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-5"><h2 id={titleId} className="font-bold text-slate-900">{t('Thanh toán đặt sân #{id}', 'Court booking payment #{id}', { id: bookingId })}</h2><button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-2 text-slate-600 disabled:opacity-50" aria-label={t('Đóng', 'Close')}><X size={20} /></button></div>
      <div className="overflow-y-auto p-4 sm:p-5"><BookingFinancePanel bookingId={bookingId} onBusy={setBusy} onUpdated={onUpdated} /></div>
    </section>
  </div>;
}
