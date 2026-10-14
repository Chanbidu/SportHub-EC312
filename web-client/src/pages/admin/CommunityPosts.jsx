import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DOMPurify from 'dompurify';

import {
  communityRequest,
  formatCommunityDate,
} from '../community/community-api';
import {
  POST_STATUS_LABELS,
  manageCommunityPost,
} from '../community/community-management';

import '../community/community.css';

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
        setError(err.message);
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
      published: 'Duyệt và công khai',
      rejected: 'Từ chối',
      delete: 'Xóa vĩnh viễn',
    };

    const extra = action === 'delete'
      ? '\nBình luận và lượt tim cũng sẽ bị xóa.'
      : '';

    if (
      !window.confirm(
        `${labels[action]} bài "${post.title}"?${extra}`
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
          ? 'Đã duyệt bài. Bài viết hiện được công khai trên Feed.'
          : action === 'rejected'
            ? 'Đã từ chối bài viết.'
            : 'Đã xóa bài viết.'
      );

      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="sh-community sh-community-admin">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Quản lý bài viết cộng đồng</h1>
          <p className="community-muted mt-2">
            Xem nội dung và xét duyệt bài viết trên SportHub.
          </p>
        </div>

        <button
          type="button"
          className="community-button"
          disabled={busy || loading}
          onClick={reload}
        >
          Làm mới
        </button>
      </div>

      <div className="mb-5">
        <label htmlFor="admin-post-status" className="mr-3 font-medium">
          Trạng thái
        </label>

        <select
          id="admin-post-status"
          className="sh-write-input"
          style={{ display: 'inline-block', width: 'auto' }}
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
          <option value="pending">Chờ duyệt</option>
          <option value="published">Đã xuất bản</option>
          <option value="rejected">Bị từ chối</option>
        </select>
      </div>

      {notice && (
        <div className="sh-write-success mb-5" role="status">
          {notice}
        </div>
      )}

      {actionError && (
        <div className="community-error mb-5" role="alert">
          <p>{actionError}</p>
          <p className="mt-2 text-sm">
            Nếu trạng thái bài đã thay đổi, hãy bấm Làm mới để tải lại.
          </p>
        </div>
      )}

      {error && (
        <div className="community-error mb-5" role="alert">
          <p>{error}</p>

          {errorStatus === 401 ? (
            <p className="mt-2">
              Hãy đăng nhập tại{' '}
              <Link to="/community" className="underline">
                trang Cộng đồng
              </Link>
              {' '}rồi quay lại đây.
            </p>
          ) : errorStatus === 403 ? (
            <p className="mt-2">Tài khoản này không có quyền quản trị.</p>
          ) : (
            <button
              type="button"
              className="mt-2 underline"
              onClick={reload}
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className="py-8" role="status">Đang tải danh sách...</p>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article key={post.id} className="community-card">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className={`sh-post-status status-${post.status}`}>
                    {POST_STATUS_LABELS[post.status]}
                  </span>

                  <h2 className="mt-3 break-words text-xl font-bold">
                    {post.title}
                  </h2>

                  <p className="community-muted mt-2 text-sm">
                    {post.author_name} · {post.category_name}
                    {' · '}
                    {formatCommunityDate(post.created_at)}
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
                  Xem nội dung
                </button>
              </div>
            </article>
          ))}

          {!error && posts.length === 0 && (
            <div className="community-card">
              Không có bài viết ở trạng thái này.
            </div>
          )}
        </div>
      )}

      {pagination && (
        <div className="my-6 flex items-center justify-center gap-4">
          <button
            type="button"
            className="community-button"
            disabled={loading || busy || page <= 1}
            onClick={() => {
              setLoading(true);
              setPage((value) => value - 1);
            }}
          >
            Trang trước
          </button>

          <span>
            {page}/{Math.max(1, Number(pagination.total_pages))}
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
            Trang sau
          </button>
        </div>
      )}

      {selected && (
        <section className="community-card mt-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="community-muted text-sm">Nội dung xét duyệt</p>
              <h2 className="mt-2 break-words text-2xl font-bold">
                {selected.title}
              </h2>
            </div>

            <button
              type="button"
              className="community-button"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Đóng
            </button>
          </div>

          {selected.excerpt && (
            <p className="community-muted mt-4">{selected.excerpt}</p>
          )}

          <div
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
                  Duyệt và công khai
                </button>

                <button
                  type="button"
                  className="community-button"
                  disabled={busy}
                  onClick={() => act(selected, 'rejected')}
                >
                  Từ chối
                </button>
              </>
            )}

            {selected.status === 'published' && (
              <Link
                to={`/community/posts/${selected.id}`}
                className="community-button"
              >
                Xem bài công khai
              </Link>
            )}

            <button
              type="button"
              className="community-button"
              disabled={busy}
              onClick={() => act(selected, 'delete')}
            >
              Xóa bài
            </button>

            {busy && <span role="status">Đang xử lý...</span>}
          </div>
        </section>
      )}
    </div>
  );
}