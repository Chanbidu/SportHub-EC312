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
import ChatBox from '../components/ChatBox.jsx';
import { useLanguage } from '../../i18n';

import {
  communityRequest,
  formatCommunityDate,
  safeImageUrl,
  translateCommunityAuthor,
  translateCommunityCategory,
  translateCommunityError,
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
  const { language, isEn, tr } = useLanguage();
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);
  const categoryLabel = translateCommunityCategory(post.category_name, post.category_slug, language);
  const authorName = translateCommunityAuthor(post.author_name, language) || 'SportHub Editorial';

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
            <Flame size={12} /> {tr('TIN TIÊU ĐIỂM', 'FEATURED STORY')}
          </span>
          <span className="comm-pill-glass">{categoryLabel}</span>
        </div>
      </Link>

      <div className="comm-cover-body">
        <div className="comm-meta-mono">
          <span>01 · {authorName}</span>
          <span>·</span>
          <span>{formatCommunityDate(post.published_at, language)}</span>
          <span>·</span>
          <span className="comm-meta-inline">
            <Clock3 size={12} /> {tr('{mins} phút đọc', '{mins} min read', { mins: readMins })}
          </span>
        </div>

        <h2>
          <Link to={`/community/posts/${post.id}`} className="comm-story-link">
            {post.title}
          </Link>
        </h2>

        <p className="comm-cover-excerpt">
          {post.excerpt ||
            tr(
              'Mở bài viết để đọc bản tin và phân tích chuyên sâu từ SportHub Journal.',
              'Open this article to read the full story and in-depth analysis from SportHub Journal.'
            )}
        </p>

        <div className="comm-cover-foot">
          <div className="comm-metrics">
            <span>
              <Heart size={15} aria-hidden="true" />{' '}
              {isEn
                ? `${post.like_count} ${post.like_count === 1 ? 'like' : 'likes'}`
                : `${post.like_count} tim`}
            </span>
            <span>
              <MessageCircle size={15} aria-hidden="true" />{' '}
              {isEn
                ? `${post.comment_count} ${post.comment_count === 1 ? 'comment' : 'comments'}`
                : `${post.comment_count} bình luận`}
            </span>
          </div>

          <Link to={`/community/posts/${post.id}`} className="comm-cream-pill is-sm">
            <span>{tr('Đọc bài tiêu điểm', 'Read featured story')}</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function DispatchRow({ post, index }) {
  const { language, tr } = useLanguage();
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);
  const categoryLabel = translateCommunityCategory(post.category_name, post.category_slug, language);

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
            {String(index + 1).padStart(2, '0')} · {categoryLabel}
          </span>
          <span className="comm-read-mono">
            {tr('{mins}p', '{mins}m', { mins: readMins })}
          </span>
        </div>

        <h3>{post.title}</h3>

        <div className="comm-dispatch-foot">
          <span>{formatCommunityDate(post.published_at, language)}</span>
          <span className="comm-dispatch-arrow" aria-hidden="true">
            <ArrowUpRight size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}

function PostCard({ post, index }) {
  const { language, tr } = useLanguage();
  const cover = safeImageUrl(post.cover_image_url);
  const [imageFailed, setImageFailed] = useState(false);
  const readMins = estimateReadMinutes(post);
  const categoryLabel = translateCommunityCategory(post.category_name, post.category_slug, language);
  const authorName = translateCommunityAuthor(post.author_name, language) || 'SportHub';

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
        <span className="comm-pill-glass comm-grid-badge">{categoryLabel}</span>
      </Link>

      <div className="comm-grid-body">
        <div className="comm-grid-meta">
          <span className="comm-num-mono">
            {String(index + 1).padStart(2, '0')} · {authorName}
          </span>
          <span className="comm-read-mono">
            <Clock3 size={11} /> {tr('{mins} phút', '{mins} min', { mins: readMins })}
          </span>
        </div>

        <h3>
          <Link to={`/community/posts/${post.id}`} className="comm-story-link">
            {post.title}
          </Link>
        </h3>

        <p className="comm-grid-excerpt">
          {post.excerpt ||
            tr(
              'Mở bài viết để đọc chia sẻ từ cộng đồng SportHub.',
              'Open this article to read insights from the SportHub community.'
            )}
        </p>

        <div className="comm-grid-foot">
          <div className="comm-metrics">
            <span>
              <Heart size={14} aria-hidden="true" /> {post.like_count}
            </span>
            <span>
              <MessageCircle size={14} aria-hidden="true" /> {post.comment_count}
            </span>
            <span className="comm-date-dot">{formatCommunityDate(post.published_at, language)}</span>
          </div>

          <Link
            to={`/community/posts/${post.id}`}
            className="comm-read-link"
            aria-label={tr('Đọc bài: {title}', 'Read article: {title}', { title: post.title })}
          >
            <span>{tr('Đọc', 'Read')}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function FeedResults({ categoryId, searchQuery, onResetFilters }) {
  const { language, isEn, tr } = useLanguage();
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError(null);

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
          setError(err);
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
    <section aria-label={tr('Danh sách bài viết', 'Articles list')} aria-busy={loading}>
      {pagination && (
        <div className="comm-results-bar" aria-live="polite">
          <span>
            {isEn ? (
              <>
                Showing <strong>{posts.length}</strong> of {pagination.total}{' '}
                {pagination.total === 1 ? 'article' : 'articles'}
                {searchQuery ? (
                  <>
                    {' '}for <strong>“{searchQuery}”</strong>
                  </>
                ) : null}
              </>
            ) : (
              <>
                Đang hiển thị <strong>{posts.length}</strong> / {pagination.total} bài viết
                {searchQuery ? (
                  <>
                    {' '}cho từ khóa <strong>“{searchQuery}”</strong>
                  </>
                ) : null}
              </>
            )}
          </span>
          {(searchQuery || categoryId) && onResetFilters && (
            <button type="button" className="comm-clear-filter" onClick={onResetFilters}>
              {tr('Xem tất cả bài viết', 'View all articles')}
            </button>
          )}
        </div>
      )}

      {showMagazineHero && coverStory && (
        <div className="comm-spotlight-section">
          <div className="comm-subhead">
            <span className="comm-index-tag is-hot">
              <Flame size={13} /> {tr('BẢN TIN THỂ THAO MỚI NHẤT', 'LATEST SPORTS DISPATCH')}
            </span>
          </div>

          <div className="comm-spotlight-split">
            <CoverStoryCard post={coverStory} />
            <div className="comm-dispatch-panel">
              <div className="comm-dispatch-head">
                <span>{tr('TIN MỚI CẬP NHẬT', 'JUST IN')}</span>
                <span className="comm-dispatch-count">
                  {isEn
                    ? `${dispatchStories.length} ${dispatchStories.length === 1 ? 'story' : 'stories'}`
                    : `${dispatchStories.length} tin mới`}
                </span>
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
                {tr('GÓC KINH NGHIỆM & REVIEW DỤNG CỤ', 'TIPS & GEAR REVIEWS')}
              </span>
              <h2 className="comm-section-title">
                {tr('CHIA SẺ CHUYÊN SÂU TỪ SÂN ĐẤU', 'IN-DEPTH STORIES FROM THE COURT')}
              </h2>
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
          <p>
            {translateCommunityError(
              error,
              language,
              'Không thể tải bài viết.',
              'Unable to load articles.'
            )}
          </p>
          <button
            type="button"
            className="mt-2 font-semibold underline"
            onClick={() => {
              setLoading(true);
              setAttempt((value) => value + 1);
            }}
            disabled={loading}
          >
            {tr('Thử lại', 'Try again')}
          </button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="community-card py-12 text-center">
          <h2 className="text-xl font-bold">
            {tr('Không tìm thấy bài viết phù hợp', 'No matching articles found')}
          </h2>
          <p className="community-muted mt-2">
            {searchQuery
              ? tr(
                  'Chưa có bài viết nào khớp với từ khóa “{q}”.',
                  'No articles match the keyword “{q}”.',
                  { q: searchQuery }
                )
              : tr(
                  'Danh mục này chưa có bài viết được duyệt.',
                  'There are no published articles in this category yet.'
                )}
          </p>
          {(searchQuery || categoryId) && onResetFilters && (
            <button
              type="button"
              className="comm-cream-pill is-sm mt-4"
              onClick={onResetFilters}
            >
              {tr('Xem tất cả bài viết', 'View all articles')}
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
          {tr('Đang tải bài viết...', 'Loading articles...')}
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
            {loading
              ? tr('Đang tải...', 'Loading...')
              : tr('Tải thêm bài viết', 'Load more articles')}
          </button>
        </div>
      )}
    </section>
  );
}

export default function CommunityFeed() {
  const { language, tr } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    document.title = tr(
      'SportHub Journal — Cộng đồng & Tin tức Thể thao',
      'SportHub Journal — Sports Community & News'
    );
  }, [language]);

  const categoryId = searchParams.get('category_id') || '';
  const searchQuery = (searchParams.get('q') || '').trim();

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState(null);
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
    setCategoryError(null);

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
          setCategoryError(error);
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
                {tr(
                  'SPORTHUB JOURNAL · CỘNG ĐỒNG & TIN TỨC',
                  'SPORTHUB JOURNAL · COMMUNITY & NEWS'
                )}
              </span>
              <h1>
                {tr('TIN NÓNG. GÓC NHÌN.', 'BREAKING NEWS. INSIGHTS.')}
                <br />
                <span>{tr('ĐAM MÊ SÂN ĐẤU.', 'COURT PASSION.')}</span>
              </h1>
              <p>
                {tr(
                  'Cập nhật tin tức thể thao nóng hổi nhất cùng những bài review dụng cụ, chiến thuật và trải nghiệm thực tế từ cộng đồng người chơi Việt Nam.',
                  'Stay updated with the latest sports news, gear reviews, tactics, and real-world court experiences from the SportHub community.'
                )}
              </p>
            </div>

            <div className="comm-masthead-actions">
              <Link to="/community/write" className="comm-cream-pill">
                <PenLine size={15} />
                <span>{tr('Viết bài chia sẻ', 'Write an article')}</span>
                <ArrowUpRight size={15} />
              </Link>
              <Link to="/community/my-posts" className="comm-ghost-pill is-dark-surface">
                <span>{tr('Bài viết của tôi', 'My posts')}</span>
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
              aria-label={tr('Lọc theo danh mục', 'Filter by category')}
            >
              <button
                type="button"
                className={`comm-tab ${categoryId === '' ? 'is-active' : ''}`}
                aria-pressed={categoryId === ''}
                onClick={() => selectCategory('')}
              >
                {tr('Tất cả', 'All')}
              </button>

              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`comm-tab ${categoryId === String(category.id) ? 'is-active' : ''}`}
                  aria-pressed={categoryId === String(category.id)}
                  onClick={() => selectCategory(category.id)}
                >
                  {translateCommunityCategory(category.name, category.slug, language)}
                </button>
              ))}
            </div>

            <form
              className="community-search-form"
              role="search"
              aria-label={tr('Tìm kiếm bài viết cộng đồng', 'Search community articles')}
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
                placeholder={tr('Tìm tin tức, chủ đề, dụng cụ...', 'Search news, topics, gear...')}
                aria-label={tr(
                  'Tìm bài viết theo từ khóa, chủ đề',
                  'Search articles by keyword or topic'
                )}
                maxLength={120}
              />
              {searchInput && (
                <button
                  type="button"
                  className="community-search-clear"
                  onClick={clearSearch}
                  aria-label={tr('Xóa từ khóa tìm kiếm', 'Clear search keyword')}
                >
                  <X size={14} />
                </button>
              )}
            </form>
          </div>

          {categoryError && (
            <div className="community-error mb-5" role="alert">
              {translateCommunityError(
                categoryError,
                language,
                'Không thể tải danh mục.',
                'Unable to load categories.'
              )}
              <button
                type="button"
                className="ml-3 underline"
                onClick={() => setCategoryAttempt((value) => value + 1)}
              >
                {tr('Tải lại danh mục', 'Reload categories')}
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
      <ChatBox />
    </div>
  );
}
