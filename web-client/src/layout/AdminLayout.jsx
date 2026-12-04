import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./admin-ui.css";
import AdminSelect from "./AdminSelect.jsx";
import { adminMessage, applyLanguage, useAdminLocale } from "./admin-locale.js";
import { useTheme } from "../context/ThemeContext.jsx";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  FileText,
  Home,
  Globe2,
  Moon,
  Sun,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  TicketPercent,
  Users,
  Wallet,
  X,
} from "lucide-react";

/**
 * SportHub Admin Shell
 * ------------------------------------------------------------
 * - Tương thích React Router 7, Tailwind CSS 4, Lucide React.
 * - Các đường dẫn đang hoạt động lấy theo src/web.jsx của nhánh dev.
 * - Mục chưa có trang được vô hiệu hóa, không dẫn đến trang trắng.
 * - Thông tin Admin đến từ /api/auth/me; không dùng tên/avatar giả.
 * - QUAN TRỌNG: AdminRoute + requireAdmin() ở PHP vẫn chịu trách nhiệm
 *   kiểm soát quyền. Ẩn UI không phải là cơ chế bảo mật.
 */

const AUTH_ME_API = "/api/auth/me";
const LOGOUT_API = "/api/auth/logout";
const AUTH_CHANGE_EVENT = "zosan:auth-change";

const NAV_GROUPS = [
  {
    title: "Bảng điều khiển",
    items: [
      {
        label: "Tổng quan",
        path: "/admin",
        icon: LayoutDashboard,
        caption: "Chỉ số và hoạt động",
      },
    ],
  },
  {
    title: "Thương mại",
    items: [
      {
        label: "Sản phẩm & kho",
        path: "/admin/products",
        icon: Package,
        caption: "Sản phẩm, biến thể, tồn kho",
      },
      {
        label: "Đơn hàng",
        path: "/admin/orders",
        icon: ShoppingCart,
        caption: "Quản lý mua hàng",
        disabled: false,
      },
      {
        label: "Đổi trả & Hoàn tiền",
        path: "/admin/returns",
        icon: RotateCcw,
        caption: "Xử lý yêu cầu sau bán",
        disabled: false,
      },
      {
        label: "Khách hàng",
        path: "/admin/customers",
        icon: Users,
        caption: "Tài khoản và lịch sử",
        disabled: false,
      },
      {
        label: "Mã giảm giá",
        path: "/admin/coupons",
        icon: TicketPercent,
        caption: "Ưu đãi và khuyến mãi",
        disabled: false,
      },
    ],
  },
  {
    title: "Sân thể thao",
    items: [
      {
        label: "Quản lý sân",
        path: "/admin/courts",
        icon: CalendarDays,
        caption: "Danh sách và chủ sân",
        disabled: false,
      },
      {
        label: "Đơn đặt sân",
        path: "/admin/bookings",
        icon: Activity,
        caption: "Lịch và yêu cầu đặt sân",
        disabled: false,
      },
      {
        label: "Thanh toán sân",
        path: "/admin/booking-payments",
        icon: Wallet,
        caption: "Giao dịch đặt sân",
      },
    ],
  },
  {
    title: "Nội dung",
    items: [
      {
        label: "Bài viết cộng đồng",
        path: "/admin/community",
        icon: FileText,
        caption: "Kiểm duyệt bài viết",
      },
    ],
  },
];

const READY_ITEMS = NAV_GROUPS.flatMap((group) => group.items).filter(
  (item) => !item.disabled,
);

function getDisplayName(user) {
  const name = [user?.first_name, user?.last_name]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" ");
  return name || String(user?.email || adminMessage("Quản trị viên"));
}

function getInitials(user) {
  const first = String(user?.first_name || "").trim();
  const last = String(user?.last_name || "").trim();
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  if (last) return last.slice(0, 2).toUpperCase();
  if (user?.email) return String(user.email).slice(0, 2).toUpperCase();
  return "AD";
}

function normalizeSearch(value) {
  return String(value || "")
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function AdminAvatar({ user, size = "md" }) {
  const [imageFailed, setImageFailed] = useState(false);
  const avatarUrl = String(user?.avatar_url || "").trim();

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  const dimension = size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 font-extrabold tracking-wide text-white shadow-sm ring-2 ring-white/70 ${dimension}`}
      aria-hidden="true"
    >
      <span>{getInitials(user)}</span>
      {avatarUrl && !imageFailed && (
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      )}
    </div>
  );
}

function SidebarItem({ item, expanded, onNavigate }) {
  const Icon = item.icon;
  const { t } = useAdminLocale();

  if (item.disabled) {
    return (
      <div
        title={`${t(item.label)} — ${t("Sắp có")}`}
        aria-disabled="true"
        className="group flex min-h-11 cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-slate-500/75"
      >
        <Icon size={19} strokeWidth={1.8} className="shrink-0" />
        <span className={`min-w-0 flex-1 items-center justify-between gap-2 text-[13px] font-medium ${expanded ? "flex" : "flex lg:hidden"}`}>
          <span className="truncate">{t(item.label)}</span>
          <span className="shrink-0 rounded-md border border-slate-700/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
            {t("Sắp có")}
          </span>
        </span>
      </div>
    );
  }

  return (
    <NavLink
      to={item.path}
      end={item.path === "/admin"}
      onClick={onNavigate}
      title={expanded ? undefined : t(item.label)}
      className={({ isActive }) =>
        [
          "sh-nav-item group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
          isActive
            ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-[0_8px_22px_rgba(37,99,235,0.24)]"
            : "text-slate-300 hover:bg-white/[0.07] hover:text-white",
        ].join(" ")
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={19} strokeWidth={isActive ? 2.1 : 1.8} className="shrink-0" />
          <span className={`min-w-0 flex-1 truncate ${expanded ? "block" : "block lg:hidden"}`}>
            {t(item.label)}
          </span>
          {isActive && (
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full bg-white/90 ${expanded ? "" : "lg:hidden"}`} />
          )}
        </>
      )}
    </NavLink>
  );
}

export default function AdminLayout({ children }) {
  const { language, t } = useAdminLocale();
  const { theme, mode, setTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const profileRef = useRef(null);
  const searchInputRef = useRef(null);

  const [sidebarExpanded, setSidebarExpanded] = useState(() => {
    try {
      return sessionStorage.getItem("sporthub-admin-sidebar") !== "collapsed";
    } catch {
      return true;
    }
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [adminUser, setAdminUser] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const currentPage = useMemo(
    () =>
      [...READY_ITEMS]
        .sort((a, b) => b.path.length - a.path.length)
        .find(
          (item) =>
            location.pathname === item.path ||
            (item.path !== "/admin" &&
              location.pathname.startsWith(`${item.path}/`)),
        ) || READY_ITEMS[0],
    [location.pathname],
  );

  const searchResults = useMemo(() => {
    const query = normalizeSearch(searchText.trim());
    if (!query) return READY_ITEMS;
    return READY_ITEMS.filter((item) =>
      normalizeSearch(`${t(item.label)} ${t(item.caption)}`).includes(query),
    );
  }, [searchText, t]);

  const loadProfile = useCallback(async (signal) => {
    setProfileLoading(true);
    setProfileError("");

    try {
      const response = await fetch(AUTH_ME_API, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
        signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.message || "Không lấy được thông tin tài khoản.");
      }
      if (payload.data.role !== "admin") {
        throw new Error("Tài khoản hiện tại không có quyền quản trị.");
      }
      if (!signal?.aborted) setAdminUser(payload.data);
    } catch (error) {
      if (error.name !== "AbortError" && !signal?.aborted) {
        setAdminUser(null);
        setProfileError(error.message || "Không thể kết nối máy chủ.");
      }
    } finally {
      if (!signal?.aborted) setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadProfile(controller.signal);
    const onAuthChange = () => loadProfile(controller.signal);
    window.addEventListener(AUTH_CHANGE_EVENT, onAuthChange);
    return () => {
      controller.abort();
      window.removeEventListener(AUTH_CHANGE_EVENT, onAuthChange);
    };
  }, [loadProfile]);

  // Nhớ trạng thái thu gọn Sidebar ngay cả khi đổi route Admin.
  useEffect(() => {
    try {
      sessionStorage.setItem(
        "sporthub-admin-sidebar",
        sidebarExpanded ? "expanded" : "collapsed",
      );
    } catch {
      // Không phụ thuộc vào sessionStorage nếu trình duyệt chặn lưu trữ.
    }
  }, [sidebarExpanded]);

  // Đóng các panel nổi khi điều hướng sang trang khác.
  useEffect(() => {
    setMobileSidebarOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // Đóng popup khi nhấn bên ngoài và hỗ trợ Ctrl/Cmd + K, Escape.
  useEffect(() => {
    function onPointerDown(event) {
      if (profileRef.current && !profileRef.current.contains(event.target) && !event.target.closest?.(".sh-select-portal")) {
        setProfileOpen(false);
      }
    }
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
        setProfileOpen(false);
      }
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
        setProfileOpen(false);
        setSearchOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Chỉ khóa cuộn body khi đang mở drawer/tìm kiếm trên màn hình nhỏ.
  useEffect(() => {
    if (!mobileSidebarOpen && !searchOpen) return undefined;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [mobileSidebarOpen, searchOpen]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
    else setSearchText("");
  }, [searchOpen]);

  const handleLogout = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setLogoutError("");
    try {
      const response = await fetch(LOGOUT_API, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.success !== true) {
        throw new Error(payload.message || "Đăng xuất không thành công. Hãy thử lại.");
      }
      setProfileOpen(false);
      setAdminUser(null);
      window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
      navigate("/", { replace: true });
    } catch (error) {
      setLogoutError(error.message || "Không thể đăng xuất lúc này.");
      setProfileOpen(true);
    } finally {
      setLogoutBusy(false);
    }
  };

  const navigateFromSearch = (path) => {
    setSearchOpen(false);
    navigate(path);
  };

  const SidebarContent = (
    <>
      {/* Thương hiệu */}
      <div className="flex h-[78px] shrink-0 items-center gap-3 border-b border-white/[0.08] px-4">
        <Link
          to="/admin"
          onClick={() => setMobileSidebarOpen(false)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          aria-label={t("SportHub Admin - Tổng quan")}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600 shadow-[0_8px_20px_rgba(37,99,235,0.32)]">
            <ShieldCheck className="text-white" size={23} strokeWidth={2} />
          </span>
          <span className={`min-w-0 leading-tight ${sidebarExpanded ? "block" : "block lg:hidden"}`}>
            <span className="block text-[18px] font-extrabold tracking-tight text-white">SportHub</span>
            <span className="block pt-0.5 text-[10px] font-bold uppercase tracking-[0.19em] text-blue-300/80">{t("Không gian quản trị viên")}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label={t("Đóng menu quản trị")}
        >
          <X size={21} />
        </button>
      </div>

      {/* Menu điều hướng */}
      <nav aria-label={t("Điều hướng quản trị")} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 pt-5 [scrollbar-width:thin] [scrollbar-color:#334155_transparent]">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="mb-5">
            <div
              className={`sh-nav-group mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.17em] text-slate-500 ${sidebarExpanded ? "block" : "block lg:hidden"}`}
            >
              {t(group.title)}
            </div>
            {!sidebarExpanded && <div className="mx-3 mb-3 hidden h-px bg-white/10 lg:block" />}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <SidebarItem
                  key={item.path}
                  item={item}
                  expanded={sidebarExpanded}
                  onNavigate={() => setMobileSidebarOpen(false)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar footer */}
      <div className="shrink-0 border-t border-white/[0.08] bg-white/[0.025] p-3">
        <Link
          to="/"
          title={t("Về trang chủ SportHub")}
          onClick={() => setMobileSidebarOpen(false)}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
        >
          <Home size={18} className="shrink-0" />
          <span className={`min-w-0 flex-1 truncate ${sidebarExpanded ? "block" : "block lg:hidden"}`}>{t("Về trang chủ")}</span>
          <ArrowRight size={15} className={sidebarExpanded ? "opacity-60" : "lg:hidden"} />
        </Link>
        <div className={`mt-2 flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-2.5 ${sidebarExpanded ? "" : "lg:justify-center"}`}>
          <AdminAvatar user={adminUser} />
          <div className={`min-w-0 flex-1 ${sidebarExpanded ? "block" : "block lg:hidden"}`}>
            <p className="truncate text-xs font-semibold text-white">
              {profileLoading ? t("Đang tải tài khoản...") : getDisplayName(adminUser)}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">{t("Quản trị viên")}</p>
          </div>
          <ShieldCheck size={15} className={`shrink-0 text-blue-400 ${sidebarExpanded ? "" : "lg:hidden"}`} />
        </div>
      </div>
    </>
  );

  return (
    <div data-sh-theme={theme} data-sh-lang={language} lang={language} className="sh-admin relative flex h-screen h-[100dvh] min-h-[500px] w-full overflow-hidden bg-[#f5f7fb] font-sans text-slate-900">
      {/* Overlay cho mobile */}
      {mobileSidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 cursor-default bg-slate-950/65 backdrop-blur-[3px] lg:hidden"
          aria-label={t("Đóng menu quản trị")}
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar responsive */}
      <aside
        className={[
          "sh-admin-sidebar fixed inset-y-0 left-0 z-50 flex w-[286px] shrink-0 flex-col bg-[#101a2b] shadow-2xl transition-[transform,width] duration-300 ease-out lg:relative lg:inset-auto lg:z-10 lg:translate-x-0 lg:shadow-none",
          sidebarExpanded ? "lg:w-[274px]" : "lg:w-[78px]",
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-blue-500/[0.08] to-transparent" />
        {SidebarContent}
      </aside>

      {/* Nội dung chính */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header className="sh-admin-bar relative z-20 flex h-[74px] shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 lg:hidden"
            aria-label={t("Mở menu quản trị")}
            aria-expanded={mobileSidebarOpen}
          >
            <Menu size={21} />
          </button>
          <button
            type="button"
            onClick={() => setSidebarExpanded((value) => !value)}
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 lg:flex"
            aria-label={sidebarExpanded ? t("Thu gọn sidebar") : t("Mở rộng sidebar")}
            aria-pressed={!sidebarExpanded}
          >
            {sidebarExpanded ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="mb-0.5 hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:flex">
              <span>{t("Không gian quản trị")}</span>
              <ChevronRight size={12} />
              <span className="truncate text-slate-500">{t(currentPage.label)}</span>
            </div>
            <h1 className="truncate text-[17px] font-extrabold tracking-tight text-slate-900 sm:text-[19px]">
              {t(currentPage.label)}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 sm:min-w-[182px] sm:justify-start"
              title={t("Tìm trang quản trị (Ctrl + K)")}
              aria-label={t("Tìm trang quản trị")}
            >
              <Search size={17} />
              <span className="hidden flex-1 text-left text-xs sm:block">{t("Tìm nhanh...")}</span>
              <kbd className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:block">Ctrl K</kbd>
            </button>

            <Link
              to="/"
              className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 md:inline-flex"
              title={t("Về trang chủ SportHub")}
            >
              <Home size={16} />
              {t("Website")}
            </Link>

            <div className="mx-0.5 hidden h-7 w-px bg-slate-200 sm:block" />

            <button type="button" className="sh-toolbar-control sh-language-toggle"
              onClick={() => applyLanguage(language === "vi" ? "en" : "vi")}
              title={t("Đổi ngôn ngữ", "Switch language")} aria-label={t("Đổi sang tiếng Anh", "Switch to Vietnamese")}>
              <Globe2 size={16} /><span>{language.toUpperCase()}</span>
            </button>
            <button type="button" className="sh-toolbar-control sh-theme-toggle" onClick={toggleTheme}
              title={t("Chế độ giao diện")} aria-label={theme === "dark" ? t("Chuyển sang giao diện sáng", "Switch to light theme") : t("Chuyển sang giao diện tối", "Switch to dark theme")}>
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* Tài khoản Admin thực từ API */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((value) => !value)}
                className={`flex h-11 items-center gap-2 rounded-2xl px-1.5 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:pr-2.5 ${profileOpen ? "bg-blue-50" : "hover:bg-slate-100"}`}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label={t("Mở menu tài khoản quản trị")}
              >
                <AdminAvatar user={adminUser} />
                <span className="hidden min-w-0 max-w-[150px] text-left xl:block">
                  <span className="block truncate text-[12px] font-bold text-slate-800">
                    {profileLoading ? t("Đang tải...") : getDisplayName(adminUser)}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-semibold text-blue-600">{t("Quản trị viên")}</span>
                </span>
                <ChevronDown size={14} className={`hidden text-slate-400 transition-transform xl:block ${profileOpen ? "rotate-180" : ""}`} />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  aria-label={t("Tài khoản quản trị")}
                  className="sh-popover absolute right-0 top-[calc(100%+12px)] z-50 max-h-[calc(100dvh-100px)] overflow-y-auto w-[min(300px,calc(100vw-24px))] rounded-2xl border border-slate-200 bg-white shadow-[0_20px_65px_rgba(15,23,42,0.18)]"
                >
                  <div className="border-b border-slate-100 bg-gradient-to-br from-slate-50 to-blue-50/50 p-4">
                    <div className="flex items-center gap-3">
                      <AdminAvatar user={adminUser} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-extrabold text-slate-900">{getDisplayName(adminUser)}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{adminUser?.email || t("Chưa tải được email", "Email unavailable")}</p>
                      </div>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-bold text-blue-700">
                      <BadgeCheck size={13} /> {t("Tài khoản quản trị")}
                    </span>
                  </div>
                  {profileError && (
                    <div className="mx-3 mt-3 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-700" role="status">
                      {t(profileError)}
                      <button type="button" onClick={() => loadProfile()} className="ml-1 font-semibold underline">{t("Thử lại")}</button>
                    </div>
                  )}
                  <div className="sh-profile-preferences space-y-3 border-b border-slate-100 p-4">
                    <label className="block text-xs font-semibold" htmlFor="admin-theme">{t("Chế độ giao diện")}</label>
                    <AdminSelect id="admin-theme" value={mode} onChange={event => setTheme(event.target.value)} className="w-full px-3 py-2 text-sm">
                      <option value="light">{t("Sáng")}</option><option value="dark">{t("Tối")}</option><option value="system">{t("Theo hệ thống")}</option>
                    </AdminSelect>
                    <label className="block text-xs font-semibold" htmlFor="admin-language">{t("Ngôn ngữ")}</label>
                    <AdminSelect id="admin-language" value={language} onChange={event => applyLanguage(event.target.value)} className="w-full px-3 py-2 text-sm">
                      <option value="vi">Tiếng Việt</option><option value="en">English</option>
                    </AdminSelect>
                  </div>
                  <div className="p-2">
                    <Link
                      role="menuitem"
                      to="/"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeft size={17} className="text-slate-500" /> {t("Về trang chủ SportHub")}
                    </Link>
                    <Link
                      role="menuitem"
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <SlidersHorizontal size={17} className="text-slate-500" /> {t("Cài đặt tài khoản")}
                    </Link>
                    <div className="my-1 border-t border-slate-100" />
                    {logoutError && <p role="alert" className="mx-2 my-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{t(logoutError)}</p>}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={logoutBusy}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
                    >
                      <LogOut size={17} /> {logoutBusy ? t("Đang đăng xuất...") : t("Đăng xuất")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Nội dung trang đang được web.jsx truyền vào */}
        <main
          id="admin-main-content"
          className="sh-admin-canvas min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-[#f5f7fb]"
          tabIndex={-1}
        >
          <div className="mx-auto w-full max-w-[1580px] px-4 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pt-8">
            {children}
          </div>
          <div className="mx-auto flex max-w-[1580px] flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 px-4 py-4 text-[11px] text-slate-400 sm:px-6 lg:px-8">
            <span>© {new Date().getFullYear()} SportHub · {t("Không gian quản trị")}</span>
            <span>{t("Được bảo vệ bởi quyền Administrator")}</span>
          </div>
        </main>
      </div>

      {/* Tìm nhanh: chỉ điều hướng đến các trang đã có trong web.jsx */}
      {searchOpen && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/60 px-3 pt-[10vh] backdrop-blur-[4px] sm:pt-[15vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label={t("Tìm trang quản trị")} className="sh-search-dialog w-full max-w-lg overflow-hidden rounded-[22px] border border-white/20 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.3)]">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4">
              <Search size={20} className="shrink-0 text-blue-600" />
              <input
                ref={searchInputRef}
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && searchResults[0]) navigateFromSearch(searchResults[0].path);
                }}
                placeholder={t("Tìm Dashboard, sản phẩm, thanh toán...")}
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                aria-label={t("Từ khóa tìm kiếm trang quản trị")}
                autoFocus
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label={t("Đóng tìm kiếm")}><X size={18} /></button>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {searchResults.length ? (
                searchResults.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.path}
                      onClick={() => navigateFromSearch(item.path)}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-blue-50 focus-visible:bg-blue-50 focus-visible:outline-none"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Icon size={19} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-slate-800">{t(item.label)}</span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">{t(item.caption)}</span>
                      </span>
                      <ArrowRight size={17} className="text-slate-300" />
                    </button>
                  );
                })
              ) : (
                <div className="px-3 py-10 text-center text-sm text-slate-500">{t("Không tìm thấy trang phù hợp.")}</div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-3 text-[11px] text-slate-400">
              <span>{t("Chỉ hiển thị các trang đã hoạt động")}</span>
              <span>{t("ESC để đóng")}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
