import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ChevronDown, Globe2, Menu, Moon, Sun, X } from "lucide-react";

import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

import UserDropdown from "./userDropdown.jsx";
import NotificationBell from "./NotificationBell.jsx";
import CartButton from "./CartButton.jsx";
import LoginModal from "./loginModal.jsx";
import { applyTheme } from "../../layout/admin-locale.js";
import {
  HeaderLiveSearch,
  HeaderMegaMenu,
  HeaderStoreSelector,
  HeaderTrackOrderButton,
} from "./HeaderCommerceTools.jsx";

import { getLanguage, setLanguage, t } from "../../i18n";

import "../style/homepage/navbar.css";

/* ============================================================
   CONSTANTS
   ============================================================ */

const AUTH_ME_API = "/api/auth/me";
const AUTH_LOGOUT_API = "/api/auth/logout";

const THEME_STORAGE_KEY = "zosan_theme";
const LANGUAGE_STORAGE_KEY = "zosan_language";

const AUTH_EVENT = "zosan:auth-change";
const LANGUAGE_EVENT = "zosan:language-change";
const THEME_EVENT = "zosan:theme-change";

const OPEN_AUTH_EVENT = "zosan:open-auth";

const SCROLL_THRESHOLD = 12;

/* ============================================================
   NAVIGATION
   ============================================================ */

const NAV_ITEMS = [
  {
    path: "/",
    key: "nav.home",
    fallbackVi: "Trang chủ",
    fallbackEn: "Home",
    end: true,
  },
  {
    path: "/products",
    key: "nav.products",
    fallbackVi: "Sản phẩm",
    fallbackEn: "Products",
    end: false,
  },
  {
    path: "/courts",
    key: "nav.courts",
    fallbackVi: "Đặt sân",
    fallbackEn: "Book a Court",
    end: false,
  },
  {
    path: "/community",
    key: "nav.community",
    fallbackVi: "Cộng đồng",
    fallbackEn: "Community",
    end: false,
  },
  {
    path: "/about",
    key: "nav.about",
    fallbackVi: "Giới thiệu",
    fallbackEn: "About",
    end: false,
  },
  {
    path: "/admin",
    key: "nav.admin",
    fallbackVi: "Quản trị viên",
    fallbackEn: "Admin",
    end: false,
    adminOnly: true,
  },
];

/* ============================================================
   STORAGE
   ============================================================ */

function getStoredTheme() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);

    if (value === "light" || value === "dark" || value === "system") {
      return value;
    }
  } catch {
    // Ignore storage errors.
  }

  return "system";
}

function getStoredLanguage() {
  try {
    const value = getLanguage();

    if (value === "vi" || value === "en") {
      return value;
    }
  } catch {
    // Continue.
  }

  try {
    const value = localStorage.getItem(LANGUAGE_STORAGE_KEY);

    if (value === "vi" || value === "en") {
      return value;
    }
  } catch {
    // Ignore storage errors.
  }

  return "vi";
}

/* ============================================================
   THEME
   ============================================================ */

function resolveTheme(theme) {
  if (theme === "light" || theme === "dark") {
    return theme;
  }

  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

/* ============================================================
   TRANSLATION
   ============================================================ */

function getNavigationLabel(item, language) {
  try {
    const translated = t(item.key);

    if (translated && translated !== item.key) {
      return translated;
    }
  } catch {
    // Fallback.
  }

  return language === "en" ? item.fallbackEn : item.fallbackVi;
}

/* ============================================================
   USER
   ============================================================ */

function getUserFullName(user) {
  const first = String(user?.first_name || "").trim();

  const last = String(user?.last_name || "").trim();

  return `${first} ${last}`.trim() || user?.email || "SportHub";
}

function getUserInitials(user) {
  const first = String(user?.first_name || "").trim();

  const last = String(user?.last_name || "").trim();

  if (first && last) {
    return (first[0] + last[0]).toUpperCase();
  }

  if (first) {
    return first.slice(0, 2).toUpperCase();
  }

  if (last) {
    return last.slice(0, 2).toUpperCase();
  }

  return "SH";
}

/* ============================================================
   MAIN HEADER
   ============================================================ */

export default function Header() {
  const location = useLocation();

  const navigate = useNavigate();

  /* ==========================================================
     REFS
     ========================================================== */

  const navRef = useRef(null);

  const indicatorRef = useRef(null);

  /* ==========================================================
     LANGUAGE
     ========================================================== */

  const [language, setCurrentLanguage] = useState(getStoredLanguage());

  /* ==========================================================
     THEME
     ========================================================== */

  const [theme, setTheme] = useState(getStoredTheme());

  const [resolvedTheme, setResolvedTheme] = useState(() =>
    resolveTheme(getStoredTheme()),
  );

  /* ==========================================================
     SCROLL
     ========================================================== */

  const [isScrolled, setIsScrolled] = useState(false);

  /* ==========================================================
     MOBILE
     ========================================================== */

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMegaOpen, setIsMegaOpen] = useState(false);
  const megaCloseTimerRef = useRef(null);

  const openMegaMenu = useCallback(() => {
    if (megaCloseTimerRef.current) {
      window.clearTimeout(megaCloseTimerRef.current);
      megaCloseTimerRef.current = null;
    }
    setIsMegaOpen(true);
  }, []);

  const scheduleCloseMegaMenu = useCallback(() => {
    if (megaCloseTimerRef.current) {
      window.clearTimeout(megaCloseTimerRef.current);
    }
    megaCloseTimerRef.current = window.setTimeout(() => {
      setIsMegaOpen(false);
      megaCloseTimerRef.current = null;
    }, 180);
  }, []);

  /* ==========================================================
     USER
     ========================================================== */

  const [user, setUser] = useState(null);

  // Chỉ hiện mục Quản trị viên sau khi backend xác nhận role = admin.
  // Giữ danh sách ổn định để thanh chỉ báo active không bị lệch.
  const isAdmin = user?.role === "admin";
  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin),
    [isAdmin],
  );

  const [isAuthLoading, setIsAuthLoading] = useState(true);

  /* ==========================================================
     LOGIN MODAL
     ========================================================== */

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  /* ==========================================================
     PAGE
     ========================================================== */

  const isHome = location.pathname === "/";

  /* ==========================================================
     LOAD USER
     ========================================================== */

  const loadCurrentUser = useCallback(async () => {
    try {
      setIsAuthLoading(true);

      const response = await fetch(AUTH_ME_API, {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.data) {
        setUser(null);
        return;
      }

      setUser(data.data);
    } catch (error) {
      console.warn("SportHub auth check failed:", error);

      setUser(null);
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  /* ==========================================================
     INITIAL USER
     ========================================================== */

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  /* ==========================================================
     AUTH EVENT
     ========================================================== */

  useEffect(() => {
    const handleAuthChange = () => {
      loadCurrentUser();
    };

    window.addEventListener(AUTH_EVENT, handleAuthChange);

    return () => {
      window.removeEventListener(AUTH_EVENT, handleAuthChange);
    };
  }, [loadCurrentUser]);

  /* ==========================================================
     OPEN AUTH EVENT
     ========================================================== */

  useEffect(() => {
    const handleOpenAuth = (event) => {
      const mode = event?.detail?.mode || "login";

      if (mode === "login") {
        setIsMobileMenuOpen(false);

        setIsLoginModalOpen(true);
      }
    };

    window.addEventListener(OPEN_AUTH_EVENT, handleOpenAuth);

    return () => {
      window.removeEventListener(OPEN_AUTH_EVENT, handleOpenAuth);
    };
  }, []);

  /* ==========================================================
     LANGUAGE EVENT
     ========================================================== */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = event?.detail;

      if (next === "vi" || next === "en") {
        setCurrentLanguage(next);
      } else {
        setCurrentLanguage(getStoredLanguage());
      }
    };

    window.addEventListener(LANGUAGE_EVENT, handleLanguageChange);

    return () => {
      window.removeEventListener(LANGUAGE_EVENT, handleLanguageChange);
    };
  }, []);

  /* ==========================================================
     STORAGE LANGUAGE
     ========================================================== */

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== LANGUAGE_STORAGE_KEY) {
        return;
      }

      if (event.newValue === "vi" || event.newValue === "en") {
        setCurrentLanguage(event.newValue);
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  /* ==========================================================
     THEME EVENT
     ========================================================== */

  useEffect(() => {
    const handleThemeChange = (event) => {
      const next = event?.detail;

      if (next === "light" || next === "dark" || next === "system") {
        setTheme(next);
      }
    };

    window.addEventListener(THEME_EVENT, handleThemeChange);

    return () => {
      window.removeEventListener(THEME_EVENT, handleThemeChange);
    };
  }, []);

  /* ==========================================================
     STORAGE THEME
     ========================================================== */

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }

      if (
        event.newValue === "light" ||
        event.newValue === "dark" ||
        event.newValue === "system"
      ) {
        setTheme(event.newValue);
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  /* ==========================================================
     APPLY THEME
     ========================================================== */

  useEffect(() => {
    const actualTheme = resolveTheme(theme);

    setResolvedTheme(actualTheme);

    const root = document.documentElement;

    root.setAttribute("data-theme", actualTheme);

    root.classList.remove("theme-light", "theme-dark");

    root.classList.add(`theme-${actualTheme}`);
  }, [theme]);

  /* ==========================================================
     SYSTEM THEME
     ========================================================== */

  useEffect(() => {
    if (theme !== "system") {
      return undefined;
    }

    const media = window.matchMedia?.("(prefers-color-scheme: dark)");

    if (!media) {
      return undefined;
    }

    const handleChange = (event) => {
      const actual = event.matches ? "dark" : "light";

      setResolvedTheme(actual);
    };

    media.addEventListener?.("change", handleChange);

    return () => {
      media.removeEventListener?.("change", handleChange);
    };
  }, [theme]);

  /* ==========================================================
     SCROLL
     On Home (/), keep the transparent floating header over the
     entire pink 3D showcase and only reveal the solid navy/light
     header frame once the user scrolls into the Ecommerce section!
     ========================================================== */

  useEffect(() => {
    const handleScroll = () => {
      if (isHome) {
        const commerceEl = document.getElementById("home-commerce-stage");
        if (commerceEl) {
          const rect = commerceEl.getBoundingClientRect();
          setIsScrolled(rect.top <= 76);
          return;
        }
        setIsScrolled(window.scrollY > window.innerHeight * 4.6);
        return;
      }

      setIsScrolled(window.scrollY > SCROLL_THRESHOLD);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });
    window.addEventListener("resize", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, [isHome]);

  /* ==========================================================
     ACTIVE NAV
     ========================================================== */

  const getActiveNavIndex = useCallback(() => {
    const pathname = location.pathname;

    return visibleNavItems.findIndex((item) => {
      if (item.end) {
        return pathname === item.path;
      }

      return pathname === item.path || pathname.startsWith(`${item.path}/`);
    });
  }, [location.pathname, visibleNavItems]);

  /* ==========================================================
     NAV INDICATOR
     ========================================================== */

  const moveIndicator = useCallback((element) => {
    const nav = navRef.current;

    const indicator = indicatorRef.current;

    if (!nav || !indicator || !element) {
      return;
    }

    const navRect = nav.getBoundingClientRect();

    const elementRect = element.getBoundingClientRect();

    indicator.style.left = `${elementRect.left - navRect.left}px`;

    indicator.style.width = `${elementRect.width}px`;

    indicator.style.opacity = "1";
  }, []);

  const updateIndicator = useCallback(() => {
    const nav = navRef.current;

    const indicator = indicatorRef.current;

    if (!nav || !indicator) {
      return;
    }

    const activeIndex = getActiveNavIndex();

    const links = nav.querySelectorAll(".zosan-nav-link");

    if (activeIndex < 0 || !links[activeIndex]) {
      indicator.style.opacity = "0";

      return;
    }

    moveIndicator(links[activeIndex]);
  }, [getActiveNavIndex, moveIndicator]);

  /* ==========================================================
     INDICATOR SYNC AFTER ROUTE / LAYOUT CHANGES
     ========================================================== */

  useEffect(() => {
    let cancelled = false;
    let frame1 = 0;
    let frame2 = 0;
    let resizeObserver = null;

    const syncIndicator = () => {
      frame1 = window.requestAnimationFrame(() => {
        frame2 = window.requestAnimationFrame(() => {
          if (!cancelled) {
            updateIndicator();
          }
        });
      });
    };

    /*
     * React Router changes the active NavLink first.
     * Wait for layout/paint so getBoundingClientRect()
     * measures the final position and width.
     */
    syncIndicator();

    /*
     * Recalculate when navbar/link dimensions change:
     * language, font loading, responsive layout, etc.
     */
    if (typeof ResizeObserver !== "undefined" && navRef.current) {
      resizeObserver = new ResizeObserver(() => {
        syncIndicator();
      });

      resizeObserver.observe(navRef.current);

      navRef.current.querySelectorAll(".zosan-nav-link").forEach((link) => {
        resizeObserver.observe(link);
      });
    }

    const handleResize = () => {
      syncIndicator();
    };

    window.addEventListener("resize", handleResize);

    /* Recalculate once web fonts are ready. */
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) {
          syncIndicator();
        }
      });
    }

    return () => {
      cancelled = true;

      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);

      resizeObserver?.disconnect();

      window.removeEventListener("resize", handleResize);
    };
  }, [location.pathname, language, resolvedTheme, isScrolled, updateIndicator]);

  /* ==========================================================
     ROUTE CHANGE
     ========================================================== */

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  /* ==========================================================
     ESC
     ========================================================== */

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") {
        return;
      }

      setIsMobileMenuOpen(false);

      setIsLoginModalOpen(false);
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  /* ==========================================================
     BODY LOCK
     ========================================================== */

  useEffect(() => {
    const shouldLock = isMobileMenuOpen || isLoginModalOpen;

    document.body.style.overflow = shouldLock ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen, isLoginModalOpen]);

  /* ==========================================================
     OPEN LOGIN
     ========================================================== */

  const handleOpenLogin = useCallback(() => {
    setIsMobileMenuOpen(false);

    setIsLoginModalOpen(true);

    window.dispatchEvent(
      new CustomEvent(OPEN_AUTH_EVENT, {
        detail: {
          mode: "login",
        },
      }),
    );
  }, []);

  /* ==========================================================
     CLOSE LOGIN
     ========================================================== */

  const handleCloseLogin = useCallback(() => {
    setIsLoginModalOpen(false);
  }, []);

  /* ==========================================================
     LOGOUT
     ========================================================== */

  const handleLogout = useCallback(async () => {
    try {
      const response = await fetch(AUTH_LOGOUT_API, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || "Không thể đăng xuất.");
      }
    } catch (error) {
      console.warn("SportHub logout error:", error);
    } finally {
      setUser(null);

      window.dispatchEvent(new Event(AUTH_EVENT));

      navigate("/", {
        replace: true,
      });
    }
  }, [navigate]);

  /* ==========================================================
     LOGIN SUCCESS
     ========================================================== */

  const handleLoginSuccess = useCallback(async () => {
    setIsLoginModalOpen(false);

    await loadCurrentUser();

    window.dispatchEvent(new Event(AUTH_EVENT));
  }, [loadCurrentUser]);

  /* ==========================================================
     LANGUAGE TOGGLE
     ========================================================== */

  const handleLanguageToggle = useCallback(() => {
    const next = language === "vi" ? "en" : "vi";

    try {
      setLanguage(next);
    } catch (error) {
      console.warn("SportHub language:", error);
    }

    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // Ignore.
    }

    setCurrentLanguage(next);

    window.dispatchEvent(
      new CustomEvent(LANGUAGE_EVENT, {
        detail: next,
      }),
    );
  }, [language]);

  /* ==========================================================
     HEADER CLASS
     ========================================================== */

  const headerClassName = [
    "zosan-header",

    isHome ? "is-home" : "is-other-page",

    isScrolled ? "is-scrolled" : "is-top",

    `theme-${resolvedTheme}`,

    isMobileMenuOpen ? "mobile-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <>
      <header className={headerClassName}>
        <div className="zosan-header-inner">
          {/* ================================================
              LOGO
          ================================================= */}

          <Link
            to="/"
            className="zosan-brand"
            aria-label="SportHub"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <span className="zosan-brand-mark">
              <img
                src="/logo.png"
                alt="SportHub"
                className="zosan-logo"
                draggable="false"
              />
            </span>

            <span className="zosan-brand-name">SportHub</span>
          </Link>

          {/* ================================================
              DESKTOP NAV
          ================================================= */}

          <nav ref={navRef} className="zosan-nav" aria-label="Điều hướng chính">
            <span
              ref={indicatorRef}
              className="zosan-nav-indicator"
              aria-hidden="true"
            />

            {visibleNavItems.map((item) => {
              const isProductsNav = item.path === "/products";
              if (isProductsNav) {
                return (
                  <div
                    key={item.path}
                    className="zosan-nav-item-wrap"
                    onMouseEnter={openMegaMenu}
                    onMouseLeave={scheduleCloseMegaMenu}
                  >
                    <NavLink
                      to={item.path}
                      end={item.end === true}
                      className={({ isActive }) =>
                        ["zosan-nav-link", isActive ? "is-active" : ""]
                          .filter(Boolean)
                          .join(" ")
                      }
                      onMouseEnter={(event) => moveIndicator(event.currentTarget)}
                      onFocus={(event) => {
                        moveIndicator(event.currentTarget);
                        openMegaMenu();
                      }}
                      onMouseLeave={updateIndicator}
                      onBlur={updateIndicator}
                      onClick={() => setIsMegaOpen(false)}
                    >
                      <span className="zosan-nav-link-text">
                        {getNavigationLabel(item, language)}
                      </span>
                    </NavLink>
                    <HeaderMegaMenu
                      open={isMegaOpen}
                      onClose={() => setIsMegaOpen(false)}
                    />
                  </div>
                );
              }
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end === true}
                  className={({ isActive }) =>
                    ["zosan-nav-link", isActive ? "is-active" : ""]
                      .filter(Boolean)
                      .join(" ")
                  }
                  onMouseEnter={(event) => moveIndicator(event.currentTarget)}
                  onFocus={(event) => moveIndicator(event.currentTarget)}
                  onMouseLeave={updateIndicator}
                  onBlur={updateIndicator}
                >
                  <span className="zosan-nav-link-text">
                    {getNavigationLabel(item, language)}
                  </span>
                </NavLink>
              );
            })}
          </nav>

          {/* ================================================
              RIGHT ACTIONS
          ================================================= */}

          <div className="zosan-header-actions">
            <HeaderStoreSelector />
            <HeaderLiveSearch language={language} />
            <HeaderTrackOrderButton language={language} />

            {/* THEME TOGGLE */}

            <button
              type="button"
              className="zosan-language-button"
              style={{ minWidth: 34, padding: "0 7px" }}
              onClick={() => applyTheme(theme === "dark" ? "light" : "dark")}
              aria-label={
                theme === "dark"
                  ? language === "en"
                    ? "Switch to Light Mode"
                    : "Chuyển sang giao diện Sáng"
                  : language === "en"
                    ? "Switch to Dark Mode"
                    : "Chuyển sang giao diện Tối"
              }
              title={
                theme === "dark"
                  ? language === "en"
                    ? "Light Mode"
                    : "Chế độ Sáng"
                  : language === "en"
                    ? "Dark Mode"
                    : "Chế độ Tối"
              }
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {/* LANGUAGE */}

            <button
              type="button"
              className="zosan-language-button"
              onClick={handleLanguageToggle}
              aria-label={
                language === "vi"
                  ? "Chuyển sang English"
                  : "Switch to Vietnamese"
              }
              title={language === "vi" ? "English" : "Tiếng Việt"}
            >
              <Globe2 size={15} />

              <span>{language === "vi" ? "VI" : "EN"}</span>
            </button>

            {/* CART */}
            <div className="zosan-header-cart">
              <CartButton
                showLabel={false}
                showPreview={true}
                previewOnHover={false}
                iconSize={19}
              />
            </div>

            {/* NOTIFICATIONS */}
            {!isAuthLoading && user && (
              <NotificationBell user={user} language={language} />
            )}

            {/* ================================================
                AUTH AREA
            ================================================= */}

            {!isAuthLoading && !user && (
              <button
                type="button"
                className="zosan-header-login-button"
                onClick={handleOpenLogin}
                aria-haspopup="dialog"
                aria-expanded={isLoginModalOpen}
              >
                <span>{language === "en" ? "Sign in" : "Đăng nhập"}</span>
              </button>
            )}

            {!isAuthLoading && user && (
              <div className="zosan-user-dropdown">
                <UserDropdown
                  user={user}
                  onLogout={handleLogout}
                  onLogin={handleOpenLogin}
                  currentLanguage={language}
                  theme={theme}
                />
              </div>
            )}

            {/* MOBILE */}

            <button
              type="button"
              className="zosan-mobile-menu-button"
              onClick={() => setIsMobileMenuOpen((current) => !current)}
              aria-label={isMobileMenuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={isMobileMenuOpen}
              aria-controls="zosan-mobile-menu"
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* ==================================================
            MOBILE MENU
        ================================================== */}

        <div
          id="zosan-mobile-menu"
          className={`zosan-mobile-menu ${isMobileMenuOpen ? "is-open" : ""}`}
        >
          <nav className="zosan-mobile-nav" aria-label="Điều hướng di động">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end === true}
                className={({ isActive }) =>
                  ["zosan-mobile-nav-link", isActive ? "is-active" : ""]
                    .filter(Boolean)
                    .join(" ")
                }
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <span>{getNavigationLabel(item, language)}</span>

                <ChevronDown size={15} className="zosan-mobile-nav-arrow" />
              </NavLink>
            ))}
          </nav>

          {/* ================================================
              MOBILE ACCOUNT
          ================================================= */}

          <div className="zosan-mobile-account">
            {user ? (
              <>
                <div className="zosan-mobile-user-summary">
                  <div className="zosan-mobile-user-avatar">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt="" />
                    ) : (
                      <span>{getUserInitials(user)}</span>
                    )}
                  </div>

                  <div className="zosan-mobile-user-info">
                    <strong>{getUserFullName(user)}</strong>

                    <span>{user.email || ""}</span>
                  </div>
                </div>
                <div className="zosan-mobile-account-links">
                  <Link to="/profile" onClick={() => setIsMobileMenuOpen(false)}>
                    {language === "en" ? "Profile" : "Hồ sơ"}
                  </Link>
                  <Link to="/orders" onClick={() => setIsMobileMenuOpen(false)}>
                    {language === "en" ? "Orders" : "Đơn hàng"}
                  </Link>
                  <Link to="/court-bookings" onClick={() => setIsMobileMenuOpen(false)}>
                    {language === "en" ? "Bookings" : "Lịch sân"}
                  </Link>
                  <Link to="/settings" onClick={() => setIsMobileMenuOpen(false)}>
                    {language === "en" ? "Settings" : "Cài đặt"}
                  </Link>
                  <button
                    type="button"
                    className="is-danger"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      handleLogout();
                    }}
                  >
                    {language === "en" ? "Sign out" : "Đăng xuất"}
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="zosan-mobile-login-button"
                onClick={handleOpenLogin}
              >
                <span>{language === "en" ? "Sign in" : "Đăng nhập"}</span>
              </button>
            )}
            <button
              type="button"
              className="zosan-mobile-lang-button"
              onClick={handleLanguageToggle}
            >
              <Globe2 size={15} />
              <span>
                {language === "vi" ? "Ngôn ngữ: Tiếng Việt (VI)" : "Language: English (EN)"}
              </span>
            </button>
          </div>
        </div>

        {/* ==================================================
            MOBILE BACKDROP
        ================================================== */}

        {isMobileMenuOpen && (
          <button
            type="button"
            className="zosan-mobile-backdrop"
            aria-label="Đóng menu"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </header>

      {/* ======================================================
          LOGIN MODAL
      ====================================================== */}

      <LoginModal isOpen={isLoginModalOpen} onClose={handleCloseLogin} />
    </>
  );
}
