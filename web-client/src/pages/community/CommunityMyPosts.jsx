import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import Header from '../components/header.jsx';
import ChatBox from '../components/ChatBox.jsx';
import { useLanguage } from '../../i18n';
import {
  communityRequest,
  formatCommunityDate,
  translateCommunityCategory,
  translateCommunityError,
} from './community-api';
import {
  getPostStatusLabel,
  manageCommunityPost,
} from './community-management';

import './community.css';

export default function CommunityMyPosts() {
  const { language, tr } = useLanguage();
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [revision, setRevision] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [needLogin, setNeedLogin] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);

  const actionLock = useRef(false);

  useEffect(() => {
    document.title = tr(
      'Bài viết của tôi - SportHub Journal',
      'My Posts - SportHub Journal'
    );
  }, [language]);

  useEffect(() => {
    function onAuthChange() {
      setPosts([]);
      setPagination(null);
      setLoading(true);
      setPage(1);
      setRevision((value) => value + 1);
    }

    window.addEventListener('zosan:auth-change', onAuthChange);

    return () => {
      window.removeEventListener('zosan:auth-change', onAuthChange);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError(null);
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
        setError(err);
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
      tr(
        'Xóa bài "{title}"?\n\nBình luận và lượt tim của bài cũng sẽ bị xóa.',
        'Delete "{title}"?\n\nAll comments and likes on this post will also be permanently deleted.',
        { title: post.title }
      )
    );

    if (!confirmed) return;

    actionLock.current = true;
    setBusyId(String(post.id));
    setActionError(null);
    setNotice(null);

    try {
      await manageCommunityPost(
        `/community/posts/${post.id}`,
        'DELETE'
      );

      setNotice({ vi: 'Đã xóa bài viết.', en: 'Post deleted.' });
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      actionLock.current = false;
      setBusyId(null);
    }
  }

  function login() {
    window.dispatchEvent(
      new CustomEvent('zosan:open-auth', {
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
              <h1 className="text-3xl font-bold">{tr('Bài viết của tôi', 'My Posts')}</h1>
              <p className="community-muted mt-2">
                {tr(
                  'Quản lý bản nháp, bài chờ duyệt và bài đã xuất bản.',
                  'Manage your drafts, pending submissions, and published articles.'
                )}
              </p>
            </div>

            <Link to="/community/write" className="community-button">
              {tr('+ Viết bài', '+ Write post')}
            </Link>
          </div>

          <Link to="/community" className="community-button mb-5">
            {tr('← Về Cộng đồng', '← Back to Community')}
          </Link>

          {notice && (
            <div className="sh-write-success mb-5" role="status">
              {tr(notice.vi, notice.en)}
            </div>
          )}

          {actionError && (
            <div className="community-error mb-5" role="alert">
              {translateCommunityError(
                actionError,
                language,
                'Không thể xóa bài viết.',
                'Unable to delete post.'
              )}
            </div>
          )}

          {error && (
            <div className="community-error mb-5" role="alert">
              <p>
                {needLogin
                  ? tr(
                      'Bạn cần đăng nhập để xem bài viết của mình.',
                      'Please sign in to view your posts.'
                    )
                  : translateCommunityError(
                      error,
                      language,
                      'Không thể tải danh sách bài viết.',
                      'Unable to load your posts.'
                    )}
              </p>

              <button
                type="button"
                className="community-button mt-3"
                onClick={needLogin ? login : reload}
              >
                {needLogin ? tr('Đăng nhập', 'Sign in') : tr('Thử lại', 'Try again')}
              </button>
            </div>
          )}

          {loading ? (
            <p className="py-8" role="status">
              {tr('Đang tải bài viết...', 'Loading posts...')}
            </p>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <article key={post.id} className="community-card">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <span className={`sh-post-status status-${post.status}`}>
                      {getPostStatusLabel(post.status, language)}
                    </span>

                    <span className="community-muted text-sm">
                      {translateCommunityCategory(post.category_name, post.category_slug, language)}
                    </span>
                  </div>

                  <h2 className="break-words text-xl font-bold">
                    {post.title}
                  </h2>

                  {post.excerpt && (
                    <p className="community-muted mt-3">{post.excerpt}</p>
                  )}

                  <p className="community-muted mt-3 text-sm">
                    {tr('Cập nhật: {date}', 'Updated: {date}', {
                      date: formatCommunityDate(post.updated_at, language),
                    })}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-3">
                    {busyId === null && (
                      <Link
                        to={`/community/edit/${post.id}`}
                        className="community-button"
                      >
                        {post.status === 'draft'
                          ? tr('Mở bản nháp', 'Open draft')
                          : tr('Chỉnh sửa', 'Edit')}
                      </Link>
                    )}

                    {post.status === 'published' && (
                      <Link
                        to={`/community/posts/${post.id}`}
                        className="community-button"
                      >
                        {tr('Xem bài công khai', 'View published post')}
                      </Link>
                    )}

                    <button
                      type="button"
                      className="community-button"
                      disabled={busyId !== null}
                      onClick={() => deletePost(post)}
                    >
                      {busyId === String(post.id)
                        ? tr('Đang xóa...', 'Deleting...')
                        : tr('Xóa bài', 'Delete')}
                    </button>
                  </div>
                </article>
              ))}

              {!error && posts.length === 0 && (
                <div className="community-card">
                  {tr('Bạn chưa có bài viết nào.', "You haven't written any posts yet.")}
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
                {tr('Trang trước', 'Previous')}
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
                {tr('Trang sau', 'Next')}
              </button>
            </div>
          )}
        </div>
      </main>
      <ChatBox />
    </>
  );
}