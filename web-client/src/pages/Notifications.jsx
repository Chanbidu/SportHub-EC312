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
import "./style/notifications.css";

const API = "/api/notifications";
const NOTIF_EVENT = "zosan:notifications-change";
const LANGUAGE_KEY = "zosan_language";

const CATEGORIES = [
  { id: "", vi: "Tất cả", en: "All", icon: Bell },
  { id: "booking", vi: "Đặt sân", en: "Court Bookings", icon: CalendarCheck2 },
  { id: "order", vi: "Đơn hàng", en: "Orders", icon: Package },
  { id: "payment", vi: "Thanh toán", en: "Payments", icon: CreditCard },
  { id: "return", vi: "Đổi trả", en: "Returns", icon: RotateCcw },
  { id: "system", vi: "Hệ thống", en: "System", icon: Sparkles },
];

function getLang() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

function formatTime(value, lang) {
  if (!value) return "";
  const parsed = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString(lang === "en" ? "en-US" : "vi-VN", {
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

function categoryLabel(category, lang) {
  const found = CATEGORIES.find((c) => c.id === category);
  if (!found) return lang === "en" ? "System" : "Hệ thống";
  return lang === "en" ? found.en : found.vi;
}

export default function Notifications() {
  const navigate = useNavigate();
  const [lang, setLang] = useState(getLang);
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
  const [error, setError] = useState("");
  const [requiresAuth, setRequiresAuth] = useState(false);

  useEffect(() => {
    document.title = lang === "en" ? "Notifications - SportHub" : "Thông báo - SportHub";
  }, [lang]);

  useEffect(() => {
    const onLang = (e) => setLang(e?.detail === "en" ? "en" : getLang());
    window.addEventListener("zosan:language-change", onLang);
    return () => window.removeEventListener("zosan:language-change", onLang);
  }, []);

  const broadcastUnread = useCallback((count) => {
    window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: count } }));
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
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
        throw new Error(result.message || "Không thể tải danh sách thông báo.");
      }
      const data = result.data || {};
      setItems(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unread_count || 0));
      setCategorySummary(data.category_summary || {});
      setPagination(data.pagination || { page: 1, total: 0, total_pages: 1 });
      if (data.csrf_token) setCsrfToken(data.csrf_token);
      broadcastUnread(Number(data.unread_count || 0));
    } catch (err) {
      setError(err.message || "Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }, [page, category, unreadOnly, broadcastUnread]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const onAuth = () => loadNotifications();
    window.addEventListener("zosan:auth-change", onAuth);
    return () => window.removeEventListener("zosan:auth-change", onAuth);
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
            setError(result.message || "Phiên xác thực đã làm mới, vui lòng thao tác lại.");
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
    setError("");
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
        throw new Error(result.message || "Phiên xác thực đã làm mới, vui lòng thử lại.");
      }
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Không thể đánh dấu tất cả đã đọc.");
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
      setError(err.message);
    } finally {
      setBusyAll(false);
    }
  };

  const handleDelete = async (notificationId) => {
    if (!csrfToken || busyId === notificationId) return;
    const targetItem = items.find((n) => n.notification_id === notificationId);
    setBusyId(notificationId);
    setError("");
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
        throw new Error(result.message || "Phiên xác thực đã làm mới, vui lòng thử lại.");
      }
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Không thể xóa thông báo.");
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
      broadcastUnread(nextUnread);
      if (remaining.length === 0 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
    } catch (err) {
      setError(err.message);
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
                {lang === "en" ? "SPORTHUB NOTIFICATION CENTER" : "TRUNG TÂM THÔNG BÁO SPORTHUB"}
              </span>
              <h1>{lang === "en" ? "Your Notifications" : "Thông báo của bạn"}</h1>
              <p>
                {lang === "en"
                  ? "Track court booking confirmations, VNPay payments, product orders, and refund updates in real time."
                  : "Theo dõi xác nhận đặt sân, thanh toán VNPay, tiến độ đơn hàng và cập nhật hoàn tiền theo thời gian thực."}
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
                  {lang === "en" ? "Refresh" : "Làm mới"}
                </button>
                <button
                  type="button"
                  className="notif-btn-primary"
                  onClick={handleMarkAllRead}
                  disabled={busyAll || unreadCount === 0}
                >
                  <CheckCheck size={16} />
                  {lang === "en"
                    ? `Mark all read (${unreadCount})`
                    : `Đánh dấu tất cả đã đọc (${unreadCount})`}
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
              <h2>{lang === "en" ? "Sign in to view notifications" : "Đăng nhập để xem thông báo"}</h2>
              <p>
                {lang === "en"
                  ? "Sign in to your SportHub account to track your court bookings, orders, and payment notifications."
                  : "Vui lòng đăng nhập tài khoản SportHub để xem thông báo lịch đặt sân, đơn mua hàng và thanh toán của bạn."}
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
                {lang === "en" ? "Sign in now" : "Đăng nhập ngay"}
              </button>
            </div>
          ) : (
            <>
              <div className="notif-toolbar">
                <div className="notif-tabs" role="tablist">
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
                        <span>{lang === "en" ? cat.en : cat.vi}</span>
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
                  <span>{lang === "en" ? "Unread only" : "Chỉ hiện chưa đọc"}</span>
                </label>
              </div>

              {error && (
                <div className="notif-alert-error" role="alert">
                  {error}
                </div>
              )}

              {loading ? (
                <div className="notif-loading">
                  <span className="notif-spinner" />
                  <span>{lang === "en" ? "Loading notifications..." : "Đang tải thông báo..."}</span>
                </div>
              ) : items.length === 0 ? (
                <div className="notif-empty-card">
                  <div className="notif-empty-icon">
                    <BellOff size={26} />
                  </div>
                  <h2>{lang === "en" ? "No notifications yet" : "Chưa có thông báo nào"}</h2>
                  <p>
                    {unreadOnly
                      ? lang === "en"
                        ? "You have read all notifications in this category."
                        : "Bạn đã đọc hết các thông báo trong danh mục này."
                      : lang === "en"
                        ? "Updates about your court bookings, product orders, and payments will appear here."
                        : "Các cập nhật về lịch đặt sân, đơn hàng và giao dịch thanh toán của bạn sẽ xuất hiện tại đây."}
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
                              {categoryLabel(item.category, lang)}
                            </span>
                            <time>{formatTime(item.created_at, lang)}</time>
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
                              title={lang === "en" ? "Mark as read" : "Đánh dấu đã đọc"}
                              aria-label={lang === "en" ? "Mark as read" : "Đánh dấu đã đọc"}
                              onClick={() => handleMarkRead(item, false)}
                            >
                              <Check size={16} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="notif-icon-btn is-danger"
                            disabled={isBusy}
                            title={lang === "en" ? "Delete" : "Xóa thông báo"}
                            aria-label={lang === "en" ? "Delete" : "Xóa thông báo"}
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
                    {lang === "en" ? "Previous" : "Trang trước"}
                  </button>
                  <span>
                    {lang === "en"
                      ? `Page ${pagination.page} / ${pagination.total_pages}`
                      : `Trang ${pagination.page} / ${pagination.total_pages}`}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pagination.total_pages || loading}
                    onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                  >
                    {lang === "en" ? "Next" : "Trang sau"}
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
