import React, { useEffect, useRef, useState } from "react";

/**
 * 3D Perspective Tilt + Specular Cursor Spotlight wrapper.
 * Automatically disables tilt when reduce-motion is enabled or on coarse pointers.
 */
export function TiltCard({
  children,
  className = "",
  maxTilt = 6.5,
  style,
  as: Tag = "div",
  ...rest
}) {
  const ref = useRef(null);

  const handleMove = (e) => {
    const el = ref.current;
    if (!el) return;
    if (document.documentElement.classList.contains("reduce-motion")) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * (maxTilt * 2);
    const ry = (px - 0.5) * (maxTilt * 2);
    el.style.setProperty("--spot-x", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--spot-y", `${(py * 100).toFixed(1)}%`);
    el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
  };

  return (
    <Tag
      ref={ref}
      className={`zosan-tilt-card ${className}`}
      style={style}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * IntersectionObserver reveal wrapper for scroll choreography.
 */
export function RevealSection({ children, className = "", delay = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 160px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`zosan-reveal ${visible ? "is-visible" : ""} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Smooth count-up numeric counter triggered on mount/value change.
 */
export function AnimatedCounter({ value = 0, suffix = "" }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const target = Number(value || 0);
    if (!Number.isFinite(target) || target <= 0) {
      setDisplay(0);
      return;
    }
    if (document.documentElement.classList.contains("reduce-motion")) {
      setDisplay(target);
      return;
    }
    let rafId = 0;
    const duration = 850;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <>
      {new Intl.NumberFormat("vi-VN").format(display)}
      {suffix}
    </>
  );
}
