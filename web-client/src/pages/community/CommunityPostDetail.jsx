import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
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

function PostContent({ id }) {
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPost() {
      setLoading(true);
      setError('');

      try {
        const result = await communityRequest(
          `/community/posts/${encodeURIComponent(id)}`,
          { signal: controller.signal }
        );

        if (!controller.signal.aborted) {
          setPost(result.data);
          if (result.data?.title) {
            document.title = `${result.data.title} - Cộng đồng SportHub`;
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
    <article className="community-card">
      <span className="community-category">
        {post.category_name}
      </span>

      <h1 className="community-title mt-5 text-3xl font-extrabold leading-tight md:text-4xl">
        {post.title}
      </h1>

      <div className="community-muted mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <span>{post.author_name}</span>
        <span>{formatCommunityDate(post.published_at)}</span>
      </div>

      {post.excerpt && (
        <p className="community-muted mt-6 text-lg leading-8">
          {post.excerpt}
        </p>
      )}

      {cover && !imageFailed && (
        <img
          src={cover}
          alt=""
          className="mt-6 max-h-[480px] w-full rounded-xl object-cover"
          onError={() => setImageFailed(true)}
        />
      )}

      <div
        className="community-prose mt-8"
        dangerouslySetInnerHTML={{ __html: cleanContent }}
      />

      <CommunityInteractions
        key={post.id}
        postId={post.id}
        initialLikeCount={post.like_count}
        initialCommentCount={post.comment_count}
      />
    </article>
  );
}

export default function CommunityPostDetail() {
  const { id } = useParams();

  return (
    <>
      <Header />

      <main className="sh-community">
        <div className="mx-auto max-w-3xl">
          <Link
            to="/community"
            className="community-button mb-6"
          >
            <ArrowLeft size={17} aria-hidden="true" />
            Về Cộng đồng
          </Link>

          <PostContent key={id} id={id} />
        </div>
      </main>

      <Footer />
    </>
  );
}