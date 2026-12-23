import React, { useCallback, useEffect, useRef, useState } from "react";

import { Check, ChevronRight, RefreshCw, ShoppingBag, X } from "lucide-react";

import { useLocation, useNavigate } from "react-router-dom";
import { COURT_BOOKING_NOTICE_EVENT } from "../courts/court-booking-notice.js";
import { activeCartBookings, combinedCartCounts, COURT_BOOKINGS_CHANGE_EVENT } from "./cart-bookings.js";
import CourtBookingCartItems from "./CourtBookingCartItems.jsx";

import "../style/homepage/cart-button.css";

/* ============================================================
   SportHub CartButton
   ============================================================

   Reusable cart component for:
     Header
     Products
     ProductDetail
     Cart-related pages
     Any future page

   Features:
     - Cart icon
     - Dynamic item quantity badge
     - GET /api/cart
     - Sync with "zosan-cart-change"
     - Optional compact preview
     - Optional label
     - Loading state
     - Login-safe state
     - Responsive
     - Theme-aware
     - Does not duplicate cart data in localStorage

   Usage:

   <CartButton />

   <CartButton showLabel />

   <CartButton
     showPreview
     showLabel={false}
   />

   ============================================================ */

const API_URL = "/api/cart";

const CART_EVENT = "zosan-cart-change";

const LANGUAGE_KEY = "zosan_language";

/* ============================================================
   TEXT
   ============================================================ */

const TEXT = {
  vi: {
    cart: "Giỏ hàng",

    items: "sản phẩm",

    item: "sản phẩm",

    empty: "Giỏ hàng đang trống.",

    viewCart: "Xem giỏ hàng",

    continue: "Tiếp tục mua sắm",

    added: "Đã cập nhật giỏ hàng.",

    login: "Đăng nhập để xem giỏ hàng.",

    error: "Không thể tải giỏ hàng.",

    refresh: "Thử lại",

    close: "Đóng",

    updated: "Giỏ hàng đã cập nhật",
    bookingConfirmed: "Đặt sân thành công!",
    bookingPaid: "Đặt sân và thanh toán thành công!",
    bookings: "lịch sân",
    viewBookings: "Xem lịch đặt sân",
    bookingError: "Chưa tải được lịch sân đã đặt.",
    bookingLoading: "Đang tải lịch sân…",

    quantity: "Số lượng",
  },

  en: {
    cart: "Cart",

    items: "products",

    item: "product",

    empty: "Your cart is empty.",

    viewCart: "View cart",

    continue: "Continue shopping",

    added: "Cart updated.",

    login: "Sign in to view your cart.",

    error: "Unable to load cart.",

    refresh: "Try again",

    close: "Close",

    updated: "Cart updated",
    bookingConfirmed: "Booking confirmed!",
    bookingPaid: "Booking paid and confirmed!",
    bookings: "court bookings",
    viewBookings: "View court bookings",
    bookingError: "Could not load court bookings.",
    bookingLoading: "Loading court bookings…",

    quantity: "Quantity",
  },
};

/* ============================================================
   LANGUAGE HELPER
   ============================================================ */

function getLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

/* ============================================================
   RESPONSE HELPERS
   ============================================================ */

function extractCart(data) {
  return data?.data?.cart || data?.cart || data?.data || null;
}

function extractItems(cart) {
  if (Array.isArray(cart?.items)) {
    return cart.items;
  }

  if (Array.isArray(cart?.cart_items)) {
    return cart.cart_items;
  }

  return [];
}

function getQuantity(cart, items) {
  const value = Number(cart?.summary?.item_count ?? cart?.summary?.itemCount);

  if (Number.isFinite(value)) {
    return Math.max(0, value);
  }

  return items.reduce(
    (total, item) => total + Math.max(0, Number(item?.quantity) || 0),
    0,
  );
}

function getLineCount(cart, items) {
  const value = Number(cart?.summary?.line_count ?? cart?.summary?.lineCount);

  if (Number.isFinite(value)) {
    return Math.max(0, value);
  }

  return items.length;
}

function getImage(item) {
  const direct =
    item?.image_url ||
    item?.variant?.image_url ||
    item?.product?.primary_image ||
    item?.product?.image_url;

  if (!direct) {
    return "";
  }

  const value = String(direct).trim();

  if (!value) {
    return "";
  }

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:")
  ) {
    return value;
  }

  return value.startsWith("/") ? value : `/${value}`;
}

function getName(item, language = "vi") {
  return (
    item?.product?.product_name ||
    item?.product_name ||
    item?.name ||
    (language === "en" ? "Product" : "Sản phẩm")
  );
}

function getVariant(item) {
  return item?.variant?.variant_name || item?.variant_name || "";
}

/* ============================================================
   CART BUTTON
   ============================================================ */

export default function CartButton({
  showLabel = false,

  showPreview = false,

  className = "",

  iconSize = 20,

  previewOnHover = false,

  onOpen,
}) {
  const navigate = useNavigate();

  const location = useLocation();

  const [language, setLanguage] = useState(getLanguage());

  const text = TEXT[language];

  const [cart, setCart] = useState(null);

  const [items, setItems] = useState([]);

  const [loading, setLoading] = useState(false);

  const [loadingError, setLoadingError] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);

  const [lastAction, setLastAction] = useState("");
  const [bookingRows, setBookingRows] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState(false);

  const containerRef = useRef(null);

  const requestIdRef = useRef(0);
  const bookingRequestRef = useRef(0);
  const bookingControllerRef = useRef(null);
  const authGenerationRef = useRef(0);
  const toastTimerRef = useRef(null);

  const clearSessionData = useCallback(() => {
    authGenerationRef.current += 1;
    requestIdRef.current += 1;
    bookingRequestRef.current += 1;
    bookingControllerRef.current?.abort();
    window.clearTimeout(toastTimerRef.current);
    setCart(null); setItems([]); setBookingRows([]);
    setLoading(false); setBookingsLoading(false);
    setLoadingError(false); setBookingsError(false);
    setPreviewOpen(false); setLastAction("");
  }, []);

  const showStatus = useCallback((kind, duration = 1700) => {
    window.clearTimeout(toastTimerRef.current);
    setLastAction(kind);
    toastTimerRef.current = window.setTimeout(() => setLastAction(""), duration);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  /* ==========================================================
     FETCH CART
  ========================================================== */

  const fetchCart = useCallback(
    async ({ silent = true } = {}) => {
      const requestId = ++requestIdRef.current;
      const authGeneration = authGenerationRef.current;

      if (!silent) {
        setLoading(true);
      }

      try {
        const response = await fetch(API_URL, {
          method: "GET",
          cache: "no-store",

          credentials: "include",

          headers: {
            Accept: "application/json",
          },
        });

        const data = await response.json().catch(() => null);

        if (requestId !== requestIdRef.current || authGeneration !== authGenerationRef.current) {
          return;
        }

        if (
          response.status === 401 || response.status === 403 ||
          (data?.message &&
            String(data.message).toLowerCase().includes("đăng nhập"))
        ) {
          authStateRef.current = false;
          clearSessionData();

          return;
        }

        if (!response.ok || data?.success === false) {
          throw new Error(data?.message || text.error);
        }

        authStateRef.current = true;

        const loadedCart = extractCart(data);

        const loadedItems = extractItems(loadedCart);

        setCart(loadedCart);

        setItems(loadedItems);

        setLoadingError(false);
      } catch (error) {
        console.error("SportHub CartButton:", error);

        if (requestId === requestIdRef.current && authGeneration === authGenerationRef.current) {
          setLoadingError(true);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [text.error, clearSessionData],
  );

  const fetchBookings = useCallback(async () => {
    const requestId = ++bookingRequestRef.current;
    const authGeneration = authGenerationRef.current;
    bookingControllerRef.current?.abort();
    const controller = new AbortController();
    bookingControllerRef.current = controller;
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    setBookingsLoading(true);
    try {
      const response = await fetch('/api/bookings/mine', {
        credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (requestId !== bookingRequestRef.current || authGeneration !== authGenerationRef.current) return;
      if (response.status === 401 || response.status === 403) { authStateRef.current = false; clearSessionData(); return; }
      if (!response.ok || result?.success !== true || !Array.isArray(result.data)) throw new Error('booking_list_unavailable');
      authStateRef.current = true;
      setBookingRows(result.data); setBookingsError(false);
    } catch {
      if (requestId === bookingRequestRef.current && authGeneration === authGenerationRef.current && (!controller.signal.aborted || timedOut)) {
        setBookingRows([]); setBookingsError(true);
      }
    } finally {
      window.clearTimeout(timer);
      if (requestId === bookingRequestRef.current && authGeneration === authGenerationRef.current) setBookingsLoading(false);
    }
  }, [clearSessionData]);

  /* ==========================================================
     INITIAL LOAD
  ========================================================== */

  const authStateRef = useRef(null);

  useEffect(() => {
    fetchCart({
      silent: true,
    });
    fetchBookings();

    return () => {
      requestIdRef.current += 1;
      bookingRequestRef.current += 1;
      bookingControllerRef.current?.abort();
    };
  }, [fetchCart, fetchBookings]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'hidden' || authStateRef.current === false) return;
      fetchBookings();
    };
    const onAuthChange = () => {
      authStateRef.current = null;
      clearSessionData();
      fetchCart({ silent: true });
      fetchBookings();
    };
    window.addEventListener('zosan:auth-change', onAuthChange);
    window.addEventListener(COURT_BOOKINGS_CHANGE_EVENT, refresh);
    window.addEventListener('zosan:booking-finance-change', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener('zosan:auth-change', onAuthChange);
      window.removeEventListener(COURT_BOOKINGS_CHANGE_EVENT, refresh);
      window.removeEventListener('zosan:booking-finance-change', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(interval);
    };
  }, [clearSessionData, fetchCart, fetchBookings]);

  useEffect(() => {
    if (previewOpen) { fetchCart({ silent: true }); fetchBookings(); }
  }, [previewOpen, fetchCart, fetchBookings]);

  /* ==========================================================
     LANGUAGE
  ========================================================== */

  useEffect(() => {
    const syncLanguage = (event) => {
      if (event?.detail === "en" || event?.detail === "vi") {
        setLanguage(event.detail);

        return;
      }

      setLanguage(getLanguage());
    };

    window.addEventListener("zosan-language-change", syncLanguage);

    window.addEventListener("zosan:language-change", syncLanguage);

    window.addEventListener("storage", syncLanguage);

    return () => {
      window.removeEventListener("zosan-language-change", syncLanguage);

      window.removeEventListener("zosan:language-change", syncLanguage);

      window.removeEventListener("storage", syncLanguage);
    };
  }, []);

  /* ==========================================================
     CART EVENT
  ========================================================== */

  useEffect(() => {
    const handleCartChange = (event) => {
      const detail = event?.detail;

      /*
       * ProductDetail / Cart already
       * dispatch the complete response
       * sometimes, so update immediately
       * when possible.
       */
      const eventCart = detail?.cart || null;

      const eventItems = Array.isArray(detail?.items) ? detail.items : null;

      if (eventCart || eventItems) {
        if (eventCart) {
          setCart(eventCart);
        }

        if (eventItems) {
          setItems(eventItems);
        }
      }

      /*
       * Always refresh from server.
       *
       * Server remains source of truth.
       */
      fetchCart({
        silent: true,
      });

      showStatus("cart");
    };

    window.addEventListener(CART_EVENT, handleCartChange);

    return () => {
      window.removeEventListener(CART_EVENT, handleCartChange);
    };
  }, [fetchCart, showStatus]);

  useEffect(() => {
    const handleBookingConfirmed = event => {
      const notice = event?.detail;
      if (!Number.isSafeInteger(notice?.bookingId) || notice.bookingId < 1) return;
      if (notice.kind === "booking_confirmed" || notice.kind === "booking_paid") {
        showStatus(notice.kind, 3500);
        fetchBookings();
      }
    };
    window.addEventListener(COURT_BOOKING_NOTICE_EVENT, handleBookingConfirmed);
    return () => window.removeEventListener(COURT_BOOKING_NOTICE_EVENT, handleBookingConfirmed);
  }, [showStatus, fetchBookings]);

  /* ==========================================================
     CLOSE ON OUTSIDE
  ========================================================== */

  useEffect(() => {
    if (!previewOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setPreviewOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [previewOpen]);

  /* ==========================================================
     ESC
  ========================================================== */

  useEffect(() => {
    if (!previewOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setPreviewOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [previewOpen]);

  /* ==========================================================
     COUNTS
  ========================================================== */

  const itemCount = getQuantity(cart, items);

  const lineCount = getLineCount(cart, items);
  const bookings = activeCartBookings(bookingRows);
  const { bookingCount, totalCount } = combinedCartCounts(itemCount, bookings);

  /*
   * Hide preview on cart page.
   *
   * There is no reason to open a mini cart
   * while already viewing the full cart.
   */
  const isCartPage = location.pathname === "/cart";

  const shouldRenderPreview = showPreview && (!isCartPage || bookingCount > 0) && previewOpen;

  /* ==========================================================
     OPEN / CLOSE
  ========================================================== */

  const handleButtonClick = () => {
    if (onOpen) {
      onOpen({
        cart,
        items,
        itemCount,
        lineCount,
        bookings, bookingCount, totalCount,
      });

      return;
    }

    if (showPreview) {
      setPreviewOpen((current) => !current);

      return;
    }

    navigate("/cart");
  };

  const handleMouseEnter = () => {
    if (previewOnHover && showPreview && !isCartPage) {
      setPreviewOpen(true);
    }
  };

  const handleMouseLeave = () => {
    if (previewOnHover) {
      /*
       * Do not close immediately.
       * The preview can be entered.
       */
    }
  };

  /* ==========================================================
     NAVIGATE CART
  ========================================================== */

  const goToCart = () => {
    setPreviewOpen(false);

    navigate("/cart");
  };

  const goToProducts = () => {
    setPreviewOpen(false);

    navigate("/products");
  };

  const goToBooking = bookingId => {
    setPreviewOpen(false);
    navigate(bookingId ? `/court-bookings?booking_id=${bookingId}` : '/court-bookings');
  };

  /* ==========================================================
     RENDER
  ========================================================== */

  return (
    <div
      ref={containerRef}
      className={[
        "zosan-cart-button-wrap",
        showPreview ? "has-preview" : "",
        previewOnHover ? "preview-on-hover" : "",
        isCartPage ? "is-cart-page" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        className={[
          "zosan-cart-button",
          totalCount > 0 ? "has-items" : "",
          previewOpen ? "is-open" : "",
          loading ? "is-loading" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={handleButtonClick}
        aria-label={`${text.cart}${
          itemCount > 0 ? `, ${itemCount} ${text.items}` : ""
        }${bookingCount > 0 ? `, ${bookingCount} ${text.bookings}` : ""
        }`}
        aria-expanded={showPreview ? previewOpen : undefined}
        aria-haspopup={showPreview ? "dialog" : undefined}
      >
        {loading ? (
          <RefreshCw
            size={iconSize}
            className="zosan-cart-button-loading-icon"
          />
        ) : (
          <ShoppingBag size={iconSize} strokeWidth={1.9} />
        )}

        {showLabel && (
          <span className="zosan-cart-button-label">{text.cart}</span>
        )}

        {totalCount > 0 && (
          <span className="zosan-cart-button-badge" aria-hidden="true">
            {totalCount > 99 ? "99+" : totalCount}
          </span>
        )}
      </button>

      {/* ======================================================
          SMALL STATUS TOAST
      ====================================================== */}

      {lastAction && (
        <div
          className="zosan-cart-button-toast"
          role="status"
          aria-live="polite"
        >
          <Check size={13} />

          <span>{lastAction === "booking_confirmed" ? text.bookingConfirmed : lastAction === "booking_paid" ? text.bookingPaid : text.updated}</span>
        </div>
      )}

      {/* ======================================================
          PREVIEW
      ====================================================== */}

      {shouldRenderPreview && (
        <div
          className="zosan-cart-preview"
          role="dialog"
          aria-label={text.cart}
        >
          <div className="zosan-cart-preview-header">
            <div>
              <span>SPORTHUB</span>

              <h3>{text.cart}</h3>
            </div>

            <button
              type="button"
              className="zosan-cart-preview-close"
              onClick={() => setPreviewOpen(false)}
              aria-label={text.close}
            >
              <X size={16} />
            </button>
          </div>

          <div className="zosan-cart-preview-content">
          {loadingError ? (
            <div className="zosan-cart-preview-state">
              <RefreshCw size={22} />

              <p>{text.error}</p>

              <button
                type="button"
                onClick={() =>
                  fetchCart({
                    silent: false,
                  })
                }
              >
                {text.refresh}
              </button>
            </div>
          ) : items.length === 0 ? (bookingCount === 0 && !bookingsLoading && !bookingsError ? (
            <div className="zosan-cart-preview-empty">
              <ShoppingBag size={27} strokeWidth={1.3} />

              <p>{text.empty}</p>

              <button type="button" onClick={goToProducts}>
                {text.continue}

                <ChevronRight size={15} />
              </button>
            </div>
          ) : null) : (
            <>
              <div className="zosan-cart-preview-count">
                <strong>{itemCount}</strong>

                <span> {itemCount === 1 ? text.item : text.items}</span>
              </div>

              <div className="zosan-cart-preview-list">
                {items.slice(0, 4).map((item) => {
                  const image = getImage(item);

                  const name = getName(item, language);

                  const variant = getVariant(item);

                  const quantity = Number(item?.quantity) || 0;

                  const total =
                    Number(
                      item?.line_total ??
                        item?.subtotal ??
                        Number(item?.unit_price) * quantity,
                    ) || 0;

                  return (
                    <button
                      type="button"
                      className="zosan-cart-preview-item"
                      key={item?.cart_item_id ?? item?.variant_id}
                      onClick={() => {
                        setPreviewOpen(false);

                        const slug =
                          item?.product?.product_slug || item?.product_slug;

                        if (slug) {
                          navigate(`/products/${slug}`);
                        } else {
                          navigate("/cart");
                        }
                      }}
                    >
                      <span className="zosan-cart-preview-item-image">
                        {image ? (
                          <img src={image} alt={name} />
                        ) : (
                          <ShoppingBag size={19} strokeWidth={1.2} />
                        )}
                      </span>

                      <span className="zosan-cart-preview-item-info">
                        <strong>{name}</strong>

                        {variant && <small>{variant}</small>}

                        <span>
                          × {quantity} ·{" "}
                          {total.toLocaleString(
                            language === "en" ? "en-US" : "vi-VN",
                          )}
                          {" ₫"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {items.length > 4 && (
                <div className="zosan-cart-preview-more">
                  + {items.length - 4} more
                </div>
              )}

            </>
          )}
          {bookingsLoading && bookingCount === 0 && <p className="zosan-cart-preview-booking-state" role="status">{text.bookingLoading}</p>}
          {bookingsError && <div className="zosan-cart-preview-state" role="alert"><p>{text.bookingError}</p><button type="button" onClick={fetchBookings}>{text.refresh}</button></div>}
          <CourtBookingCartItems bookings={bookings} language={language} onSelect={goToBooking} />
          </div>
          {(items.length > 0 || bookingCount > 0) && <div className="zosan-cart-preview-footer">
            {items.length > 0 && <button type="button" className="zosan-cart-preview-primary" onClick={goToCart}>{text.viewCart}<ChevronRight size={15} /></button>}
            {bookingCount > 0 && <button type="button" className={items.length > 0 ? 'zosan-cart-preview-secondary' : 'zosan-cart-preview-primary'} onClick={() => goToBooking()}>{text.viewBookings}<ChevronRight size={15} /></button>}
          </div>}
        </div>
      )}
    </div>
  );
}
