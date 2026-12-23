import { useSyncExternalStore } from "react";
import vi from "./vi.js";
import en from "./en.js";

export const LANGUAGE_KEY = "zosan_language";
export const LANGUAGE_EVENT = "zosan:language-change";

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

if (typeof document !== "undefined" && document.documentElement) {
  document.documentElement.lang = getLanguage();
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

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(LANGUAGE_EVENT, {
        detail: next,
      }),
    );
  }

  return next;
}

function lookupKey(dictionary, key) {
  const parts = key.split(".");
  let value = dictionary;

  for (const part of parts) {
    if (
      value === null ||
      value === undefined ||
      !Object.prototype.hasOwnProperty.call(value, part)
    ) {
      return undefined;
    }
    value = value[part];
  }

  return value;
}

function interpolateParams(text, params) {
  if (!params || typeof text !== "string") return text;
  return text.replace(/\{(\w+)\}/g, (_, key) =>
    params[key] === undefined ? `{${key}}` : String(params[key]),
  );
}

export function t(key, fallback = "", languageOverride) {
  const language = languageOverride === "en" || languageOverride === "vi"
    ? languageOverride
    : getLanguage();
  const dictionary = dictionaries[language] || dictionaries.vi;
  const value = lookupKey(dictionary, key);
  if (value !== undefined) return value;
  if (language !== "vi") {
    const viFallback = lookupKey(dictionaries.vi, key);
    if (viFallback !== undefined) return viFallback;
  }
  return fallback || key;
}

export function tr(viText, enText, params, languageOverride) {
  const language = languageOverride === "en" || languageOverride === "vi"
    ? languageOverride
    : getLanguage();
  const raw = language === "en" ? (enText ?? viText) : viText;
  return interpolateParams(raw, params);
}

function subscribeLanguage(onChange) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event) => {
    if (!event?.key || event.key === LANGUAGE_KEY) onChange();
  };
  window.addEventListener(LANGUAGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LANGUAGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLanguage() {
  const language = useSyncExternalStore(subscribeLanguage, getLanguage, () => "vi");
  const isEn = language === "en";
  const locale = isEn ? "en-US" : "vi-VN";
  return {
    language,
    isEn,
    locale,
    setLanguage,
    t: (key, fallback = "") => t(key, fallback, language),
    tr: (viText, enText, params) => tr(viText, enText, params, language),
  };
}

const CATEGORY_EN_MAP = {
  "vot-cau-long": "Badminton Rackets",
  "giay-cau-long": "Badminton Shoes",
  "cau-long": "Badminton",
  "bong-ban": "Table Tennis",
  "cot-vot-bong-ban": "Table Tennis Blades",
  "mat-vot-bong-ban": "Table Tennis Rubbers",
  pickleball: "Pickleball",
  "vot-pickleball": "Pickleball Paddles",
  "giay-the-thao": "Sports Shoes",
  "giay-chay-bo": "Running Shoes",
  "chay-bo": "Running",
  "phu-kien-the-thao": "Sports Accessories",
  "phu-kien": "Accessories",
  "quan-ao-the-thao": "Sportswear",
  "ao-the-thao": "Sports Shirts",
  "quan-the-thao": "Sports Shorts",
  "tui-vot": "Racket Bags",
  "balo-the-thao": "Sports Backpacks",
  "bong-da": "Football",
  tennis: "Tennis",
  training: "Training & Fitness",
  "giày thể thao": "Sports Shoes",
  "vợt cầu lông": "Badminton Rackets",
  "giày cầu lông": "Badminton Shoes",
  "bóng bàn": "Table Tennis",
  "cốt vợt bóng bàn": "Table Tennis Blades",
  "mặt vợt bóng bàn": "Table Tennis Rubbers",
  "phụ kiện thể thao": "Sports Accessories",
  "quần áo thể thao": "Sportswear",
  "cầu lông": "Badminton",
  "chạy bộ": "Running",
  "bóng đá": "Football",
  "vợt pickleball": "Pickleball Paddles",
  "giày chạy bộ": "Running Shoes",
  "thể thao": "Sports",
};

export function formatCategoryForLocale(nameOrSlug, isEn = false) {
  const raw = String(nameOrSlug || "").trim();
  if (!raw || !isEn) return raw;
  return CATEGORY_EN_MAP[raw.toLowerCase()] || raw;
}

const KNOWN_COUPONS_EN = {
  ZOSAN10: {
    name: "10% off storewide",
    desc: "Up to 200,000₫ off · Orders from 500,000₫",
  },
  GIAM50K: {
    name: "50,000₫ instant discount",
    desc: "Valid on sports gear orders from 400,000₫",
  },
  FREESHIP30K: {
    name: "30,000₫ shipping fee off",
    desc: "Valid on delivery orders from 300,000₫",
  },
  CHAOMUNG: {
    name: "15% New Member Welcome",
    desc: "Up to 150,000₫ off · Orders from 300,000₫",
  },
};

export function formatCouponForLocale(coupon, isEn = false) {
  if (!coupon) return { name: "", desc: "" };
  if (!isEn) {
    return {
      name: coupon.coupon_name || coupon.name || coupon.code || "",
      desc: coupon.description || "",
    };
  }
  const code = String(coupon.code || coupon.coupon_code || "").trim().toUpperCase();
  if (KNOWN_COUPONS_EN[code]) {
    return KNOWN_COUPONS_EN[code];
  }
  const type = String(coupon.discount_type || "").toLowerCase();
  const val = Number(coupon.discount_value || 0);
  const minOrder = Number(coupon.minimum_order_amount || 0);
  const maxDisc = Number(coupon.maximum_discount_amount || 0);
  const fmt = (n) => `${new Intl.NumberFormat("en-US").format(Math.round(n))}₫`;

  let name = coupon.coupon_name || code;
  if (type === "percentage" && val > 0) {
    name = `${val}% off`;
  } else if (type === "fixed_amount" && val > 0) {
    name = `${fmt(val)} off`;
  } else if (type === "free_shipping") {
    name = val > 0 ? `${fmt(val)} shipping off` : "Free shipping";
  }

  const parts = [];
  if (maxDisc > 0) parts.push(`Up to ${fmt(maxDisc)}`);
  if (minOrder > 0) parts.push(`Min order ${fmt(minOrder)}`);
  const desc = parts.join(" · ") || "Apply at checkout";

  return { name, desc };
}
