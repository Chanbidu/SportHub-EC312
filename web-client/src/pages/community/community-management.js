import { getLanguage, tr } from '../../i18n/index.js';
import { communityRequest } from './community-api.js';

export const POST_STATUS_LABELS = {
  draft: 'Bản nháp',
  pending: 'Chờ duyệt',
  published: 'Đã xuất bản',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
};

export const POST_STATUS_LABELS_EN = {
  draft: 'Draft',
  pending: 'Pending',
  published: 'Published',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function getPostStatusLabel(status, languageOverride) {
  const lang = languageOverride === 'en' || languageOverride === 'vi'
    ? languageOverride
    : getLanguage();
  const map = lang === 'en' ? POST_STATUS_LABELS_EN : POST_STATUS_LABELS;
  return map[status] || status;
}

export async function manageCommunityPost(
  path,
  method,
  body,
  admin = false
) {
  const tokenResult = await communityRequest(
    admin ? '/admin/community/csrf' : '/community/csrf'
  );

  const token = tokenResult.data?.csrf_token;

  if (!token) {
    const messageVi = 'Không lấy được mã xác thực. Hãy tải lại trang.';
    const messageEn = 'Unable to obtain a security token. Please reload the page.';
    const error = new Error(tr(messageVi, messageEn));
    error.messageVi = messageVi;
    error.messageEn = messageEn;
    throw error;
  }

  return communityRequest(path, {
    method,
    headers: {
      'X-CSRF-Token': token,
      ...(body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}