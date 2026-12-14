import React, { useEffect, useRef, useState } from "react";

/* ============================================================
   MINIMAL AWWWARDS CURSOR RING (Desktop fine-pointer only)
   Clean translucent tracking ring with ZERO floating text pills
   so buttons and labels always stay 100% readable & unobstructed.
   ============================================================ */
export default function MagneticCursor() {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduced) return undefined;
    setEnabled(true);
    return undefined;
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const ring = { x: target.x, y: target.y };
    let visible = false;
    let isInteractive = false;
    let isDown = false;
    let rafId = 0;

    const applyVisualState = () => {
      const dotEl = dotRef.current;
      const ringEl = ringRef.current;
      if (!dotEl || !ringEl) return;

      ringEl.classList.toggle("is-visible", visible);
      dotEl.classList.toggle("is-visible", visible);
      ringEl.classList.toggle("is-interactive", isInteractive);
      ringEl.classList.toggle("is-down", isDown);
    };

    const onMove = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (!visible) {
        visible = true;
        ring.x = target.x;
        ring.y = target.y;
      }

      const el = e.target instanceof Element ? e.target : null;
      const nextInteractive = Boolean(
        el?.closest?.("a, button, [role='tab'], [role='button'], input, select"),
      );

      if (nextInteractive !== isInteractive || !visible) {
        isInteractive = nextInteractive;
      }
      applyVisualState();
    };

    const onLeave = () => {
      visible = false;
      applyVisualState();
    };
    const onDown = () => {
      isDown = true;
      applyVisualState();
    };
    const onUp = () => {
      isDown = false;
      applyVisualState();
    };

    const tick = () => {
      ring.x += (target.x - ring.x) * 0.18;
      ring.y += (target.y - ring.y) * 0.18;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ring.x}px, ${ring.y}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div ref={dotRef} className="flight-cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="flight-cursor-ring" aria-hidden="true" />
    </>
  );
}

/* ============================================================
   MAGNETIC BUTTON WRAPPER
   Subtly attracts CTA buttons toward pointer on hover.
   ============================================================ */
export function MagneticWrap({ children, strength = 0.22, className = "" }) {
  const wrapRef = useRef(null);

  const handleMove = (e) => {
    const el = wrapRef.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleLeave = () => {
    if (wrapRef.current) {
      wrapRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <span
      ref={wrapRef}
      className={`flight-magnetic-wrap ${className}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      {children}
    </span>
  );
}
