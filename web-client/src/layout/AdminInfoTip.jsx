import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

/**
 * Compact operational note trigger ("?") that keeps policy / accounting rules
 * accessible on demand without cluttering admin screens with long disclaimer banners.
 */
export default function AdminInfoTip({ label = "Ghi chú nghiệp vụ", children, align = "left" }) {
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
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        title={label}
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          className={`sh-infotip-popover ${align === "right" ? "is-right" : ""}`}
        >
          <p className="sh-infotip-title">{label}</p>
          <div className="sh-infotip-body">{children}</div>
        </div>
      )}
    </span>
  );
}
