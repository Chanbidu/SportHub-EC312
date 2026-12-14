import vi from "./vi.js";
import en from "./en.js";

const LANGUAGE_KEY = "zosan_language";

const LANGUAGE_EVENT = "zosan:language-change";

const dictionaries = {
  vi,
  en,
};

export function getLanguage() {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);

    return value === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

export function setLanguage(language) {
  const next = language === "en" ? "en" : "vi";

  try {
    localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    // Ignore storage error.
  }

  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = next;
  }

  window.dispatchEvent(
    new CustomEvent(LANGUAGE_EVENT, {
      detail: next,
    }),
  );

  return next;
}

export function t(key, fallback = "") {
  const language = getLanguage();

  const dictionary = dictionaries[language] || dictionaries.vi;

  const parts = key.split(".");

  let value = dictionary;

  for (const part of parts) {
    if (
      value === null ||
      value === undefined ||
      !Object.prototype.hasOwnProperty.call(value, part)
    ) {
      return fallback || key;
    }

    value = value[part];
  }

  return value;
}
