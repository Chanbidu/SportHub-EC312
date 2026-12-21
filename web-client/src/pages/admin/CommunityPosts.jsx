import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import DOMPurify from "dompurify";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useAdminLocale } from "../../layout/admin-locale.js";
import { communityRequest, safeImageUrl } from "../community/community-api";
import { manageCommunityPost } from "../community/community-management";

const COMMUNITY_ERRORS = {
  "Máy chủ không trả dữ liệu JSON hợp lệ.": "The server did not return valid JSON data.",
  "Không lấy được mã xác thực. Hãy tải lại trang.": "Could not obtain a verification token. Please reload the page.",
  "Mã xác thực yêu cầu không hợp lệ. Vui lòng tải lại trang.": "The verification token is invalid. Please reload the page.",
  "Không thể xử lý bài viết lúc này.": "Unable to process posts right now.",
  "Trạng thái bài viết không hợp lệ.": "Invalid post status.",
  "ID bài viết không hợp lệ.": "Invalid post ID.",
  "Không tìm thấy bài viết.": "Post not found.",
  "Bài viết không còn ở trạng thái chờ duyệt.": "This post is no longer pending review.",
  "Chỉ được duyệt published hoặc từ chối rejected.": "Posts can only be approved or rejected.",
  "Request phải gửi dữ liệu JSON.": "The request must contain JSON data.",
  "Dữ liệu JSON không hợp lệ.": "Invalid JSON data.",
  "Dữ liệu gửi lên không hợp lệ.": "Invalid submitted data.",
  "Tham số page không hợp lệ.": "Invalid page parameter.",
  "Tham số limit không hợp lệ.": "Invalid page size parameter.",
  "Không thể kết nối với máy chủ.": "Could not connect to the server.",
};

function localizeCommunityError(message, t) {
  const http = /^Không thể xử lý yêu cầu: HTTP (\d+)$/.exec(message);
  return http
    ? t("Không thể xử lý yêu cầu: HTTP {status}", "Unable to process the request: HTTP {status}", { status: http[1] })
    : t(message, COMMUNITY_ERRORS[message]);
}

function safePostHtml(content) {
  return DOMPurify.sanitize(content || "", {
    ALLOWED_TAGS: [
      "p", "br", "strong", "b", "em", "i", "u", "s",
      "h2", "h3", "h4", "ul", "ol", "li",
      "blockquote", "pre", "code", "a", "img",
    ],
    ALLOWED_ATTR: ["href", "title", "src", "alt"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

const STATUS_BADGES = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  published: "border-emerald-200 bg-emerald-50 text-emerald-800",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  draft: "border-slate-200 bg-slate-100 text-slate-600",
};

export default function AdminCommunityPosts() {
  const { locale, t } = useAdminLocale();
  const statusLabels = {
    draft: t("Bản nháp", "Draft"),
    pending: t("Chờ duyệt", "Pending review"),
    published: t("Đã xuất bản", "Published"),
    rejected: t("Bị từ chối", "Rejected"),
  };
  const statusTabs = [
    { key: "pending", label: statusLabels.pending },
    { key: "published", label: statusLabels.published },
    { key: "rejected", label: statusLabels.rejected },
  ];

  const formatPostDate = (value) => {
    if (!value) return "—";
    const date = new Date(String(value).replace(" ", "T"));
    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [revision, setRevision] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState(null);

  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const actionLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPosts() {
      setLoading(true);
      setError("");
      setErrorStatus(null);
      setSelected(null);

      try {
        const result = await communityRequest(
          `/admin/community/posts?status=${status}&page=${page}&limit=10`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setPosts(Array.isArray(result.data) ? result.data : []);
        setPagination(result.pagination || null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setPosts([]);
        setPagination(null);
        setError(err instanceof TypeError ? "Không thể kết nối với máy chủ." : err.message);
        setErrorStatus(err.status);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadPosts();
    return () => controller.abort();
  }, [status, page, revision]);

  // Close drawer on Escape
  useEffect(() => {
    if (!selected) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) setSelected(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [selected, busy]);

  function reload() {
    setSelected(null);
    setLoading(true);
    setPage(1);
    setRevision((value) => value + 1);
  }

  function switchStatus(nextStatus) {
    if (nextStatus === status || busy) return;
    setStatus(nextStatus);
    setPage(1);
    setQuery("");
    setSelected(null);
    setNotice("");
    setActionError("");
    setLoading(true);
  }

  async function act(post, action) {
    if (actionLock.current) return;

    const labels = {
      published: t("Duyệt và công khai", "Approve and publish"),
      rejected: t("Từ chối", "Reject"),
      delete: t("Xóa vĩnh viễn", "Permanently delete"),
    };

    const extra =
      action === "delete"
        ? t("\nBình luận và lượt tim cũng sẽ bị xóa.", "\nComments and likes will also be deleted.")
        : "";

    if (
      !window.confirm(
        t('{action} bài "{title}"?{extra}', '{action} the post "{title}"?{extra}', {
          action: labels[action],
          title: post.title,
          extra,
        }),
      )
    ) {
      return;
    }

    actionLock.current = true;
    setBusy(true);
    setActionError("");
    setNotice("");

    try {
      await manageCommunityPost(
        action === "delete" ? `/admin/community/posts/${post.id}` : `/admin/community/posts/${post.id}/status`,
        action === "delete" ? "DELETE" : "PUT",
        action === "delete" ? undefined : { status: action },
        true,
      );

      setNotice(
        action === "published"
          ? { vi: "Đã duyệt và công khai bài viết.", en: "Post approved and published." }
          : action === "rejected"
            ? { vi: "Đã từ chối bài viết.", en: "Post rejected." }
            : { vi: "Đã xóa bài viết.", en: "Post deleted." },
      );

      reload();
    } catch (err) {
      setActionError(err instanceof TypeError ? "Không thể kết nối với máy chủ." : err.message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  const visiblePosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((post) =>
      `${post.title || ""} ${post.author_name || ""} ${post.category_name || ""}`.toLowerCase().includes(q),
    );
  }, [posts, query]);

  const totalPages = Math.max(1, Number(pagination?.total_pages || 1));

  return (
    <div className="mx-auto w-full max-w-[1580px] space-y-5 pb-6 text-slate-900">
      {/* Unified Flat Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
            {t("Bài viết cộng đồng", "Community posts")}
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {t("Kiểm duyệt bài gửi từ thành viên và quản lý nội dung hiển thị trên SportHub Journal.", "Moderate member submissions and manage SportHub Journal articles.")}
          </p>
        </div>

        <button
          type="button"
          disabled={busy || loading}
          onClick={reload}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-60"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden="true" />
          {t("Làm mới", "Refresh")}
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 sm:text-sm">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={16} aria-hidden="true" />
            {t(notice)}
          </span>
          <button type="button" onClick={() => setNotice("")} aria-label={t("Đóng thông báo", "Dismiss")}>
            <X size={15} />
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 sm:text-sm">
          <span className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
            <span>{localizeCommunityError(actionError || error, t)}</span>
          </span>
          {errorStatus === 401 ? (
            <Link to="/community" className="font-bold underline">{t("Đăng nhập lại", "Sign in again")}</Link>
          ) : (
            <button type="button" className="font-bold underline" onClick={reload}>{t("Thử lại", "Retry")}</button>
          )}
        </div>
      )}

      {/* Unified Admin Table Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="sh-seg-tabs" role="tablist" aria-label={t("Lọc trạng thái bài viết", "Filter post status")}>
            {statusTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={status === tab.key}
                disabled={busy}
                className={`sh-seg-tab ${status === tab.key ? "is-active" : ""}`}
                onClick={() => switchStatus(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="relative block w-full sm:w-80">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Lọc tiêu đề, tác giả, danh mục...", "Filter title, author, category...")}
              aria-label={t("Tìm bài viết", "Search posts")}
              className="w-full py-2 pl-9 pr-3 text-xs sm:text-sm"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">{t("Bài viết", "Article")}</th>
                <th scope="col" className="px-4 py-3">{t("Tác giả & Danh mục", "Author & Category")}</th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">{t("Trạng thái", "Status")}</th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">{t("Ngày gửi", "Submitted")}</th>
                <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">{t("Thao tác", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-14 text-center text-sm text-slate-500">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={17} className="animate-spin text-blue-600" />
                      {t("Đang tải danh sách bài viết...", "Loading posts...")}
                    </span>
                  </td>
                </tr>
              ) : visiblePosts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center">
                    <FileText size={30} className="mx-auto mb-2.5 text-slate-300" aria-hidden="true" />
                    <p className="text-sm font-semibold text-slate-700">
                      {query.trim()
                        ? t("Không tìm thấy bài viết khớp từ khóa.", "No posts match your filter.")
                        : t("Không có bài viết nào ở trạng thái này.", "No posts in this status.")}
                    </p>
                  </td>
                </tr>
              ) : (
                visiblePosts.map((post) => {
                  const thumb = safeImageUrl(post.cover_image_url);
                  return (
                    <tr key={post.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            <img src={thumb} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded-lg border border-slate-200 object-cover" />
                          ) : (
                            <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                              <FileText size={17} aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p data-admin-translate="off" className="max-w-[420px] truncate font-semibold text-slate-900" title={post.title}>
                              {post.title}
                            </p>
                            {post.excerpt && (
                              <p data-admin-translate="off" className="mt-0.5 max-w-[420px] truncate text-xs text-slate-500">
                                {post.excerpt}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div data-admin-translate="off" className="font-medium text-slate-800">{post.author_name || "SportHub"}</div>
                        <div data-admin-translate="off" className="mt-0.5 text-xs text-slate-500">{post.category_name || "—"}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGES[post.status] || STATUS_BADGES.draft}`}>
                          {statusLabels[post.status] || post.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                        {formatPostDate(post.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setSelected(post);
                              setActionError("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                          >
                            <Eye size={14} aria-hidden="true" />
                            {post.status === "pending" ? t("Xem & duyệt", "Review") : t("Xem", "View")}
                          </button>
                          {post.status === "published" && (
                            <Link
                              to={`/community/posts/${post.id}`}
                              title={t("Mở bài công khai", "Open public article")}
                              aria-label={t("Mở bài công khai", "Open public article")}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-700"
                            >
                              <ExternalLink size={14} aria-hidden="true" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {pagination && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5 text-xs text-slate-500 sm:px-5">
            <span>
              {t("Trang {page}/{total}", "Page {page}/{total}", { page, total: totalPages })}
              {pagination.total != null ? ` · ${pagination.total} ${t("bài viết", "posts")}` : ""}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t("Trang trước", "Previous page")}
                disabled={loading || busy || page <= 1}
                onClick={() => { setLoading(true); setPage((v) => Math.max(1, v - 1)); }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="min-w-7 text-center font-bold tabular-nums text-slate-800">{page}</span>
              <button
                type="button"
                aria-label={t("Trang sau", "Next page")}
                disabled={loading || busy || !pagination.has_more}
                onClick={() => { setLoading(true); setPage((v) => v + 1); }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Slide-Over Moderation Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-[80] flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setSelected(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-post-review-title"
            className="sh-moderation-drawer flex h-full flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGES[selected.status] || STATUS_BADGES.draft}`}>
                    {statusLabels[selected.status] || selected.status}
                  </span>
                  <span data-admin-translate="off" className="text-xs text-slate-500">
                    {selected.category_name} · {selected.author_name} · {formatPostDate(selected.created_at)}
                  </span>
                </div>
                <h2 id="admin-post-review-title" data-admin-translate="off" className="mt-2 break-words text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setSelected(null)}
                aria-label={t("Đóng", "Close")}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              {safeImageUrl(selected.cover_image_url) && (
                <img
                  src={safeImageUrl(selected.cover_image_url)}
                  alt={selected.title}
                  className="mb-5 max-h-60 w-full rounded-xl border border-slate-200 object-cover"
                />
              )}

              {selected.excerpt && (
                <p data-admin-translate="off" className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
                  {selected.excerpt}
                </p>
              )}

              <div
                data-admin-translate="off"
                className="sh-moderation-prose"
                dangerouslySetInnerHTML={{ __html: safePostHtml(selected.content) }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
              <button
                type="button"
                disabled={busy}
                onClick={() => act(selected, "delete")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 size={14} aria-hidden="true" />
                {t("Xóa bài", "Delete")}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {selected.status === "published" && (
                  <Link
                    to={`/community/posts/${selected.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    {t("Xem bài công khai", "Open live post")}
                  </Link>
                )}

                {selected.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(selected, "rejected")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <XCircle size={15} aria-hidden="true" />
                      {t("Từ chối", "Reject")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(selected, "published")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      {t("Duyệt & công khai", "Approve & publish")}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSelected(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t("Đóng", "Close")}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
