import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Clock3, Loader2 } from 'lucide-react';
import DOMPurify from 'dompurify';

import Header from '../components/header.jsx';
import Footer from '../components/footer.jsx';
import CommunityInteractions from './CommunityInteractions.jsx';

import {
  communityRequest,
  formatCommunityDate,
  safeImageUrl,
} from './community-api';

import './community.css';

function estimateReadMinutes(post) {
  const source = `${post?.title || ''} ${post?.excerpt || ''} ${post?.content || ''}`
    .replace(/<[^>]+>/g, ' ')
    .trim();
  const words = source ? source.split(/\s+/).length : 0;
  return Math.max(3, Math.min(8, Math.round(words / 180) || 4));
}

function PostContent({ id }) {
  const [post, setPost] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPost() {
      setLoading(true);
      setError('');
      setImageFailed(false);

      try {
        const [postRes, listRes] = await Promise.all([
          communityRequest(
            `/community/posts/${encodeURIComponent(id)}`,
            { signal: controller.signal }
          ),
          communityRequest(
            `/community/posts?page=1&limit=6`,
            { signal: controller.signal }
          ).catch(() => ({ data: [] })),
        ]);

        if (!controller.signal.aborted) {
          setPost(postRes.data);
          const others = (listRes.data || [])
            .filter((item) => String(item.id) !== String(id))
            .slice(0, 3);
          setRelated(others);
          if (postRes.data?.title) {
            document.title = `${postRes.data.title} - SportHub Journal`;
          }
        }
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

    loadPost();

    return () => controller.abort();
  }, [id, attempt]);

  if (loading) {
    return (
      <div
        className="community-muted flex items-center justify-center gap-2 py-16"
        role="status"
      >
        <Loader2 size={22} className="animate-spin" />
        Đang tải bài viết...
      </div>
    );
  }

  if (error) {
    return (
      <div className="community-error" role="alert">
        <p>{error}</p>
        <button
          type="button"
          className="mt-3 font-semibold underline"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!post) return null;

  const cover = safeImageUrl(post.cover_image_url);
  const readMins = estimateReadMinutes(post);

  const cleanContent = DOMPurify.sanitize(post.content || '', {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'h2', 'h3', 'h4', 'ul', 'ol', 'li',
      'blockquote', 'pre', 'code', 'a', 'img',
    ],
    ALLOWED_ATTR: ['href', 'title', 'src', 'alt'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });

  return (
    <>
      <article className="comm-article-shell">
        <div className="comm-article-head">
          <div className="comm-article-badges">
            <span className="community-category">{post.category_name}</span>
            <span className="comm-read-mono">
              <Clock3 size={12} /> {readMins} phút đọc
            </span>
          </div>

          <h1 className="comm-article-title">{post.title}</h1>

          <div className="comm-meta-mono">
            <span>{post.author_name || 'SportHub Editorial'}</span>
            <span>·</span>
            <span>{formatCommunityDate(post.published_at)}</span>
          </div>

          {post.excerpt && (
            <p className="comm-article-lead">{post.excerpt}</p>
          )}
        </div>

        {cover && !imageFailed && (
          <figure className="comm-article-cover-wrap">
            <img
              src={cover}
              alt={post.title}
              className="comm-article-cover"
              onError={() => setImageFailed(true)}
            />
          </figure>
        )}

        <div
          className="community-prose comm-article-prose"
          dangerouslySetInnerHTML={{ __html: cleanContent }}
        />

        <CommunityInteractions
          key={post.id}
          postId={post.id}
          initialLikeCount={post.like_count}
          initialCommentCount={post.comment_count}
        />
      </article>

      {related.length > 0 && (
        <section className="comm-related-section" aria-label="Bài viết liên quan">
          <div className="comm-subhead">
            <span className="comm-index-tag">ĐỌC TIẾP TỪ SPORTHUB JOURNAL</span>
            <h2 className="comm-section-title">BÀI VIẾT LIÊN QUAN</h2>
          </div>

          <div className="comm-related-grid">
            {related.map((item) => {
              const rCover = safeImageUrl(item.cover_image_url);
              return (
                <Link
                  key={item.id}
                  to={`/community/posts/${item.id}`}
                  className="comm-related-card"
                >
                  <div className="comm-related-media">
                    {rCover && <img src={rCover} alt={item.title} loading="lazy" />}
                    <span className="comm-pill-glass comm-grid-badge">
                      {item.category_name}
                    </span>
                  </div>
                  <div className="comm-related-body">
                    <span className="comm-num-mono">
                      {formatCommunityDate(item.published_at)}
                    </span>
                    <h3>{item.title}</h3>
                    <span className="comm-read-link">
                      <span>Đọc ngay</span>
                      <ArrowUpRight size={13} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}

export default function CommunityPostDetail() {
  const { id } = useParams();

  return (
    <div className="community-route">
      <Header />

      <main className="sh-community comm-detail-main">
        <div className="comm-detail-container">
          <Link to="/community" className="comm-ghost-pill is-sm mb-6">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Về SportHub Journal</span>
          </Link>

          <PostContent key={id} id={id} />
        </div>
      </main>

      <Footer />
    </div>
  );
}
