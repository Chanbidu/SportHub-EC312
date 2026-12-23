const API = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export async function bookingFinanceApi(path, options = {}) {
  const controller = options.signal ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;
  try {
    const response = await fetch(`${API}${path}`, {
      credentials: 'include', cache: 'no-store', ...options, signal: options.signal || controller?.signal,
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success !== true) {
      const error = new Error(result?.message || 'Không thể tải dữ liệu thanh toán.');
      error.status = response.status;
      error.data = result?.data || null;
      error.fallbackRecommended = Boolean(result?.data?.fallback_recommended);
      if (options.method && !error.fallbackRecommended && (response.status >= 500 || (response.ok && !result))) {
        error.code = 'outcome_unknown';
      }
      throw error;
    }
    return result.data;
  } catch (error) {
    if (options.method && (error.name === 'AbortError' || error instanceof TypeError)) {
      // DOMException.code is read-only. Preserve the cause without modifying it.
      const uncertain = new Error('Kết quả giao dịch chưa xác định.', { cause: error });
      uncertain.code = 'outcome_unknown';
      throw uncertain;
    }
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function financeError(error, language, t) {
  if (error?.code === 'outcome_unknown') return t('Chưa xác định được kết quả do kết nối gián đoạn. Hãy kiểm tra trạng thái vừa tải lại trước khi thao tác tiếp; không tự gửi lại yêu cầu.', 'The connection was interrupted and the outcome is unknown. Review the refreshed status before continuing; the request was not automatically retried.');
  if (language === 'vi' && error?.message && !(error instanceof TypeError)) return error.message;
  if (language === 'en' && error?.message && !(error instanceof TypeError) && ![401, 403].includes(error?.status)) {
    const translated = t(error.message);
    if (translated && translated !== error.message) return translated;
  }
  if (error?.status === 401) return t('Vui lòng đăng nhập lại.', 'Please sign in again.');
  if (error?.status === 403) return t('Bạn không có quyền hoặc phiên xác thực đã hết hạn. Hãy tải lại trang.', 'Access denied or security session expired. Please reload the page.');
  if (error?.status === 409) return t('Giao dịch hoặc trạng thái đã thay đổi. Hãy tải lại để kiểm tra trước khi thao tác tiếp.', 'The transaction or status has changed. Refresh and review it before continuing.');
  if (error?.status === 422) return t('Thông tin chưa hợp lệ hoặc thao tác không đáp ứng chính sách.', 'Invalid details or the action does not meet the policy.');
  return t('Không thể xử lý thanh toán. Vui lòng thử lại.', 'Unable to process the payment. Please try again.');
}

export function financeDate(value, locale) {
  if (!value) return '—';
  const raw = String(value).replace(' ', 'T');
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}+07:00`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale, {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date) : '—';
}

export function announceFinanceChange() {
  window.dispatchEvent(new CustomEvent('zosan:booking-finance-change'));
  window.dispatchEvent(new CustomEvent('zosan:finance-change'));
}
