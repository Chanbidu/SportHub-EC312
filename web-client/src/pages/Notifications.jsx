import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarCheck2,
  Check,
  CheckCheck,
  CreditCard,
  Package,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";
import { useLanguage } from "../i18n";
import "./style/notifications.css";

const API = "/api/notifications";
const NOTIF_EVENT = "zosan:notifications-change";

const CATEGORIES = [
  { id: "", vi: "Tất cả", en: "All", icon: Bell },
  { id: "booking", vi: "Đặt sân", en: "Court Bookings", icon: CalendarCheck2 },
  { id: "order", vi: "Đơn hàng", en: "Orders", icon: Package },
  { id: "payment", vi: "Thanh toán", en: "Payments", icon: CreditCard },
  { id: "return", vi: "Đổi trả", en: "Returns", icon: RotateCcw },
  { id: "system", vi: "Hệ thống", en: "System", icon: Sparkles },
];

const NOTIF_ERRORS_EN = {
  "Phiên xác thực đã hết hạn. Vui lòng tải lại trang thông báo.":
    "Your security session expired. Please reload the notifications page.",
  "Phiên xác thực đã làm mới, vui lòng thao tác lại.":
    "Security session refreshed. Please try again.",
  "Phiên xác thực đã làm mới, vui lòng thử lại.":
    "Security session refreshed. Please try again.",
  "Mã thông báo không hợp lệ.": "Invalid notification ID.",
  "Danh mục thông báo không hợp lệ.": "Invalid notification category.",
  "Không thể tải danh sách thông báo.": "Unable to load notifications.",
  "Không thể kết nối máy chủ.": "Unable to connect to the server.",
  "Không tìm thấy thông báo.": "Notification not found.",
  "Không thể cập nhật trạng thái thông báo.": "Unable to update notification status.",
  "Không thể đánh dấu tất cả thông báo đã đọc.": "Unable to mark all notifications as read.",
  "Không thể đánh dấu tất cả đã đọc.": "Unable to mark all notifications as read.",
  "Không tìm thấy thông báo để xóa.": "Notification to delete was not found.",
  "Không thể xóa thông báo.": "Unable to delete notification.",
  "Failed to fetch": "Unable to connect to the server.",
  "NetworkError when attempting to fetch resource.": "Unable to connect to the server.",
};

function translateNotifError(error, lang) {
  if (!error) return "";
  if (typeof error === "object") {
    const vi = error.vi || error.message || "Không thể kết nối máy chủ.";
    const en =
      error.en ||
      NOTIF_ERRORS_EN[vi] ||
      (vi && !/[À-ỹ]/.test(vi) ? vi : "Unable to complete this action. Please try again.");
    if (lang === "en") return en;
    return vi === "Failed to fetch" || vi === "NetworkError when attempting to fetch resource."
      ? "Không thể kết nối máy chủ."
      : vi;
  }
  const text = String(error);
  if (lang === "en") {
    return NOTIF_ERRORS_EN[text] || (!/[À-ỹ]/.test(text) ? text : "Unable to complete this action.");
  }
  return text === "Failed to fetch" || text === "NetworkError when attempting to fetch resource."
    ? "Không thể kết nối máy chủ."
    : text;
}

function formatTime(value, locale) {
  if (!value) return "";
  const parsed = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function categoryIcon(category) {
  switch (category) {
    case "booking":
      return CalendarCheck2;
    case "order":
      return Package;
    case "payment":
      return CreditCard;
    case "return":
      return RotateCcw;
    default:
      return Sparkles;
  }
}

function categoryLabel(category, isEn) {
  const found = CATEGORIES.find((c) => c.id === category);
  if (!found) return isEn ? "System" : "Hệ thống";
  return isEn ? found.en : found.vi;
}

export default function Notifications() {
  const navigate = useNavigate();
  const { language, isEn, locale, tr } = useLanguage();
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 1 });
  const [unreadCount, setUnreadCount] = useState(0);
  const [categorySummary, setCategorySummary] = useState({});
  const [csrfToken, setCsrfToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [busyAll, setBusyAll] = useState(false);
  const [error, setError] = useState(null);
  const [requiresAuth, setRequiresAuth] = useState(false);

  useEffect(() => {
    document.title = tr("Thông báo - SportHub", "Notifications - SportHub");
  }, [language]);

  const broadcastUnread = useCallback((count) => {
    window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: count, source: "page" } }));
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRequiresAuth(false);
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "15");
    if (category) params.set("category", category);
    if (unreadOnly) params.set("unread_only", "1");

    try {
      const res = await fetch(`${API}?${params.toString()}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (res.status === 401) {
        setRequiresAuth(true);
        setItems([]);
        return;
      }
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        const err = new Error(result.message || "Không thể tải danh sách thông báo.");
        err.en = result.message_en || NOTIF_ERRORS_EN[result.message] || "Unable to load notifications.";
        throw err;
      }
      const data = result.data || {};
      setItems(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unread_count || 0));
      setCategorySummary(data.category_summary || {});
      setPagination(data.pagination || { page: 1, total: 0, total_pages: 1 });
      if (data.csrf_token) setCsrfToken(data.csrf_token);
      broadcastUnread(Number(data.unread_count || 0));
    } catch (err) {
      setError({
        vi: err.message || "Không thể kết nối máy chủ.",
        en: err.en || NOTIF_ERRORS_EN[err.message] || "Unable to connect to the server.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, category, unreadOnly, broadcastUnread]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const onAuth = () => loadNotifications();
    const onExternalNotifChange = (event) => {
      if (event?.detail?.source !== "bell-action") return;
      loadNotifications();
    };
    window.addEventListener("zosan:auth-change", onAuth);
    window.addEventListener(NOTIF_EVENT, onExternalNotifChange);
    return () => {
      window.removeEventListener("zosan:auth-change", onAuth);
      window.removeEventListener(NOTIF_EVENT, onExternalNotifChange);
    };
  }, [loadNotifications]);

  const handleMarkRead = async (item, shouldNavigate = false) => {
    if (!item.is_read && csrfToken) {
      setBusyId(item.notification_id);
      try {
        const res = await fetch(`${API}/${item.notification_id}/read`, {
          method: "PATCH",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "X-CSRF-Token": csrfToken,
          },
        });
        const result = await res.json().catch(() => ({}));
        if (res.status === 419) {
          await loadNotifications();
          if (!shouldNavigate) {
            setError({
              vi: result.message || "Phiên xác thực đã làm mới, vui lòng thao tác lại.",
              en:
                result.message_en ||
                NOTIF_ERRORS_EN[result.message] ||
                "Security session refreshed. Please try again.",
            });
          }
        } else if (res.ok && result.success) {
          const nextUnread = Number(result.data?.unread_count ?? Math.max(0, unreadCount - 1));
          setUnreadCount(nextUnread);
          setCategorySummary((curr) => {
            const cat = item.category || "system";
            const prev = curr?.[cat];
            if (!prev) return curr;
            return {
              ...curr,
              [cat]: { ...prev, unread: Math.max(0, Number(prev.unread || 0) - 1) },
            };
          });
          setItems((curr) =>
            unreadOnly
              ? curr.filter((n) => n.notification_id !== item.notification_id)
              : curr.map((n) =>
                  n.notification_id === item.notification_id ? { ...n, is_read: true } : n,
                ),
          );
          broadcastUnread(nextUnread);
        }
      } catch {
        // Continue navigation even if mark-read fails transiently.
      } finally {
        setBusyId(null);
      }
    }
    if (shouldNavigate && item.link_url && item.link_url.startsWith("/")) {
      navigate(item.link_url);
    }
  };

  const handleMarkAllRead = async () => {
    if (!csrfToken || unreadCount === 0 || busyAll) return;
    setBusyAll(true);
    setError(null);
    try {
      const res = await fetch(`${API}/read-all`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "X-CSRF-Token": csrfToken,
        },
      });
      const result = await res.json().catch(() => ({}));
      if (res.status === 419) {
        await loadNotifications();
        const err = new Error(result.message || "Phiên xác thực đã làm mới, vui lòng thử lại.");
        err.en =
          result.message_en ||
          NOTIF_ERRORS_EN[result.message] ||
          "Security session refreshed. Please try again.";
        throw err;
      }
      if (!res.ok || !result.success) {
        const err = new Error(result.message || "Không thể đánh dấu tất cả đã đọc.");
        err.en =
          result.message_en ||
          NOTIF_ERRORS_EN[result.message] ||
          "Unable to mark all notifications as read.";
        throw err;
      }
      setUnreadCount(0);
      setCategorySummary((curr) => {
        const next = {};
        for (const [k, v] of Object.entries(curr || {})) {
          next[k] = { ...v, unread: 0 };
        }
        return next;
      });
      setItems((curr) => (unreadOnly ? [] : curr.map((n) => ({ ...n, is_read: true }))));
      broadcastUnread(0);
    } catch (err) {
      setError({
        vi: err.message || "Không thể đánh dấu tất cả đã đọc.",
        en: err.en || NOTIF_ERRORS_EN[err.message] || "Unable to mark all notifications as read.",
      });
    } finally {
      setBusyAll(false);
    }
  };

  const handleDelete = async (notificationId) => {
    if (!csrfToken || busyId === notificationId) return;
    const targetItem = items.find((n) => n.notification_id === notificationId);
    setBusyId(notificationId);
    setError(null);
    try {
      const res = await fetch(`${API}/${notificationId}`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "X-CSRF-Token": csrfToken,
        },
      });
      const result = await res.json().catch(() => ({}));
      if (res.status === 419) {
        await loadNotifications();
        const err = new Error(result.message || "Phiên xác thực đã làm mới, vui lòng thử lại.");
        err.en =
          result.message_en ||
          NOTIF_ERRORS_EN[result.message] ||
          "Security session refreshed. Please try again.";
        throw err;
      }
      if (!res.ok || !result.success) {
        const err = new Error(result.message || "Không thể xóa thông báo.");
        err.en =
          result.message_en ||
          NOTIF_ERRORS_EN[result.message] ||
          "Unable to delete notification.";
        throw err;
      }
      const nextUnread = Number(result.data?.unread_count ?? unreadCount);
      setUnreadCount(nextUnread);
      if (targetItem) {
        setCategorySummary((curr) => {
          const cat = targetItem.category || "system";
          const prev = curr?.[cat];
          if (!prev) return curr;
          return {
            ...curr,
            [cat]: {
              total: Math.max(0, Number(prev.total || 0) - 1),
              unread: targetItem.is_read
                ? Number(prev.unread || 0)
                : Math.max(0, Number(prev.unread || 0) - 1),
            },
          };
        });
      }
      const remaining = items.filter((n) => n.notification_id !== notificationId);
      setItems(remaining);
      setPagination((curr) => {
        const nextTotal = Math.max(0, Number(curr.total || 0) - 1);
        const nextPages = Math.max(1, Math.ceil(nextTotal / 15));
        return { ...curr, total: nextTotal, total_pages: nextPages };
      });
      broadcastUnread(nextUnread);
      if (remaining.length === 0 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else if (remaining.length === 0 && pagination.total_pages > page) {
        loadNotifications();
      }
    } catch (err) {
      setError({
        vi: err.message || "Không thể xóa thông báo.",
        en: err.en || NOTIF_ERRORS_EN[err.message] || "Unable to delete notification.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Header />
      <main className="notif-page">
        <section className="notif-hero">
          <div className="notif-hero-inner">
            <div>
              <span className="notif-eyebrow">
                <Bell size={13} />
                {tr("TRUNG TÂM THÔNG BÁO SPORTHUB", "SPORTHUB NOTIFICATION CENTER")}
              </span>
              <h1>{tr("Thông báo của bạn", "Your Notifications")}</h1>
              <p>
                {tr(
                  "Theo dõi xác nhận đặt sân, thanh toán VNPay, tiến độ đơn hàng và cập nhật hoàn tiền theo thời gian thực.",
                  "Track court booking confirmations, VNPay payments, product orders, and refund updates in real time.",
                )}
              </p>
            </div>
            {!requiresAuth && (
              <div className="notif-hero-actions">
                <button
                  type="button"
                  className="notif-btn-secondary"
                  onClick={loadNotifications}
                  disabled={loading}
                >
                  <RefreshCw size={15} />
                  {tr("Làm mới", "Refresh")}
                </button>
                <button
                  type="button"
                  className="notif-btn-primary"
                  onClick={handleMarkAllRead}
                  disabled={busyAll || unreadCount === 0}
                >
                  <CheckCheck size={16} />
                  {tr("Đánh dấu tất cả đã đọc ({count})", "Mark all read ({count})", {
                    count: unreadCount,
                  })}
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="notif-container">
          {requiresAuth ? (
            <div className="notif-empty-card">
              <div className="notif-empty-icon">
                <Bell size={26} />
              </div>
              <h2>{tr("Đăng nhập để xem thông báo", "Sign in to view notifications")}</h2>
              <p>
                {tr(
                  "Vui lòng đăng nhập tài khoản SportHub để xem thông báo lịch đặt sân, đơn mua hàng và thanh toán của bạn.",
                  "Sign in to your SportHub account to track your court bookings, orders, and payment notifications.",
                )}
              </p>
              <button
                type="button"
                className="notif-btn-primary"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }),
                  )
                }
              >
                {tr("Đăng nhập ngay", "Sign in now")}
              </button>
            </div>
          ) : (
            <>
              <div className="notif-toolbar">
                <div
                  className="notif-tabs"
                  role="tablist"
                  aria-label={tr("Danh mục thông báo", "Notification categories")}
                >
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const catUnread =
                      cat.id === ""
                        ? unreadCount
                        : Number(categorySummary?.[cat.id]?.unread || 0);
                    return (
                      <button
                        key={cat.id || "all"}
                        type="button"
                        role="tab"
                        aria-selected={category === cat.id}
                        className={`notif-tab ${category === cat.id ? "is-active" : ""}`}
                        onClick={() => {
                          setCategory(cat.id);
                          setPage(1);
                        }}
                      >
                        <Icon size={15} />
                        <span>{isEn ? cat.en : cat.vi}</span>
                        {catUnread > 0 && <em className="notif-tab-badge">{catUnread}</em>}
                      </button>
                    );
                  })}
                </div>

                <label className="notif-unread-toggle">
                  <input
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => {
                      setUnreadOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  <span>{tr("Chỉ hiện chưa đọc", "Unread only")}</span>
                </label>
              </div>

              {error && (
                <div className="notif-alert-error" role="alert">
                  {translateNotifError(error, language)}
                </div>
              )}

              {loading ? (
                <div className="notif-loading" role="status">
                  <span className="notif-spinner" />
                  <span>{tr("Đang tải thông báo...", "Loading notifications...")}</span>
                </div>
              ) : items.length === 0 ? (
                <div className="notif-empty-card">
                  <div className="notif-empty-icon">
                    <BellOff size={26} />
                  </div>
                  <h2>{tr("Chưa có thông báo nào", "No notifications yet")}</h2>
                  <p>
                    {unreadOnly
                      ? tr(
                          "Bạn đã đọc hết các thông báo trong danh mục này.",
                          "You have read all notifications in this category.",
                        )
                      : tr(
                          "Các cập nhật về lịch đặt sân, đơn hàng và giao dịch thanh toán của bạn sẽ xuất hiện tại đây.",
                          "Updates about your court bookings, product orders, and payments will appear here.",
                        )}
                  </p>
                </div>
              ) : (
                <div className="notif-list">
                  {items.map((item) => {
                    const Icon = categoryIcon(item.category);
                    const isBusy = busyId === item.notification_id;
                    return (
                      <article
                        key={item.notification_id}
                        className={`notif-card ${item.is_read ? "is-read" : "is-unread"}`}
                      >
                        <div className={`notif-card-icon cat-${item.category}`}>
                          <Icon size={19} />
                        </div>

                        <div
                          className="notif-card-body"
                          role={item.link_url ? "button" : undefined}
                          tabIndex={item.link_url ? 0 : undefined}
                          onClick={() => handleMarkRead(item, Boolean(item.link_url))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleMarkRead(item, Boolean(item.link_url));
                            }
                          }}
                        >
                          <div className="notif-card-top">
                            <span className={`notif-cat-pill cat-${item.category}`}>
                              {categoryLabel(item.category, isEn)}
                            </span>
                            <time>{formatTime(item.created_at, locale)}</time>
                          </div>
                          <h3>
                            {!item.is_read && <span className="notif-unread-dot" />}
                            {item.title}
                          </h3>
                          <p>{item.message}</p>
                        </div>

                        <div className="notif-card-actions">
                          {!item.is_read && (
                            <button
                              type="button"
                              className="notif-icon-btn"
                              disabled={isBusy}
                              title={tr("Đánh dấu đã đọc", "Mark as read")}
                              aria-label={tr("Đánh dấu đã đọc", "Mark as read")}
                              onClick={() => handleMarkRead(item, false)}
                            >
                              <Check size={16} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="notif-icon-btn is-danger"
                            disabled={isBusy}
                            title={tr("Xóa thông báo", "Delete")}
                            aria-label={tr("Xóa thông báo", "Delete")}
                            onClick={() => handleDelete(item.notification_id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {pagination.total_pages > 1 && (
                <div className="notif-pagination">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {tr("Trang trước", "Previous")}
                  </button>
                  <span>
                    {tr("Trang {page} / {total}", "Page {page} / {total}", {
                      page: pagination.page,
                      total: pagination.total_pages,
                    })}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pagination.total_pages || loading}
                    onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                  >
                    {tr("Trang sau", "Next")}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
