const API_BASE = '/api';

export async function communityRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => null);

  if (!result) {
    const error = new Error('Máy chủ không trả dữ liệu JSON hợp lệ.');
    error.status = response.status;
    throw error;
  }

  if (!response.ok || !result.success) {
    const error = new Error(
      result.message || `Không thể xử lý yêu cầu: HTTP ${response.status}`
    );

    error.status = response.status;
    throw error;
  }

  return result;
}

export function formatCommunityDate(value) {
  if (!value) return '';

  // MySQL hiện trả ngày giờ dạng "YYYY-MM-DD HH:mm:ss".
  const date = new Date(String(value).replace(' ', 'T'));

  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function safeImageUrl(value) {
  if (!value || typeof value !== 'string') return '';

  try {
    const url = new URL(value, window.location.origin);

    return ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
}