import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../i18n";
import AccountSelect from "./components/AccountSelect.jsx";
import { VIETNAM_REGIONS } from "./courts/vietnamLocations.js";
import ProfileGoogleLink from "./ProfileGoogleLink.jsx";
import { EMPTY_PROFILE_ADDRESS, notifyProfileUpdated, profileAddress, profileAddressError, profileAvatarError, profileDate, profileNameError, profileOrders, profilePasswordError, profileRequest, profileText } from "./profile-account.js";

import {
  Camera,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";

import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";
import "./style/profile.css";

/* =========================================================
   API
   ========================================================= */



/* =========================================================
   HELPERS
   ========================================================= */

function getInitials(firstName, lastName) {
  const parts = [firstName, lastName]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  if (!parts.length) {
    return "ZS";
  }

  return parts
    .slice(-2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

/* =========================================================
   COMPONENT
   ========================================================= */

export default function Profile() {
  const { language, locale } = useLanguage();
  const tr = value => profileText(value, language);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersOwnerId, setOrdersOwnerId] = useState(null);
  const [ordersRefresh, setOrdersRefresh] = useState(0);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [address, setAddress] = useState({ ...EMPTY_PROFILE_ADDRESS });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteEmail, setDeleteEmail] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLinkingGoogle, setIsLinkingGoogle] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [googleVerifiedUntil, setGoogleVerifiedUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const mounted = useRef(false);
  const mutationLock = useRef(false);
  const authEpoch = useRef(0);
  const deleteDialogRef = useRef(null);
  const hasPassword = user?.has_password !== false;
  const hasGoogle = user?.has_google === true || user?.auth_provider === 'google';
  const googleVerified = googleVerifiedUntil > now;
  const working = isSavingProfile || isUploadingAvatar || isChangingPassword || isDeleting || isLinkingGoogle;
  const csrfToken = user?.csrf_token || '';

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const changed = event => {
      if (event.detail?.source === 'profile') return;
      authEpoch.current += 1;
      setLoading(true);setPageError('');setUser(null);setRefresh(value => value + 1);
      setGoogleVerifiedUntil(0);setShowDeleteModal(false);setCurrentPassword('');setNewPassword('');setConfirmPassword('');setDeletePassword('');setDeleteConfirmation('');setDeleteEmail('');
      setProfileMessage(null);setPasswordMessage(null);setAvatarMessage(null);
    };
    window.addEventListener('zosan:auth-change',changed);
    return () => window.removeEventListener('zosan:auth-change',changed);
  }, []);
  useEffect(() => { document.title = `${profileText('Hồ sơ cá nhân', language)} - SportHub`; }, [language]);
  useEffect(() => {
    if (!googleVerifiedUntil) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [googleVerifiedUntil]);
  useEffect(() => {
    const controller = new AbortController();
    const epoch = authEpoch.current;
    profileRequest('/me', { signal: controller.signal }).then(payload => {
      if (!payload.data?.user_id) throw new Error('Không thể tải thông tin tài khoản.');
      if (controller.signal.aborted || epoch !== authEpoch.current) return;
      setUser(payload.data); setFirstName(payload.data.first_name || ''); setLastName(payload.data.last_name || '');
      setAddress(profileAddress(payload.data.default_shipping_address)); setAvatarFailed(false);
    }).catch(error => {
      if (!controller.signal.aborted && epoch === authEpoch.current) { setUser(null); setPageError({ vi: error.message, en: error.messageEn }); }
    }).finally(() => { if (!controller.signal.aborted && epoch === authEpoch.current) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    if (!user?.user_id) return undefined;
    const controller = new AbortController();
    fetch('/api/orders?limit=5', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        const rows = profileOrders(payload?.data);
        if (!response.ok || payload?.success !== true || !rows) throw new Error('Không thể tải lịch sử đơn hàng.');
        if (!controller.signal.aborted) { setOrders(rows); setOrdersError(null); setOrdersOwnerId(user.user_id); }
      }).catch(error => { if (!controller.signal.aborted) { setOrders([]); setOrdersError(error.message); setOrdersOwnerId(user.user_id); } })
      .finally(() => { if (!controller.signal.aborted) setLoadingOrders(false); });
    return () => controller.abort();
  }, [user?.user_id, ordersRefresh]);

  const currentFirstName = user?.first_name || '';
  const currentLastName = user?.last_name || '';
  const fullName = `${currentFirstName} ${currentLastName}`.trim() || tr('Người dùng SportHub');
  const email = user?.email || '';
  const membership = user?.membership_tier || 'Bronze';
  const loyaltyCoin = Number(user?.loyalty_coin || 0);
  const avatarUrl = typeof user?.avatar_url === 'string' ? user.avatar_url.trim() : '';
  const initials = getInitials(currentFirstName, currentLastName);
  const updateUser = updated => {
    if (!mounted.current) return;
    setUser(current => ({ ...current, ...updated })); notifyProfileUpdated(updated);
  };
  const authExpired = () => { setUser(null); setPageError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); notifyProfileUpdated(null); };
  const errorMessage = (error, fallback) => ({ vi: error.name === 'TypeError' || error.name === 'AbortError' ? 'Không thể kết nối máy chủ. Vui lòng thử lại.' : error.message || fallback, en: error.messageEn });
  const write = async (path, options) => {
    const epoch = authEpoch.current;
    const controller = new AbortController(); const timer = window.setTimeout(() => controller.abort(), 45000);
    try {
      const payload = await profileRequest(path, { csrfToken, ...options, signal: controller.signal });
      if (epoch !== authEpoch.current) { const error = new Error('Account changed');error.stale = true;throw error; }
      return payload;
    }
    catch (error) {
      if (epoch !== authEpoch.current) error.stale = true;
      else { if (mounted.current && error.status === 401) authExpired(); if (mounted.current && error.code === 'google_reauth_required') setGoogleVerifiedUntil(0); }
      throw error;
    }
    finally { clearTimeout(timer); }
  };
  const handleProfileSubmit = async event => {
    event.preventDefault(); if (mutationLock.current) return;
    const nameError = profileNameError(firstName, lastName);
    const addressError = profileAddressError(address);
    if (nameError || addressError) { setProfileMessage({ type: 'error', text: nameError || addressError }); return; }
    mutationLock.current = true; setIsSavingProfile(true); setProfileMessage(null);
    try {
      const cleanAddress = Object.values(address).some(value => value.trim()) ? Object.fromEntries(Object.entries(address).map(([key,value]) => [key,value.trim()])) : null;
      if (cleanAddress && !cleanAddress.recipient_name) cleanAddress.recipient_name = `${lastName.trim()} ${firstName.trim()}`.trim();
      const payload = await write('', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ first_name: firstName.trim(), last_name: lastName.trim(), default_shipping_address: cleanAddress }) });
      if (!payload.data?.user_id) throw new Error('Không thể cập nhật thông tin.');
      if (mounted.current) { updateUser(payload.data); setFirstName(payload.data.first_name); setLastName(payload.data.last_name); setAddress(profileAddress(payload.data.default_shipping_address)); setProfileMessage({ type: 'success', text: 'Cập nhật thông tin thành công.' }); }
    } catch (error) { if (mounted.current && !error.stale) setProfileMessage({ type: 'error', text: errorMessage(error,'Không thể cập nhật thông tin.') }); }
    finally { mutationLock.current = false; if (mounted.current) setIsSavingProfile(false); }
  };
  const handleAvatarChange = async event => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file || mutationLock.current) return;
    const invalid = profileAvatarError(file); if (invalid) { setAvatarMessage({ type: 'error', text: invalid }); return; }
    const body = new FormData(); body.append('avatar_file', file);
    mutationLock.current = true; setIsUploadingAvatar(true); setAvatarMessage(null);
    try {
      const payload = await write('/avatar', { method: 'POST', body });
      if (!payload.data?.user_id || !payload.data?.avatar_url) throw new Error('Không thể cập nhật ảnh đại diện.');
      if (mounted.current) { updateUser(payload.data); setAvatarFailed(false); setAvatarMessage({ type: 'success', text: 'Cập nhật ảnh đại diện thành công.' }); }
    } catch (error) { if (mounted.current && !error.stale) setAvatarMessage({ type: 'error', text: errorMessage(error,'Không thể cập nhật ảnh đại diện.') }); }
    finally { mutationLock.current = false; if (mounted.current) setIsUploadingAvatar(false); }
  };
  const handlePasswordSubmit = async event => {
    event.preventDefault(); if (mutationLock.current) return;
    if (!hasPassword && !googleVerified) { setPasswordMessage({ type: 'error', text: 'Vui lòng xác thực lại bằng Google trước khi tiếp tục.' }); return; }
    const invalid = profilePasswordError(hasPassword ? currentPassword : 'google-fresh-verification',newPassword,confirmPassword);
    if (invalid) { setPasswordMessage({ type: 'error', text: invalid }); return; }
    mutationLock.current = true; setIsChangingPassword(true); setPasswordMessage(null);
    try {
      const payload = await write('/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_password: hasPassword ? currentPassword : '', new_password: newPassword, confirm_password: confirmPassword }) });
      if (mounted.current) {
        setCurrentPassword('');setNewPassword('');setConfirmPassword('');setShowCurrentPassword(false);setShowNewPassword(false);setShowConfirmPassword(false);setGoogleVerifiedUntil(0);
        setUser(current => ({ ...current, has_password: true, ...(payload.data?.user || {}) }));
        setPasswordMessage({ type: 'success', text: { vi: payload.message || 'Đổi mật khẩu thành công.', en: payload.message_en } });
      }
    } catch (error) { if (mounted.current && !error.stale) setPasswordMessage({ type: 'error', text: errorMessage(error,'Không thể đổi mật khẩu.') }); }
    finally { mutationLock.current = false; if (mounted.current) setIsChangingPassword(false); }
  };
  const handleDeleteAccount = async event => {
    event.preventDefault(); if (mutationLock.current) return;
    if (deleteConfirmation !== 'DELETE' || (hasPassword ? !deletePassword : deleteEmail.trim().toLowerCase() !== email.toLowerCase())) { setDeleteError('Vui lòng nhập DELETE và thông tin xác nhận chính xác.'); return; }
    if (!hasPassword && !googleVerified) { setDeleteError('Vui lòng xác thực lại bằng Google trước khi tiếp tục.'); return; }
    mutationLock.current = true; setIsDeleting(true); setDeleteError('');
    try {
      await write('/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmation: deleteConfirmation, ...(hasPassword ? { password: deletePassword } : { email_confirmation: deleteEmail.trim() }) }) });
      if (mounted.current) { notifyProfileUpdated(null); window.location.replace('/'); }
    } catch (error) { if (mounted.current && !error.stale) setDeleteError(errorMessage(error,'Không thể xóa tài khoản.')); }
    finally { mutationLock.current = false; if (mounted.current) setIsDeleting(false); }
  };
  const closeDeleteModal = () => {
    if (mutationLock.current) return;
    setShowDeleteModal(false);setDeletePassword('');setDeleteConfirmation('');setDeleteEmail('');setDeleteError('');setShowDeletePassword(false);
  };
  useEffect(() => {
    if (!showDeleteModal) return undefined;
    const previousFocus = document.activeElement; const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; deleteDialogRef.current?.focus();
    return () => { document.body.style.overflow = overflow; previousFocus?.focus(); };
  }, [showDeleteModal]);
  const deleteKeyboard = event => {
    if (event.key === 'Escape') { event.stopPropagation();closeDeleteModal(); }
    if (event.key !== 'Tab') return;
    const dialog = deleteDialogRef.current;
    const controls = [...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href],[tabindex="0"]')].filter(element => element.getClientRects().length);
    if (!controls.length) { event.preventDefault();return; }
    if (event.shiftKey && (document.activeElement === controls[0] || document.activeElement === dialog)) { event.preventDefault();controls.at(-1).focus(); }
    else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault();controls[0].focus(); }
  };
  const orderStatus = value => tr(({pending:'Chờ xử lý',confirmed:'Đã xác nhận',processing:'Đang xử lý',preparing:'Đang chuẩn bị',packing:'Đang chuẩn bị',shipping:'Đang giao',shipped:'Đang giao',delivered:'Đã giao',completed:'Hoàn thành',cancelled:'Đã hủy',refunded:'Đã hoàn tiền',returned:'Đã trả hàng',paid:'Đã thanh toán',unpaid:'Chưa thanh toán',failed:'Thất bại'})[value] || value || 'Đang xử lý');
  const renderAvatar = className => avatarUrl && !avatarFailed ? <img src={avatarUrl} alt={`${tr('Ảnh đại diện')} ${fullName}`} className={className} referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
    : <div className={`${className} profile-avatar-fallback`} aria-label={`${tr('Ảnh đại diện')} ${fullName}`}>{initials}</div>;
  const message = value => value && <div className={`profile-message ${value.type === 'success' ? 'success' : 'error'}`} role={value.type === 'success' ? 'status' : 'alert'}>
    {value.type === 'success' ? <CheckCircle2 size={17} /> : <X size={17} />}<span>{tr(value.text)}</span>
  </div>;
  const changeAddress = (field,value) => setAddress(current => ({ ...current, [field]: value }));
  const googleVerifiedAt = expires => { setGoogleVerifiedUntil(expires); setNow(Date.now()); };
  const googleActionStart = () => { if (mutationLock.current) return false; mutationLock.current = true; setIsLinkingGoogle(true); return true; };
  const googleActionEnd = () => { mutationLock.current = false; if (mounted.current) setIsLinkingGoogle(false); };
  const googleVerification = <ProfileGoogleLink reauthenticate csrfToken={csrfToken} onUpdated={updateUser} onVerified={googleVerifiedAt} onAuthExpired={authExpired} onActionStart={googleActionStart} onActionEnd={googleActionEnd} disabled={working} />;

  if (loading) return <><Header /><main className="profile-page"><div className="profile-loading"><div className="profile-loading-spinner" /><p>{tr('Đang tải hồ sơ...')}</p></div></main><Footer /></>;
  if (!user) return <><Header /><main className="profile-page"><section className="profile-auth-required">
    <div className="profile-auth-icon"><ShieldCheck size={30} /></div><h1>{tr('Cần đăng nhập')}</h1>
    <p>{tr(pageError || 'Vui lòng đăng nhập vào SportHub để xem và quản lý hồ sơ cá nhân.')}</p>
    <div className="profile-auth-actions"><button type="button" className="profile-primary-button profile-auth-button" onClick={() => window.dispatchEvent(new CustomEvent('zosan:open-auth', { detail: { mode: 'login' } }))}>{tr('Đăng nhập')}</button>
      <button type="button" className="profile-secondary-button" onClick={() => { setPageError('');setLoading(true);setRefresh(value => value + 1); }}>{tr('Thử lại')}</button></div>
  </section></main><Footer /></>;

  return <><Header />
    <main className="profile-page">
      <section className="profile-page-header"><div><span className="profile-eyebrow">{tr('TÀI KHOẢN SPORTHUB')}</span><h1 className="profile-title">{tr('Hồ sơ cá nhân')}</h1>
        <p className="profile-subtitle">{tr('Cập nhật thông tin cá nhân và quản lý các thiết lập bảo mật tài khoản.')}</p></div></section>
      <section className="profile-card">
        <aside className="profile-sidebar"><div className="profile-overview-card">
          <div className="profile-avatar-container">{renderAvatar('profile-avatar')}
            <label className="profile-avatar-overlay" htmlFor="profile-avatar-file" role="button" tabIndex={working ? -1 : 0} aria-disabled={working}
              onKeyDown={event => { if (['Enter',' '].includes(event.key) && !working) { event.preventDefault();document.getElementById('profile-avatar-file')?.click(); } }}
              title={tr(isUploadingAvatar ? 'Đang tải ảnh...' : 'Thay đổi ảnh đại diện')}><Camera size={17} /><span>{tr(isUploadingAvatar ? 'Đang tải...' : 'Thay đổi')}</span></label>
            <input id="profile-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" className="profile-avatar-input" onChange={handleAvatarChange} disabled={working} />
          </div>
          {message(avatarMessage)}
          <h2 className="profile-overview-name">{fullName}</h2><p className="profile-overview-email">{email}</p>
          <div className="profile-membership"><div className="profile-membership-icon"><Crown size={16} /></div><div><span>{tr('Hạng thành viên')}</span><strong>{membership}</strong></div></div>
          <div className="profile-loyalty">
            <span>SportHub Coin</span>
            <strong>{loyaltyCoin.toLocaleString(locale)}</strong>
            {user?.loyalty_summary && (
              <small style={{ display: 'block', marginTop: 4, fontSize: 12, opacity: 0.78 }}>
                {user.loyalty_summary.next_tier
                  ? (language === 'en'
                      ? `${new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(user.loyalty_summary.remaining_to_next || 0))} more to reach ${user.loyalty_summary.next_tier}`
                      : `Còn ${new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(user.loyalty_summary.remaining_to_next || 0))} lên hạng ${user.loyalty_summary.next_tier}`)
                  : (language === 'en' ? 'Top membership tier' : 'Hạng thành viên cao nhất')}
              </small>
            )}
          </div>
          <div className="profile-provider"><span>{tr('Phương thức đăng nhập')}</span><strong>{hasGoogle && hasPassword ? `Google + ${tr('Email & mật khẩu')}` : hasGoogle ? 'Google' : tr('Email & mật khẩu')}</strong></div>
        </div></aside>
        <section className="profile-main">
          <div className="profile-section">
            <div className="profile-section-heading"><div><h2>{tr('Thông tin cá nhân')}</h2><p>{tr('Cập nhật thông tin hiển thị trên hệ thống SportHub.')}</p></div><div className="profile-section-icon"><User size={20} /></div></div>
            {message(profileMessage)}
            <form className="profile-form" onSubmit={handleProfileSubmit}>
              <div className="profile-form-row">
                <div className="profile-form-group"><label htmlFor="last-name">{tr('Họ')}</label><input id="last-name" type="text" value={lastName} onChange={event => setLastName(event.target.value)} placeholder={tr('Nhập họ')} maxLength={100} autoComplete="family-name" required disabled={working} /></div>
                <div className="profile-form-group"><label htmlFor="first-name">{tr('Tên')}</label><input id="first-name" type="text" value={firstName} onChange={event => setFirstName(event.target.value)} placeholder={tr('Nhập tên')} maxLength={100} autoComplete="given-name" required disabled={working} /></div>
              </div>
              <div className="profile-form-group"><label htmlFor="profile-email">{tr('Email')}</label><div className="profile-input-with-icon"><Mail size={17} /><input id="profile-email" type="email" value={email} readOnly /></div><span className="profile-input-helper">{tr('Email dùng để đăng nhập và nhận thông báo từ SportHub.')}</span></div>
              <div className="profile-form-group"><label htmlFor="profile-address">{tr('Địa chỉ giao hàng mặc định')}</label>
                <input id="profile-address" type="text" value={address.address_line} onChange={event => changeAddress('address_line',event.target.value)} placeholder={tr('Nhập địa chỉ nhận hàng của bạn (Số nhà, đường, phường/xã...)')} autoComplete="address-line1" maxLength={255} disabled={working} />
                <span className="profile-input-helper">{tr('Địa chỉ này sẽ được dùng để điền sẵn khi thanh toán sản phẩm.')}</span>
              </div>
              <div className="profile-form-row">
                <div className="profile-form-group"><label htmlFor="profile-recipient">{tr('Người nhận')}</label><input id="profile-recipient" value={address.recipient_name} onChange={event => changeAddress('recipient_name',event.target.value)} autoComplete="shipping name" maxLength={150} disabled={working} /></div>
                <div className="profile-form-group"><label htmlFor="profile-phone">{tr('Số điện thoại giao hàng')}</label><input id="profile-phone" type="tel" value={address.phone_number} onChange={event => changeAddress('phone_number',event.target.value)} autoComplete="shipping tel" maxLength={20} disabled={working} /></div>
              </div>
              <div className="profile-form-group"><label htmlFor="profile-province">{tr('Tỉnh / thành phố')}</label><AccountSelect id="profile-province" aria-label={tr('Tỉnh / thành phố')} value={address.province} onChange={event => changeAddress('province',event.target.value)} disabled={working} searchable>
                <option value="">{tr('Chọn tỉnh / thành phố')}</option>
                {address.province && !VIETNAM_REGIONS.some(region => region.provinces.includes(address.province)) && <option value={address.province}>{address.province}</option>}
                {VIETNAM_REGIONS.map(region => <optgroup key={region.name} label={tr(region.name)}>{region.provinces.map(province => <option key={province} value={province}>{province}</option>)}</optgroup>)}
              </AccountSelect></div>
              <div className="profile-form-row">
                <div className="profile-form-group"><label htmlFor="profile-ward">{tr('Phường / xã')}</label><input id="profile-ward" value={address.ward} onChange={event => changeAddress('ward',event.target.value)} autoComplete="address-level3" maxLength={150} disabled={working} /></div>
                <div className="profile-form-group"><label htmlFor="profile-district">{tr('Quận / huyện (nếu có)')}</label><input id="profile-district" value={address.district} onChange={event => changeAddress('district',event.target.value)} autoComplete="address-level2" maxLength={150} disabled={working} /></div>
              </div>
              <div className="profile-form-actions"><button type="button" className="profile-secondary-button" disabled={working || !Object.values(address).some(value => value.trim())} onClick={() => setAddress({ ...EMPTY_PROFILE_ADDRESS })}>{tr('Xóa địa chỉ mặc định')}</button>
                <button type="submit" className="profile-primary-button" disabled={working}>{tr(isSavingProfile ? 'Đang lưu...' : 'Lưu thay đổi')}</button></div>
            </form>
          </div>
          <div className="profile-divider" />
          <div className="profile-section">
            <div className="profile-section-heading"><div><h2>{tr('Lịch sử đơn hàng')}</h2><p>{tr('Theo dõi trạng thái và lịch sử mua sắm của bạn trên SportHub.')}</p></div></div>
            {loadingOrders || ordersOwnerId !== user.user_id ? <p className="profile-order-loading py-4">{tr('Đang tải lịch sử đơn hàng...')}</p> : ordersError ? <div className="profile-message error" role="alert"><span>{tr(ordersError)}</span><button type="button" className="profile-secondary-button" onClick={() => { setLoadingOrders(true);setOrdersError(null);setOrdersRefresh(value => value + 1); }}>{tr('Thử lại')}</button></div>
              : orders.length === 0 ? <div className="profile-order-empty p-6 rounded-lg text-center">{tr('Bạn chưa có đơn hàng nào. Hãy khám phá sản phẩm và mua sắm ngay nhé!')}</div>
                : <div className="overflow-x-auto mt-4"><table className="profile-orders-table w-full text-left border-collapse"><thead><tr className="text-sm"><th className="py-3 px-4">{tr('Mã đơn hàng')}</th><th className="py-3 px-4">{tr('Ngày đặt')}</th><th className="py-3 px-4">{tr('Tổng tiền')}</th><th className="py-3 px-4">{tr('Trạng thái')}</th></tr></thead>
                  <tbody>{orders.map(order => <tr key={order.order_id} className="text-sm"><td className="py-3 px-4 font-medium"><Link to={`/orders?order_id=${order.order_id}`} style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }}>{order.order_number || `#${order.order_id}`}</Link></td><td className="profile-order-date py-3 px-4">{profileDate(order.created_at,locale)}</td>
                    <td className="profile-order-total py-3 px-4 font-semibold">{new Intl.NumberFormat(locale,{ style:'currency',currency:'VND',maximumFractionDigits:0 }).format(Number(order.total_amount || 0))}</td><td className="py-3 px-4"><span className="profile-order-status px-2.5 py-1 rounded-full text-xs font-medium">{orderStatus(order.status)}</span></td></tr>)}</tbody></table></div>}
            <div className="profile-form-actions"><Link className="profile-secondary-button" to="/orders">{tr('Xem tất cả đơn hàng')}</Link></div>
          </div>
          <div className="profile-divider" />
          <div className="profile-section">
            <div className="profile-section-heading"><div><h2>{tr('Cài đặt mật khẩu')}</h2><p>{tr(hasPassword ? 'Đổi mật khẩu định kỳ để bảo vệ tài khoản của bạn.' : 'Đặt mật khẩu cho tài khoản Google')}</p></div><div className="profile-section-icon"><LockKeyhole size={20} /></div></div>
            {message(passwordMessage)}
            {!hasPassword && <div className="profile-google-verification"><p>{tr('Xác thực Google để tạo mật khẩu hoặc xóa tài khoản')}</p>{googleVerification}</div>}
            <form className="profile-form" onSubmit={handlePasswordSubmit}>
              {hasPassword && <div className="profile-form-group"><label htmlFor="current-password">{tr('Mật khẩu hiện tại')}</label><div className="profile-password-wrapper">
                <input id="current-password" type={showCurrentPassword ? 'text' : 'password'} value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} placeholder={tr('Nhập mật khẩu hiện tại')} autoComplete="current-password" required disabled={working} />
                <button type="button" className="profile-password-toggle" onClick={() => setShowCurrentPassword(value => !value)} aria-label={tr(showCurrentPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu')} disabled={working}>{showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>}
              <div className="profile-form-group"><label htmlFor="new-password">{tr('Mật khẩu mới')}</label><div className="profile-password-wrapper">
                <input id="new-password" type={showNewPassword ? 'text' : 'password'} value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder={tr('Ít nhất 8 ký tự')} minLength={8} maxLength={72} autoComplete="new-password" required disabled={working || !hasPassword && !googleVerified} />
                <button type="button" className="profile-password-toggle" onClick={() => setShowNewPassword(value => !value)} aria-label={tr(showNewPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu')} disabled={working}>{showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
              <div className="profile-form-group"><label htmlFor="confirm-password">{tr('Xác nhận mật khẩu')}</label><div className="profile-password-wrapper">
                <input id="confirm-password" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder={tr('Nhập lại mật khẩu')} minLength={8} maxLength={72} autoComplete="new-password" required disabled={working || !hasPassword && !googleVerified} />
                <button type="button" className="profile-password-toggle" onClick={() => setShowConfirmPassword(value => !value)} aria-label={tr(showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu')} disabled={working}>{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
              <div className="profile-form-actions"><button type="submit" className="profile-primary-button" disabled={working || !hasPassword && !googleVerified}>{tr(isChangingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu')}</button></div>
            </form>
          </div>
          <div className="profile-divider" />
          <div className="profile-section"><div className="profile-connect-row"><div className="profile-section-heading profile-connect-heading"><div><h2>{tr('Liên kết tài khoản Google')}</h2><p>{tr('Sử dụng Google để đăng nhập SportHub nhanh chóng và thuận tiện hơn.')}</p></div></div>
            {hasGoogle ? <div className="profile-google-connected"><img src="/google-logo.png" alt="" className="profile-google-logo" /><CheckCircle2 size={17} /><span>{tr('Đã liên kết')}</span></div>
              : <ProfileGoogleLink csrfToken={csrfToken} onUpdated={updateUser} onVerified={googleVerifiedAt} onAuthExpired={authExpired} onActionStart={googleActionStart} onActionEnd={googleActionEnd} disabled={working} />}
          </div></div>
          <div className="profile-divider" />
          <div className="profile-danger-zone"><div className="profile-danger-content"><div className="profile-danger-icon"><Trash2 size={20} /></div><div><h2>{tr('Xóa tài khoản')}</h2><p>{tr('Đóng tài khoản và ẩn danh thông tin cá nhân. Lịch sử giao dịch cần thiết vẫn được lưu để đối soát.')}</p></div></div>
            <button type="button" className="profile-danger-button" disabled={working} onClick={() => { setDeletePassword('');setDeleteConfirmation('');setDeleteEmail('');setDeleteError('');setShowDeletePassword(false);setShowDeleteModal(true); }}>{tr('Xóa tài khoản')}</button></div>
        </section>
      </section>
    </main>
    {showDeleteModal && <div className="profile-modal-overlay" onMouseDown={event => { if(event.target === event.currentTarget)closeDeleteModal(); }}>
      <div ref={deleteDialogRef} tabIndex={-1} onKeyDown={deleteKeyboard} className="profile-delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-description">
        <button type="button" className="profile-modal-close" onClick={closeDeleteModal} aria-label={tr('Đóng')} disabled={working}><X size={19} /></button>
        <div className="profile-delete-icon"><Trash2 size={22} /></div><h2 id="delete-account-title">{tr('Xác nhận xóa tài khoản')}</h2><p id="delete-account-description">{tr('Bạn sẽ không thể đăng nhập sau khi xác nhận. Nhập DELETE để xác nhận đóng tài khoản.')}</p>
        {deleteError && <div className="profile-message error" role="alert"><X size={17} /><span>{tr(deleteError)}</span></div>}
        {!hasPassword && !googleVerified && googleVerification}
        <form onSubmit={handleDeleteAccount}>
          {hasPassword ? <div className="profile-form-group"><label htmlFor="delete-password">{tr('Nhập mật khẩu để xác nhận')}</label><div className="profile-password-wrapper">
            <input id="delete-password" type={showDeletePassword ? 'text' : 'password'} value={deletePassword} onChange={event => setDeletePassword(event.target.value)} placeholder={tr('Mật khẩu của bạn')} autoComplete="current-password" required disabled={working} />
            <button type="button" className="profile-password-toggle" onClick={() => setShowDeletePassword(value => !value)} aria-label={tr(showDeletePassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu')} disabled={working}>{showDeletePassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
            : <div className="profile-form-group"><label htmlFor="delete-email">{tr('Xác nhận email của bạn')}</label><input id="delete-email" type="email" value={deleteEmail} onChange={event => setDeleteEmail(event.target.value)} autoComplete="off" required disabled={working} /></div>}
          <div className="profile-form-group"><label htmlFor="delete-confirmation">{tr('Nhập DELETE để xác nhận')}</label><input id="delete-confirmation" value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} autoComplete="off" spellCheck={false} required disabled={working} /></div>
          <div className="profile-modal-actions"><button type="button" className="profile-secondary-button" onClick={closeDeleteModal} disabled={working}>{tr('Hủy bỏ')}</button>
            <button type="submit" className="profile-danger-confirm" disabled={working || deleteConfirmation !== 'DELETE' || !hasPassword && !googleVerified}>{tr(isDeleting ? 'Đang xóa...' : 'Xác nhận xóa')}</button></div>
        </form>
      </div>
    </div>}
    <Footer /><ChatBox />
  </>;
}
