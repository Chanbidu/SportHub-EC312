/**
 * SportHub - AdminRoute.jsx
 * -------------------------------------------------------------
 * Chặn truy cập giao diện /admin và các đường dẫn con khi tài khoản
 * chưa được máy chủ xác nhận là quản trị viên.
 *
 * Tương thích với hệ thống ZoSan hiện tại:
 * - GET /api/auth/me (PHP session; credentials: include)
 * - JSON: { success: true, data: { role: 'admin', ... } }
 * - Sự kiện cập nhật phiên: zosan:auth-change
 * - React Router v6: dùng được với children hoặc <Outlet />.
 *
 * LƯU Ý BẢO MẬT:
 * Đây chỉ là lớp bảo vệ giao diện. Các API /api/admin/* vẫn
 * phải xác thực quyền qua requireAdmin() ở PHP backend.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { useAdminLocale } from "../../layout/admin-locale.js";
import { useTheme } from "../../context/ThemeContext.jsx";
import {
  AlertCircle,
  ArrowLeft,
  LoaderCircle,
  RefreshCcw,
  ShieldCheck,
  ShieldX,
  WifiOff,
} from "lucide-react";

const AUTH_ME_API = "/api/auth/me";
const AUTH_CHANGE_EVENT = "zosan:auth-change";

const ACCESS = Object.freeze({
  CHECKING: "checking",
  ALLOWED: "allowed",
  UNAUTHENTICATED: "unauthenticated",
  FORBIDDEN: "forbidden",
  ERROR: "error",
});

/** Hiển thị trạng thái nhất quán khi đang kiểm tra quyền. */
function CheckingScreen() {
  const { language, t } = useAdminLocale();
  const { theme } = useTheme();
  return (
    <main
      data-sh-theme={theme} lang={language}
      className="sh-admin sh-admin-canvas flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <LoaderCircle aria-hidden="true" className="h-7 w-7 animate-spin" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">
          {t("Đang xác minh quyền quản trị", "Verifying administrator access")}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {t("SportHub đang kiểm tra phiên đăng nhập và quyền truy cập của bạn.", "SportHub is checking your session and access permissions.")}
        </p>
      </div>
    </main>
  );
}

/**
 * Không tự động đưa người dùng về trang chủ vì như vậy sẽ che mất
 * nguyên nhân không thể mở /admin, đặc biệt khi API tạm mất kết nối.
 */
function AccessMessage({ title, description, type, onRetry, detail }) {
  const { language, t } = useAdminLocale();
  const { theme } = useTheme();
  const isNetworkError = type === ACCESS.ERROR;
  const isNotLoggedIn = type === ACCESS.UNAUTHENTICATED;
  const Icon = isNetworkError
    ? WifiOff
    : isNotLoggedIn
      ? AlertCircle
      : ShieldX;

  return (
    <main data-sh-theme={theme} lang={language} className="sh-admin sh-admin-canvas flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <section
        role="alert"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-9"
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Icon aria-hidden="true" size={30} />
        </div>

        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
          <ShieldCheck aria-hidden="true" size={14} />
          SportHub Admin
        </span>

        <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>

        {isNetworkError && detail && (
          <p className="mt-3 break-words rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {t(detail)}
          </p>
        )}

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            {isNotLoggedIn ? t("Về trang chủ để đăng nhập", "Go home to sign in") : t("Về trang chủ")}
          </Link>

          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
          >
            <RefreshCcw aria-hidden="true" size={17} />
            {t("Kiểm tra lại")}
          </button>
        </div>
      </section>
    </main>
  );
}

/**
 * Cách sử dụng:
 *
 * 1. Route bảo vệ nhiều trang (khuyên dùng):
 *    <Route element={<AdminRoute />}>
 *      <Route path="/admin" element={<AdminLayout><DashboardAdmin /></AdminLayout>} />
 *      <Route path="/admin/products" element={<AdminLayout><Products /></AdminLayout>} />
 *    </Route>
 *
 * 2. Hoặc bọc trực tiếp:
 *    <AdminRoute><AdminLayout><DashboardAdmin /></AdminLayout></AdminRoute>
 */
export default function AdminRoute({ children }) {
  const { t } = useAdminLocale();
  const [access, setAccess] = useState(ACCESS.CHECKING);
  const [errorMessage, setErrorMessage] = useState("");
  const requestRef = useRef(null);

  const checkAdminAccess = useCallback(async ({ silent = false } = {}) => {
    // Khi đăng nhập/đăng xuất hoặc bấm thử lại, hủy request cũ để
    // phản hồi muộn không ghi đè kết quả mới.
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;

    if (!silent) {
      setAccess(ACCESS.CHECKING);
    }
    setErrorMessage("");

    try {
      const response = await fetch(AUTH_ME_API, {
        method: "GET",
        credentials: "include", // Gửi PHP session cookie.
        cache: "no-store",       // Không dùng lại kết quả role cũ.
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      const result = await response.json().catch(() => null);
      if (controller.signal.aborted) return;

      if (response.status === 401) {
        setAccess(ACCESS.UNAUTHENTICATED);
        return;
      }

      if (response.status === 403) {
        setAccess(ACCESS.FORBIDDEN);
        return;
      }

      if (!response.ok || result?.success !== true || !result?.data) {
        throw new Error(result?.message || `Không thể kiểm tra quyền (HTTP ${response.status}).`);
      }

      // Không tin vào localStorage hoặc role tự gán ở frontend.
      // Quyền phải do API backend cung cấp từ session và database.
      setAccess(
        result.data.role === "admin"
          ? ACCESS.ALLOWED
          : ACCESS.FORBIDDEN,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      setErrorMessage(error?.message || "Không thể kết nối máy chủ.");
      setAccess(ACCESS.ERROR);
    }
  }, []);

  useEffect(() => {
    void checkAdminAccess();

    // Cập nhật quyền ngay sau khi Header/LoginModal phát sự kiện auth.
    const handleAuthChange = () => void checkAdminAccess({ silent: false });
    const handleFocus = () => void checkAdminAccess({ silent: true });

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
    // Khi quay lại tab, kiểm tra phiên mới thay vì dùng quyền cũ mãi.
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
      window.removeEventListener("focus", handleFocus);
      requestRef.current?.abort();
    };
  }, [checkAdminAccess]);

  if (access === ACCESS.CHECKING) {
    return <CheckingScreen />;
  }

  if (access === ACCESS.UNAUTHENTICATED) {
    return (
      <AccessMessage
        type={access}
        title={t("Bạn chưa đăng nhập", "You are not signed in")}
        description={t("Vui lòng về trang chủ, đăng nhập bằng tài khoản quản trị SportHub rồi mở lại mục Quản trị viên.", "Go to the home page, sign in with a SportHub administrator account, then open the Admin area again.")}
        onRetry={checkAdminAccess}
      />
    );
  }

  if (access === ACCESS.FORBIDDEN) {
    return (
      <AccessMessage
        type={access}
        title={t("Bạn không có quyền quản trị", "Administrator access required")}
        description={t("Chỉ tài khoản có vai trò Admin mới được truy cập khu vực này. Hãy đăng nhập bằng tài khoản Admin được cấp quyền.", "Only administrator accounts can access this area. Sign in with an authorized Admin account.")}
        onRetry={checkAdminAccess}
      />
    );
  }

  if (access === ACCESS.ERROR) {
    return (
      <AccessMessage
        type={access}
        title={t("Không thể kiểm tra quyền truy cập", "Unable to verify access")}
        description={t("Có thể API SportHub đang tạm thời không phản hồi. Kiểm tra kết nối Docker hoặc thử lại.", "SportHub is temporarily unavailable. Check your connection or try again.")}
        detail={errorMessage}
        onRetry={checkAdminAccess}
      />
    );
  }

  // Chỉ render nội dung Admin sau khi API xác nhận role = admin.
  return children ?? <Outlet />;
}
