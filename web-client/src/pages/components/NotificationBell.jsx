import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import "../style/notifications.css";

const API = "/api/notifications";
const NOTIF_EVENT = "zosan:notifications-change";

function formatNotifTime(value, language) {
  if (!value) return "";
  const parsed = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString(language === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationBell({ user, language = "vi" }) {
  const navigate = useNavigate();
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(Number(user?.unread_notifications || 0));
  const [items, setItems] = useState([]);
  const [csrfToken, setCsrfToken] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setUnreadCount(Number(user?.unread_notifications || 0));
  }, [user]);

  useEffect(() => {
    const onChange = (event) => {
      const next = Number(event?.detail?.unreadCount);
      if (Number.isFinite(next) && next >= 0) {
        setUnreadCount(Math.floor(next));
      }
    };
    window.addEventListener(NOTIF_EVENT, onChange);
    return () => window.removeEventListener(NOTIF_EVENT, onChange);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API}/unread-count`, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success && result.data) {
        const next = Number(result.data.unread_count || 0);
        setUnreadCount(next);
        if (result.data.csrf_token) setCsrfToken(result.data.csrf_token);
        window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: next, source: "bell-poll" } }));
      }
    } catch {
      // Ignore transient refresh failures.
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let lastSync = 0;
    const syncThrottled = () => {
      const now = Date.now();
      if (now - lastSync < 2000) return;
      lastSync = now;
      refreshUnreadCount();
    };
    const onActivity = () => refreshUnreadCount();
    const onFocus = () => syncThrottled();
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncThrottled();
    };
    window.addEventListener("zosan:court-bookings-change", onActivity);
    window.addEventListener("zosan:orders-change", onActivity);
    window.addEventListener("zosan:finance-change", onActivity);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshUnreadCount();
    }, 25000);
    return () => {
      window.removeEventListener("zosan:court-bookings-change", onActivity);
      window.removeEventListener("zosan:orders-change", onActivity);
      window.removeEventListener("zosan:finance-change", onActivity);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, refreshUnreadCount]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}?limit=5&page=1`, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success && result.data) {
        setItems(Array.isArray(result.data.notifications) ? result.data.notifications : []);
        const nextUnread = Number(result.data.unread_count || 0);
        setUnreadCount(nextUnread);
        if (result.data.csrf_token) setCsrfToken(result.data.csrf_token);
        window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: nextUnread, source: "bell-poll" } }));
      }
    } catch {
      // Ignore transient header preview failures.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    loadPreview();
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open, loadPreview]);

  if (!user) return null;

  const handleItemClick = async (item) => {
    setOpen(false);
    if (!item.is_read && csrfToken) {
      try {
        const res = await fetch(`${API}/${item.notification_id}/read`, {
          method: "PATCH",
          credentials: "include",
          headers: { Accept: "application/json", "X-CSRF-Token": csrfToken },
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
          const next = Number(result.data?.unread_count ?? Math.max(0, unreadCount - 1));
          setUnreadCount(next);
          window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: next, source: "bell-action" } }));
        }
      } catch {
        // Continue navigating.
      }
    }
    if (item.link_url && item.link_url.startsWith("/")) {
      navigate(item.link_url);
    } else {
      navigate("/notifications");
    }
  };

  const handleMarkAll = async () => {
    if (!csrfToken || unreadCount === 0) return;
    try {
      const res = await fetch(`${API}/read-all`, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json", "X-CSRF-Token": csrfToken },
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success) {
        setUnreadCount(0);
        setItems((curr) => curr.map((n) => ({ ...n, is_read: true })));
        window.dispatchEvent(new CustomEvent(NOTIF_EVENT, { detail: { unreadCount: 0, source: "bell-action" } }));
      }
    } catch {
      // Ignore.
    }
  };

  return (
    <div ref={wrapRef} className="zosan-notif-bell-wrap">
      <button
        type="button"
        className="zosan-notif-bell-btn"
        aria-label={language === "en" ? "Notifications" : "Thông báo"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={19} />
        {unreadCount > 0 && (
          <span className="zosan-notif-bell-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="zosan-notif-popover"
          role="dialog"
          aria-label={language === "en" ? "Recent notifications" : "Thông báo gần đây"}
        >
          <div className="zosan-notif-popover-head">
            <strong>{language === "en" ? "Notifications" : "Thông báo"}</strong>
            {unreadCount > 0 && (
              <button type="button" onClick={handleMarkAll}>
                {language === "en" ? "Mark all read" : "Đọc tất cả"}
              </button>
            )}
          </div>

          <div className="zosan-notif-popover-list">
            {loading ? (
              <div className="zosan-notif-popover-empty">
                {language === "en" ? "Loading..." : "Đang tải..."}
              </div>
            ) : items.length === 0 ? (
              <div className="zosan-notif-popover-empty">
                {language === "en" ? "No notifications yet." : "Chưa có thông báo nào."}
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.notification_id}
                  type="button"
                  className={`zosan-notif-popover-item ${item.is_read ? "" : "is-unread"}`}
                  onClick={() => handleItemClick(item)}
                >
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                  <time>{formatNotifTime(item.created_at, language)}</time>
                </button>
              ))
            )}
          </div>

          <div className="zosan-notif-popover-foot">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate("/notifications");
              }}
            >
              {language === "en" ? "View all notifications" : "Xem tất cả thông báo"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
