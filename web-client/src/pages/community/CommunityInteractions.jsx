import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Pencil,
  Trash2,
  Loader2,
} from 'lucide-react';

import { tr as i18nTr, useLanguage } from '../../i18n';
import {
  communityRequest,
  formatCommunityDate,
  translateCommunityAuthor,
  translateCommunityError,
} from './community-api';

const COMMENT_LIMIT = 10;
const MAX_COMMENT_LENGTH = 2000;

function openLogin() {
  window.dispatchEvent(
    new CustomEvent('zosan:open-auth', {
      detail: { mode: 'login' },
    })
  );
}

function characterCount(value) {
  return Array.from(value).length;
}

// Mỗi thao tác thay đổi dữ liệu đều lấy CSRF token của phiên hiện tại.
async function communityMutation(path, method, body) {
  const tokenResult = await communityRequest('/community/csrf');
  const token = tokenResult.data?.csrf_token;

  if (!token) {
    const messageVi = 'Không lấy được mã xác thực. Hãy tải lại trang.';
    const messageEn = 'Unable to obtain a security token. Please reload the page.';
    const error = new Error(i18nTr(messageVi, messageEn));
    error.messageVi = messageVi;
    error.messageEn = messageEn;
    throw error;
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

export default function CommunityInteractions({
  postId,
  initialLikeCount = 0,
  initialCommentCount = 0,
}) {
  const { language, isEn, tr } = useLanguage();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authRevision, setAuthRevision] = useState(0);

  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(Number(initialLikeCount));
  const [likeLoading, setLikeLoading] = useState(true);
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeError, setLikeError] = useState(null);
  const [likeRevision, setLikeRevision] = useState(0);

  const [comments, setComments] = useState([]);
  const [commentCount, setCommentCount] = useState(
    Number(initialCommentCount)
  );
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState(null);
  const [commentsRevision, setCommentsRevision] = useState(0);

  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingContent, setEditingContent] = useState('');

  const [commentBusy, setCommentBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Ref ngăn gửi trùng ngay cả trước khi React cập nhật giao diện.
  const likeLock = useRef(false);
  const commentLock = useRef(false);

  // Dùng để bỏ qua kết quả thao tác nếu đã rời trang.
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  // Khi đăng nhập/đăng xuất, đồng bộ lại người dùng và trạng thái tim.
  useEffect(() => {
    function handleAuthChange() {
      setUser(null);
      setAuthLoading(true);
      setLikeLoading(true);
      setEditingId(null);
      setEditingContent('');
      setAuthRevision((value) => value + 1);
    }

    window.addEventListener('zosan:auth-change', handleAuthChange);

    return () => {
      window.removeEventListener(
        'zosan:auth-change',
        handleAuthChange
      );
    };
  }, []);

  // Lấy tài khoản hiện tại.
  useEffect(() => {
    const controller = new AbortController();

    async function loadUser() {
      setAuthLoading(true);
      setAuthError(null);

      try {
        const result = await communityRequest('/auth/me', {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setUser(result.data || null);
        }
      } catch (error) {
        if (controller.signal.aborted) return;

        setUser(null);

        // Chưa đăng nhập là trạng thái bình thường của khách.
        if (error.status !== 401) {
          setAuthError(error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setAuthLoading(false);
        }
      }
    }

    loadUser();

    return () => controller.abort();
  }, [authRevision]);

  // Lượt tim và trạng thái đã thả tim của người đang đăng nhập.
  useEffect(() => {
    const controller = new AbortController();

    async function loadLikes() {
      setLikeLoading(true);
      setLikeError(null);

      try {
        const result = await communityRequest(
          `/community/posts/${postId}/likes`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setLikeCount(Number(result.data.like_count));
        setLiked(
          result.data.liked === true ||
            Number(result.data.liked) === 1
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setLikeError(error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLikeLoading(false);
        }
      }
    }

    loadLikes();

    return () => controller.abort();
  }, [postId, authRevision, likeRevision]);

  // Danh sách bình luận có phân trang.
  useEffect(() => {
    const controller = new AbortController();

    async function loadComments() {
      setCommentsLoading(true);
      setCommentsError(null);

      try {
        const result = await communityRequest(
          `/community/posts/${postId}/comments?page=${page}&limit=${COMMENT_LIMIT}`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        setComments((previous) => {
          if (page === 1) return result.data;

          const merged = new Map(
            previous.map((comment) => [String(comment.id), comment])
          );

          result.data.forEach((comment) => {
            merged.set(String(comment.id), comment);
          });

          return Array.from(merged.values());
        });

        setCommentCount(Number(result.pagination.total));
        setHasMore(Boolean(result.pagination.has_more));
      } catch (error) {
        if (!controller.signal.aborted) {
          setCommentsError(error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCommentsLoading(false);
        }
      }
    }

    loadComments();

    return () => controller.abort();
  }, [postId, page, commentsRevision]);

  function handleSessionError(error) {
    if (error.status !== 401) return;

    setUser(null);
    setEditingId(null);
    openLogin();
  }

  function reloadComments() {
    setCommentsLoading(true);
    setCommentsError(null);
    setPage(1);
    setCommentsRevision((value) => value + 1);
  }

  async function toggleLike() {
    if (likeLock.current || likeLoading || authLoading) return;

    if (!user) {
      openLogin();
      return;
    }

    likeLock.current = true;
    setLikeBusy(true);
    setLikeError(null);

    try {
      const result = await communityMutation(
        `/community/posts/${postId}/like`,
        liked ? 'DELETE' : 'PUT'
      );

      if (!mounted.current) return;

      setLikeCount(Number(result.data.like_count));
      setLiked(
        result.data.liked === true ||
          Number(result.data.liked) === 1
      );
    } catch (error) {
      if (!mounted.current) return;

      setLikeError(error);
      handleSessionError(error);
    } finally {
      likeLock.current = false;

      if (mounted.current) {
        setLikeBusy(false);
      }
    }
  }

  // Dùng chung cho gửi, sửa và xóa bình luận.
  async function runCommentAction(path, method, body, onSuccess) {
    if (commentLock.current) return;

    commentLock.current = true;
    setCommentBusy(true);
    setActionError(null);
    setNotice(null);

    try {
      await communityMutation(path, method, body);

      if (!mounted.current) return;

      onSuccess();
      reloadComments();
    } catch (error) {
      if (!mounted.current) return;

      setActionError(error);
      handleSessionError(error);
    } finally {
      commentLock.current = false;

      if (mounted.current) {
        setCommentBusy(false);
      }
    }
  }

  function validateComment(value) {
    const content = value.trim();

    if (!content) {
      setActionError({
        vi: 'Bạn chưa nhập nội dung bình luận.',
        en: 'Please enter a comment.',
      });
      return null;
    }

    if (characterCount(content) > MAX_COMMENT_LENGTH) {
      setActionError({
        vi: 'Bình luận chỉ được tối đa 2.000 ký tự.',
        en: 'Comments may be at most 2,000 characters.',
      });
      return null;
    }

    return content;
  }

  function submitComment(event) {
    event.preventDefault();

    if (commentLock.current || commentsLoading) return;

    if (!user) {
      openLogin();
      return;
    }

    const content = validateComment(newComment);
    if (content === null) return;

    runCommentAction(
      `/community/posts/${postId}/comments`,
      'POST',
      { content },
      () => {
        setNewComment('');
        setNotice({ vi: 'Đã gửi bình luận.', en: 'Comment posted.' });
      }
    );
  }

  function startEditing(comment) {
    setEditingId(String(comment.id));
    setEditingContent(comment.content);
    setActionError(null);
    setNotice(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingContent('');
  }

  function saveComment(event, commentId) {
    event.preventDefault();

    if (commentLock.current || commentsLoading) return;

    const content = validateComment(editingContent);
    if (content === null) return;

    runCommentAction(
      `/community/comments/${commentId}`,
      'PUT',
      { content },
      () => {
        cancelEditing();
        setNotice({ vi: 'Đã cập nhật bình luận.', en: 'Comment updated.' });
      }
    );
  }

  function deleteComment(commentId) {
    if (commentLock.current || commentsLoading) return;

    if (!window.confirm(tr('Bạn muốn xóa bình luận này?', 'Delete this comment?'))) return;

    runCommentAction(
      `/community/comments/${commentId}`,
      'DELETE',
      undefined,
      () => {
        if (editingId === String(commentId)) {
          cancelEditing();
        }

        setNotice({ vi: 'Đã xóa bình luận.', en: 'Comment deleted.' });
      }
    );
  }

  const commentControlsDisabled = commentBusy || commentsLoading;

  return (
    <section
      className="sh-community-interactions"
      aria-label={tr('Tương tác với bài viết', 'Article interactions')}
    >
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className={`community-button sh-like-button ${
            liked ? 'is-liked' : ''
          }`}
          onClick={toggleLike}
          disabled={authLoading || likeLoading || likeBusy}
          aria-pressed={liked}
          aria-label={
            liked
              ? tr('Bỏ thả tim bài viết', 'Unlike this article')
              : tr('Thả tim bài viết', 'Like this article')
          }
        >
          {likeLoading || likeBusy ? (
            <Loader2 size={19} className="animate-spin" />
          ) : (
            <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
          )}

          <span>{liked ? tr('Đã thích', 'Liked') : tr('Thả tim', 'Like')}</span>
          <strong>{likeCount}</strong>
        </button>

        <span className="inline-flex items-center gap-2">
          <MessageCircle size={19} />
          {isEn
            ? `${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`
            : `${commentCount} bình luận`}
        </span>
      </div>

      {likeError && (
        <div className="community-error mt-4" role="alert">
          {translateCommunityError(
            likeError,
            language,
            'Không thể xử lý lượt tim lúc này.',
            'Unable to load or update likes right now.'
          )}

          <button
            type="button"
            className="ml-2 underline"
            disabled={likeLoading || likeBusy}
            onClick={() => {
              setLikeLoading(true);
              setLikeRevision((value) => value + 1);
            }}
          >
            {tr('Tải lại trạng thái tim', 'Reload like status')}
          </button>
        </div>
      )}

      <h2 className="mt-8 text-xl font-bold">
        {tr('Bình luận ({count})', 'Comments ({count})', { count: commentCount })}
      </h2>

      {authLoading ? (
        <p className="mt-4" role="status">
          {tr('Đang kiểm tra đăng nhập...', 'Checking sign-in status...')}
        </p>
      ) : authError ? (
        <div className="community-error mt-4" role="alert">
          {translateCommunityError(
            authError,
            language,
            'Không thể kiểm tra tài khoản.',
            'Unable to verify your account.'
          )}

          <button
            type="button"
            className="ml-2 underline"
            onClick={() => {
              setAuthLoading(true);
              setAuthRevision((value) => value + 1);
            }}
          >
            {tr('Thử lại', 'Try again')}
          </button>
        </div>
      ) : user ? (
        <form onSubmit={submitComment} className="mt-4">
          <label
            htmlFor={`new-comment-${postId}`}
            className="mb-2 block font-medium"
          >
            {tr('Chia sẻ ý kiến của bạn', 'Share your thoughts')}
          </label>

          <textarea
            id={`new-comment-${postId}`}
            className="sh-comment-input"
            rows={4}
            value={newComment}
            onChange={(event) => setNewComment(event.target.value)}
            placeholder={tr('Viết bình luận về bài viết...', 'Write a comment on this article...')}
            disabled={commentBusy}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">
              {tr('{count}/{max} ký tự', '{count}/{max} characters', {
                count: characterCount(newComment),
                max: MAX_COMMENT_LENGTH,
              })}
            </span>

            <button
              type="submit"
              className="community-button"
              disabled={
                commentControlsDisabled ||
                !newComment.trim() ||
                characterCount(newComment.trim()) > MAX_COMMENT_LENGTH
              }
            >
              {commentBusy ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Send size={17} />
              )}

              {tr('Gửi bình luận', 'Post comment')}
            </button>
          </div>
        </form>
      ) : (
        <div className="sh-comment-login mt-4">
          <p>
            {tr(
              'Đăng nhập để thả tim và tham gia bình luận cùng SportHub.',
              'Sign in to like and join the discussion on SportHub.'
            )}
          </p>

          <button
            type="button"
            className="community-button mt-3"
            onClick={openLogin}
          >
            {tr('Đăng nhập', 'Sign in')}
          </button>
        </div>
      )}

      {actionError && (
        <div className="community-error mt-4" role="alert">
          {translateCommunityError(
            actionError,
            language,
            'Không thể xử lý bình luận lúc này.',
            'Unable to process your comment right now.'
          )}
        </div>
      )}

      {notice && (
        <p className="mt-4 text-sm" role="status">
          {tr(notice.vi, notice.en)}
        </p>
      )}

      {commentsError && (
        <div className="community-error mt-5" role="alert">
          {translateCommunityError(
            commentsError,
            language,
            'Không thể tải bình luận.',
            'Unable to load comments.'
          )}

          <button
            type="button"
            className="ml-2 underline"
            disabled={commentsLoading}
            onClick={() => {
              setCommentsLoading(true);
              setCommentsRevision((value) => value + 1);
            }}
          >
            {tr('Thử lại', 'Try again')}
          </button>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {comments.map((comment) => {
          const isOwner =
            user?.id != null &&
            String(user.id) === String(comment.user_id);

          const canDelete = isOwner || user?.role === 'admin';
          const isEditing = editingId === String(comment.id);
          const authorName =
            translateCommunityAuthor(comment.author_name, language) ||
            tr('Thành viên', 'Member');

          return (
            <article key={comment.id} className="sh-comment-item">
              <div className="flex items-start gap-3">
                <div className="sh-comment-avatar" aria-hidden="true">
                  {Array.from(authorName.trim())[0]?.toUpperCase() || 'S'}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <strong>{authorName}</strong>

                    {isOwner && (
                      <span className="text-xs">{tr('Bạn', 'You')}</span>
                    )}

                    <span className="text-xs opacity-70">
                      {formatCommunityDate(comment.created_at, language)}
                    </span>

                    {comment.updated_at !== comment.created_at && (
                      <span className="text-xs opacity-70">
                        {tr('Đã chỉnh sửa', 'Edited')}
                      </span>
                    )}
                  </div>

                  {isEditing ? (
                    <form
                      className="mt-3"
                      onSubmit={(event) => saveComment(event, comment.id)}
                    >
                      <label
                        htmlFor={`edit-comment-${comment.id}`}
                        className="mb-2 block text-sm"
                      >
                        {tr('Chỉnh sửa bình luận', 'Edit comment')}
                      </label>

                      <textarea
                        id={`edit-comment-${comment.id}`}
                        className="sh-comment-input"
                        rows={3}
                        value={editingContent}
                        onChange={(event) =>
                          setEditingContent(event.target.value)
                        }
                        disabled={commentBusy}
                        autoFocus
                      />

                      <p className="mt-1 text-xs">
                        {tr('{count}/{max} ký tự', '{count}/{max} characters', {
                          count: characterCount(editingContent),
                          max: MAX_COMMENT_LENGTH,
                        })}
                      </p>

                      <div className="mt-3 flex gap-2">
                        <button
                          type="submit"
                          className="community-button"
                          disabled={
                            commentControlsDisabled ||
                            !editingContent.trim() ||
                            characterCount(editingContent.trim()) >
                              MAX_COMMENT_LENGTH
                          }
                        >
                          {tr('Lưu thay đổi', 'Save changes')}
                        </button>

                        <button
                          type="button"
                          className="community-button"
                          onClick={cancelEditing}
                          disabled={commentBusy}
                        >
                          {tr('Hủy', 'Cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className="sh-comment-text mt-2">
                      {comment.content}
                    </p>
                  )}

                  {!isEditing && (isOwner || canDelete) && (
                    <div className="mt-3 flex gap-4">
                      {isOwner && (
                        <button
                          type="button"
                          className="sh-comment-action"
                          onClick={() => startEditing(comment)}
                          disabled={commentControlsDisabled}
                        >
                          <Pencil size={14} />
                          {tr('Sửa', 'Edit')}
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          className="sh-comment-action sh-comment-delete"
                          onClick={() => deleteComment(comment.id)}
                          disabled={commentControlsDisabled}
                        >
                          <Trash2 size={14} />
                          {tr('Xóa', 'Delete')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {!commentsLoading && !commentsError && comments.length === 0 && (
        <p className="py-8 text-center opacity-70">
          {tr(
            'Chưa có bình luận. Hãy là người đầu tiên chia sẻ!',
            'No comments yet. Be the first to share your thoughts!'
          )}
        </p>
      )}

      {commentsLoading && (
        <div
          className="flex items-center justify-center gap-2 py-6"
          role="status"
        >
          <Loader2 size={19} className="animate-spin" />
          {tr('Đang tải bình luận...', 'Loading comments...')}
        </div>
      )}

      {!commentsError && hasMore && (
        <div className="mt-5 text-center">
          <button
            type="button"
            className="community-button"
            disabled={commentsLoading || commentBusy}
            onClick={() => {
              setCommentsLoading(true);
              setPage((value) => value + 1);
            }}
          >
            {tr('Tải thêm bình luận', 'Load more comments')}
          </button>
        </div>
      )}
    </section>
  );
}