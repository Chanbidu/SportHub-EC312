import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { applyTheme, readTheme, resolveTheme, THEME_EVENT, THEME_KEY } from "../layout/admin-locale.js";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState(readTheme);
  const [theme, setResolvedTheme] = useState(() => resolveTheme(readTheme()));

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = (event) => {
      const candidate = event?.detail;
      const next = ["light", "dark", "system"].includes(candidate) ? candidate : readTheme();
      setMode(next);
      const resolved = resolveTheme(next);
      setResolvedTheme(resolved);
      const root = document.documentElement;
      root.setAttribute("data-theme", resolved);
      root.classList.toggle("theme-dark", resolved === "dark");
      root.classList.toggle("theme-light", resolved === "light");
    };
    const onStorage = (event) => {
      if (event.key === THEME_KEY || event.key === null) sync();
    };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("zosan-theme-change", sync);
    window.addEventListener("storage", onStorage);
    media?.addEventListener("change", sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("zosan-theme-change", sync);
      window.removeEventListener("storage", onStorage);
      media?.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const syncMotion = () => {
      let reduced = false;
      try { reduced = localStorage.getItem('zosan_reduce_motion') === 'true'; } catch { /* Storage is optional. */ }
      document.documentElement.classList.toggle('reduce-motion', reduced);
    };
    const storage = event => { if (event.key === 'zosan_reduce_motion' || event.key === null) syncMotion(); };
    syncMotion();
    window.addEventListener('zosan:preferences-change', syncMotion);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('zosan:preferences-change', syncMotion);
      window.removeEventListener('storage', storage);
    };
  }, []);

  const setTheme = useCallback((next) => applyTheme(next), []);
  const toggleTheme = useCallback(() => applyTheme(resolveTheme(readTheme()) === "dark" ? "light" : "dark"), []);

  return (
    <ThemeContext.Provider value={{ theme, mode, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
