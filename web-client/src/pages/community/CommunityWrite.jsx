import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';

import Header from '../components/header.jsx';
import { communityRequest } from './community-api';
import './community.css';

const MAX_IMAGE_SIZE = 1024 * 1024;
const MAX_CONTENT_BYTES = 200000;

function openLogin() {
  window.dispatchEvent(
    new CustomEvent('SportHub:open-auth', {
      detail: { mode: 'login' },
    })
  );
}

async function getCsrfToken() {
  const result = await communityRequest('/community/csrf');
  const token = result.data?.csrf_token;

  if (!token) {
    throw new Error('Không lấy được mã xác thực. Hãy tải lại trang.');
  }

  return token;
}

function CommunityWriteForm({ postId }) {
  const navigate = useNavigate();

  // Thông tin đăng nhập và danh mục.
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);

  // Trạng thái tải bài viết cũ.
  const [postLoading, setPostLoading] = useState(Boolean(postId));
  const [postLoadError, setPostLoadError] = useState('');
  const [originalStatus, setOriginalStatus] = useState(null);
  const [postRevision, setPostRevision] = useState(0);

  // Nội dung form.
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  // Thao tác đang xử lý.
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const imageInput = useRef(null);
  const actionLock = useRef(false);
  const mounted = useRef(false);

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
        'aria-label': 'Nội dung bài viết',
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

  // Đồng bộ với sự kiện đăng nhập/đăng xuất của Header.
  useEffect(() => {
    function onAuthChange() {
      setUser(null);
      setLoading(true);
      setLoadError('');
      setError('');

      if (postId) {
        setPostLoading(true);
      }

      setRevision((value) => value + 1);
    }

    window.addEventListener('SportHub:auth-change', onAuthChange);

    return () => {
      window.removeEventListener('SportHub:auth-change', onAuthChange);
    };
  }, [postId]);

  // Tải người dùng hiện tại và danh mục.
  useEffect(() => {
    const controller = new AbortController();

    async function loadInitialData() {
      setLoading(true);
      setLoadError('');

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

        setLoadError(err.message || 'Không thể tải thông tin trang soạn bài.');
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
      setPostLoadError('');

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

        setPostLoadError(err.message || 'Không thể mở bài viết.');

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
    setError(err.message || 'Không thể xử lý yêu cầu.');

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

    setError('');

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Hãy chọn ảnh JPG, PNG hoặc WebP.');
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
      setError('Ảnh phải có dung lượng lớn hơn 0 và tối đa 1 MB.');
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
        throw new Error('Máy chủ chưa trả về đường dẫn ảnh.');
      }

      editor
        .chain()
        .focus()
        .setImage({
          src: result.data.url,
          alt: 'Ảnh minh họa bài viết',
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

    setError('');

    const cleanTitle = title.trim();
    const cleanExcerpt = excerpt.trim();
    const content = editor.getHTML();
    const text = editor.getText().trim();

    if (!cleanTitle) {
      setError('Bạn chưa nhập tiêu đề bài viết.');
      return;
    }

    if (Array.from(cleanTitle).length > 255) {
      setError('Tiêu đề chỉ được tối đa 255 ký tự.');
      return;
    }

    if (
      !categoryId ||
      !categories.some(
        (category) => String(category.id) === String(categoryId)
      )
    ) {
      setError('Hãy chọn một danh mục hợp lệ.');
      return;
    }

    if (Array.from(cleanExcerpt).length > 500) {
      setError('Mô tả ngắn chỉ được tối đa 500 ký tự.');
      return;
    }

    if (!text) {
      setError('Hãy viết nội dung bằng chữ; bài viết không chỉ gồm ảnh.');
      return;
    }

    if (new TextEncoder().encode(content).length > MAX_CONTENT_BYTES) {
      setError('Nội dung quá dài. Hãy rút ngắn trước khi lưu.');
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
    setError('');
    setSaved(null);
    setOriginalStatus(null);

    editor?.commands.clearContent();
  }

  function tool(label, active, action) {
    return (
      <button
        key={label}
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
              ← Về Cộng đồng
            </Link>

            <Link to="/community/my-posts" className="community-button">
              Bài viết của tôi
            </Link>
          </div>

          <section className="community-card">
            <h1 className="text-3xl font-bold">
              {postId ? 'Chỉnh sửa bài viết' : 'Viết bài trên SportHub'}
            </h1>

            <p className="community-muted mt-3">
              Chia sẻ kinh nghiệm, đánh giá hoặc câu chuyện thể thao của bạn.
              Bài gửi duyệt sẽ được admin kiểm tra trước khi công khai.
            </p>

            {loading && (
              <p className="mt-5" role="status">
                Đang tải thông tin...
              </p>
            )}

            {loadError && (
              <div className="community-error mt-5" role="alert">
                <p>{loadError}</p>

                <button
                  type="button"
                  className="mt-3 underline"
                  onClick={() => {
                    setLoading(true);
                    setRevision((value) => value + 1);
                  }}
                >
                  Thử lại
                </button>
              </div>
            )}

            {!loading && !loadError && !user && (
              <div className="mt-6">
                <p>Bạn cần đăng nhập để viết hoặc chỉnh sửa bài.</p>

                <button
                  type="button"
                  className="community-button mt-3"
                  onClick={openLogin}
                >
                  Đăng nhập
                </button>
              </div>
            )}

            {!loading && !loadError && user && (
              <>
                {saved && (
                  <div className="sh-write-success mt-6" role="status">
                    <strong>
                      {saved.status === 'draft'
                        ? 'Đã lưu bản nháp.'
                        : 'Đã gửi bài chờ duyệt.'}
                    </strong>

                    <p className="mt-2">
                      Mã bài viết: {saved.id}. Bài này chưa xuất hiện
                      trên Feed công khai.
                    </p>

                    <div className="mt-3 flex flex-wrap gap-3">
                      <Link
                        to="/community/my-posts"
                        className="community-button"
                      >
                        Bài viết của tôi
                      </Link>

                      <button
                        type="button"
                        className="community-button"
                        onClick={startNewPost}
                      >
                        Viết bài mới
                      </button>
                    </div>
                  </div>
                )}

                {postLoading && (
                  <p className="mt-4" role="status">
                    Đang mở nội dung bài viết...
                  </p>
                )}

                {postLoadError && (
                  <div className="community-error mt-4" role="alert">
                    <p>{postLoadError}</p>

                    <button
                      type="button"
                      className="mt-3 underline"
                      onClick={() => {
                        setPostLoading(true);
                        setPostRevision((value) => value + 1);
                      }}
                    >
                      Thử lại
                    </button>
                  </div>
                )}

                {originalStatus === 'published' && !saved && (
                  <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                    Bài này đang công khai. Khi lưu thay đổi, bài sẽ chuyển
                    về bản nháp hoặc chờ duyệt theo nút bạn chọn và tạm ẩn
                    khỏi Feed.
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
                      Tiêu đề
                    </label>

                    <input
                      id="post-title"
                      className="sh-write-input"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Ví dụ: Kinh nghiệm chọn vợt cầu lông cho người mới"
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
                      Danh mục
                    </label>

                    <select
                      id="post-category"
                      className="sh-write-input"
                      value={categoryId}
                      onChange={(event) => setCategoryId(event.target.value)}
                      disabled={disabled}
                      required
                    >
                      <option value="">Chọn danh mục</option>

                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="post-excerpt"
                      className="mb-2 block font-semibold"
                    >
                      Mô tả ngắn
                    </label>

                    <textarea
                      id="post-excerpt"
                      className="sh-write-input"
                      rows={3}
                      value={excerpt}
                      onChange={(event) => setExcerpt(event.target.value)}
                      placeholder="Tóm tắt nội dung để hiển thị trên Feed..."
                      maxLength={500}
                      disabled={disabled}
                    />
                  </div>

                  <div>
                    <p className="mb-2 font-semibold">
                      Nội dung bài viết
                    </p>

                    <div className="sh-editor-shell">
                      <div
                        className="sh-editor-toolbar"
                        aria-label="Định dạng bài viết"
                      >
                        {tool(
                          'Đậm',
                          editor?.isActive('bold'),
                          () => editor.chain().focus().toggleBold().run()
                        )}

                        {tool(
                          'Nghiêng',
                          editor?.isActive('italic'),
                          () => editor.chain().focus().toggleItalic().run()
                        )}

                        {tool(
                          'Tiêu đề 2',
                          editor?.isActive('heading', { level: 2 }),
                          () =>
                            editor
                              .chain()
                              .focus()
                              .toggleHeading({ level: 2 })
                              .run()
                        )}

                        {tool(
                          'Tiêu đề 3',
                          editor?.isActive('heading', { level: 3 }),
                          () =>
                            editor
                              .chain()
                              .focus()
                              .toggleHeading({ level: 3 })
                              .run()
                        )}

                        {tool(
                          'Danh sách',
                          editor?.isActive('bulletList'),
                          () =>
                            editor.chain().focus().toggleBulletList().run()
                        )}

                        {tool(
                          'Đánh số',
                          editor?.isActive('orderedList'),
                          () =>
                            editor.chain().focus().toggleOrderedList().run()
                        )}

                        {tool(
                          'Trích dẫn',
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
                          Hoàn tác
                        </button>

                        <button
                          type="button"
                          className="community-button sh-editor-tool"
                          disabled={disabled || !editor}
                          onClick={() => imageInput.current?.click()}
                        >
                          {uploading ? 'Đang tải ảnh...' : 'Chèn ảnh'}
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
                      aria-label="Chọn ảnh chèn vào bài viết"
                    />

                    <p className="community-muted mt-2 text-sm">
                      Ảnh JPG, PNG hoặc WebP, tối đa 1 MB mỗi ảnh.
                      Đặt con trỏ vào nội dung rồi bấm Chèn ảnh.
                    </p>
                  </div>

                  {error && (
                    <div className="community-error" role="alert">
                      {error}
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
                        Lưu nháp
                      </button>

                      <button
                        type="submit"
                        className="community-button sh-write-submit"
                        disabled={disabled || !editor}
                      >
                        {saving ? 'Đang lưu...' : 'Gửi duyệt'}
                      </button>

                      {uploading && (
                        <span className="community-muted text-sm" role="status">
                          Đang tải ảnh, vui lòng chờ...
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