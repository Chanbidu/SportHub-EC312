import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";
import { useAdminLocale } from "./admin-locale.js";

/**
 * Compact operational note trigger ("?") that keeps policy / accounting rules
 * accessible on demand without cluttering admin screens with long disclaimer banners.
 */
export default function AdminInfoTip({ label, children, align = "left" }) {
  const { t } = useAdminLocale();
  const resolvedLabel = label ? t(label) : t("Ghi chú nghiệp vụ", "Operational note");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="sh-infotip">
      <button
        type="button"
        className="sh-infotip-trigger"
        aria-label={resolvedLabel}
        aria-expanded={open}
        aria-controls={panelId}
        title={resolvedLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={resolvedLabel}
          className={`sh-infotip-popover ${align === "right" ? "is-right" : ""}`}
        >
          <p className="sh-infotip-title">{resolvedLabel}</p>
          <div className="sh-infotip-body">{children}</div>
        </div>
      )}
    </span>
  );
}
