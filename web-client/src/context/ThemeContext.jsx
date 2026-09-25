import React, { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);

const STORAGE_KEY = "zosan_theme";

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved === "dark" || saved === "light") {
      return saved;
    }

    return "light";
  } catch {
    return "light";
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore localStorage errors.
    }
  }, [theme]);

  const setTheme = (nextTheme) => {
    const normalized = nextTheme === "dark" ? "dark" : "light";

    setThemeState(normalized);

    window.dispatchEvent(
      new CustomEvent("zosan-theme-change", {
        detail: normalized,
      }),
    );
  };

  const toggleTheme = () => {
    setThemeState((current) => {
      const next = current === "dark" ? "light" : "dark";

      window.dispatchEvent(
        new CustomEvent("zosan-theme-change", {
          detail: next,
        }),
      );

      return next;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }

  return context;
}
