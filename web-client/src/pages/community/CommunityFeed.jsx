import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Clock3,
  Flame,
  Heart,
  Loader2,
  MessageCircle,
  PenLine,
  Search,
  X,
} from 'lucide-react';

import Header from '../components/header.jsx';
import Footer from '../components/footer.jsx';

import {
  communityRequest,
  formatCommunityDate,
  safeImageUrl,
} from './community-api';

import './community.css';

const PAGE_SIZE = 12;

function estimateReadMinutes(post) {
  const source = `${post?.title || ''} ${post?.excerpt || ''} ${post?.content || ''}`
    .replace(/<[^>]+>/g, ' ')
    .trim();
  const words = source ? source.split(/\s+/).length : 0;
  return Math.max(3, Math.min(8, Math.round(words / 180) || 4));
}

function CoverStoryCard({ post }) {
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);

  return (
    <article className="comm-cover-story">
      <Link to={`/community/posts/${post.id}`} className="comm-cover-media">
        {cover && !imageFailed ? (
          <img
            src={cover}
            alt={post.title}
            className="comm-cover-img"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="comm-cover-fallback" aria-hidden="true">
            <BookOpen size={42} />
          </div>
        )}
        <div className="comm-cover-scrim" aria-hidden="true" />
        <div className="comm-cover-badges">
          <span className="comm-pill-hot">
            <Flame size={12} /> TIN TIÊU ĐIỂM
          </span>
          <span className="comm-pill-glass">{post.category_name}</span>
        </div>
      </Link>

      <div className="comm-cover-body">
        <div className="comm-meta-mono">
          <span>01 · {post.author_name || 'SportHub Editorial'}</span>
          <span>·</span>
          <span>{formatCommunityDate(post.published_at)}</span>
          <span>·</span>
          <span className="comm-meta-inline">
            <Clock3 size={12} /> {readMins} phút đọc
          </span>
        </div>

        <h2>
          <Link to={`/community/posts/${post.id}`} className="comm-story-link">
            {post.title}
          </Link>
        </h2>

        <p className="comm-cover-excerpt">
          {post.excerpt || 'Mở bài viết để đọc bản tin và phân tích chuyên sâu từ SportHub Journal.'}
        </p>

        <div className="comm-cover-foot">
          <div className="comm-metrics">
            <span>
              <Heart size={15} aria-hidden="true" /> {post.like_count} tim
            </span>
            <span>
              <MessageCircle size={15} aria-hidden="true" /> {post.comment_count} bình luận
            </span>
          </div>

          <Link to={`/community/posts/${post.id}`} className="comm-cream-pill is-sm">
            <span>Đọc bài tiêu điểm</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function DispatchRow({ post, index }) {
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);

  return (
    <Link to={`/community/posts/${post.id}`} className="comm-dispatch-row">
      <div className="comm-dispatch-thumb">
        {cover && !imageFailed ? (
          <img
            src={cover}
            alt={post.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="comm-thumb-fallback" aria-hidden="true">
            <BookOpen size={20} />
          </div>
        )}
      </div>

      <div className="comm-dispatch-body">
        <div className="comm-dispatch-top">
          <span className="comm-num-mono">
            {String(index + 1).padStart(2, '0')} · {post.category_name}
          </span>
          <span className="comm-read-mono">{readMins}p</span>
        </div>

        <h3>{post.title}</h3>

        <div className="comm-dispatch-foot">
          <span>{formatCommunityDate(post.published_at)}</span>
          <span className="comm-dispatch-arrow" aria-hidden="true">
            <ArrowUpRight size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}

function PostCard({ post, index }) {
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);

  return (
    <article className="comm-grid-card">
      <Link to={`/community/posts/${post.id}`} className="comm-grid-media">
        {cover && !imageFailed ? (
          <img
            src={cover}
            alt={post.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="comm-cover-fallback" aria-hidden="true">
            <BookOpen size={30} />
          </div>
        )}
        <div className="comm-grid-scrim" aria-hidden="true" />
        <span className="comm-pill-glass comm-grid-badge">{post.category_name}</span>
      </Link>

      <div className="comm-grid-body">
        <div className="comm-grid-meta">
          <span className="comm-num-mono">
            {String(index + 1).padStart(2, '0')} · {post.author_name || 'SportHub'}
          </span>
          <span className="comm-read-mono">
            <Clock3 size={11} /> {readMins} phút
          </span>
        </div>

        <h3>
          <Link to={`/community/posts/${post.id}`} className="comm-story-link">
            {post.title}
          </Link>
        </h3>

        <p className="comm-grid-excerpt">
          {post.excerpt || 'Mở bài viết để đọc chia sẻ từ cộng đồng SportHub.'}
        </p>

        <div className="comm-grid-foot">
          <div className="comm-metrics">
            <span>
              <Heart size={14} aria-hidden="true" /> {post.like_count}
            </span>
            <span>
              <MessageCircle size={14} aria-hidden="true" /> {post.comment_count}
            </span>
            <span className="comm-date-dot">{formatCommunityDate(post.published_at)}</span>
          </div>

          <Link
            to={`/community/posts/${post.id}`}
            className="comm-read-link"
            aria-label={`Đọc bài: ${post.title}`}
          >
            <span>Đọc</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function FeedResults({ categoryId, searchQuery, onResetFilters }) {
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

      if (searchQuery) {
        query.set('q', searchQuery);
      }

      try {
        const result = await communityRequest(
          `/community/posts?${query}`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setPosts((current) => {
          if (page === 1) return result.data;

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
  }, [categoryId, searchQuery, page, attempt]);

  const showMagazineHero = !categoryId && !searchQuery && posts.length >= 2;
  const coverStory = showMagazineHero ? posts[0] : null;
  const dispatchStories = showMagazineHero ? posts.slice(1, 5) : [];
  const archivePosts = showMagazineHero ? posts.slice(5) : posts;
  const archiveOffset = showMagazineHero ? 5 : 0;

  return (
    <section aria-label="Danh sách bài viết" aria-busy={loading}>
      {pagination && (
        <div className="comm-results-bar" aria-live="polite">
          <span>
            Đang hiển thị <strong>{posts.length}</strong> / {pagination.total} bài viết
            {searchQuery ? (
              <>
                {' '}cho từ khóa <strong>“{searchQuery}”</strong>
              </>
            ) : null}
          </span>
          {(searchQuery || categoryId) && onResetFilters && (
            <button type="button" className="comm-clear-filter" onClick={onResetFilters}>
              Xem tất cả bài viết
            </button>
          )}
        </div>
      )}

      {showMagazineHero && coverStory && (
        <div className="comm-spotlight-section">
          <div className="comm-subhead">
            <span className="comm-index-tag is-hot">
              <Flame size={13} /> BẢN TIN THỂ THAO MỚI NHẤT
            </span>
          </div>

          <div className="comm-spotlight-split">
            <CoverStoryCard post={coverStory} />
            <div className="comm-dispatch-panel">
              <div className="comm-dispatch-head">
                <span>TIN MỚI CẬP NHẬT</span>
                <span className="comm-dispatch-count">{dispatchStories.length} tin mới</span>
              </div>
              <div className="comm-dispatch-list">
                {dispatchStories.map((story, idx) => (
                  <DispatchRow key={story.id} post={story} index={idx + 1} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {archivePosts.length > 0 && (
        <div className="comm-archive-section">
          {showMagazineHero && (
            <div className="comm-subhead">
              <span className="comm-index-tag">
                GÓC KINH NGHIỆM & REVIEW DỤNG CỤ
              </span>
              <h2 className="comm-section-title">CHIA SẺ CHUYÊN SÂU TỪ SÂN ĐẤU</h2>
            </div>
          )}

          <div className="comm-archive-grid">
            {archivePosts.map((post, idx) => (
              <PostCard key={post.id} post={post} index={archiveOffset + idx} />
            ))}
          </div>
        </div>
      )}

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
          <h2 className="text-xl font-bold">Không tìm thấy bài viết phù hợp</h2>
          <p className="community-muted mt-2">
            {searchQuery
              ? `Chưa có bài viết nào khớp với từ khóa “${searchQuery}”.`
              : 'Danh mục này chưa có bài viết được duyệt.'}
          </p>
          {(searchQuery || categoryId) && onResetFilters && (
            <button
              type="button"
              className="comm-cream-pill is-sm mt-4"
              onClick={onResetFilters}
            >
              Xem tất cả bài viết
            </button>
          )}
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
        <div className="mt-8 text-center">
          <button
            type="button"
            className="comm-ghost-pill"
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
  useEffect(() => {
    document.title = 'SportHub Journal — Cộng đồng & Tin tức Thể thao';
  }, []);

  const categoryId = searchParams.get('category_id') || '';
  const searchQuery = (searchParams.get('q') || '').trim();

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [categoryAttempt, setCategoryAttempt] = useState(0);

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchQuery) return undefined;

    const timer = window.setTimeout(() => {
      const next = {};
      if (categoryId) next.category_id = categoryId;
      if (trimmed) next.q = trimmed;
      setSearchParams(next, { replace: true });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery, categoryId, setSearchParams]);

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
    const next = {};
    if (id) next.category_id = String(id);
    if (searchQuery) next.q = searchQuery;
    setSearchParams(next);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    const next = {};
    if (categoryId) next.category_id = categoryId;
    if (trimmed) next.q = trimmed;
    setSearchParams(next);
  }

  function clearSearch() {
    setSearchInput('');
    const next = {};
    if (categoryId) next.category_id = categoryId;
    setSearchParams(next);
  }

  function resetAllFilters() {
    setSearchInput('');
    setSearchParams({});
  }

  return (
    <div className="community-route">
      <Header />

      <main className="sh-community">
        {/* Editorial Magazine Masthead */}
        <section className="comm-masthead">
          <div className="comm-masthead-inner">
            <div className="comm-masthead-copy">
              <span className="comm-index-tag">
                SPORTHUB JOURNAL · CỘNG ĐỒNG & TIN TỨC
              </span>
              <h1>
                TIN NÓNG. GÓC NHÌN.
                <br />
                <span>ĐAM MÊ SÂN ĐẤU.</span>
              </h1>
              <p>
                Cập nhật tin tức thể thao nóng hổi nhất cùng những bài review dụng cụ, chiến thuật và trải nghiệm thực tế từ cộng đồng người chơi Việt Nam.
              </p>
            </div>

            <div className="comm-masthead-actions">
              <Link to="/community/write" className="comm-cream-pill">
                <PenLine size={15} />
                <span>Viết bài chia sẻ</span>
                <ArrowUpRight size={15} />
              </Link>
              <Link to="/community/my-posts" className="comm-ghost-pill is-dark-surface">
                <span>Bài viết của tôi</span>
              </Link>
            </div>
          </div>
        </section>

        <div className="community-container">
          {/* Underline Category Navigation & Search */}
          <div className="comm-toolbar">
            <div
              className="comm-underline-tabs"
              role="group"
              aria-label="Lọc theo danh mục"
            >
              <button
                type="button"
                className={`comm-tab ${categoryId === '' ? 'is-active' : ''}`}
                aria-pressed={categoryId === ''}
                onClick={() => selectCategory('')}
              >
                Tất cả
              </button>

              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`comm-tab ${categoryId === String(category.id) ? 'is-active' : ''}`}
                  aria-pressed={categoryId === String(category.id)}
                  onClick={() => selectCategory(category.id)}
                >
                  {category.name}
                </button>
              ))}
            </div>

            <form
              className="community-search-form"
              role="search"
              aria-label="Tìm kiếm bài viết cộng đồng"
              onSubmit={handleSearchSubmit}
            >
              <Search
                size={15}
                className="community-search-icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="community-search-input"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Tìm tin tức, chủ đề, dụng cụ..."
                aria-label="Tìm bài viết theo từ khóa, chủ đề"
                maxLength={120}
              />
              {searchInput && (
                <button
                  type="button"
                  className="community-search-clear"
                  onClick={clearSearch}
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </form>
          </div>

          {categoryError && (
            <div className="community-error mb-5" role="alert">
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

          <FeedResults
            key={`${categoryId || 'all'}::${searchQuery}`}
            categoryId={categoryId}
            searchQuery={searchQuery}
            onResetFilters={resetAllFilters}
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
