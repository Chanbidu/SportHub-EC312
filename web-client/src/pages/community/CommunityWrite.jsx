import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';

import Header from '../components/header.jsx';
import ChatBox from '../components/ChatBox.jsx';
import { tr as i18nTr, useLanguage } from '../../i18n';
import {
  communityRequest,
  translateCommunityCategory,
  translateCommunityError,
} from './community-api';
import './community.css';

const MAX_IMAGE_SIZE = 1024 * 1024;
const MAX_CONTENT_BYTES = 200000;

function openLogin() {
  window.dispatchEvent(
    new CustomEvent('zosan:open-auth', {
      detail: { mode: 'login' },
    })
  );
}

async function getCsrfToken() {
  const result = await communityRequest('/community/csrf');
  const token = result.data?.csrf_token;

  if (!token) {
    const messageVi = 'Không lấy được mã xác thực. Hãy tải lại trang.';
    const messageEn = 'Unable to obtain a security token. Please reload the page.';
    const error = new Error(i18nTr(messageVi, messageEn));
    error.messageVi = messageVi;
    error.messageEn = messageEn;
    throw error;
  }

  return token;
}

function CommunityWriteForm({ postId }) {
  const { language, tr } = useLanguage();
  const navigate = useNavigate();

  // Thông tin đăng nhập và danh mục.
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [revision, setRevision] = useState(0);

  // Trạng thái tải bài viết cũ.
  const [postLoading, setPostLoading] = useState(Boolean(postId));
  const [postLoadError, setPostLoadError] = useState(null);
  const [originalStatus, setOriginalStatus] = useState(null);
  const [postRevision, setPostRevision] = useState(0);

  // Nội dung form.
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  // Thao tác đang xử lý.
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const imageInput = useRef(null);
  const actionLock = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    document.title = postId
      ? tr('Chỉnh sửa bài viết - SportHub Journal', 'Edit Article - SportHub Journal')
      : tr('Viết bài mới - SportHub Journal', 'Write an Article - SportHub Journal');
  }, [postId, language]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [2, 3, 4],
        },
        horizontalRule: false,
        link: false,
      }),
      Image.configure({
        allowBase64: false,
      }),
    ],
    content: '<p></p>',
    editable: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: 'community-prose sh-write-content',
        'aria-label': i18nTr('Nội dung bài viết', 'Article content'),
      },
    },
  });

  const busy = saving || uploading;

  const disabled =
    loading ||
    Boolean(loadError) ||
    !user ||
    busy ||
    Boolean(saved) ||
    postLoading ||
    Boolean(postLoadError);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(!disabled);
    }
  }, [editor, disabled]);

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.view?.dom) {
      editor.view.dom.setAttribute('aria-label', tr('Nội dung bài viết', 'Article content'));
    }
  }, [editor, language]);

  // Đồng bộ với sự kiện đăng nhập/đăng xuất của Header.
  useEffect(() => {
    function onAuthChange() {
      setUser(null);
      setLoading(true);
      setLoadError(null);
      setError(null);

      if (postId) {
        setPostLoading(true);
      }

      setRevision((value) => value + 1);
    }

    window.addEventListener('zosan:auth-change', onAuthChange);

    return () => {
      window.removeEventListener('zosan:auth-change', onAuthChange);
    };
  }, [postId]);

  // Tải người dùng hiện tại và danh mục.
  useEffect(() => {
    const controller = new AbortController();

    async function loadInitialData() {
      setLoading(true);
      setLoadError(null);

      try {
        const [authResult, categoryResult] = await Promise.all([
          communityRequest('/auth/me', {
            signal: controller.signal,
          }).catch((err) => {
            if (err.status === 401) {
              return { data: null };
            }

            throw err;
          }),

          communityRequest('/community/categories', {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        setUser(authResult.data || null);
        setCategories(categoryResult.data || []);
      } catch (err) {
        if (controller.signal.aborted) return;

        setLoadError(err);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadInitialData();

    return () => controller.abort();
  }, [revision]);

  // Tải bài viết của chính người dùng khi mở đường dẫn chỉnh sửa.
  useEffect(() => {
    if (!postId || !user?.id || !editor) return;

    const controller = new AbortController();

    async function loadExistingPost() {
      setPostLoading(true);
      setPostLoadError(null);

      try {
        const result = await communityRequest(
          `/community/my-posts/${encodeURIComponent(postId)}`,
          { signal: controller.signal }
        );

        if (controller.signal.aborted || editor.isDestroyed) return;

        const post = result.data;

        setTitle(post.title || '');
        setCategoryId(String(post.category_id));
        setExcerpt(post.excerpt || '');
        setOriginalStatus(post.status);

        editor.commands.setContent(post.content || '<p></p>', {
          emitUpdate: false,
        });
      } catch (err) {
        if (controller.signal.aborted) return;

        setPostLoadError(err);

        if (err.status === 401) {
          setUser(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setPostLoading(false);
        }
      }
    }

    loadExistingPost();

    return () => controller.abort();
  }, [postId, user?.id, editor, postRevision]);

  function handleError(err) {
    setError(err);

    if (err.status === 401) {
      setUser(null);
      openLogin();
    }
  }

  async function uploadImage(event) {
    const file = event.target.files?.[0];

    // Cho phép chọn lại cùng file nếu lần trước thất bại.
    event.target.value = '';

    if (!file || !editor || disabled || actionLock.current) return;

    setError(null);

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError({
        vi: 'Hãy chọn ảnh JPG, PNG hoặc WebP.',
        en: 'Please choose a JPG, PNG, or WebP image.',
      });
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
      setError({
        vi: 'Ảnh phải có dung lượng lớn hơn 0 và tối đa 1 MB.',
        en: 'Image size must be greater than 0 and at most 1 MB.',
      });
      return;
    }

    actionLock.current = true;
    setUploading(true);

    try {
      const token = await getCsrfToken();
      const formData = new FormData();

      formData.append('image', file);

      const result = await communityRequest('/community/images', {
        method: 'POST',
        headers: {
          'X-CSRF-Token': token,
        },
        body: formData,
      });

      if (!mounted.current || editor.isDestroyed) return;

      if (!result.data?.url) {
        const messageVi = 'Máy chủ chưa trả về đường dẫn ảnh.';
        const messageEn = 'The server did not return an image URL.';
        const missingUrlError = new Error(tr(messageVi, messageEn));
        missingUrlError.messageVi = messageVi;
        missingUrlError.messageEn = messageEn;
        throw missingUrlError;
      }

      editor
        .chain()
        .focus()
        .setImage({
          src: result.data.url,
          alt: tr('Ảnh minh họa bài viết', 'Article illustration'),
        })
        .run();
    } catch (err) {
      if (mounted.current) {
        handleError(err);
      }
    } finally {
      actionLock.current = false;

      if (mounted.current) {
        setUploading(false);
      }
    }
  }

  async function savePost(status) {
    if (!editor || disabled || actionLock.current) return;

    if (!['draft', 'pending'].includes(status)) return;

    setError(null);

    const cleanTitle = title.trim();
    const cleanExcerpt = excerpt.trim();
    const content = editor.getHTML();
    const text = editor.getText().trim();

    if (!cleanTitle) {
      setError({
        vi: 'Bạn chưa nhập tiêu đề bài viết.',
        en: 'Please enter an article title.',
      });
      return;
    }

    if (Array.from(cleanTitle).length > 255) {
      setError({
        vi: 'Tiêu đề chỉ được tối đa 255 ký tự.',
        en: 'Title must be at most 255 characters.',
      });
      return;
    }

    if (
      !categoryId ||
      !categories.some(
        (category) => String(category.id) === String(categoryId)
      )
    ) {
      setError({
        vi: 'Hãy chọn một danh mục hợp lệ.',
        en: 'Please select a valid category.',
      });
      return;
    }

    if (Array.from(cleanExcerpt).length > 500) {
      setError({
        vi: 'Mô tả ngắn chỉ được tối đa 500 ký tự.',
        en: 'Short summary must be at most 500 characters.',
      });
      return;
    }

    if (!text) {
      setError({
        vi: 'Hãy viết nội dung bằng chữ; bài viết không chỉ gồm ảnh.',
        en: 'Please include written text; an article cannot consist only of images.',
      });
      return;
    }

    if (new TextEncoder().encode(content).length > MAX_CONTENT_BYTES) {
      setError({
        vi: 'Nội dung quá dài. Hãy rút ngắn trước khi lưu.',
        en: 'Content is too long. Please shorten it before saving.',
      });
      return;
    }

    actionLock.current = true;
    setSaving(true);

    try {
      const token = await getCsrfToken();

      const result = await communityRequest(
        postId
          ? `/community/posts/${encodeURIComponent(postId)}`
          : '/community/posts',
        {
          method: postId ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': token,
          },
          body: JSON.stringify({
            title: cleanTitle,
            category_id: Number(categoryId),
            excerpt: cleanExcerpt,
            content,
            status,
          }),
        }
      );

      if (!mounted.current) return;

      setSaved({
        id: result.data.id,
        status: result.data.status,
      });
    } catch (err) {
      if (mounted.current) {
        handleError(err);
      }
    } finally {
      actionLock.current = false;

      if (mounted.current) {
        setSaving(false);
      }
    }
  }

  function startNewPost() {
    if (actionLock.current) return;

    if (postId) {
      navigate('/community/write');
      return;
    }

    setTitle('');
    setExcerpt('');
    setCategoryId('');
    setError(null);
    setSaved(null);
    setOriginalStatus(null);

    editor?.commands.clearContent();
  }

  function tool(key, label, active, action) {
    return (
      <button
        key={key}
        type="button"
        className="community-button sh-editor-tool"
        disabled={disabled || !editor}
        aria-pressed={Boolean(active)}
        onClick={action}
      >
        {label}
      </button>
    );
  }

  return (
    <>
      <Header />

      <main className="sh-community">
        <div className="mx-auto max-w-4xl">
          <div className="mb-5 flex flex-wrap gap-3">
            <Link to="/community" className="community-button">
              {tr('← Về Cộng đồng', '← Back to Community')}
            </Link>

            <Link to="/community/my-posts" className="community-button">
              {tr('Bài viết của tôi', 'My posts')}
            </Link>
          </div>

          <section className="community-card">
            <h1 className="text-3xl font-bold">
              {postId
                ? tr('Chỉnh sửa bài viết', 'Edit article')
                : tr('Viết bài trên SportHub', 'Write on SportHub')}
            </h1>

            <p className="community-muted mt-3">
              {tr(
                'Chia sẻ kinh nghiệm, đánh giá hoặc câu chuyện thể thao của bạn. Bài gửi duyệt sẽ được admin kiểm tra trước khi công khai.',
                'Share your experience, gear reviews, or sports stories. Submitted articles are reviewed by moderators before publishing.'
              )}
            </p>

            {loading && (
              <p className="mt-5" role="status">
                {tr('Đang tải thông tin...', 'Loading editor...')}
              </p>
            )}

            {loadError && (
              <div className="community-error mt-5" role="alert">
                <p>
                  {translateCommunityError(
                    loadError,
                    language,
                    'Không thể tải thông tin trang soạn bài.',
                    'Unable to load the article editor.'
                  )}
                </p>

                <button
                  type="button"
                  className="mt-3 underline"
                  onClick={() => {
                    setLoading(true);
                    setRevision((value) => value + 1);
                  }}
                >
                  {tr('Thử lại', 'Try again')}
                </button>
              </div>
            )}

            {!loading && !loadError && !user && (
              <div className="mt-6">
                <p>
                  {tr(
                    'Bạn cần đăng nhập để viết hoặc chỉnh sửa bài.',
                    'Sign in to write or edit articles.'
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

            {!loading && !loadError && user && (
              <>
                {saved && (
                  <div className="sh-write-success mt-6" role="status">
                    <strong>
                      {saved.status === 'draft'
                        ? tr('Đã lưu bản nháp.', 'Draft saved.')
                        : tr('Đã gửi bài chờ duyệt.', 'Submitted for review.')}
                    </strong>

                    <p className="mt-2">
                      {tr(
                        'Mã bài viết: {id}. Bài này chưa xuất hiện trên Feed công khai.',
                        'Post ID: {id}. This article is not yet visible on the public feed.',
                        { id: saved.id }
                      )}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-3">
                      <Link
                        to="/community/my-posts"
                        className="community-button"
                      >
                        {tr('Bài viết của tôi', 'My posts')}
                      </Link>

                      <button
                        type="button"
                        className="community-button"
                        onClick={startNewPost}
                      >
                        {tr('Viết bài mới', 'Write a new post')}
                      </button>
                    </div>
                  </div>
                )}

                {postLoading && (
                  <p className="mt-4" role="status">
                    {tr('Đang mở nội dung bài viết...', 'Opening article content...')}
                  </p>
                )}

                {postLoadError && (
                  <div className="community-error mt-4" role="alert">
                    <p>
                      {translateCommunityError(
                        postLoadError,
                        language,
                        'Không thể mở bài viết.',
                        'Unable to open the article.'
                      )}
                    </p>

                    <button
                      type="button"
                      className="mt-3 underline"
                      onClick={() => {
                        setPostLoading(true);
                        setPostRevision((value) => value + 1);
                      }}
                    >
                      {tr('Thử lại', 'Try again')}
                    </button>
                  </div>
                )}

                {originalStatus === 'published' && !saved && (
                  <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                    {tr(
                      'Bài này đang công khai. Khi lưu thay đổi, bài sẽ chuyển về bản nháp hoặc chờ duyệt theo nút bạn chọn và tạm ẩn khỏi Feed.',
                      'This article is currently published. Saving changes will move it back to Draft or Pending Review depending on the button you choose and temporarily hide it from the public feed.'
                    )}
                  </p>
                )}

                <form
                  className="mt-7 space-y-5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    savePost('pending');
                  }}
                >
                  <div>
                    <label
                      htmlFor="post-title"
                      className="mb-2 block font-semibold"
                    >
                      {tr('Tiêu đề', 'Title')}
                    </label>

                    <input
                      id="post-title"
                      className="sh-write-input"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder={tr(
                        'Ví dụ: Kinh nghiệm chọn vợt cầu lông cho người mới',
                        'e.g., How to choose a badminton racket for beginners'
                      )}
                      disabled={disabled}
                      maxLength={255}
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="post-category"
                      className="mb-2 block font-semibold"
                    >
                      {tr('Danh mục', 'Category')}
                    </label>

                    <select
                      id="post-category"
                      className="sh-write-input"
                      value={categoryId}
                      onChange={(event) => setCategoryId(event.target.value)}
                      disabled={disabled}
                      required
                    >
                      <option value="">{tr('Chọn danh mục', 'Select a category')}</option>

                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {translateCommunityCategory(category.name, category.slug, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="post-excerpt"
                      className="mb-2 block font-semibold"
                    >
                      {tr('Mô tả ngắn', 'Short summary')}
                    </label>

                    <textarea
                      id="post-excerpt"
                      className="sh-write-input"
                      rows={3}
                      value={excerpt}
                      onChange={(event) => setExcerpt(event.target.value)}
                      placeholder={tr(
                        'Tóm tắt nội dung để hiển thị trên Feed...',
                        'Write a brief summary to display on the feed...'
                      )}
                      maxLength={500}
                      disabled={disabled}
                    />
                  </div>

                  <div>
                    <p className="mb-2 font-semibold">
                      {tr('Nội dung bài viết', 'Article content')}
                    </p>

                    <div className="sh-editor-shell">
                      <div
                        className="sh-editor-toolbar"
                        aria-label={tr('Định dạng bài viết', 'Article formatting')}
                      >
                        {tool(
                          'bold',
                          tr('Đậm', 'Bold'),
                          editor?.isActive('bold'),
                          () => editor.chain().focus().toggleBold().run()
                        )}

                        {tool(
                          'italic',
                          tr('Nghiêng', 'Italic'),
                          editor?.isActive('italic'),
                          () => editor.chain().focus().toggleItalic().run()
                        )}

                        {tool(
                          'h2',
                          tr('Tiêu đề 2', 'Heading 2'),
                          editor?.isActive('heading', { level: 2 }),
                          () =>
                            editor
                              .chain()
                              .focus()
                              .toggleHeading({ level: 2 })
                              .run()
                        )}

                        {tool(
                          'h3',
                          tr('Tiêu đề 3', 'Heading 3'),
                          editor?.isActive('heading', { level: 3 }),
                          () =>
                            editor
                              .chain()
                              .focus()
                              .toggleHeading({ level: 3 })
                              .run()
                        )}

                        {tool(
                          'bullet',
                          tr('Danh sách', 'Bullet list'),
                          editor?.isActive('bulletList'),
                          () =>
                            editor.chain().focus().toggleBulletList().run()
                        )}

                        {tool(
                          'ordered',
                          tr('Đánh số', 'Numbered list'),
                          editor?.isActive('orderedList'),
                          () =>
                            editor.chain().focus().toggleOrderedList().run()
                        )}

                        {tool(
                          'quote',
                          tr('Trích dẫn', 'Quote'),
                          editor?.isActive('blockquote'),
                          () =>
                            editor.chain().focus().toggleBlockquote().run()
                        )}

                        <button
                          type="button"
                          className="community-button sh-editor-tool"
                          disabled={disabled || !editor}
                          onClick={() => editor.chain().focus().undo().run()}
                        >
                          {tr('Hoàn tác', 'Undo')}
                        </button>

                        <button
                          type="button"
                          className="community-button sh-editor-tool"
                          disabled={disabled || !editor}
                          onClick={() => imageInput.current?.click()}
                        >
                          {uploading
                            ? tr('Đang tải ảnh...', 'Uploading image...')
                            : tr('Chèn ảnh', 'Insert image')}
                        </button>
                      </div>

                      <EditorContent editor={editor} />
                    </div>

                    <input
                      ref={imageInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={uploadImage}
                      disabled={disabled}
                      aria-label={tr('Chọn ảnh chèn vào bài viết', 'Choose an image to insert')}
                    />

                    <p className="community-muted mt-2 text-sm">
                      {tr(
                        'Ảnh JPG, PNG hoặc WebP, tối đa 1 MB mỗi ảnh. Đặt con trỏ vào nội dung rồi bấm Chèn ảnh.',
                        'JPG, PNG, or WebP images up to 1 MB each. Place the cursor in the editor and click Insert image.'
                      )}
                    </p>
                  </div>

                  {error && (
                    <div className="community-error" role="alert">
                      {translateCommunityError(
                        error,
                        language,
                        'Không thể xử lý yêu cầu.',
                        'Unable to process your request.'
                      )}
                    </div>
                  )}

                  {!saved && (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        className="community-button"
                        disabled={disabled || !editor}
                        onClick={() => savePost('draft')}
                      >
                        {tr('Lưu nháp', 'Save draft')}
                      </button>

                      <button
                        type="submit"
                        className="community-button sh-write-submit"
                        disabled={disabled || !editor}
                      >
                        {saving
                          ? tr('Đang lưu...', 'Saving...')
                          : tr('Gửi duyệt', 'Submit for review')}
                      </button>

                      {uploading && (
                        <span className="community-muted text-sm" role="status">
                          {tr('Đang tải ảnh, vui lòng chờ...', 'Uploading image, please wait...')}
                        </span>
                      )}
                    </div>
                  )}
                </form>
              </>
            )}
          </section>
        </div>
      </main>
      <ChatBox />
    </>
  );
}

export default function CommunityWrite() {
  const { id } = useParams();

  return (
    <CommunityWriteForm
      key={id || 'new'}
      postId={id || null}
    />
  );
}