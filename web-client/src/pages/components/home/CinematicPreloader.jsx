import React, { useEffect, useState } from "react";

const INTRO_SESSION_KEY = "zosan_flight_intro_seen";

function shouldRunPreloader() {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
    if (window.sessionStorage?.getItem(INTRO_SESSION_KEY) === "1") {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}

export default function CinematicPreloader({ isVi = true, onDone }) {
  const [phase, setPhase] = useState(() => (shouldRunPreloader() ? "counting" : "done"));
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    if (phase === "done") {
      onDone?.();
      return undefined;
    }

    let rafId = 0;
    let exitTimer = 0;
    const duration = 760;
    const start = performance.now();

    const finish = () => {
      try {
        window.sessionStorage?.setItem(INTRO_SESSION_KEY, "1");
      } catch {
        // ignore storage errors
      }
      setPhase("lifting");
      exitTimer = window.setTimeout(() => {
        setPhase("done");
        onDone?.();
      }, 520);
    };

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      // Fast start, crisp deceleration at 100
      const eased = 1 - Math.pow(1 - t, 3);
      setPercent(Math.round(eased * 100));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
    };
  }, [phase, onDone]);

  const handleSkip = () => {
    try {
      window.sessionStorage?.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      // ignore
    }
    setPhase("done");
    onDone?.();
  };

  if (phase === "done") return null;

  return (
    <div
      className={`flight-preloader ${phase === "lifting" ? "is-lifting" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={isVi ? "Đang khởi tạo đấu trường 3D" : "Initializing 3D arena"}
    >
      <div className="flight-preloader-grid" aria-hidden="true" />
      <div className="flight-preloader-inner">
        <div className="flight-preloader-top">
          <span className="flight-preloader-brand">
            <span className="flight-preloader-dot" />
            ZOSAN × YONEX SHB 65Z4 WIDE 2025
          </span>
          <button
            type="button"
            className="flight-preloader-skip"
            onClick={handleSkip}
          >
            {isVi ? "Bỏ qua" : "Skip"}
          </button>
        </div>

        <div className="flight-preloader-center">
          <div className="flight-preloader-count">
            {String(percent).padStart(2, "0")}
            <span className="flight-preloader-pct">%</span>
          </div>
          <div className="flight-preloader-tagline">
            {isVi
              ? "KHỞI TẠO KHÔNG GIAN 3D & HỆ SINH THÁI THỂ THAO O2O"
              : "INITIALIZING 3D ARENA & O2O SPORTS ECOSYSTEM"}
          </div>
        </div>

        <div className="flight-preloader-bar-wrap">
          <div
            className="flight-preloader-bar-fill"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
      </div>
    </div>
  );
}
