export const SETTINGS_DEFAULTS = Object.freeze({
  theme: 'system', language: 'vi', reduce_motion: false,
  profile_visibility: 'public', activity_visibility: 'friends', contact_permission: 'friends',
});

const choices = {
  theme: ['light', 'dark', 'system'], language: ['vi', 'en'],
  profile_visibility: ['public', 'friends', 'private'], activity_visibility: ['public', 'friends', 'private'],
  contact_permission: ['everyone', 'friends', 'nobody'],
};

/** A successful response must contain real saved values, not guessed defaults. */
export function normalizeSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (Object.entries(choices).some(([key, values]) => !values.includes(value[key]))
    || typeof value.reduce_motion !== 'boolean') return null;
  return Object.fromEntries(Object.keys(SETTINGS_DEFAULTS).map(key => [key, value[key]]));
}

export function normalizeSettingsSessions(value) {
  if (!Array.isArray(value)) return null;
  if (value.some(row => !row || typeof row !== 'object' || Array.isArray(row))) return null;
  return value.map(row => ({ ...row,
    is_current: row.is_current === true || row.is_current === 1 || row.is_current === '1' || row.current === true,
    device: row.device_name || row.device || row.operating_system || '',
    browser: row.browser_name || row.browser || row.user_agent || '',
  }));
}

export function normalizeClearedHistory(data) {
  const value = data?.deleted_count;
  const count = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return data?.processed === true && Number.isSafeInteger(count) && count >= 0 ? count : null;
}

export function validSettingsExport(value) {
  return Boolean(value && typeof value.export_version === 'string' && value.export_version
    && typeof value.exported_at === 'string' && Number.isFinite(Date.parse(value.exported_at))
    && value.profile && !Array.isArray(value.profile) && Number.isSafeInteger(Number(value.profile.user_id)) && Number(value.profile.user_id) > 0
    && normalizeSettings(value.settings));
}

export function settingsErrorText(error, language = 'vi') {
  if (error?.status === 401) return language === 'en' ? 'Sign in to save and manage your account settings.' : 'Vui lòng đăng nhập để lưu và quản lý cài đặt tài khoản.';
  if (error?.status === 403) return language === 'en' ? 'Your security session changed. Reload the page and try again.' : 'Phiên xác thực đã thay đổi. Hãy tải lại trang và thử lại.';
  if (error?.name === 'AbortError') return language === 'en' ? 'The request was interrupted. Check the result before trying again.' : 'Yêu cầu bị gián đoạn. Hãy kiểm tra kết quả trước khi thử lại.';
  if (language === 'en' && error?.message_en) return error.message_en;
  if (language === 'vi' && error?.message && !(error instanceof TypeError)) return error.message;
  return language === 'en' ? 'Unable to complete this action. Please try again.' : 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.';
}

/** This client never retries mutations; an interrupted write may already have completed. */
export function createSettingsClient(fetcher = (...args) => fetch(...args)) {
  let csrf = '';
  const reset = () => { csrf = ''; };
  async function request(path = '', { method = 'GET', body, signal } = {}) {
    const write = method !== 'GET';
    if (write && !csrf) await request('', { signal });
    if (write && !csrf) {
      const error = new Error('Không nhận được mã xác thực. Hãy tải lại trang.');
      error.status = 403; error.message_en = 'Security token missing. Please reload the page.'; throw error;
    }
    const response = await fetcher(`/api/settings${path}`, {
      method, credentials: 'include', cache: 'no-store', signal,
      headers: { Accept: 'application/json', ...(write ? { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' } : {}) },
      ...(write ? { body: JSON.stringify(body ?? {}) } : {}),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.success !== true || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      const error = new Error(payload?.message || 'Phản hồi từ máy chủ không hợp lệ.');
      error.status = response.status;
      error.message_en = payload?.message_en || (!payload?.message ? 'Invalid response from the server.' : undefined);
      if ([401, 403].includes(response.status)) reset();
      throw error;
    }
    if (typeof payload.data.csrf_token === 'string' && /^[a-f0-9]{64}$/i.test(payload.data.csrf_token)) csrf = payload.data.csrf_token;
    return payload;
  }
  return { request, reset };
}
