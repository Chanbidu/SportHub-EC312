import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Heart, MessageCircle, ArrowRight, Loader2 } from 'lucide-react';

import Header from '../components/header.jsx';

import {
  communityRequest,
  formatCommunityDate,
  safeImageUrl,
} from './community-api';

import './community.css';

const PAGE_SIZE = 6;

function PostCard({ post }) {
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="community-card flex h-full flex-col">
      {cover && !imageFailed && (
        <img
          src={cover}
          alt=""
          loading="lazy"
          className="community-cover"
          onError={() => setImageFailed(true)}
        />
      )}

      <div>
        <span className="community-category">
          {post.category_name}
        </span>
      </div>

      <h2 className="mt-4 text-xl font-bold leading-snug">
        <Link
          to={`/community/posts/${post.id}`}
          className="community-title"
        >
          {post.title}
        </Link>
      </h2>

      <p className="community-muted mt-3 text-sm leading-6 break-words">
        {post.excerpt || 'Mở bài viết để đọc chia sẻ từ cộng đồng SportHub.'}
      </p>

      <div className="community-muted mt-5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span>{post.author_name}</span>
        <span>{formatCommunityDate(post.published_at)}</span>
      </div>

      <div
        className="mt-auto flex items-center justify-between gap-3 pt-6"
      >
        <div className="community-muted flex items-center gap-4 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Heart size={16} aria-hidden="true" />
            <span>{post.like_count} tim</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <MessageCircle size={16} aria-hidden="true" />
            <span>{post.comment_count} bình luận</span>
          </span>
        </div>

        <Link
          to={`/community/posts/${post.id}`}
          className="community-title inline-flex items-center gap-1 text-sm font-semibold"
          aria-label={`Đọc bài: ${post.title}`}
        >
          Đọc <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function FeedResults({ categoryId }) {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError('');

      const query = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (categoryId) {
        query.set('category_id', categoryId);
      }

      try {
        const result = await communityRequest(
          `/community/posts?${query}`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setPosts((current) => {
          if (page === 1) return result.data;

          // Tránh hiển thị trùng khi Feed có bài mới trong lúc tải thêm.
          const unique = new Map(
            current.map((post) => [post.id, post])
          );

          result.data.forEach((post) => {
            unique.set(post.id, post);
          });

          return [...unique.values()];
        });

        setPagination(result.pagination);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Không thể tải bài viết.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPosts();

    return () => controller.abort();
  }, [categoryId, page, attempt]);

  return (
    <section aria-label="Danh sách bài viết" aria-busy={loading}>
      {pagination && (
        <p className="community-muted mb-4 text-sm" aria-live="polite">
          Đang hiển thị {posts.length} / {pagination.total} bài viết
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>

      {error && (
        <div className="community-error mt-5" role="alert">
          <p>{error}</p>

          <button
            type="button"
            className="mt-2 font-semibold underline"
            onClick={() => {
              setLoading(true);
              setAttempt((value) => value + 1);
            }}
            disabled={loading}
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="community-card py-12 text-center">
          <h2 className="text-xl font-bold">Chưa có bài viết</h2>
          <p className="community-muted mt-2">
            Danh mục này chưa có bài viết được duyệt.
          </p>
        </div>
      )}

      {loading && (
        <div
          className="community-muted flex items-center justify-center gap-2 py-8"
          role="status"
        >
          <Loader2 size={20} className="animate-spin" />
          Đang tải bài viết...
        </div>
      )}

      {!error && pagination?.has_more && (
        <div className="mt-6 text-center">
          <button
            type="button"
            className="community-button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setPage((value) => value + 1);
            }}
          >
            {loading ? 'Đang tải...' : 'Tải thêm bài viết'}
          </button>
        </div>
      )}
    </section>
  );
}

export default function CommunityFeed() {
  const [searchParams, setSearchParams] = useSearchParams();

  const categoryId = searchParams.get('category_id') || '';

  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [categoryAttempt, setCategoryAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCategoryError('');

    communityRequest('/community/categories', {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setCategories(result.data);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCategoryError(error.message);
        }
      });

    return () => controller.abort();
  }, [categoryAttempt]);

  function selectCategory(id) {
    setSearchParams(id ? { category_id: String(id) } : {});
  }

  return (
    <>
      <Header />

      <main className="sh-community">
        <div className="community-container">
          <section className="community-hero">
            <p className="text-sm font-semibold tracking-widest text-emerald-200">
              SPORTHUB COMMUNITY
            </p>

            <h1>Cùng chơi. Cùng chia sẻ.</h1>

            <p className="max-w-2xl text-sm leading-7 text-slate-200 md:text-base">
              Kinh nghiệm, câu chuyện và góc nhìn từ những người yêu
              cầu lông, pickleball và bóng đá.
            </p>

            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              {['Cầu lông', 'Pickleball', 'Bóng đá'].map((sport) => (
                <span
                  key={sport}
                  className="rounded-full border border-white/25 px-3 py-1.5"
                >
                  {sport}
                </span>
              ))}
            </div>
          </section>
          <div className="my-5 flex flex-wrap justify-end gap-3">
  <Link to="/community/my-posts" className="community-button">
    Bài viết của tôi
  </Link>

  <Link to="/community/write" className="community-button">
    + Viết bài
  </Link>
</div>
          <div className="my-7">
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Lọc theo danh mục"
            >
              <button
                type="button"
                className="community-chip"
                aria-pressed={categoryId === ''}
                onClick={() => selectCategory('')}
              >
                Tất cả
              </button>

              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className="community-chip"
                  aria-pressed={categoryId === String(category.id)}
                  onClick={() => selectCategory(category.id)}
                >
                  {category.name}
                </button>
              ))}
            </div>

            {categoryError && (
              <div className="community-error mt-3" role="alert">
                {categoryError}
                <button
                  type="button"
                  className="ml-3 underline"
                  onClick={() => setCategoryAttempt((value) => value + 1)}
                >
                  Tải lại danh mục
                </button>
              </div>
            )}
          </div>

          {/* Đổi danh mục sẽ tạo lại danh sách từ trang 1. */}
          <FeedResults
            key={categoryId || 'all'}
            categoryId={categoryId}
          />
        </div>
      </main>
    </>
  );
}