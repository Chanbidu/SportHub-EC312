import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleHelp,
  Database,
  Download,
  Eye,
  Globe2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

import { getLanguage, setLanguage as setI18nLanguage, t } from "../i18n";

import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";

import "./style/settings.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

const API_BASE = "/api/settings";

const LANGUAGE_KEY = "zosan_language";

const THEME_KEY = "zosan_theme";

const REDUCE_MOTION_KEY = "zosan_reduce_motion";

const PROFILE_VISIBILITY_KEY = "zosan_profile_visibility";

const ACTIVITY_VISIBILITY_KEY = "zosan_activity_visibility";

const CONTACT_PERMISSION_KEY = "zosan_contact_permission";

const LANGUAGE_EVENT = "zosan:language-change";

/* =========================================================
   SETTINGS SECTIONS
   ========================================================= */

const SECTIONS = [
  {
    id: "general",
    key: "general",
    icon: Palette,
  },
  {
    id: "privacy",
    key: "privacy",
    icon: Eye,
  },
  {
    id: "security",
    key: "security",
    icon: ShieldCheck,
  },
  {
    id: "data",
    key: "data",
    icon: Database,
  },
];

/* =========================================================
   HELPERS
   ========================================================= */

function normalizeLanguage(value) {
  return value === "en" || value === "vi" ? value : null;
}

function readStoredValue(key, fallback) {
  try {
    const value = localStorage.getItem(key);

    return value !== null ? value : fallback;
  } catch {
    return fallback;
  }
}

function readStoredBoolean(key, fallback = false) {
  const value = readStoredValue(key, null);

  if (value === null) {
    return fallback;
  }

  return value === "true";
}

function readInitialLanguage() {
  try {
    const language = normalizeLanguage(getLanguage());

    if (language) {
      return language;
    }
  } catch {
    // Continue.
  }

  return normalizeLanguage(readStoredValue(LANGUAGE_KEY, null)) || "vi";
}

function safeT(key, fallback = "") {
  try {
    const value = t(key);

    if (value !== undefined && value !== null && value !== key) {
      return value;
    }
  } catch {
    // Use fallback.
  }

  return fallback;
}

function parseApiResponse(response) {
  return response.json().catch(() => ({}));
}

function isBooleanLike(value) {
  return typeof value === "boolean" || value === true || value === false;
}

/* =========================================================
   APPLY THEME
   ========================================================= */

function applyTheme(theme) {
  const root = document.documentElement;

  let resolvedTheme = theme;

  if (theme === "system") {
    const prefersDark = window.matchMedia?.(
      "(prefers-color-scheme: dark)",
    )?.matches;

    resolvedTheme = prefersDark ? "dark" : "light";
  }

  if (resolvedTheme !== "dark" && resolvedTheme !== "light") {
    resolvedTheme = "light";
  }

  root.setAttribute("data-theme", resolvedTheme);

  /*
   * Một số CSS cũ của project có thể đang
   * dùng class theme-dark/theme-light.
   * Giữ đồng bộ cả hai cách để tránh UI
   * bị nhảy theme giữa các trang.
   */
  root.classList.toggle("theme-dark", resolvedTheme === "dark");

  root.classList.toggle("theme-light", resolvedTheme === "light");
}

/* =========================================================
   SAVE TO LOCAL STORAGE
   ========================================================= */

function saveLocalSetting(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage failures.
  }
}

/* =========================================================
   SMALL UI COMPONENTS
   ========================================================= */

function SectionIcon({ Icon }) {
  return (
    <div className="settings-section-icon">
      <Icon size={20} strokeWidth={2} />
    </div>
  );
}

function ToggleSwitch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      className={`settings-toggle ${checked ? "is-active" : ""}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onChange(!checked);
        }
      }}
    >
      <span className="settings-toggle-thumb" />
    </button>
  );
}

function SettingRow({
  title,
  description,
  children,
  danger = false,
  last = false,
}) {
  return (
    <div
      className={`settings-row ${danger ? "settings-row-danger" : ""} ${
        last ? "settings-row-last" : ""
      }`}
    >
      <div className="settings-row-content">
        <div className="settings-row-title">{title}</div>

        {description && (
          <div className="settings-row-description">{description}</div>
        )}
      </div>

      <div className="settings-row-control">{children}</div>
    </div>
  );
}

function SelectControl({
  value,
  onChange,
  options,
  disabled = false,
  ariaLabel,
}) {
  return (
    <div className="settings-select-wrapper">
      <select
        className="settings-select"
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <ChevronDown size={16} className="settings-select-icon" />
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  variant = "secondary",
  disabled = false,
  icon: Icon,
}) {
  return (
    <button
      type="button"
      className={`settings-action-button ${
        variant === "danger"
          ? "settings-action-danger"
          : variant === "primary"
            ? "settings-action-primary"
            : ""
      }`}
      disabled={disabled}
      onClick={onClick}
    >
      {Icon && (
        <Icon
          size={16}
          strokeWidth={2}
          className={Icon === RefreshCw ? "settings-spin" : ""}
        />
      )}

      <span>{children}</span>
    </button>
  );
}

/* =========================================================
   MAIN
   ========================================================= */

export default function Settings() {
  /* =======================================================
     LANGUAGE
     ======================================================= */

  const [language, setLanguage] = useState(readInitialLanguage());

  /* =======================================================
     ACTIVE SECTION
     ======================================================= */

  const [activeSection, setActiveSection] = useState("general");

  /* =======================================================
     MOBILE SIDEBAR
     ======================================================= */

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  /* =======================================================
     GENERAL
     ======================================================= */

  const [theme, setTheme] = useState(() =>
    readStoredValue(THEME_KEY, "system"),
  );

  const [reduceMotion, setReduceMotion] = useState(() =>
    readStoredBoolean(REDUCE_MOTION_KEY, false),
  );

  /* =======================================================
     PRIVACY
     ======================================================= */

  const [profileVisibility, setProfileVisibility] = useState(() =>
    readStoredValue(PROFILE_VISIBILITY_KEY, "public"),
  );

  const [activityVisibility, setActivityVisibility] = useState(() =>
    readStoredValue(ACTIVITY_VISIBILITY_KEY, "friends"),
  );

  const [contactPermission, setContactPermission] = useState(() =>
    readStoredValue(CONTACT_PERMISSION_KEY, "everyone"),
  );

  /* =======================================================
     SECURITY
     ======================================================= */

  const [sessions, setSessions] = useState([]);

  const [isLoadingSessions, setIsLoadingSessions] = useState(false);

  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);

  /* =======================================================
     DATA
     ======================================================= */

  const [isExporting, setIsExporting] = useState(false);

  const [isClearingHistory, setIsClearingHistory] = useState(false);

  const [showDeleteDataModal, setShowDeleteDataModal] = useState(false);

  const [deleteDataConfirm, setDeleteDataConfirm] = useState("");

  const [isDeletingData, setIsDeletingData] = useState(false);

  /* =======================================================
     SAVE STATES
     ======================================================= */

  const [isSavingGeneral, setIsSavingGeneral] = useState(false);

  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  /* =======================================================
     PAGE MESSAGE
     ======================================================= */

  const [pageMessage, setPageMessage] = useState(null);

  /* =======================================================
     LOAD REF
     ======================================================= */

  const hasLoadedFromServer = useRef(false);

  /* =======================================================
     ACTIVE SECTION META
     ======================================================= */

  const activeSectionMeta = useMemo(
    () => SECTIONS.find((section) => section.id === activeSection),
    [activeSection],
  );

  /* =======================================================
     TRANSLATED SECTION
     ======================================================= */

  function getSectionLabel(section) {
    return safeT(`settings.${section.key}`, section.id);
  }

  function getSectionDescription(section) {
    return safeT(`settings.${section.key}Description`, "");
  }

  /* =======================================================
     APPLY THEME IMMEDIATELY
     ======================================================= */

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  /* =======================================================
     SAVE THEME LOCAL
     ======================================================= */

  useEffect(() => {
    saveLocalSetting(THEME_KEY, theme);
  }, [theme]);

  /* =======================================================
     REDUCE MOTION
     ======================================================= */

  useEffect(() => {
    saveLocalSetting(REDUCE_MOTION_KEY, reduceMotion);

    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);

  /* =======================================================
     PRIVACY LOCAL CACHE
     ======================================================= */

  useEffect(() => {
    saveLocalSetting(PROFILE_VISIBILITY_KEY, profileVisibility);
  }, [profileVisibility]);

  useEffect(() => {
    saveLocalSetting(ACTIVITY_VISIBILITY_KEY, activityVisibility);
  }, [activityVisibility]);

  useEffect(() => {
    saveLocalSetting(CONTACT_PERMISSION_KEY, contactPermission);
  }, [contactPermission]);

  /* =======================================================
     DOCUMENT TITLE
     ======================================================= */

  useEffect(() => {
    document.title = `${safeT("settings.title", "Cài đặt")} - SportHub`;
  }, [language]);

  /* =======================================================
     SYSTEM THEME LISTENER
     ======================================================= */

  useEffect(() => {
    if (theme !== "system") {
      return undefined;
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = () => {
      applyTheme("system");
    };

    media.addEventListener?.("change", handleChange);

    return () => {
      media.removeEventListener?.("change", handleChange);
    };
  }, [theme]);

  /* =======================================================
     LANGUAGE EVENT
     ======================================================= */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = normalizeLanguage(event?.detail);

      if (next) {
        setLanguage(next);
      }
    };

    window.addEventListener(LANGUAGE_EVENT, handleLanguageChange);

    return () => {
      window.removeEventListener(LANGUAGE_EVENT, handleLanguageChange);
    };
  }, []);

  /* =======================================================
     SYNC LANGUAGE FROM STORAGE
     ======================================================= */

  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = readInitialLanguage();

      setLanguage((previous) => (previous === current ? previous : current));
    }, 700);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  /* =======================================================
     LOAD SETTINGS FROM BACKEND
     ======================================================= */

  const loadSettings = useCallback(async () => {
    try {
      const response = await fetch(API_BASE, {
        method: "GET",

        credentials: "include",

        headers: {
          Accept: "application/json",
        },
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể tải cài đặt.");
      }

      /*
       * Backend:
       *
       * data.data.settings
       */

      const settings = data?.data?.settings;

      if (!settings || typeof settings !== "object") {
        return;
      }

      /* -----------------------------------------------
             THEME
          ------------------------------------------------ */

      if (
        settings.theme === "light" ||
        settings.theme === "dark" ||
        settings.theme === "system"
      ) {
        setTheme(settings.theme);

        saveLocalSetting(THEME_KEY, settings.theme);
      }

      /* -----------------------------------------------
             LANGUAGE
          ------------------------------------------------ */

      const serverLanguage = normalizeLanguage(settings.language);

      if (serverLanguage) {
        setLanguage(serverLanguage);

        saveLocalSetting(LANGUAGE_KEY, serverLanguage);

        /*
         * Dùng hệ thống i18n chung.
         */
        try {
          setI18nLanguage(serverLanguage);
        } catch {
          // Ignore.
        }
      }

      /* -----------------------------------------------
             REDUCE MOTION
          ------------------------------------------------ */

      if (isBooleanLike(settings.reduce_motion)) {
        const next = Boolean(settings.reduce_motion);

        setReduceMotion(next);

        saveLocalSetting(REDUCE_MOTION_KEY, next);
      }

      /* -----------------------------------------------
             PRIVACY
          ------------------------------------------------ */

      if (typeof settings.profile_visibility === "string") {
        setProfileVisibility(settings.profile_visibility);

        saveLocalSetting(PROFILE_VISIBILITY_KEY, settings.profile_visibility);
      }

      if (typeof settings.activity_visibility === "string") {
        setActivityVisibility(settings.activity_visibility);

        saveLocalSetting(ACTIVITY_VISIBILITY_KEY, settings.activity_visibility);
      }

      if (typeof settings.contact_permission === "string") {
        setContactPermission(settings.contact_permission);

        saveLocalSetting(CONTACT_PERMISSION_KEY, settings.contact_permission);
      }
    } catch (error) {
      console.warn("Load settings error:", error);
    } finally {
      hasLoadedFromServer.current = true;
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  /* =======================================================
     CHANGE LANGUAGE
     ======================================================= */

  async function handleLanguageChange(nextLanguage) {
    const normalized = normalizeLanguage(nextLanguage);

    if (!normalized) {
      return;
    }

    setLanguage(normalized);

    saveLocalSetting(LANGUAGE_KEY, normalized);

    /*
     * Cập nhật ngay toàn bộ i18n:
     * Header, Footer, About, Settings...
     */
    try {
      setI18nLanguage(normalized);
    } catch (error) {
      console.warn("Cannot update i18n language:", error);
    }

    /*
     * Lưu backend ngay khi người dùng đổi
     * ngôn ngữ.
     */
    try {
      const response = await fetch(API_BASE, {
        method: "PATCH",

        credentials: "include",

        headers: {
          "Content-Type": "application/json",

          Accept: "application/json",
        },

        body: JSON.stringify({
          language: normalized,
        }),
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        console.warn("Language backend save failed:", data?.message);
      }
    } catch (error) {
      console.warn("Language backend error:", error);
    }
  }

  /* =======================================================
     CHANGE THEME
     ======================================================= */

  async function handleThemeChange(nextTheme) {
    if (!["light", "dark", "system"].includes(nextTheme)) {
      return;
    }

    /*
     * UI đổi ngay.
     */
    setTheme(nextTheme);

    saveLocalSetting(THEME_KEY, nextTheme);

    applyTheme(nextTheme);

    /*
     * Đồng bộ database ngay.
     *
     * Điều này rất quan trọng:
     * khi rời Settings rồi quay lại,
     * GET /api/settings sẽ lấy lại theme
     * mới thay vì system.
     */

    try {
      const response = await fetch(API_BASE, {
        method: "PATCH",

        credentials: "include",

        headers: {
          "Content-Type": "application/json",

          Accept: "application/json",
        },

        body: JSON.stringify({
          theme: nextTheme,
        }),
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        setPageMessage({
          type: "error",

          text:
            data?.message ||
            safeT("settings.saveError", "Không thể lưu theme lên máy chủ."),
        });

        return;
      }

      setPageMessage({
        type: "success",

        text: safeT("settings.changesSaved", "Cài đặt đã được lưu."),
      });
    } catch (error) {
      console.warn("Theme backend error:", error);

      /*
       * Local vẫn đã lưu.
       */
      setPageMessage({
        type: "success",

        text: safeT(
          "settings.savedOnDevice",
          "Thay đổi của bạn được lưu trên thiết bị.",
        ),
      });
    }
  }

  /* =======================================================
     SAVE GENERAL
     ======================================================= */

  async function saveGeneralSettings() {
    if (isSavingGeneral) {
      return;
    }

    setIsSavingGeneral(true);

    setPageMessage(null);

    try {
      const response = await fetch(API_BASE, {
        method: "PUT",

        credentials: "include",

        headers: {
          "Content-Type": "application/json",

          Accept: "application/json",
        },

        body: JSON.stringify({
          theme,
          language,
          reduce_motion: reduceMotion,
        }),
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể lưu cài đặt.");
      }

      /*
       * Backend trả:
       * data.data.settings
       */
      const settings = data?.data?.settings;

      if (settings?.theme) {
        setTheme(settings.theme);

        saveLocalSetting(THEME_KEY, settings.theme);

        applyTheme(settings.theme);
      }

      if (settings?.language) {
        const normalized = normalizeLanguage(settings.language);

        if (normalized) {
          setLanguage(normalized);

          saveLocalSetting(LANGUAGE_KEY, normalized);

          try {
            setI18nLanguage(normalized);
          } catch {
            // Ignore.
          }
        }
      }

      setPageMessage({
        type: "success",

        text:
          data.message ||
          safeT("settings.changesSaved", "Cài đặt đã được lưu."),
      });
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT("settings.saveError", "Không thể lưu cài đặt."),
      });
    } finally {
      setIsSavingGeneral(false);
    }
  }

  /* =======================================================
     SAVE PRIVACY
     ======================================================= */

  async function savePrivacySettings() {
    if (isSavingPrivacy) {
      return;
    }

    setIsSavingPrivacy(true);

    setPageMessage(null);

    try {
      const response = await fetch(API_BASE, {
        method: "PUT",

        credentials: "include",

        headers: {
          "Content-Type": "application/json",

          Accept: "application/json",
        },

        body: JSON.stringify({
          profile_visibility: profileVisibility,

          activity_visibility: activityVisibility,

          contact_permission: contactPermission,
        }),
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
            safeT("settings.privacySaveError", "Không thể lưu quyền riêng tư."),
        );
      }

      setPageMessage({
        type: "success",

        text:
          data.message ||
          safeT("settings.privacySaved", "Cài đặt quyền riêng tư đã được lưu."),
      });
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT(
                "settings.privacySaveError",
                "Không thể lưu quyền riêng tư.",
              ),
      });
    } finally {
      setIsSavingPrivacy(false);
    }
  }

  /* =======================================================
     LOAD SESSIONS
     ======================================================= */

  const loadSessions = useCallback(async () => {
    setIsLoadingSessions(true);

    try {
      const response = await fetch(`${API_BASE}/sessions`, {
        method: "GET",

        credentials: "include",

        headers: {
          Accept: "application/json",
        },
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Không thể tải phiên đăng nhập.");
      }

      /*
       * Controller:
       *
       * data.data.sessions
       */
      const serverSessions = Array.isArray(data?.data?.sessions)
        ? data.data.sessions
        : [];

      setSessions(serverSessions);
    } catch (error) {
      console.warn("Load sessions error:", error);

      /*
       * Fallback.
       */
      setSessions([
        {
          session_id: "current",

          id: "current",

          device: safeT("settings.currentDevice", "Thiết bị hiện tại"),

          browser: navigator.userAgent,

          location: safeT("settings.active", "Đang hoạt động"),

          current: true,

          is_current: true,
        },
      ]);
    } finally {
      setIsLoadingSessions(false);
    }
  }, [language]);

  /* =======================================================
     LOAD SESSIONS WHEN SECURITY IS OPEN
     ======================================================= */

  useEffect(() => {
    if (activeSection !== "security") {
      return;
    }

    loadSessions();
  }, [activeSection, loadSessions]);

  /* =======================================================
     LOGOUT ALL
     ======================================================= */

  async function handleLogoutAll() {
    if (isLoggingOutAll) {
      return;
    }

    setIsLoggingOutAll(true);

    setPageMessage(null);

    try {
      const response = await fetch(`${API_BASE}/logout-all`, {
        method: "POST",

        credentials: "include",

        headers: {
          Accept: "application/json",

          "Content-Type": "application/json",
        },
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
            safeT(
              "settings.logoutError",
              "Không thể đăng xuất tất cả thiết bị.",
            ),
        );
      }

      setPageMessage({
        type: "success",

        text:
          data.message ||
          safeT(
            "settings.logoutSuccess",
            "Đã đăng xuất khỏi các thiết bị khác.",
          ),
      });

      /*
       * Nếu backend thực sự destroy session hiện tại,
       * request tiếp theo có thể trả 401.
       *
       * Không cố gọi API thêm trong trường hợp đó.
       */
      setSessions([]);
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT(
                "settings.logoutError",
                "Không thể đăng xuất tất cả thiết bị.",
              ),
      });
    } finally {
      setIsLoggingOutAll(false);
    }
  }

  /* =======================================================
     EXPORT DATA
     ======================================================= */

  async function handleExportData() {
    if (isExporting) {
      return;
    }

    setIsExporting(true);

    setPageMessage(null);

    try {
      const response = await fetch(`${API_BASE}/data/export`, {
        method: "POST",

        credentials: "include",

        headers: {
          Accept: "application/json",

          "Content-Type": "application/json",
        },
      });

      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("application/json")) {
        const data = await parseApiResponse(response);

        if (!response.ok || !data?.success) {
          throw new Error(
            data?.message ||
              safeT("settings.exportError", "Không thể tạo dữ liệu xuất."),
          );
        }

        const exportPayload = data?.data?.export || data?.data || {};

        const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
          type: "application/json",
        });

        downloadBlob(blob, "zosan-account-data.json");
      } else {
        const blob = await response.blob();

        if (!response.ok) {
          throw new Error(
            safeT("settings.exportError", "Không thể tải dữ liệu tài khoản."),
          );
        }

        downloadBlob(blob, "zosan-account-data");
      }

      setPageMessage({
        type: "success",

        text: safeT(
          "settings.exportSuccess",
          "Đã tạo bản sao dữ liệu tài khoản.",
        ),
      });
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT("settings.exportError", "Không thể xuất dữ liệu."),
      });
    } finally {
      setIsExporting(false);
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /* =======================================================
     DELETE HISTORY
     ======================================================= */

  async function handleClearHistory() {
    if (isClearingHistory) {
      return;
    }

    setIsClearingHistory(true);

    setPageMessage(null);

    try {
      const response = await fetch(`${API_BASE}/data/delete-history`, {
        method: "POST",

        credentials: "include",

        headers: {
          Accept: "application/json",

          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          type: "all",
        }),
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
            safeT("settings.historyError", "Không thể xóa lịch sử."),
        );
      }

      setPageMessage({
        type: "success",

        text:
          data.message || safeT("settings.historySuccess", "Đã xóa lịch sử."),
      });
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT("settings.historyError", "Không thể xóa lịch sử."),
      });
    } finally {
      setIsClearingHistory(false);
    }
  }

  /* =======================================================
     DELETE USER SETTINGS / RESET
     ======================================================= */

  async function handleDeleteData() {
    if (deleteDataConfirm.trim().toUpperCase() !== "DELETE") {
      return;
    }

    setIsDeletingData(true);

    setPageMessage(null);

    try {
      /*
       * Controller hiện tại của bạn có:
       *
       * DELETE /api/settings
       *
       * endpoint này xóa toàn bộ preference,
       * không xóa tài khoản users.
       *
       * Vì vậy không gọi /delete-data vì
       * endpoint đó không nằm trong controller
       * thực tế bạn đã cung cấp.
       */

      const response = await fetch(API_BASE, {
        method: "DELETE",

        credentials: "include",

        headers: {
          Accept: "application/json",
        },
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
            safeT("settings.deleteError", "Không thể xóa cài đặt."),
        );
      }

      /*
       * Reset state về mặc định.
       */

      const defaultTheme = "system";

      const defaultLanguage = "vi";

      const defaultReduceMotion = false;

      const defaultProfileVisibility = "public";

      const defaultActivityVisibility = "friends";

      const defaultContactPermission = "everyone";

      setTheme(defaultTheme);

      setLanguage(defaultLanguage);

      setReduceMotion(defaultReduceMotion);

      setProfileVisibility(defaultProfileVisibility);

      setActivityVisibility(defaultActivityVisibility);

      setContactPermission(defaultContactPermission);

      saveLocalSetting(THEME_KEY, defaultTheme);

      saveLocalSetting(LANGUAGE_KEY, defaultLanguage);

      saveLocalSetting(REDUCE_MOTION_KEY, defaultReduceMotion);

      saveLocalSetting(PROFILE_VISIBILITY_KEY, defaultProfileVisibility);

      saveLocalSetting(ACTIVITY_VISIBILITY_KEY, defaultActivityVisibility);

      saveLocalSetting(CONTACT_PERMISSION_KEY, defaultContactPermission);

      try {
        setI18nLanguage(defaultLanguage);
      } catch {
        // Ignore.
      }

      applyTheme(defaultTheme);

      setShowDeleteDataModal(false);

      setDeleteDataConfirm("");

      setPageMessage({
        type: "success",

        text:
          data.message ||
          safeT("settings.deleteSuccess", "Đã khôi phục cài đặt về mặc định."),
      });
    } catch (error) {
      setPageMessage({
        type: "error",

        text:
          error instanceof Error
            ? error.message
            : safeT("settings.deleteError", "Không thể xóa cài đặt."),
      });
    } finally {
      setIsDeletingData(false);
    }
  }

  /* =======================================================
     SECTION CHANGE
     ======================================================= */

  function handleSectionChange(sectionId) {
    setActiveSection(sectionId);

    setPageMessage(null);

    setIsMobileSidebarOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  /* =======================================================
     CLOSE MODALS
     ======================================================= */

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") {
        return;
      }

      setIsMobileSidebarOpen(false);

      if (!isDeletingData) {
        setShowDeleteDataModal(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isDeletingData]);

  /* =======================================================
     RENDER GENERAL
     ======================================================= */

  function renderGeneral() {
    const appearance = safeT("settings.appearance", "Giao diện");

    return (
      <div className="settings-content-section">
        <div className="settings-section-header">
          <div>
            <span className="settings-section-kicker">
              {safeT("settings.generalKicker", "CHUNG")}
            </span>

            <h2>{safeT("settings.generalTitle", "Giao diện & tùy chọn")}</h2>

            <p>
              {safeT(
                "settings.generalDescriptionLong",
                "Cá nhân hóa cách SportHub hiển thị và hoạt động trên thiết bị của bạn.",
              )}
            </p>
          </div>

          <SectionIcon Icon={Palette} />
        </div>

        <div className="settings-group">
          <div className="settings-group-title">{appearance}</div>

          <div className="settings-theme-grid">
            {/* SYSTEM */}

            <button
              type="button"
              className={`settings-theme-card ${
                theme === "system" ? "is-selected" : ""
              }`}
              onClick={() => handleThemeChange("system")}
            >
              <div className="settings-theme-preview settings-theme-system">
                <Monitor size={21} />
              </div>

              <div className="settings-theme-card-body">
                <strong>
                  {safeT("settings.systemTheme", "Theo hệ thống")}
                </strong>

                <span>
                  {safeT(
                    "settings.systemThemeDescription",
                    "Tự động theo cài đặt của thiết bị",
                  )}
                </span>
              </div>

              {theme === "system" && (
                <div className="settings-selected-icon">
                  <Check size={14} />
                </div>
              )}
            </button>

            {/* LIGHT */}

            <button
              type="button"
              className={`settings-theme-card ${
                theme === "light" ? "is-selected" : ""
              }`}
              onClick={() => handleThemeChange("light")}
            >
              <div className="settings-theme-preview settings-theme-light">
                <Sun size={21} />
              </div>

              <div className="settings-theme-card-body">
                <strong>{safeT("settings.lightTheme", "Sáng")}</strong>

                <span>
                  {safeT(
                    "settings.lightThemeDescription",
                    "Giao diện sáng rõ ràng",
                  )}
                </span>
              </div>

              {theme === "light" && (
                <div className="settings-selected-icon">
                  <Check size={14} />
                </div>
              )}
            </button>

            {/* DARK */}

            <button
              type="button"
              className={`settings-theme-card ${
                theme === "dark" ? "is-selected" : ""
              }`}
              onClick={() => handleThemeChange("dark")}
            >
              <div className="settings-theme-preview settings-theme-dark">
                <Moon size={21} />
              </div>

              <div className="settings-theme-card-body">
                <strong>{safeT("settings.darkTheme", "Tối")}</strong>

                <span>
                  {safeT(
                    "settings.darkThemeDescription",
                    "Dễ nhìn khi sử dụng ban đêm",
                  )}
                </span>
              </div>

              {theme === "dark" && (
                <div className="settings-selected-icon">
                  <Check size={14} />
                </div>
              )}
            </button>
          </div>
        </div>

        <div className="settings-divider" />

        {/* LANGUAGE */}

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.languageGroup", "Ngôn ngữ")}
          </div>

          <SettingRow
            title={safeT("settings.displayLanguage", "Ngôn ngữ hiển thị")}
            description={safeT(
              "settings.displayLanguageDescription",
              "Ngôn ngữ được sử dụng trong toàn bộ giao diện SportHub.",
            )}
            last
          >
            <SelectControl
              value={language}
              onChange={handleLanguageChange}
              options={[
                {
                  value: "vi",
                  label: safeT("settings.vietnamese", "Tiếng Việt"),
                },
                {
                  value: "en",
                  label: safeT("settings.english", "English"),
                },
              ]}
              ariaLabel={safeT("settings.displayLanguage", "Ngôn ngữ")}
            />
          </SettingRow>
        </div>

        <div className="settings-divider" />

        {/* DISPLAY OPTIONS */}

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.displayOptions", "Tùy chọn hiển thị")}
          </div>

          <SettingRow
            title={safeT("settings.reduceMotion", "Giảm hiệu ứng chuyển động")}
            description={safeT(
              "settings.reduceMotionDescription",
              "Giảm animation và transition để giao diện nhẹ hơn.",
            )}
            last
          >
            <ToggleSwitch
              checked={reduceMotion}
              onChange={setReduceMotion}
              label={safeT(
                "settings.reduceMotion",
                "Giảm hiệu ứng chuyển động",
              )}
            />
          </SettingRow>
        </div>

        {/* SAVE */}

        <div className="settings-save-bar">
          <div className="settings-save-info">
            <span>
              {safeT(
                "settings.savedOnDevice",
                "Thay đổi của bạn được lưu trên thiết bị.",
              )}
            </span>
          </div>

          <ActionButton
            variant="primary"
            onClick={saveGeneralSettings}
            disabled={isSavingGeneral}
            icon={isSavingGeneral ? RefreshCw : Check}
          >
            {isSavingGeneral
              ? safeT("settings.saving", "Đang lưu...")
              : safeT("settings.saveChanges", "Lưu thay đổi")}
          </ActionButton>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER PRIVACY
     ======================================================= */

  function renderPrivacy() {
    return (
      <div className="settings-content-section">
        <div className="settings-section-header">
          <div>
            <span className="settings-section-kicker">
              {safeT("settings.privacyKicker", "QUYỀN RIÊNG TƯ")}
            </span>

            <h2>
              {safeT("settings.privacyTitle", "Kiểm soát quyền riêng tư")}
            </h2>

            <p>
              {safeT(
                "settings.privacyDescriptionLong",
                "Kiểm soát những gì người khác có thể nhìn thấy về bạn trong cộng đồng SportHub.",
              )}
            </p>
          </div>

          <SectionIcon Icon={Eye} />
        </div>

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.profile", "Hồ sơ")}
          </div>

          <SettingRow
            title={safeT("settings.profileVisibility", "Hiển thị hồ sơ")}
            description={safeT(
              "settings.profileVisibilityDescription",
              "Ai có thể xem hồ sơ và thông tin công khai của bạn?",
            )}
          >
            <SelectControl
              value={profileVisibility}
              onChange={setProfileVisibility}
              options={[
                {
                  value: "public",
                  label: safeT("settings.everyone", "Mọi người"),
                },
                {
                  value: "friends",
                  label: safeT("settings.friends", "Bạn bè"),
                },
                {
                  value: "private",
                  label: safeT("settings.onlyMe", "Chỉ mình tôi"),
                },
              ]}
              ariaLabel={safeT("settings.profileVisibility", "Hiển thị hồ sơ")}
            />
          </SettingRow>

          <SettingRow
            title={safeT("settings.activityVisibility", "Hiển thị hoạt động")}
            description={safeT(
              "settings.activityVisibilityDescription",
              "Kiểm soát ai có thể xem hoạt động thể thao của bạn.",
            )}
          >
            <SelectControl
              value={activityVisibility}
              onChange={setActivityVisibility}
              options={[
                {
                  value: "public",
                  label: safeT("settings.everyone", "Mọi người"),
                },
                {
                  value: "friends",
                  label: safeT("settings.friends", "Bạn bè"),
                },
                {
                  value: "private",
                  label: safeT("settings.onlyMe", "Chỉ mình tôi"),
                },
              ]}
              ariaLabel={safeT(
                "settings.activityVisibility",
                "Hiển thị hoạt động",
              )}
            />
          </SettingRow>

          <SettingRow
            title={safeT("settings.contactPermission", "Quyền liên hệ")}
            description={safeT(
              "settings.contactPermissionDescription",
              "Ai có thể gửi lời mời kết nối hoặc liên hệ với bạn?",
            )}
            last
          >
            <SelectControl
              value={contactPermission}
              onChange={setContactPermission}
              options={[
                {
                  value: "everyone",
                  label: safeT("settings.everyone", "Mọi người"),
                },
                {
                  value: "friends",
                  label: safeT("settings.friends", "Bạn bè"),
                },
                {
                  value: "nobody",
                  label: safeT("settings.nobody", "Không ai"),
                },
              ]}
              ariaLabel={safeT("settings.contactPermission", "Quyền liên hệ")}
            />
          </SettingRow>
        </div>

        <div className="settings-divider" />

        <div className="settings-privacy-card">
          <div className="settings-privacy-card-icon">
            <ShieldCheck size={20} />
          </div>

          <div>
            <h3>
              {safeT("settings.privacyYourData", "Quyền riêng tư của bạn")}
            </h3>

            <p>
              {safeT(
                "settings.privacyYourDataDescription",
                "SportHub chỉ sử dụng các thiết lập này để kiểm soát trải nghiệm hiển thị và kết nối trong hệ thống.",
              )}
            </p>
          </div>
        </div>

        <div className="settings-save-bar">
          <div className="settings-save-info">
            <span>
              {safeT(
                "settings.savePrivacy",
                "Lưu để áp dụng quyền riêng tư mới.",
              )}
            </span>
          </div>

          <ActionButton
            variant="primary"
            onClick={savePrivacySettings}
            disabled={isSavingPrivacy}
            icon={isSavingPrivacy ? RefreshCw : Check}
          >
            {isSavingPrivacy
              ? safeT("settings.saving", "Đang lưu...")
              : safeT("settings.saveChanges", "Lưu thay đổi")}
          </ActionButton>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER SECURITY
     ======================================================= */

  function renderSecurity() {
    return (
      <div className="settings-content-section">
        <div className="settings-section-header">
          <div>
            <span className="settings-section-kicker">
              {safeT("settings.securityKicker", "BẢO MẬT")}
            </span>

            <h2>{safeT("settings.securityTitle", "Bảo mật tài khoản")}</h2>

            <p>
              {safeT(
                "settings.securityDescriptionLong",
                "Kiểm soát các phiên đăng nhập và bảo vệ tài khoản SportHub.",
              )}
            </p>
          </div>

          <SectionIcon Icon={ShieldCheck} />
        </div>

        {/* SESSIONS */}

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.loginSessions", "Phiên đăng nhập")}
          </div>

          {isLoadingSessions ? (
            <div className="settings-loading-inline">
              <RefreshCw size={17} className="settings-spin" />

              <span>
                {safeT(
                  "settings.checkingSessions",
                  "Đang kiểm tra phiên đăng nhập...",
                )}
              </span>
            </div>
          ) : sessions.length > 0 ? (
            <div className="settings-session-list">
              {sessions.map((session, index) => {
                const current = Boolean(session.current ?? session.is_current);

                const key =
                  session.session_id || session.id || `session-${index}`;

                const device =
                  session.device ||
                  safeT("settings.currentDevice", "Thiết bị hiện tại");

                const browser =
                  session.browser || safeT("settings.active", "Đang hoạt động");

                const location = session.location || session.ip_address || "";

                return (
                  <div className="settings-session-item" key={key}>
                    <div className="settings-session-device">
                      {String(device).toLowerCase().includes("mobile") ? (
                        <Smartphone size={19} />
                      ) : (
                        <Monitor size={19} />
                      )}
                    </div>

                    <div className="settings-session-info">
                      <strong>{device}</strong>

                      <span>{browser}</span>

                      {location && <small>{location}</small>}
                    </div>

                    {current && (
                      <span className="settings-current-badge">
                        {safeT("settings.current", "Đang dùng")}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="settings-empty-state">
              {safeT("settings.noSessions", "Chưa có dữ liệu phiên đăng nhập.")}
            </div>
          )}
        </div>

        <div className="settings-divider" />

        {/* ACCOUNT */}

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.account", "Tài khoản")}
          </div>

          <SettingRow
            title={safeT("settings.accountVerification", "Xác thực tài khoản")}
            description={safeT(
              "settings.accountVerificationDescription",
              "Kiểm tra trạng thái xác thực email và phương thức đăng nhập.",
            )}
          >
            <div className="settings-verification-status">
              <CheckCircle2 size={16} />

              <span>{safeT("settings.activeStatus", "Đang hoạt động")}</span>
            </div>
          </SettingRow>

          <SettingRow
            title={safeT("settings.logoutAll", "Đăng xuất tất cả thiết bị")}
            description={safeT(
              "settings.logoutAllDescription",
              "Đăng xuất khỏi các phiên đăng nhập khác ngoài thiết bị hiện tại.",
            )}
            last
          >
            <ActionButton
              onClick={handleLogoutAll}
              disabled={isLoggingOutAll}
              icon={isLoggingOutAll ? RefreshCw : LogOut}
            >
              {isLoggingOutAll
                ? safeT("settings.processing", "Đang xử lý...")
                : safeT("settings.logoutAllButton", "Đăng xuất tất cả")}
            </ActionButton>
          </SettingRow>
        </div>

        <div className="settings-security-tip">
          <div className="settings-security-tip-icon">
            <Lock size={18} />
          </div>

          <div>
            <strong>{safeT("settings.securityTip", "Mẹo bảo mật")}</strong>

            <p>
              {safeT(
                "settings.securityTipDescription",
                "Không chia sẻ mật khẩu hoặc mã xác thực tài khoản cho bất kỳ ai.",
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER DATA
     ======================================================= */

  function renderData() {
    return (
      <div className="settings-content-section">
        <div className="settings-section-header">
          <div>
            <span className="settings-section-kicker">
              {safeT("settings.dataKicker", "DỮ LIỆU & QUYỀN")}
            </span>

            <h2>{safeT("settings.dataTitle", "Dữ liệu của bạn")}</h2>

            <p>
              {safeT(
                "settings.dataDescriptionLong",
                "Xem, tải xuống và quản lý dữ liệu được lưu trong tài khoản SportHub.",
              )}
            </p>
          </div>

          <SectionIcon Icon={Database} />
        </div>

        <div className="settings-group">
          <div className="settings-group-title">
            {safeT("settings.dataRights", "Quyền dữ liệu")}
          </div>

          <SettingRow
            title={safeT("settings.downloadData", "Tải dữ liệu tài khoản")}
            description={safeT(
              "settings.downloadDataDescription",
              "Nhận bản sao dữ liệu tài khoản và thông tin liên quan.",
            )}
          >
            <ActionButton
              onClick={handleExportData}
              disabled={isExporting}
              icon={isExporting ? RefreshCw : Download}
            >
              {isExporting
                ? safeT("settings.preparing", "Đang chuẩn bị...")
                : safeT("settings.download", "Tải dữ liệu")}
            </ActionButton>
          </SettingRow>

          <SettingRow
            title={safeT("settings.deleteHistory", "Xóa lịch sử")}
            description={safeT(
              "settings.deleteHistoryDescription",
              "Xóa những dữ liệu lịch sử có thể được xử lý bởi hệ thống.",
            )}
            last
          >
            <ActionButton
              onClick={handleClearHistory}
              disabled={isClearingHistory}
              icon={isClearingHistory ? RefreshCw : Trash2}
            >
              {isClearingHistory
                ? safeT("settings.deleting", "Đang xóa...")
                : safeT("settings.deleteHistory", "Xóa lịch sử")}
            </ActionButton>
          </SettingRow>
        </div>

        <div className="settings-divider" />

        {/* DANGER ZONE */}

        <div className="settings-danger-zone">
          <div className="settings-danger-header">
            <div className="settings-danger-icon">
              <AlertTriangle size={19} />
            </div>

            <div>
              <h3>
                {safeT("settings.sensitiveData", "Khu vực dữ liệu nhạy cảm")}
              </h3>

              <p>
                {safeT(
                  "settings.sensitiveDataDescription",
                  "Những hành động dưới đây có thể ảnh hưởng đến dữ liệu tài khoản và không phải lúc nào cũng có thể hoàn tác.",
                )}
              </p>
            </div>
          </div>

          <div className="settings-danger-action">
            <div>
              <strong>
                {safeT(
                  "settings.manageAccountData",
                  "Quản lý dữ liệu tài khoản",
                )}
              </strong>

              <span>
                {safeT(
                  "settings.manageAccountDataDescription",
                  "Yêu cầu xử lý hoặc xóa dữ liệu theo chính sách của SportHub.",
                )}
              </span>
            </div>

            <ActionButton
              variant="danger"
              onClick={() => setShowDeleteDataModal(true)}
              icon={Trash2}
            >
              {safeT("settings.manageData", "Quản lý dữ liệu")}
            </ActionButton>
          </div>
        </div>

        <div className="settings-data-note">
          <CircleHelp size={17} />

          <span>
            {safeT(
              "settings.dataNote",
              "Các dữ liệu giao dịch, đơn hàng, đặt sân hoặc dữ liệu bắt buộc theo nghiệp vụ có thể không được xóa ngay lập tức.",
            )}
          </span>
        </div>
      </div>
    );
  }

  /* =======================================================
     ACTIVE CONTENT
     ======================================================= */

  function renderActiveSection() {
    switch (activeSection) {
      case "privacy":
        return renderPrivacy();

      case "security":
        return renderSecurity();

      case "data":
        return renderData();

      case "general":
      default:
        return renderGeneral();
    }
  }

  /* =======================================================
     PAGE TEXT
     ======================================================= */

  const pageTitle = safeT("settings.title", "Cài đặt");

  const pageDescription = safeT(
    "settings.pageDescription",
    "Quản lý trải nghiệm, quyền riêng tư, bảo mật và dữ liệu tài khoản của bạn.",
  );

  /* =======================================================
     RENDER
     ======================================================= */

  return (
    <>
      <Header />

      <main className="settings-page">
        {/* =================================================
            PAGE HEADER
        ================================================= */}

        <section className="settings-page-header">
          <div>
            <span className="settings-page-eyebrow">
              {safeT("settings.accountKicker", "TÀI KHOẢN SPORTHUB")}
            </span>

            <h1>{pageTitle}</h1>

            <p>{pageDescription}</p>
          </div>
        </section>

        {/* =================================================
            MOBILE SECTION SELECTOR
        ================================================= */}

        <button
          type="button"
          className="settings-mobile-section-button"
          onClick={() => setIsMobileSidebarOpen(true)}
        >
          <div>
            <strong>
              {activeSectionMeta ? getSectionLabel(activeSectionMeta) : ""}
            </strong>

            <span>
              {activeSectionMeta
                ? getSectionDescription(activeSectionMeta)
                : ""}
            </span>
          </div>

          <ChevronDown size={19} />
        </button>

        {/* =================================================
            LAYOUT
        ================================================= */}

        <div className="settings-layout">
          {/* ===============================================
              SIDEBAR
          ================================================ */}

          <aside
            className={`settings-sidebar ${
              isMobileSidebarOpen ? "is-open" : ""
            }`}
          >
            <div className="settings-sidebar-header">
              <div>
                <span>
                  {safeT("settings.sidebarKicker", "CÀI ĐẶT TÀI KHOẢN")}
                </span>

                <strong>{safeT("settings.sidebarTitle", "Tùy chọn")}</strong>
              </div>

              <button
                type="button"
                className="settings-sidebar-close"
                onClick={() => setIsMobileSidebarOpen(false)}
                aria-label={safeT("settings.close", "Đóng")}
              >
                <X size={18} />
              </button>
            </div>

            <nav className="settings-nav">
              {SECTIONS.map((section) => {
                const Icon = section.icon;

                const isActive = activeSection === section.id;

                return (
                  <button
                    type="button"
                    key={section.id}
                    className={`settings-nav-item ${
                      isActive ? "is-active" : ""
                    }`}
                    onClick={() => handleSectionChange(section.id)}
                  >
                    <div className="settings-nav-icon">
                      <Icon size={18} strokeWidth={2} />
                    </div>

                    <div className="settings-nav-text">
                      <strong>{getSectionLabel(section)}</strong>

                      <span>{getSectionDescription(section)}</span>
                    </div>

                    <ChevronRight size={16} className="settings-nav-arrow" />
                  </button>
                );
              })}
            </nav>

            <div className="settings-sidebar-footer">
              <CircleHelp size={17} />

              <span>
                {safeT("settings.needHelp", "Cần hỗ trợ?")}{" "}
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/about";
                  }}
                >
                  {safeT("settings.contactZosan", "Liên hệ SportHub")}
                </button>
              </span>
            </div>
          </aside>

          {/* ===============================================
              MOBILE BACKDROP
          ================================================ */}

          {isMobileSidebarOpen && (
            <button
              type="button"
              className="settings-sidebar-backdrop"
              aria-label={safeT("settings.close", "Đóng menu")}
              onClick={() => setIsMobileSidebarOpen(false)}
            />
          )}

          {/* ===============================================
              CONTENT
          ================================================ */}

          <section className="settings-content-card">
            {pageMessage && (
              <div
                className={`settings-message ${
                  pageMessage.type === "success" ? "is-success" : "is-error"
                }`}
              >
                {pageMessage.type === "success" ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <X size={17} />
                )}

                <span>{pageMessage.text}</span>
              </div>
            )}

            {renderActiveSection()}
          </section>
        </div>
      </main>

      {/* ===================================================
          DELETE SETTINGS MODAL
      ==================================================== */}

      {showDeleteDataModal && (
        <div
          className="settings-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isDeletingData) {
              setShowDeleteDataModal(false);

              setDeleteDataConfirm("");
            }
          }}
        >
          <div
            className="settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-delete-title"
          >
            <button
              type="button"
              className="settings-modal-close"
              onClick={() => {
                if (!isDeletingData) {
                  setShowDeleteDataModal(false);

                  setDeleteDataConfirm("");
                }
              }}
              disabled={isDeletingData}
              aria-label={safeT("settings.close", "Đóng")}
            >
              <X size={18} />
            </button>

            <div className="settings-modal-icon">
              <AlertTriangle size={23} />
            </div>

            <h2 id="settings-delete-title">
              {safeT("settings.manageData", "Quản lý dữ liệu")}
            </h2>

            <p>
              {safeT(
                "settings.deleteWarning",
                "Đây là thao tác nhạy cảm. Hãy xác nhận đúng yêu cầu trước khi tiếp tục.",
              )}
            </p>

            <div className="settings-modal-warning">
              <strong>{safeT("settings.warning", "Lưu ý")}</strong>

              <span>
                {safeT(
                  "settings.deleteDataWarning",
                  "Thao tác này trong phiên bản hiện tại chỉ khôi phục các cài đặt tài khoản về mặc định.",
                )}
              </span>
            </div>

            <label
              className="settings-modal-label"
              htmlFor="settings-delete-confirm"
            >
              {safeT("settings.typeDelete", "Nhập")} <strong>DELETE</strong>{" "}
              {safeT("settings.toConfirm", "để xác nhận")}
            </label>

            <input
              id="settings-delete-confirm"
              className="settings-modal-input"
              type="text"
              value={deleteDataConfirm}
              onChange={(event) => setDeleteDataConfirm(event.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              disabled={isDeletingData}
            />

            <div className="settings-modal-actions">
              <button
                type="button"
                className="settings-modal-cancel"
                onClick={() => {
                  if (!isDeletingData) {
                    setShowDeleteDataModal(false);

                    setDeleteDataConfirm("");
                  }
                }}
                disabled={isDeletingData}
              >
                {safeT("settings.cancel", "Hủy")}
              </button>

              <button
                type="button"
                className="settings-modal-danger"
                onClick={handleDeleteData}
                disabled={
                  isDeletingData ||
                  deleteDataConfirm.trim().toUpperCase() !== "DELETE"
                }
              >
                {isDeletingData
                  ? safeT("settings.processing", "Đang xử lý...")
                  : safeT("settings.confirm", "Xác nhận")}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
      <ChatBox />
    </>
  );
}
