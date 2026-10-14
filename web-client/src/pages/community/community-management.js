import { communityRequest } from './community-api';

export const POST_STATUS_LABELS = {
  draft: 'Bản nháp',
  pending: 'Chờ duyệt',
  published: 'Đã xuất bản',
  rejected: 'Bị từ chối',
};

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
    throw new Error('Không lấy được mã xác thực. Hãy tải lại trang.');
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