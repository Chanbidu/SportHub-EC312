import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import Header from '../components/header.jsx';
import {
  communityRequest,
  formatCommunityDate,
} from './community-api';
import {
  POST_STATUS_LABELS,
  manageCommunityPost,
} from './community-management';

import './community.css';

export default function CommunityMyPosts() {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [revision, setRevision] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [needLogin, setNeedLogin] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const actionLock = useRef(false);

  useEffect(() => {
    function onAuthChange() {
      setPosts([]);
      setPagination(null);
      setLoading(true);
      setPage(1);
      setRevision((value) => value + 1);
    }

    window.addEventListener('SportHub:auth-change', onAuthChange);

    return () => {
      window.removeEventListener('SportHub:auth-change', onAuthChange);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError('');
      setNeedLogin(false);

      try {
        const result = await communityRequest(
          `/community/my-posts?page=${page}&limit=10`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setPosts(result.data);
        setPagination(result.pagination);
      } catch (err) {
        if (controller.signal.aborted) return;

        setPosts([]);
        setPagination(null);
        setNeedLogin(err.status === 401);
        setError(err.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPosts();

    return () => controller.abort();
  }, [page, revision]);

  function reload() {
    setLoading(true);
    setPage(1);
    setRevision((value) => value + 1);
  }

  async function deletePost(post) {
    if (actionLock.current) return;

    const confirmed = window.confirm(
      `Xóa bài "${post.title}"?\n\nBình luận và lượt tim của bài cũng sẽ bị xóa.`
    );

    if (!confirmed) return;

    actionLock.current = true;
    setBusyId(String(post.id));
    setActionError('');
    setNotice('');

    try {
      await manageCommunityPost(
        `/community/posts/${post.id}`,
        'DELETE'
      );

      setNotice('Đã xóa bài viết.');
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      actionLock.current = false;
      setBusyId(null);
    }
  }

  function login() {
    window.dispatchEvent(
      new CustomEvent('SportHub:open-auth', {
        detail: { mode: 'login' },
      })
    );
  }

  return (
    <>
      <Header />

      <main className="sh-community">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold">Bài viết của tôi</h1>
              <p className="community-muted mt-2">
                Quản lý bản nháp, bài chờ duyệt và bài đã xuất bản.
              </p>
            </div>

            <Link to="/community/write" className="community-button">
              + Viết bài
            </Link>
          </div>

          <Link to="/community" className="community-button mb-5">
            ← Về Cộng đồng
          </Link>

          {notice && (
            <div className="sh-write-success mb-5" role="status">
              {notice}
            </div>
          )}

          {actionError && (
            <div className="community-error mb-5" role="alert">
              {actionError}
            </div>
          )}

          {error && (
            <div className="community-error mb-5" role="alert">
              <p>{error}</p>

              <button
                type="button"
                className="community-button mt-3"
                onClick={needLogin ? login : reload}
              >
                {needLogin ? 'Đăng nhập' : 'Thử lại'}
              </button>
            </div>
          )}

          {loading ? (
            <p className="py-8" role="status">
              Đang tải bài viết...
            </p>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <article key={post.id} className="community-card">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <span className={`sh-post-status status-${post.status}`}>
                      {POST_STATUS_LABELS[post.status] || post.status}
                    </span>

                    <span className="community-muted text-sm">
                      {post.category_name}
                    </span>
                  </div>

                  <h2 className="break-words text-xl font-bold">
                    {post.title}
                  </h2>

                  {post.excerpt && (
                    <p className="community-muted mt-3">{post.excerpt}</p>
                  )}

                  <p className="community-muted mt-3 text-sm">
                    Cập nhật: {formatCommunityDate(post.updated_at)}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-3">
                    {busyId === null && (
                      <Link
                        to={`/community/edit/${post.id}`}
                        className="community-button"
                      >
                        {post.status === 'draft'
                          ? 'Mở bản nháp'
                          : 'Chỉnh sửa'}
                      </Link>
                    )}

                    {post.status === 'published' && (
                      <Link
                        to={`/community/posts/${post.id}`}
                        className="community-button"
                      >
                        Xem bài công khai
                      </Link>
                    )}

                    <button
                      type="button"
                      className="community-button"
                      disabled={busyId !== null}
                      onClick={() => deletePost(post)}
                    >
                      {busyId === String(post.id) ? 'Đang xóa...' : 'Xóa bài'}
                    </button>
                  </div>
                </article>
              ))}

              {!error && posts.length === 0 && (
                <div className="community-card">
                  Bạn chưa có bài viết nào.
                </div>
              )}
            </div>
          )}

          {pagination && (
            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                className="community-button"
                disabled={loading || busyId !== null || page <= 1}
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
                disabled={loading || busyId !== null || !pagination.has_more}
                onClick={() => {
                  setLoading(true);
                  setPage((value) => value + 1);
                }}
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      </main>
    </>
  );
}