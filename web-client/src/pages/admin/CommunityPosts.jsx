import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DOMPurify from 'dompurify';
import AdminSelect from '../../layout/AdminSelect.jsx';
import { useAdminLocale } from '../../layout/admin-locale.js';

import {
  communityRequest,
} from '../community/community-api';
import {
  manageCommunityPost,
} from '../community/community-management';

import '../community/community.css';

const COMMUNITY_ERRORS = {
  'Máy chủ không trả dữ liệu JSON hợp lệ.': 'The server did not return valid JSON data.',
  'Không lấy được mã xác thực. Hãy tải lại trang.': 'Could not obtain a verification token. Please reload the page.',
  'Mã xác thực yêu cầu không hợp lệ. Vui lòng tải lại trang.': 'The verification token is invalid. Please reload the page.',
  'Không thể xử lý bài viết lúc này.': 'Unable to process posts right now.',
  'Trạng thái bài viết không hợp lệ.': 'Invalid post status.',
  'ID bài viết không hợp lệ.': 'Invalid post ID.',
  'Không tìm thấy bài viết.': 'Post not found.',
  'Bài viết không còn ở trạng thái chờ duyệt.': 'This post is no longer pending review.',
  'Chỉ được duyệt published hoặc từ chối rejected.': 'Posts can only be approved or rejected.',
  'Request phải gửi dữ liệu JSON.': 'The request must contain JSON data.',
  'Dữ liệu JSON không hợp lệ.': 'Invalid JSON data.',
  'Dữ liệu gửi lên không hợp lệ.': 'Invalid submitted data.',
  'Tham số page không hợp lệ.': 'Invalid page parameter.',
  'Tham số limit không hợp lệ.': 'Invalid page size parameter.',
  'Không thể kết nối với máy chủ.': 'Could not connect to the server.',
};

function localizeCommunityError(message, t) {
  const http = /^Không thể xử lý yêu cầu: HTTP (\d+)$/.exec(message);
  return http
    ? t('Không thể xử lý yêu cầu: HTTP {status}', 'Unable to process the request: HTTP {status}', { status: http[1] })
    : t(message, COMMUNITY_ERRORS[message]);
}

function safePostHtml(content) {
  return DOMPurify.sanitize(content || '', {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'h2', 'h3', 'h4', 'ul', 'ol', 'li',
      'blockquote', 'pre', 'code', 'a', 'img',
    ],
    ALLOWED_ATTR: ['href', 'title', 'src', 'alt'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

export default function AdminCommunityPosts() {
  const { locale, t } = useAdminLocale();
  const statusLabels = {
    draft: t('Bản nháp', 'Draft'),
    pending: t('Chờ duyệt', 'Pending review'),
    published: t('Đã xuất bản', 'Published'),
    rejected: t('Bị từ chối', 'Rejected'),
  };
  const formatPostDate = (value) => {
    if (!value) return '—';
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(locale, {
      day: '2-digit', month: '2-digit', year: 'numeric',
    });
  };
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [posts, setPosts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [revision, setRevision] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);

  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const actionLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError('');
      setErrorStatus(null);
      setSelected(null);

      try {
        const result = await communityRequest(
          `/admin/community/posts?status=${status}&page=${page}&limit=10`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setPosts(result.data);
        setPagination(result.pagination);
      } catch (err) {
        if (controller.signal.aborted) return;

        setPosts([]);
        setPagination(null);
        setError(err instanceof TypeError ? 'Không thể kết nối với máy chủ.' : err.message);
        setErrorStatus(err.status);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPosts();

    return () => controller.abort();
  }, [status, page, revision]);

  function reload() {
    setSelected(null);
    setLoading(true);
    setPage(1);
    setRevision((value) => value + 1);
  }

  async function act(post, action) {
    if (actionLock.current) return;

    const labels = {
      published: t('Duyệt và công khai', 'Approve and publish'),
      rejected: t('Từ chối', 'Reject'),
      delete: t('Xóa vĩnh viễn', 'Permanently delete'),
    };

    const extra = action === 'delete'
      ? t('\nBình luận và lượt tim cũng sẽ bị xóa.', '\nComments and likes will also be deleted.')
      : '';

    if (
      !window.confirm(
        t('{action} bài "{title}"?{extra}', '{action} the post "{title}"?{extra}', { action: labels[action], title: post.title, extra })
      )
    ) {
      return;
    }

    actionLock.current = true;
    setBusy(true);
    setActionError('');
    setNotice('');

    try {
      await manageCommunityPost(
        action === 'delete'
          ? `/admin/community/posts/${post.id}`
          : `/admin/community/posts/${post.id}/status`,
        action === 'delete' ? 'DELETE' : 'PUT',
        action === 'delete' ? undefined : { status: action },
        true
      );

      setNotice(
        action === 'published'
          ? { vi: 'Đã duyệt bài. Bài viết hiện được công khai trên Feed.', en: 'Post approved and published to the Feed.' }
          : action === 'rejected'
            ? { vi: 'Đã từ chối bài viết.', en: 'Post rejected.' }
            : { vi: 'Đã xóa bài viết.', en: 'Post deleted.' }
      );

      reload();
    } catch (err) {
      setActionError(err instanceof TypeError ? 'Không thể kết nối với máy chủ.' : err.message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="sh-community sh-community-admin">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('Quản lý bài viết cộng đồng', 'Community post management')}</h1>
          <p className="community-muted mt-2">
            {t('Xem nội dung và xét duyệt bài viết trên SportHub.', 'Review and moderate posts on SportHub.')}
          </p>
        </div>

        <button
          type="button"
          className="community-button"
          disabled={busy || loading}
          onClick={reload}
        >
          {t('Làm mới', 'Refresh')}
        </button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label htmlFor="admin-post-status" className="mr-3 font-medium">
          {t('Trạng thái', 'Status')}
        </label>

        <AdminSelect
          id="admin-post-status"
          className="sh-write-input"
          aria-label={t('Trạng thái bài viết', 'Post status')}
          style={{ width: 'min(100%, 240px)' }}
          value={status}
          disabled={busy || loading}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
            setSelected(null);
            setNotice('');
            setActionError('');
            setLoading(true);
          }}
        >
          <option value="pending">{statusLabels.pending}</option>
          <option value="published">{statusLabels.published}</option>
          <option value="rejected">{statusLabels.rejected}</option>
        </AdminSelect>
      </div>

      {notice && (
        <div className="sh-write-success mb-5" role="status">
          {t(notice)}
        </div>
      )}

      {actionError && (
        <div className="community-error mb-5" role="alert">
          <p>{localizeCommunityError(actionError, t)}</p>
          <p className="mt-2 text-sm">
            {t('Nếu trạng thái bài đã thay đổi, hãy bấm Làm mới để tải lại.', 'If the post status has changed, select Refresh to reload it.')}
          </p>
        </div>
      )}

      {error && (
        <div className="community-error mb-5" role="alert">
          <p>{localizeCommunityError(error, t)}</p>

          {errorStatus === 401 ? (
            <p className="mt-2">
              {t('Hãy đăng nhập tại', 'Sign in on the')}{' '}
              <Link to="/community" className="underline">
                {t('trang Cộng đồng', 'Community page')}
              </Link>
              {' '}{t('rồi quay lại đây.', 'and then return here.')}
            </p>
          ) : errorStatus === 403 ? (
            <p className="mt-2">{t('Tài khoản này không có quyền quản trị.', 'This account does not have administrator access.')}</p>
          ) : (
            <button
              type="button"
              className="mt-2 underline"
              onClick={reload}
            >
              {t('Thử lại', 'Try again')}
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className="py-8" role="status">{t('Đang tải danh sách...', 'Loading posts...')}</p>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article key={post.id} className="community-card">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className={`sh-post-status status-${post.status}`}>
                    {statusLabels[post.status] || post.status}
                  </span>

                  <h2 data-admin-translate="off" className="mt-3 break-words text-xl font-bold">
                    {post.title}
                  </h2>

                  <p data-admin-translate="off" className="community-muted mt-2 text-sm">
                    {post.author_name} · {post.category_name}
                    {' · '}
                    {formatPostDate(post.created_at)}
                  </p>
                </div>

                <button
                  type="button"
                  className="community-button"
                  disabled={busy}
                  onClick={() => {
                    setSelected(post);
                    setActionError('');
                  }}
                >
                  {t('Xem nội dung', 'View content')}
                </button>
              </div>
            </article>
          ))}

          {!error && posts.length === 0 && (
            <div className="community-card">
              {t('Không có bài viết ở trạng thái này.', 'No posts with this status.')}
            </div>
          )}
        </div>
      )}

      {pagination && (
        <div className="my-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            className="community-button"
            disabled={loading || busy || page <= 1}
            onClick={() => {
              setLoading(true);
              setPage((value) => value - 1);
            }}
          >
            {t('Trang trước', 'Previous page')}
          </button>

          <span aria-live="polite">
            {t('Trang {page}/{total}', 'Page {page}/{total}', { page, total: Math.max(1, Number(pagination.total_pages)) })}
          </span>

          <button
            type="button"
            className="community-button"
            disabled={loading || busy || !pagination.has_more}
            onClick={() => {
              setLoading(true);
              setPage((value) => value + 1);
            }}
          >
            {t('Trang sau', 'Next page')}
          </button>
        </div>
      )}

      {selected && (
        <section className="community-card mt-6" aria-labelledby="admin-post-review-title">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="community-muted text-sm">{t('Nội dung xét duyệt', 'Content review')}</p>
              <h2 id="admin-post-review-title" data-admin-translate="off" className="mt-2 break-words text-2xl font-bold">
                {selected.title}
              </h2>
            </div>

            <button
              type="button"
              className="community-button shrink-0"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              {t('Đóng', 'Close')}
            </button>
          </div>

          {selected.excerpt && (
            <p data-admin-translate="off" className="community-muted mt-4 break-words">{selected.excerpt}</p>
          )}

          <div
            data-admin-translate="off"
            className="community-prose mt-6"
            dangerouslySetInnerHTML={{
              __html: safePostHtml(selected.content),
            }}
          />

          <div className="mt-6 flex flex-wrap gap-3 border-t pt-5">
            {selected.status === 'pending' && (
              <>
                <button
                  type="button"
                  className="community-button sh-write-submit"
                  disabled={busy}
                  onClick={() => act(selected, 'published')}
                >
                  {t('Duyệt và công khai', 'Approve and publish')}
                </button>

                <button
                  type="button"
                  className="community-button"
                  disabled={busy}
                  onClick={() => act(selected, 'rejected')}
                >
                  {t('Từ chối', 'Reject')}
                </button>
              </>
            )}

            {selected.status === 'published' && (
              <Link
                to={`/community/posts/${selected.id}`}
                className="community-button"
              >
                {t('Xem bài công khai', 'View published post')}
              </Link>
            )}

            <button
              type="button"
              className="community-button"
              disabled={busy}
              onClick={() => act(selected, 'delete')}
            >
              {t('Xóa bài', 'Delete post')}
            </button>

            {busy && <span role="status">{t('Đang xử lý...', 'Processing...')}</span>}
          </div>
        </section>
      )}
    </div>
  );
}
