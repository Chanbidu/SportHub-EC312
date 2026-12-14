import React, { useEffect, useRef, useState } from "react";

import {
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  Coins,
  Crown,
  LogOut,
  Package,
  Settings,
  ShieldCheck,
  User,
  UserRound,
} from "lucide-react";

import { Link, useNavigate } from "react-router-dom";

import { getLanguage, t } from "../../i18n";

import "../style/homepage/userDropdown.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

const LANGUAGE_STORAGE_KEY = "zosan_language";

/* =========================================================
   MAIN COMPONENT
   ========================================================= */

export default function UserDropdown({
  user = null,
  onLogout,
  currentLanguage,
  theme,
}) {
  const navigate = useNavigate();

  const dropdownRef = useRef(null);

  const triggerRef = useRef(null);

  /* =======================================================
     LANGUAGE
     ======================================================= */

  const [language, setLanguageState] = useState(
    normalizeLanguage(currentLanguage),
  );

  /* =======================================================
     DROPDOWN
     ======================================================= */

  const [isOpen, setIsOpen] = useState(false);

  /* =======================================================
     AVATAR
     ======================================================= */

  const [avatarFailed, setAvatarFailed] = useState(false);

  /* =======================================================
     NOTIFICATIONS
     ======================================================= */

  const [unreadCount, setUnreadCount] = useState(getUnreadCount(user));

  /* =======================================================
     LANGUAGE SYNC
     ======================================================= */

  useEffect(() => {
    const next = normalizeLanguage(currentLanguage);

    if (next) {
      setLanguageState(next);

      return;
    }

    setLanguageState(getSafeLanguage());
  }, [currentLanguage]);

  /* =======================================================
     LANGUAGE EVENT
     ======================================================= */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = normalizeLanguage(event?.detail) || getSafeLanguage();

      setLanguageState(next);
    };

    window.addEventListener("zosan:language-change", handleLanguageChange);

    return () => {
      window.removeEventListener("zosan:language-change", handleLanguageChange);
    };
  }, []);

  /* =======================================================
     STORAGE LANGUAGE
     ======================================================= */

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== LANGUAGE_STORAGE_KEY) {
        return;
      }

      const next = normalizeLanguage(event.newValue);

      if (next) {
        setLanguageState(next);
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  /* =======================================================
     USER / AVATAR RESET
     ======================================================= */

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url, user?.user_id, user?.id]);

  /* =======================================================
     NOTIFICATION COUNT
     ======================================================= */

  useEffect(() => {
    setUnreadCount(getUnreadCount(user));
  }, [user]);

  useEffect(() => {
    const handleNotificationsChange = (event) => {
      const next = Number(event?.detail?.unreadCount);
      if (Number.isFinite(next) && next >= 0) {
        setUnreadCount(Math.floor(next));
      }
    };
    window.addEventListener("zosan:notifications-change", handleNotificationsChange);
    return () => {
      window.removeEventListener("zosan:notifications-change", handleNotificationsChange);
    };
  }, []);

  /* =======================================================
     CLICK OUTSIDE
     ======================================================= */

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      const target = event.target;

      if (!dropdownRef.current) {
        return;
      }

      if (dropdownRef.current.contains(target)) {
        return;
      }

      setIsOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);

    document.addEventListener("touchstart", handlePointerDown, {
      passive: true,
    });

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);

      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isOpen]);

  /* =======================================================
     ESC
     ======================================================= */

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") {
        return;
      }

      setIsOpen(false);

      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  /* =======================================================
     MENU TOGGLE
     ======================================================= */

  const handleToggle = () => {
    setIsOpen((value) => !value);
  };

  /* =======================================================
     NAVIGATION
     ======================================================= */

  const handleNavigate = (path) => {
    setIsOpen(false);

    navigate(path);
  };

  /* =======================================================
     NOTIFICATION
     ======================================================= */

  const handleNotifications = () => {
    setIsOpen(false);

    /*
     * Nếu hệ thống sau này có trang
     * /notifications, navigate trực tiếp.
     */

    navigate("/notifications");
  };

  /* =======================================================
     LOGOUT
     ======================================================= */

  const handleLogoutClick = async () => {
    setIsOpen(false);

    if (typeof onLogout === "function") {
      await onLogout();
    }
  };

  /* =======================================================
     AUTHENTICATION
     ======================================================= */

  /*
   * Nếu chưa đăng nhập:
   * hiển thị nút đăng nhập.
   */

  if (!user) {
    return (
      <button
        type="button"
        className="zosan-user-login-button"
        onClick={() => {
          window.dispatchEvent(
            new CustomEvent("zosan:open-auth", {
              detail: {
                mode: "login",
              },
            }),
          );
        }}
      >
        {language === "en" ? "Sign in" : "Đăng nhập"}
      </button>
    );
  }

  /* =======================================================
     USER DATA
     ======================================================= */

  const fullName = getUserFullName(user);

  const email = String(user.email || "").trim();

  const roleLabel = getRoleLabel(user.role, language);

  const membership = String(user.membership_tier || "Bronze");

  const loyaltyCoin = Number(user.loyalty_coin || 0);

  const avatarUrl = normalizeAvatarUrl(user.avatar_url);

  const initials = getInitials(user);

  const ariaLabel =
    language === "en"
      ? `${fullName} account menu`
      : `Menu tài khoản ${fullName}`;

  /* =======================================================
     RENDER
     ======================================================= */

  return (
    <div
      ref={dropdownRef}
      className={`zosan-user-dropdown ${isOpen ? "is-open" : ""}`}
    >
      {/* ==================================================
          TRIGGER
      =================================================== */}

      <button
        ref={triggerRef}
        type="button"
        className="zosan-user-trigger"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={ariaLabel}
      >
        <span className="zosan-user-avatar">
          {avatarUrl && !avatarFailed ? (
            <img
              src={avatarUrl}
              alt=""
              className="zosan-user-avatar-image"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span className="zosan-user-avatar-fallback">
              {initials || "ZS"}
            </span>
          )}
        </span>

        <span className="zosan-user-trigger-arrow">
          <ChevronDown size={15} strokeWidth={2} />
        </span>
      </button>

      {/* ==================================================
          DROPDOWN
      =================================================== */}

      {isOpen && (
        <div
          className="zosan-user-menu"
          role="menu"
          aria-label={language === "en" ? "Account menu" : "Menu tài khoản"}
        >
          {/* ==============================================
              PROFILE HEADER
          =============================================== */}

          <div className="zosan-user-menu-header">
            <div className="zosan-user-menu-avatar">
              {avatarUrl && !avatarFailed ? (
                <img
                  src={avatarUrl}
                  alt=""
                  className="zosan-user-menu-avatar-image"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span className="zosan-user-menu-avatar-fallback">
                  {initials || "ZS"}
                </span>
              )}
            </div>

            <div className="zosan-user-menu-identity">
              <strong title={fullName}>{fullName}</strong>

              <span title={email}>{email}</span>

              <small>{roleLabel}</small>
            </div>
          </div>

          {/* ==============================================
              MEMBERSHIP SUMMARY
          =============================================== */}

          <div className="zosan-user-membership">
            <div className="zosan-user-membership-main">
              <span className="zosan-user-membership-icon">
                <Crown size={15} strokeWidth={2} />
              </span>

              <div>
                <span>
                  {language === "en" ? "Membership" : "Hạng thành viên"}
                </span>

                <strong>{membership}</strong>
              </div>
            </div>

            <div className="zosan-user-membership-coin">
              <Coins size={15} strokeWidth={2} />

              <strong>{loyaltyCoin.toLocaleString("vi-VN")}</strong>
            </div>
          </div>

          {/* ==============================================
              MENU ITEMS
          =============================================== */}

          <div className="zosan-user-menu-section">
            {/* ADMIN DASHBOARD (CHỈ HIỆN KHI LÀ ADMIN) */}
            {user?.role === "admin" && (
              <button
                type="button"
                role="menuitem"
                className="zosan-user-menu-item"
                onClick={() => handleNavigate("/admin")}
              >
                <span className="zosan-user-menu-item-icon">
                  <ShieldCheck size={18} />
                </span>

                <span className="zosan-user-menu-item-content">
                  <strong>
                    {language === "en" ? "Admin Dashboard" : "Trang Quản Trị"}
                  </strong>

                  <small>
                    {language === "en"
                      ? "Manage system and dashboard"
                      : "Quản lý hệ thống và thống kê"}
                  </small>
                </span>
              </button>
            )}

            {/* PROFILE */}

            <button
              type="button"
              role="menuitem"
              className="zosan-user-menu-item"
              onClick={() => handleNavigate("/profile")}
            >
              <span className="zosan-user-menu-item-icon">
                <UserRound size={18} />
              </span>

              <span className="zosan-user-menu-item-content">
                <strong>
                  {language === "en" ? "Profile" : "Hồ sơ cá nhân"}
                </strong>

                <small>
                  {language === "en"
                    ? "Manage your personal information"
                    : "Quản lý thông tin cá nhân"}
                </small>
              </span>
            </button>

            {/* ORDERS */}

            <button
              type="button"
              role="menuitem"
              className="zosan-user-menu-item"
              onClick={() => handleNavigate("/orders")}
            >
              <span className="zosan-user-menu-item-icon">
                <Package size={18} />
              </span>

              <span className="zosan-user-menu-item-content">
                <strong>
                  {language === "en" ? "My Orders" : "Đơn hàng của tôi"}
                </strong>

                <small>
                  {language === "en"
                    ? "Track and manage your orders"
                    : "Theo dõi và quản lý đơn mua"}
                </small>
              </span>
            </button>

            {/* MY COURT BOOKINGS */}

            <button
              type="button"
              role="menuitem"
              className="zosan-user-menu-item"
              onClick={() => handleNavigate("/court-bookings")}
            >
              <span className="zosan-user-menu-item-icon">
                <CalendarDays size={18} />
              </span>

              <span className="zosan-user-menu-item-content">
                <strong>
                  {language === "en" ? "My Court Bookings" : "Lịch đặt sân của tôi"}
                </strong>

                <small>
                  {language === "en"
                    ? "View bookings, QR & cancellation"
                    : "Xem lịch sân, thanh toán & hủy lịch"}
                </small>
              </span>
            </button>

            {/* OWNER COURTS */}
            {(Number(user?.owned_courts_count || 0) > 0 ||
              user?.role === "admin" ||
              user?.role === "staff") && (
              <button
                type="button"
                role="menuitem"
                className="zosan-user-menu-item"
                onClick={() => handleNavigate("/owner/courts")}
              >
                <span className="zosan-user-menu-item-icon">
                  <Building2 size={18} />
                </span>

                <span className="zosan-user-menu-item-content">
                  <strong>
                    {language === "en" ? "Court Partner Portal" : "Quản lý sân & Doanh thu"}
                  </strong>

                  <small>
                    {language === "en"
                      ? "Manage courts, bookings & revenue"
                      : "Theo dõi lịch đặt, doanh thu & bảng giá"}
                  </small>
                </span>
              </button>
            )}

            {/* NOTIFICATIONS */}

            <button
              type="button"
              role="menuitem"
              className="zosan-user-menu-item"
              onClick={handleNotifications}
            >
              <span className="zosan-user-menu-item-icon zosan-notification-icon">
                <Bell size={18} />

                {unreadCount > 0 && (
                  <span className="zosan-notification-badge">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </span>

              <span className="zosan-user-menu-item-content">
                <strong>
                  {language === "en" ? "Notifications" : "Thông báo"}
                </strong>

                <small>
                  {unreadCount > 0
                    ? language === "en"
                      ? `${unreadCount} unread notification${
                          unreadCount > 1 ? "s" : ""
                        }`
                      : `${unreadCount} thông báo chưa đọc`
                    : language === "en"
                      ? "You are up to date"
                      : "Bạn đã xem hết thông báo"}
                </small>
              </span>
            </button>

            {/* SETTINGS */}

            <button
              type="button"
              role="menuitem"
              className="zosan-user-menu-item"
              onClick={() => handleNavigate("/settings")}
            >
              <span className="zosan-user-menu-item-icon">
                <Settings size={18} />
              </span>

              <span className="zosan-user-menu-item-content">
                <strong>{language === "en" ? "Settings" : "Cài đặt"}</strong>

                <small>
                  {language === "en"
                    ? "Manage preferences and privacy"
                    : "Quản lý tùy chọn và quyền riêng tư"}
                </small>
              </span>
            </button>
          </div>

          {/* ==============================================
              ACCOUNT SECURITY
          =============================================== */}

          <div className="zosan-user-security">
            <ShieldCheck size={16} />

            <div>
              <strong>
                {language === "en"
                  ? "Account protected"
                  : "Tài khoản được bảo vệ"}
              </strong>

              <span>
                {language === "en"
                  ? "SportHub security is active."
                  : "Bảo mật tài khoản SportHub đang hoạt động."}
              </span>
            </div>
          </div>

          {/* ==============================================
              LOGOUT
          =============================================== */}

          <div className="zosan-user-menu-footer">
            <button
              type="button"
              role="menuitem"
              className="zosan-user-logout"
              onClick={handleLogoutClick}
            >
              <LogOut size={17} />

              <span>{language === "en" ? "Sign out" : "Đăng xuất"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   HELPERS
   ========================================================= */

function normalizeLanguage(value) {
  return value === "en" || value === "vi" ? value : null;
}

function getSafeLanguage() {
  try {
    const current = getLanguage();

    const normalized = normalizeLanguage(current);

    if (normalized) {
      return normalized;
    }
  } catch {
    // Continue.
  }

  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);

    const normalized = normalizeLanguage(stored);

    if (normalized) {
      return normalized;
    }
  } catch {
    // Continue.
  }

  return "vi";
}

function getUserFullName(user) {
  const firstName = String(user?.first_name || "").trim();

  const lastName = String(user?.last_name || "").trim();

  const fullName = `${firstName} ${lastName}`.trim();

  if (fullName) {
    return fullName;
  }

  if (user?.name) {
    return String(user.name).trim();
  }

  if (user?.email) {
    return String(user.email).trim();
  }

  return "SportHub";
}

function getInitials(user) {
  const firstName = String(user?.first_name || "").trim();

  const lastName = String(user?.last_name || "").trim();

  if (firstName && lastName) {
    return (firstName.charAt(0) + lastName.charAt(0)).toUpperCase();
  }

  if (firstName) {
    return firstName.slice(0, 2).toUpperCase();
  }

  if (lastName) {
    return lastName.slice(0, 2).toUpperCase();
  }

  if (user?.email) {
    const value = String(user.email).trim();

    return value.slice(0, 2).toUpperCase();
  }

  return "ZS";
}

function normalizeAvatarUrl(value) {
  const avatar = String(value || "").trim();

  if (!avatar) {
    return "";
  }

  /*
   * URL absolute.
   */

  if (/^https?:\/\//i.test(avatar)) {
    return avatar;
  }

  /*
   * Backend đang trả:
   * /uploads/avatars/...
   */

  if (avatar.startsWith("/")) {
    return avatar;
  }

  /*
   * Nếu backend sau này trả
   * uploads/avatars/...
   */

  return `/${avatar}`;
}

function getRoleLabel(role, language) {
  const normalized = String(role || "member").toLowerCase();

  if (language === "en") {
    switch (normalized) {
      case "admin":
        return "Administrator";

      case "staff":
        return "Staff";

      case "coach":
        return "Coach";

      case "member":
      default:
        return "Member";
    }
  }

  switch (normalized) {
    case "admin":
      return "Quản trị viên";

    case "staff":
      return "Nhân viên";

    case "coach":
      return "Huấn luyện viên";

    case "member":
    default:
      return "Thành viên";
  }
}

function getUnreadCount(user) {
  const value =
    user?.unread_notifications ??
    user?.notification_count ??
    user?.unread_count ??
    0;

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return Math.floor(number);
}