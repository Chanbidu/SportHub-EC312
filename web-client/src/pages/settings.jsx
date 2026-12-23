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

import { setLanguage as setI18nLanguage, useLanguage } from "../i18n";

import Header from "./components/header.jsx";
import AccountSelect from "./components/AccountSelect.jsx";
import { applyTheme } from "../layout/admin-locale.js";
import { createSettingsClient, normalizeSettings, normalizeSettingsSessions, normalizeClearedHistory, validSettingsExport, settingsErrorText } from "./settings-client.js";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";

import "./style/settings.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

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

function createAccountError(vi, en) {
  const error = new Error(vi);
  error.message_en = en;
  return error;
}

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

function SelectControl({ value, onChange, options, disabled = false, ariaLabel }) {
  return <div className="settings-select-wrapper"><AccountSelect value={value} onChange={event => onChange(event.target.value)} disabled={disabled} aria-label={ariaLabel} className="settings-select">{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</AccountSelect></div>;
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
  const { language, locale, t, tr } = useLanguage();
  const [activeSection, setActiveSection] = useState("general");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(() => readStoredValue(THEME_KEY, "system"));
  const [reduceMotion, setReduceMotion] = useState(() => readStoredBoolean(REDUCE_MOTION_KEY));
  const [profileVisibility, setProfileVisibility] = useState("public");
  const [activityVisibility, setActivityVisibility] = useState("friends");
  const [contactPermission, setContactPermission] = useState("friends");
  const [sessions, setSessions] = useState([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [sessionError, setSessionError] = useState(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [account, setAccount] = useState(null);
  const [capabilities, setCapabilities] = useState({});
  const [busyAction, setBusyAction] = useState("");
  const [showDeleteDataModal, setShowDeleteDataModal] = useState(false);
  const [deleteDataConfirm, setDeleteDataConfirm] = useState("");
  const [pageMessage, setPageMessage] = useState(null);
  const [client] = useState(createSettingsClient);
  const mounted = useRef(false);
  const actionLock = useRef(false);
  const controllers = useRef(new Set());
  const loadSequence = useRef(0);
  const sessionSequence = useRef(0);
  const localRevision = useRef(0);
  const authEpoch = useRef(0);
  const resetDialog = useRef(null);
  const activeSectionMeta = useMemo(() => SECTIONS.find(section => section.id === activeSection), [activeSection]);
  const isSavingGeneral = busyAction === "general";
  const isSavingPrivacy = busyAction === "privacy";
  const isLoggingOutAll = busyAction === "logout";
  const isExporting = busyAction === "export";
  const isClearingHistory = busyAction === "history";
  const isDeletingData = busyAction === "reset";
  const controlsDisabled = isLoadingSettings || Boolean(loadError) || Boolean(busyAction);
  const say = tr;
  const safeT = (key, fallback = "") => {
    try {
      const value = t(key, fallback);
      if (value !== undefined && value !== null && value !== key) {
        return value;
      }
    } catch {
      // Use fallback.
    }
    return fallback;
  };
  const getSectionLabel = section => safeT(`settings.${section.key}`, section.id);
  const getSectionDescription = section => safeT(`settings.${section.key}Description`, "");

  const request = useCallback(async (path = "", options = {}) => {
    const controller = new AbortController();
    controllers.current.add(controller);
    const timeout = window.setTimeout(() => controller.abort(), path.includes("export") ? 60000 : 30000);
    try {
      const epoch = authEpoch.current;
      const payload = await client.request(path, { ...options, signal: controller.signal });
      if (epoch !== authEpoch.current) throw new DOMException("Account changed", "AbortError");
      return payload;
    }
    finally { window.clearTimeout(timeout); controllers.current.delete(controller); }
  }, [client]);

  const applySaved = useCallback((saved, includeGeneral = true, includePrivacy = true) => {
    const settings = normalizeSettings(saved);
    if (!settings) throw createAccountError("Máy chủ trả về cài đặt không hợp lệ.", "The server returned invalid saved settings.");
    if (includeGeneral) {
      setTheme(settings.theme); setReduceMotion(settings.reduce_motion);
      applyTheme(settings.theme); setI18nLanguage(settings.language);
      saveLocalSetting(REDUCE_MOTION_KEY, settings.reduce_motion);
      document.documentElement.classList.toggle("reduce-motion", settings.reduce_motion);
      window.dispatchEvent(new CustomEvent("zosan:preferences-change"));
    }
    if (includePrivacy) {
      setProfileVisibility(settings.profile_visibility); setActivityVisibility(settings.activity_visibility); setContactPermission(settings.contact_permission);
      saveLocalSetting(PROFILE_VISIBILITY_KEY, settings.profile_visibility);
      saveLocalSetting(ACTIVITY_VISIBILITY_KEY, settings.activity_visibility);
      saveLocalSetting(CONTACT_PERMISSION_KEY, settings.contact_permission);
    }
    return settings;
  }, []);

  const loadSettings = useCallback(async () => {
    const sequence = ++loadSequence.current;
    const revision = localRevision.current;
    setIsLoadingSettings(true); setLoadError(null);
    try {
      const payload = await request();
      if (!mounted.current || sequence !== loadSequence.current) return;
      applySaved(payload.data.settings, revision === localRevision.current);
      setAccount(payload.data.account || null); setCapabilities(payload.data.capabilities || {});
    } catch (error) {
      if (mounted.current && sequence === loadSequence.current) { setLoadError(error); setAccount(null); }
    } finally { if (mounted.current && sequence === loadSequence.current) setIsLoadingSettings(false); }
  }, [request, applySaved]);

  useEffect(() => {
    mounted.current = true;
    const activeControllers = controllers.current;
    return () => { mounted.current = false; activeControllers.forEach(controller => controller.abort()); };
  }, []);
  useEffect(() => { loadSettings(); }, [loadSettings]);
  useEffect(() => {
    const syncLanguage = () => { localRevision.current++; };
    const syncTheme = () => { localRevision.current++; setTheme(readStoredValue(THEME_KEY, "system")); };
    const syncStorage = event => { if (event.key === LANGUAGE_KEY || event.key === null) syncLanguage(); if (event.key === THEME_KEY || event.key === null) syncTheme(); };
    const authChanged = () => {
      authEpoch.current++; controllers.current.forEach(controller => controller.abort()); client.reset();
      ++sessionSequence.current; setSessions([]); setAccount(null); setPageMessage(null); setShowDeleteDataModal(false); loadSettings();
    };
    window.addEventListener(LANGUAGE_EVENT, syncLanguage);
    window.addEventListener("zosan:theme-change", syncTheme);
    window.addEventListener("storage", syncStorage);
    window.addEventListener("zosan:auth-change", authChanged);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, syncLanguage); window.removeEventListener("zosan:theme-change", syncTheme);
      window.removeEventListener("storage", syncStorage); window.removeEventListener("zosan:auth-change", authChanged);
    };
  }, [client, loadSettings]);
  useEffect(() => { document.title = `${safeT("settings.title", tr("Cài đặt", "Settings"))} - SportHub`; }, [language]);

  const reportError = error => {
    if (!mounted.current) return;
    setPageMessage({ type: "error", error });
    if ([401, 403].includes(error?.status)) setLoadError(error);
  };
  async function perform(action, operation) {
    if (actionLock.current || isLoadingSettings || loadError) return;
    actionLock.current = true; setBusyAction(action); setPageMessage(null);
    const epoch = authEpoch.current;
    try { await operation(); } catch (error) { if (epoch === authEpoch.current) reportError(error); }
    finally { actionLock.current = false; if (mounted.current) setBusyAction(""); }
  }
  const savedMessage = () => { if (mounted.current) setPageMessage({ type: "success", vi: "Cài đặt đã được lưu vào tài khoản.", en: "Settings saved to your account." }); };
  async function handleLanguageChange(next) {
    if (!normalizeLanguage(next) || controlsDisabled || actionLock.current) return;
    const previous = language;
    await perform("general", async () => {
      localRevision.current++; setI18nLanguage(next);
      try {
        const payload = await request("", { method: "PATCH", body: { language: next } });
        if (mounted.current) {
          const saved = normalizeSettings(payload.data.settings); if (!saved) throw createAccountError("Cài đặt phản hồi không hợp lệ.", "Invalid saved settings.");
          setI18nLanguage(saved.language); savedMessage();
        }
      } catch (err) {
        if (mounted.current) {
          setI18nLanguage(previous);
        }
        throw err;
      }
    });
  }
  async function handleThemeChange(next) {
    if (!["light", "dark", "system"].includes(next) || controlsDisabled || actionLock.current) return;
    const previous = theme;
    await perform("general", async () => {
      localRevision.current++; setTheme(next); applyTheme(next);
      try {
        const payload = await request("", { method: "PATCH", body: { theme: next } });
        if (mounted.current) {
          const saved = normalizeSettings(payload.data.settings); if (!saved) throw createAccountError("Cài đặt phản hồi không hợp lệ.", "Invalid saved settings.");
          setTheme(saved.theme); applyTheme(saved.theme); savedMessage();
        }
      } catch (err) {
        if (mounted.current) {
          setTheme(previous); applyTheme(previous);
        }
        throw err;
      }
    });
  }
  const changeReduceMotion = next => {
    if (controlsDisabled) return;
    localRevision.current++; setReduceMotion(next); saveLocalSetting(REDUCE_MOTION_KEY, next);
    document.documentElement.classList.toggle("reduce-motion", next);
    window.dispatchEvent(new CustomEvent("zosan:preferences-change"));
  };
  async function saveGeneralSettings() {
    await perform("general", async () => {
      const payload = await request("", { method: "PUT", body: { theme, language, reduce_motion: reduceMotion } });
      if (mounted.current) { applySaved(payload.data.settings, true, false); savedMessage(); }
    });
  }
  async function savePrivacySettings() {
    await perform("privacy", async () => {
      const payload = await request("", { method: "PUT", body: { profile_visibility: profileVisibility, activity_visibility: activityVisibility, contact_permission: contactPermission } });
      if (mounted.current) { applySaved(payload.data.settings, false, true); savedMessage(); }
    });
  }

  const loadSessions = useCallback(async () => {
    const sequence = ++sessionSequence.current;
    setIsLoadingSessions(true); setSessionError(null);
    try {
      const payload = await request("/sessions");
      const normalized = normalizeSettingsSessions(payload.data.sessions);
      if (!normalized) throw createAccountError("Danh sách phiên đăng nhập không hợp lệ.", "The session list could not be read.");
      if (mounted.current && sequence === sessionSequence.current) setSessions(normalized);
    } catch (error) {
      if (mounted.current && sequence === sessionSequence.current) { setSessions([]); setSessionError(error); }
    } finally { if (mounted.current && sequence === sessionSequence.current) setIsLoadingSessions(false); }
  }, [request]);
  useEffect(() => { if (activeSection === "security" && !isLoadingSettings && !loadError) loadSessions(); }, [activeSection, isLoadingSettings, loadError, loadSessions]);
  async function handleLogoutAll() {
    if (controlsDisabled || !window.confirm(say("Đăng xuất tất cả thiết bị, bao gồm thiết bị này?", "Log out all devices, including this device?"))) return;
    await perform("logout", async () => {
      await request("/logout-all", { method: "POST" });
      client.reset(); window.dispatchEvent(new CustomEvent("zosan:auth-change", { detail: { user: null } }));
      window.location.assign("/");
    });
  }
  async function handleExportData() {
    await perform("export", async () => {
      const payload = await request("/data/export", { method: "POST" });
      const exported = payload.data.export;
      if (!validSettingsExport(exported)) throw createAccountError("Bản sao dữ liệu chưa hợp lệ.", "The account export is invalid.");
      if (!mounted.current) return;
      downloadBlob(new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" }), "sporthub-account-data.json");
      setPageMessage({ type: "success", vi: "Đã tải bản sao dữ liệu tài khoản.", en: "Your account data copy has been downloaded." });
    });
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function handleClearHistory() {
    if (controlsDisabled || !window.confirm(say("Xóa nhật ký hoạt động của tài khoản? Đơn hàng, đặt sân và thanh toán vẫn được giữ.", "Delete your account activity log? Orders, court bookings and payments will be kept."))) return;
    await perform("history", async () => {
      const payload = await request("/data/delete-history", { method: "POST", body: { type: "all" } });
      const count = normalizeClearedHistory(payload.data);
      if (count === null) throw createAccountError("Nhật ký chưa được xác nhận đã xóa. Vui lòng kiểm tra lại.", "The activity log deletion was not confirmed. Please check again.");
      if (mounted.current) setPageMessage({ type: "success", vi: `Đã xóa ${count} mục nhật ký hoạt động.`, en: `Deleted ${count} activity log entries.` });
    });
  }
  async function handleDeleteData() {
    if (deleteDataConfirm.trim().toUpperCase() !== "DELETE") return;
    await perform("reset", async () => {
      const payload = await request("", { method: "DELETE", body: { confirmation: "DELETE" } });
      if (!mounted.current) return;
      applySaved(payload.data.settings); setShowDeleteDataModal(false); setDeleteDataConfirm("");
      setPageMessage({ type: "success", vi: "Đã khôi phục cài đặt tài khoản về mặc định.", en: "Account settings restored to their defaults." });
    });
  }
  function handleSectionChange(sectionId) {
    setActiveSection(sectionId); setPageMessage(null); setIsMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }
  useEffect(() => {
    if (!showDeleteDataModal) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    resetDialog.current?.querySelector("input")?.focus();
    const keyboard = event => {
      if (event.key === "Escape" && !actionLock.current) { event.preventDefault(); setShowDeleteDataModal(false); setDeleteDataConfirm(""); }
      if (event.key !== "Tab") return;
      const controls = [...resetDialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
      if (!controls.length) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener("keydown", keyboard);
    return () => { document.removeEventListener("keydown", keyboard); document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, [showDeleteDataModal]);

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
              disabled={controlsDisabled}
              aria-pressed={theme === "system"}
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
              disabled={controlsDisabled}
              aria-pressed={theme === "light"}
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
              disabled={controlsDisabled}
              aria-pressed={theme === "dark"}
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
              disabled={controlsDisabled}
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
              onChange={changeReduceMotion}
              disabled={controlsDisabled}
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
              {say(
                "Thay đổi của bạn được đồng bộ với tài khoản SportHub.",
                "Your changes are synced with your SportHub account.",
              )}
            </span>
          </div>

          <ActionButton
            variant="primary"
            onClick={saveGeneralSettings}
            disabled={controlsDisabled}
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
              disabled={controlsDisabled}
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
              disabled={controlsDisabled}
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
              disabled={controlsDisabled}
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
              {say("Các lựa chọn này được lưu vào tài khoản. Hồ sơ hiện chỉ dành cho chính bạn; SportHub chưa có hồ sơ công khai, danh sách bạn bè hoặc lời mời liên hệ để áp dụng các giới hạn này.", "These choices are saved to your account. Profiles are currently visible only to their owner; SportHub does not yet offer public profiles, a friends list or contact requests to apply these limits to.")}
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
            disabled={controlsDisabled}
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
          <div className="settings-session-heading">
            <div className="settings-group-title">{safeT("settings.loginSessions", "Phiên đăng nhập")}</div>
            <ActionButton onClick={loadSessions} disabled={controlsDisabled || isLoadingSessions} icon={isLoadingSessions ? RefreshCw : undefined}>{say("Làm mới", "Refresh")}</ActionButton>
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
          ) : sessionError ? (
            <div className="settings-inline-status" role="alert"><span>{settingsErrorText(sessionError, language)}</span><ActionButton onClick={loadSessions} disabled={controlsDisabled}>{say("Thử lại", "Retry")}</ActionButton></div>
          ) : sessions.length > 0 ? (
            <div className="settings-session-list">
              {sessions.map((session, index) => {
                const current = session.is_current;

                const key =
                  session.session_id || session.id || `session-${index}`;

                const device =
                  session.device ||
                  (current ? safeT("settings.currentDevice", "Thiết bị hiện tại") : say("Thiết bị chưa rõ", "Unknown device"));

                const browser =
                  session.browser || say("Chưa có thông tin trình duyệt", "Browser information unavailable");

                const location = session.location || session.ip_address || "";
                const lastActiveDate = session.last_activity_at ? new Date(session.last_activity_at) : null;
                const lastActiveText = lastActiveDate && !Number.isNaN(lastActiveDate.getTime())
                  ? lastActiveDate.toLocaleString(locale, {
                      timeZone: "Asia/Ho_Chi_Minh",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "";

                return (
                  <div className="settings-session-item" key={key}>
                    <div className="settings-session-device">
                      {['mobile', 'tablet'].includes(session.device_type) || String(device).toLowerCase().includes("mobile") ? (
                        <Smartphone size={19} />
                      ) : (
                        <Monitor size={19} />
                      )}
                    </div>

                    <div className="settings-session-info">
                      <strong>{device}</strong>

                      <span>{browser}</span>

                      {(location || lastActiveText) && (
                        <small>
                          {[location, lastActiveText ? `${say("Hoạt động gần nhất", "Last active")}: ${lastActiveText}` : ""].filter(Boolean).join(" · ")}
                        </small>
                      )}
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
              {account?.is_verified === true || Number(account?.is_verified) === 1 || account?.email_verified === true ? <CheckCircle2 size={16} /> : <CircleHelp size={16} />}
              <span>{account ? (account.is_verified === true || Number(account.is_verified) === 1 || account.email_verified === true ? say("Email đã xác thực", "Email verified") : say("Email chưa xác thực", "Email not verified")) : say("Chưa có thông tin xác thực", "Verification information unavailable")}</span>
              {account && <small>{account.has_google ? (account.has_password ? "Google · " + say("Mật khẩu", "Password") : "Google") : account.has_password ? say("Mật khẩu", "Password") : account.auth_provider || "—"}</small>}
            </div>
          </SettingRow>

          <SettingRow
            title={safeT("settings.logoutAll", "Đăng xuất tất cả thiết bị")}
            description={safeT(
              "settings.logoutAllDescriptionCurrent",
              say("Đăng xuất tất cả thiết bị, bao gồm thiết bị hiện tại. Bạn cần đăng nhập lại để tiếp tục.", "Log out all devices, including this device. You will need to sign in again."),
            )}
            last
          >
            <ActionButton
              onClick={handleLogoutAll}
              disabled={controlsDisabled}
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
              disabled={controlsDisabled}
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
              "settings.deleteActivityHistoryDescription",
              say("Xóa nhật ký hoạt động của tài khoản. Đơn hàng, đặt sân và thanh toán vẫn được giữ.", "Delete your account activity log. Orders, bookings and payments are kept."),
            )}
            last
          >
            <ActionButton
              onClick={handleClearHistory}
              disabled={controlsDisabled || capabilities.delete_history !== true}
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
                  "settings.resetPreferencesTitle",
                  say("Khôi phục cài đặt", "Reset settings"),
                )}
              </strong>

              <span>
                {safeT(
                  "settings.resetPreferencesDescription",
                  say("Đưa giao diện, ngôn ngữ và lựa chọn riêng tư về mặc định. Không xóa tài khoản hoặc giao dịch.", "Restore appearance, language and privacy preferences to their defaults. Your account and transactions are kept."),
                )}
              </span>
            </div>

            <ActionButton
              variant="danger"
              onClick={() => { setDeleteDataConfirm(""); setShowDeleteDataModal(true); }}
              disabled={controlsDisabled}
              icon={Trash2}
            >
              {say("Khôi phục cài đặt", "Reset settings")}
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
            {isLoadingSettings && <div className="settings-inline-status" role="status"><RefreshCw size={17} className="settings-spin" />{say("Đang tải cài đặt tài khoản…", "Loading account settings…")}</div>}
            {loadError && <div className="settings-inline-status is-error" role="alert"><span>{settingsErrorText(loadError, language)}</span><ActionButton onClick={() => { if (loadError.status === 401) window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } })); else loadSettings(); }}>{loadError.status === 401 ? say("Đăng nhập", "Sign in") : say("Thử lại", "Retry")}</ActionButton></div>}
            {pageMessage && (
              <div
                role={pageMessage.type === "success" ? "status" : "alert"}
                className={`settings-message ${
                  pageMessage.type === "success" ? "is-success" : "is-error"
                }`}
              >
                {pageMessage.type === "success" ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <X size={17} />
                )}

                <span>
                  {pageMessage.type === "error"
                    ? settingsErrorText(pageMessage.error, language)
                    : tr(pageMessage.vi, pageMessage.en)}
                </span>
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
            ref={resetDialog}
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
              {say("Khôi phục cài đặt", "Reset settings")}
            </h2>

            <p>
              {say(
                "Đây là thao tác nhạy cảm. Hãy xác nhận đúng yêu cầu trước khi tiếp tục.",
                "This is a sensitive action. Please confirm carefully before continuing.",
              )}
            </p>

            <div className="settings-modal-warning">
              <strong>{say("Lưu ý", "Warning")}</strong>

              <span>
                {say(
                  "Chỉ cài đặt tài khoản được đưa về mặc định. Hồ sơ, đơn hàng, đặt sân và thanh toán được giữ nguyên.",
                  "Only account preferences are reset. Your profile, orders, bookings and payments are kept.",
                )}
              </span>
            </div>

            <label
              className="settings-modal-label"
              htmlFor="settings-delete-confirm"
            >
              {say("Nhập", "Type")} <strong>DELETE</strong>{" "}
              {say("để xác nhận", "to confirm")}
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
