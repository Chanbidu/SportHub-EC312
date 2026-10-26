import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { useAdminLocale } from '../layout/admin-locale.js';
import { profileRequest, profileText } from './profile-account.js';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';
let loadingScript;
function loadIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (loadingScript) return loadingScript;
  loadingScript = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GOOGLE_SCRIPT}"]`);
    const script = existing || document.createElement('script');
    const timer = window.setTimeout(() => fail(), 15000);
    const clean = () => { clearTimeout(timer); script.removeEventListener('load', loaded); script.removeEventListener('error', fail); };
    const loaded = () => { clean(); if (window.google?.accounts?.id) resolve(); else { loadingScript = null; reject(new Error('Không thể tải kết nối Google. Vui lòng thử lại.')); } };
    const fail = () => { clean(); loadingScript = null; if (!existing) script.remove(); reject(new Error('Không thể tải kết nối Google. Vui lòng thử lại.')); };
    script.addEventListener('load', loaded, { once: true }); script.addEventListener('error', fail, { once: true });
    if (!existing) { script.src = GOOGLE_SCRIPT; script.async = true; document.head.append(script); }
  });
  return loadingScript;
}

/** Explicit account linking / fresh verification. Never signs into a different SportHub account. */
export default function ProfileGoogleLink({ reauthenticate = false, csrfToken, onUpdated, onVerified, onAuthExpired, onActionStart, onActionEnd, disabled = false }) {
  const { language } = useAdminLocale();
  const tr = text => profileText(text, language);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState(null);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState(null);
  const buttonRef = useRef(null);
  const passwordRef = useRef('');
  const callbackRef = useRef(null);
  const mounted = useRef(false);
  const locked = useRef(false);
  const controllerRef = useRef(null);
  const authExpiredRef = useRef(onAuthExpired);
  useEffect(() => { authExpiredRef.current = onAuthExpired; }, [onAuthExpired]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controllerRef.current?.abort(); }; }, []);

  useEffect(() => { callbackRef.current = async credential => {
    if (locked.current || disabled) return;
    if (!credential?.credential) { setMessage({ vi: 'Google không trả về thông tin xác thực. Vui lòng thử lại.' }); return; }
    if (options?.requires_password && !passwordRef.current) { setMessage({ vi: 'Vui lòng nhập mật khẩu hiện tại.' }); return; }
    if (onActionStart?.() === false) return;
    locked.current = true; setBusy(true); setMessage(null);
    const controller = new AbortController(); controllerRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const payload = await profileRequest('/google/link', { method: 'POST', csrfToken: options?.csrf_token || csrfToken,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: credential.credential, nonce: options.nonce,
          ...(options.requires_password ? { password: passwordRef.current } : {}) }), signal: controller.signal });
      if (!payload.data?.user?.user_id) throw new Error('Không thể tải kết nối Google. Vui lòng thử lại.');
      if (mounted.current) {
        setPassword(''); passwordRef.current = ''; setOpen(false); setOptions(null);
        setMessage({ vi: reauthenticate ? 'Xác thực Google thành công. Bạn có 5 phút để hoàn tất thao tác.' : 'Liên kết Google thành công.', success: true });
        onUpdated?.(payload.data.user); if (payload.data.google_verified) onVerified?.(Date.now() + 300000);
      }
    } catch (error) {
      if (mounted.current) { setMessage({ vi: error.name === 'AbortError' ? 'Không thể tải kết nối Google. Vui lòng thử lại.' : error.message, en: error.messageEn }); if (error.status === 401) onAuthExpired?.(); }
    } finally { clearTimeout(timer); locked.current = false; onActionEnd?.(); if (mounted.current) setBusy(false); }
  }; }, [options, csrfToken, disabled, reauthenticate, onUpdated, onVerified, onAuthExpired, onActionStart, onActionEnd]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const controller = new AbortController(); controllerRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 20000);
    profileRequest('/google/link-options', { signal: controller.signal })
      .then(async payload => {
        if (cancelled) return;
        const data = payload.data;
        if (data?.available !== true || !data.client_id || !data.nonce) throw new Error('Google chưa được cấu hình trên máy chủ.');
        await loadIdentity();
        if (!cancelled) setOptions(data);
      }).catch(error => { if (!cancelled) { setMessage({ vi: error.message, en: error.messageEn }); if (error.status === 401) authExpiredRef.current?.(); } })
      .finally(() => { clearTimeout(timer); if (!cancelled) setLoading(false); });
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [open]); // Callbacks read through refs; a language change must not rotate the nonce.

  useEffect(() => {
    if (!open || !options || !buttonRef.current || !window.google?.accounts?.id) return;
    const target = buttonRef.current; target.replaceChildren();
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      window.google.accounts.id.initialize({ client_id: options.client_id, nonce: options.nonce,
        callback: value => callbackRef.current?.(value), auto_select: false, cancel_on_tap_outside: true, context: 'signin', ux_mode: 'popup' });
      window.google.accounts.id.renderButton(target, { type: 'standard', theme: 'outline', size: 'large',
        text: 'continue_with', shape: 'rectangular', width: Math.max(200,Math.min(280,target.parentElement.clientWidth - 30)), locale: language });
    }).catch(() => { if (active) setMessage({ vi: 'Không thể tải kết nối Google. Vui lòng thử lại.' }); });
    return () => { active = false; target.replaceChildren(); };
  }, [open, options, language]);

  return <div className="profile-google-link-control">
    <button type="button" className="profile-google-button" disabled={disabled || busy || loading}
      aria-expanded={open} onClick={() => { setPassword(''); passwordRef.current = ''; setMessage(null); setOptions(null); if (!open) setLoading(true); setOpen(value => !value); }}>
      {busy || loading ? <Loader2 size={17} className="profile-inline-spinner" /> : <img src="/google-logo.png" alt="" className="profile-google-logo" />}
      <span>{tr(reauthenticate ? 'Xác thực Google' : 'Kết nối Google')}</span>
    </button>
    {open && <div className="profile-google-link-panel">
      <p>{tr('Chọn tài khoản Google có cùng email với tài khoản SportHub hiện tại.')}</p>
      {options?.requires_password && <label>{tr('Mật khẩu hiện tại')}<input type="password" value={password} autoComplete="current-password" disabled={busy}
        onChange={event => { setPassword(event.target.value); passwordRef.current = event.target.value; }} /><small>{tr('Xác nhận mật khẩu SportHub trước khi chọn tài khoản Google.')}</small></label>}
      <div ref={buttonRef} className={busy || disabled ? 'profile-google-verifying' : ''} aria-busy={busy} />
    </div>}
    {message && <div className={`profile-message ${message.success ? 'success' : 'error'}`} role={message.success ? 'status' : 'alert'}>
      {message.success ? <CheckCircle2 size={16} /> : <X size={16} />}<span>{profileText(message, language)}</span>
    </div>}
  </div>;
}
