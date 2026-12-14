import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import CartUpsellFreeship from "./components/CartUpsellFreeship.jsx";

import "./style/cart.css";

const API_BASE = "/api";
const LANGUAGE_KEY = "zosan_language";
const SELECTED_KEY = "zosan_selected_cart_items";
const CART_EVENT = "zosan-cart-change";

const TEXT = {
  vi: {
    eyebrow: "SPORTHUB CART",
    title: "Giỏ hàng",
    subtitle:
      "Kiểm tra sản phẩm, cập nhật số lượng và chuẩn bị cho bước thanh toán.",
    continueShopping: "Tiếp tục mua sắm",
    cartSummary: "Tóm tắt giỏ hàng",
    products: "sản phẩm",
    product: "sản phẩm",
    lines: "dòng",
    selected: "đã chọn",
    selectAll: "Chọn tất cả",
    deselectAll: "Bỏ chọn tất cả",
    variant: "Phiên bản",
    sku: "SKU",
    subtotal: "Tạm tính",
    shipping: "Phí vận chuyển",
    discount: "Giảm giá",
    tax: "Thuế",
    total: "Tổng cộng",
    checkout: "Tiến hành thanh toán",
    emptyTitle: "Giỏ hàng đang trống",
    emptyDescription:
      "Hãy khám phá các sản phẩm thể thao và thêm sản phẩm bạn yêu thích vào giỏ hàng.",
    viewProducts: "Khám phá sản phẩm",
    loadError: "Không thể tải giỏ hàng.",
    retry: "Thử lại",
    loginRequired: "Bạn cần đăng nhập để sử dụng giỏ hàng.",
    login: "Đăng nhập",
    remove: "Xóa",
    removing: "Đang xóa...",
    updateError: "Không thể cập nhật số lượng.",
    quantityLimit: "Đã đạt số lượng tồn kho tối đa.",
    outOfStock: "Hết hàng",
    unavailable: "Không khả dụng",
    available: "Còn hàng",
    lowStock: "Sắp hết",
    securePayment: "Thanh toán an toàn",
    securePaymentDescription:
      "Thông tin thanh toán được bảo vệ trong suốt quá trình xử lý.",
    authentic: "Hàng chính hãng",
    authenticDescription: "Sản phẩm được kiểm tra nguồn gốc trước khi giao.",
    fastDelivery: "Giao hàng nhanh",
    fastDeliveryDescription: "Thời gian giao hàng tùy theo khu vực.",
    note: "Phí vận chuyển và ưu đãi sẽ được xác nhận ở bước thanh toán.",
    selectedEmpty: "Hãy chọn ít nhất một sản phẩm để thanh toán.",
    clearSelection: "Bỏ chọn",
    home: "Trang chủ",
  },
  en: {
    eyebrow: "SPORTHUB CART",
    title: "Shopping cart",
    subtitle: "Review products, update quantities and prepare for checkout.",
    continueShopping: "Continue shopping",
    cartSummary: "Cart summary",
    products: "products",
    product: "product",
    lines: "lines",
    selected: "selected",
    selectAll: "Select all",
    deselectAll: "Deselect all",
    variant: "Variant",
    sku: "SKU",
    subtotal: "Subtotal",
    shipping: "Shipping",
    discount: "Discount",
    tax: "Tax",
    total: "Total",
    checkout: "Proceed to checkout",
    emptyTitle: "Your cart is empty",
    emptyDescription:
      "Explore sports products and add the items you love to your cart.",
    viewProducts: "Explore products",
    loadError: "Unable to load cart.",
    retry: "Try again",
    loginRequired: "You need to sign in to use the cart.",
    login: "Sign in",
    remove: "Remove",
    removing: "Removing...",
    updateError: "Unable to update quantity.",
    quantityLimit: "Available stock limit reached.",
    outOfStock: "Out of stock",
    unavailable: "Unavailable",
    available: "Available",
    lowStock: "Low stock",
    securePayment: "Secure payment",
    securePaymentDescription:
      "Payment information is protected throughout the process.",
    authentic: "Authentic products",
    authenticDescription: "Product origin is checked before shipping.",
    fastDelivery: "Fast delivery",
    fastDeliveryDescription: "Delivery time depends on your region.",
    note: "Shipping and promotions will be confirmed during checkout.",
    selectedEmpty: "Select at least one product to continue.",
    clearSelection: "Clear selection",
    home: "Home",
  },
};

function getLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

function normalizeUrl(url) {
  if (!url) return "";
  const v = String(url).trim();
  if (!v) return "";
  return v.startsWith("http://") ||
    v.startsWith("https://") ||
    v.startsWith("data:") ||
    v.startsWith("/")
    ? v
    : `/${v}`;
}

function itemId(item) {
  return item?.cart_item_id ?? item?.id ?? null;
}

function productId(item) {
  return (
    item?.product_id ??
    item?.product?.product_id ??
    item?.variant?.product_id ??
    item?.variant?.product?.product_id ??
    null
  );
}

function productName(item, lang) {
  const p = item?.product || {};
  return lang === "en"
    ? p.translation?.product_name ||
        p.localized_name ||
        p.name_en ||
        p.product_name ||
        item?.product_name ||
        item?.name ||
        "Product"
    : p.translation?.product_name ||
        p.localized_name ||
        p.product_name ||
        item?.product_name ||
        item?.name ||
        "Sản phẩm";
}

function variantName(item, lang) {
  return (
    item?.variant_name ||
    item?.variant?.variant_name ||
    item?.variant?.name ||
    (lang === "en" ? "Default variant" : "Phiên bản mặc định")
  );
}

function sku(item) {
  return item?.sku || item?.variant?.sku || "—";
}

function unitPrice(item) {
  const n = Number(
    item?.unit_price ??
      item?.price ??
      item?.variant?.price ??
      item?.product?.price ??
      0,
  );
  return Number.isFinite(n) ? n : 0;
}

function quantity(item) {
  const n = Number(item?.quantity ?? 1);
  return Number.isFinite(n) ? Math.max(1, n) : 1;
}

function availableStock(item) {
  const raw =
    item?.available_stock ??
    item?.available_quantity ??
    item?.variant?.available_stock ??
    item?.variant?.available_quantity ??
    item?.stock_quantity ??
    item?.variant?.stock_quantity ??
    item?.variant?.quantity;
  if (raw === undefined || raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

function lineTotal(item) {
  const n = Number(item?.line_total ?? item?.total ?? item?.subtotal);
  return Number.isFinite(n) ? n : unitPrice(item) * quantity(item);
}

function imageUrl(item) {
  const direct =
    item?.image_url ||
    item?.image ||
    item?.thumbnail_url ||
    item?.thumbnail ||
    item?.product?.primary_image ||
    item?.product?.image_url ||
    item?.variant?.image_url ||
    item?.variant?.image;
  if (direct) return normalizeUrl(direct);

  const arr =
    item?.images ||
    item?.product?.images ||
    item?.product?.product_images ||
    [];
  if (Array.isArray(arr) && arr.length) {
    const x = arr.find((v) => v?.is_primary) || arr[0];
    return normalizeUrl(
      typeof x === "string" ? x : x?.image_url || x?.url || x?.src || "",
    );
  }

  const slug =
    item?.product?.product_slug ||
    item?.product?.slug ||
    item?.product_slug ||
    item?.slug;
  return slug ? `/uploads/products/${slug}/1.png` : "";
}

function formatPrice(value, lang) {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function statusOf(item, lang) {
  const stock = availableStock(item);
  const status = String(
    item?.status ?? item?.variant?.status ?? item?.product?.status ?? "",
  ).toLowerCase();

  if (
    ["draft", "archived", "out_of_stock", "unavailable"].includes(status) ||
    (stock !== null && stock <= 0)
  ) {
    return { available: false, label: TEXT[lang].outOfStock, cls: "is-out" };
  }
  if (stock !== null && stock <= 5) {
    return { available: true, label: TEXT[lang].lowStock, cls: "is-low" };
  }
  return { available: true, label: TEXT[lang].available, cls: "" };
}

function cartFrom(data) {
  return data?.data?.cart || data?.cart || data?.data || null;
}

function itemsFrom(cart) {
  if (Array.isArray(cart?.items)) return cart.items;
  if (Array.isArray(cart?.cart_items)) return cart.cart_items;
  return Array.isArray(cart) ? cart : [];
}

function summaryFrom(cart, items) {
  const s = cart?.summary || {};
  return {
    itemCount: Number.isFinite(Number(s.item_count))
      ? Number(s.item_count)
      : items.reduce((a, i) => a + quantity(i), 0),
    lineCount: Number.isFinite(Number(s.line_count))
      ? Number(s.line_count)
      : items.length,
    subtotal: Number(s.subtotal) || items.reduce((a, i) => a + lineTotal(i), 0),
    shippingFee: Number(s.shipping_fee) || 0,
    discountAmount: Number(s.discount_amount) || 0,
    taxAmount: Number(s.tax_amount) || 0,
    grandTotal: Number(s.grand_total) || 0,
  };
}

function CartItem({
  item,
  lang,
  selected,
  busy,
  removing,
  onSelect,
  onIncrease,
  onDecrease,
  onRemove,
  onOpen,
}) {
  const t = TEXT[lang];
  const id = itemId(item);
  const name = productName(item, lang);
  const stock = availableStock(item);
  const st = statusOf(item, lang);
  const q = quantity(item);
  const canIncrease = st.available && (stock === null || q < stock);

  return (
    <article
      className={`zosan-cart-item ${selected ? "is-selected" : ""} ${!st.available ? "is-unavailable" : ""} ${
        busy ? "is-busy" : ""
      }`}
    >
      <div className="zosan-cart-item-select">
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          disabled={!st.available}
          className={`zosan-cart-checkbox ${selected ? "is-checked" : ""}`}
          onClick={() => st.available && onSelect(id)}
        >
          {selected && <Check size={13} />}
        </button>
      </div>
      <button
        type="button"
        className="zosan-cart-item-image"
        onClick={() => onOpen(item)}
        aria-label={name}
      >
        {imageUrl(item) ? (
          <img
            src={imageUrl(item)}
            alt={name}
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        ) : (
          <ShoppingBag size={30} />
        )}
        <span>
          <ChevronRight size={16} />
        </span>
      </button>
      <div className="zosan-cart-item-main">
        <div className="zosan-cart-item-heading">
          <div className="zosan-cart-item-name">
            <small>
              {item?.product?.brand?.brand_name ||
                item?.product?.brand_name ||
                ""}
            </small>
            <h3>{name}</h3>
          </div>
          <button
            type="button"
            className="zosan-cart-remove"
            disabled={removing}
            onClick={() => onRemove(id)}
          >
            {removing ? (
              <RefreshCw size={15} className="is-spinning" />
            ) : (
              <Trash2 size={16} />
            )}
          </button>
        </div>
        <div className="zosan-cart-item-meta">
          <span>
            <b>{t.variant}</b> {variantName(item, lang)}
          </span>
          <span>
            <b>{t.sku}</b> {sku(item)}
          </span>
        </div>
        <div className="zosan-cart-item-bottom">
          <div>
            <strong className="zosan-cart-unit-price">
              {formatPrice(unitPrice(item), lang)}
            </strong>
            <span className={`zosan-cart-stock ${st.cls}`}>
              <i />
              {st.label}
            </span>
          </div>
          <div className="zosan-cart-item-actions">
            <div className="zosan-cart-quantity">
              <button
                type="button"
                disabled={busy || q <= 1}
                onClick={() => onDecrease(item)}
              >
                <Minus size={14} />
              </button>
              <strong>{q}</strong>
              <button
                type="button"
                disabled={busy || !canIncrease}
                onClick={() => onIncrease(item)}
                title={!canIncrease ? t.quantityLimit : undefined}
              >
                <Plus size={14} />
              </button>
            </div>
            <strong className="zosan-cart-line-total">
              {formatPrice(lineTotal(item), lang)}
            </strong>
          </div>
        </div>
        {stock !== null && stock < q && (
          <div className="zosan-cart-warning">
            <AlertCircle size={14} />
            {t.updateError}
          </div>
        )}
      </div>
    </article>
  );
}

function Skeleton() {
  return (
    <div className="zosan-cart-skeleton">
      <div className="s-img" />
      <div className="s-lines">
        <i />
        <i className="wide" />
        <i className="small" />
        <div>
          <i />
          <i />
        </div>
      </div>
    </div>
  );
}

export default function Cart() {
  const navigate = useNavigate();
  const [lang, setLang] = useState(getLanguage());
  const [cart, setCart] = useState(null);
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    itemCount: 0,
    lineCount: 0,
    subtotal: 0,
    shippingFee: 0,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SELECTED_KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const selectionInitializedRef = useRef(false);
  const [busyIds, setBusyIds] = useState([]);
  const [removingIds, setRemovingIds] = useState([]);
  const [message, setMessage] = useState("");
  const abortRef = useRef(null);
  const t = TEXT[lang];

  useEffect(() => {
    const sync = (e) =>
      setLang(
        e?.detail === "en" || e?.detail === "vi" ? e.detail : getLanguage(),
      );
    window.addEventListener("zosan-language-change", sync);
    window.addEventListener("zosan:language-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("zosan-language-change", sync);
      window.removeEventListener("zosan:language-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const fetchCart = useCallback(
    async ({ silent = false } = {}) => {
      if (abortRef.current) abortRef.current.abort();
      const c = new AbortController();
      abortRef.current = c;
      if (!silent) setLoading(true);
      setError("");
      setAuthRequired(false);
      try {
        const r = await fetch(`${API_BASE}/cart`, {
          credentials: "include",
          headers: { Accept: "application/json" },
          signal: c.signal,
        });
        const data = await r.json().catch(() => null);
        if (
          r.status === 401 ||
          String(data?.message || "")
            .toLowerCase()
            .includes("đăng nhập")
        ) {
          setAuthRequired(true);
          setCart(null);
          setItems([]);
          return;
        }
        if (!r.ok || data?.success === false)
          throw new Error(data?.message || `HTTP ${r.status}`);

        const loaded = cartFrom(data);
        const list = itemsFrom(loaded);
        setCart(loaded);
        setItems(list);
        setSummary(summaryFrom(loaded, list));
        setSelectedIds((cur) => {
          const validAvailable = list.filter((x) => statusOf(x, "vi").available);
          const filtered = cur.filter((id) =>
            validAvailable.some((x) => String(itemId(x)) === String(id)),
          );
          if (!selectionInitializedRef.current) {
            selectionInitializedRef.current = true;
            if (filtered.length === 0 && validAvailable.length > 0) {
              return validAvailable.map((x) => itemId(x));
            }
          }
          return filtered;
        });
      } catch (e) {
        if (e?.name !== "AbortError") setError(e?.message || t.loadError);
      } finally {
        if (!c.signal.aborted) setLoading(false);
      }
    },
    [t.loadError],
  );

  useEffect(() => {
    fetchCart();
    return () => abortRef.current?.abort();
  }, [fetchCart]);

  useEffect(() => {
    const fn = () => fetchCart({ silent: true });
    window.addEventListener(CART_EVENT, fn);
    return () => window.removeEventListener(CART_EVENT, fn);
  }, [fetchCart]);

  useEffect(() => {
    try {
      localStorage.setItem(SELECTED_KEY, JSON.stringify(selectedIds));
    } catch {}
  }, [selectedIds]);

  const availableItems = useMemo(
    () => items.filter((i) => statusOf(i, lang).available),
    [items, lang],
  );

  const selectedItems = useMemo(
    () =>
      items.filter((i) =>
        selectedIds.some((id) => String(id) === String(itemId(i))),
      ),
    [items, selectedIds],
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((a, i) => a + lineTotal(i), 0),
    [selectedItems],
  );

  const allSelected =
    availableItems.length > 0 &&
    availableItems.every((i) =>
      selectedIds.some((id) => String(id) === String(itemId(i))),
    );

  const toggleSelect = (id) =>
    setSelectedIds((cur) =>
      cur.some((x) => String(x) === String(id))
        ? cur.filter((x) => String(x) !== String(id))
        : [...cur, id],
    );

  const toggleAll = () =>
    setSelectedIds(
      allSelected ? [] : availableItems.map(itemId).filter(Boolean),
    );

  const updateQuantity = useCallback(
    async (item, next) => {
      const id = itemId(item);
      const q = Math.max(1, Number(next) || 1);
      const stock = availableStock(item);
      if (id == null) return;
      if (stock !== null && q > stock) {
        setMessage(t.quantityLimit);
        return;
      }
      setBusyIds((x) => (x.includes(id) ? x : [...x, id]));
      setMessage("");
      try {
        const r = await fetch(
          `${API_BASE}/cart/items/${encodeURIComponent(id)}`,
          {
            method: "PATCH",
            credentials: "include",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ quantity: q }),
          },
        );
        const data = await r.json().catch(() => null);
        if (r.status === 401) {
          setAuthRequired(true);
          return;
        }
        if (!r.ok || data?.success === false)
          throw new Error(data?.message || t.updateError);
        setMessage(data?.message || "");
        window.dispatchEvent(
          new CustomEvent(CART_EVENT, { detail: data?.data || null }),
        );
        await fetchCart({ silent: true });
      } catch (e) {
        setMessage(e?.message || t.updateError);
      } finally {
        setBusyIds((x) => x.filter((v) => String(v) !== String(id)));
      }
    },
    [fetchCart, t.quantityLimit, t.updateError],
  );

  const removeItem = useCallback(
    async (id) => {
      if (id == null) return;
      setRemovingIds((x) => (x.includes(id) ? x : [...x, id]));
      setMessage("");
      try {
        const r = await fetch(
          `${API_BASE}/cart/items/${encodeURIComponent(id)}`,
          {
            method: "DELETE",
            credentials: "include",
            headers: { Accept: "application/json" },
          },
        );
        const data = await r.json().catch(() => null);
        if (r.status === 401) {
          setAuthRequired(true);
          return;
        }
        if (!r.ok || data?.success === false)
          throw new Error(data?.message || t.updateError);
        setSelectedIds((x) => x.filter((v) => String(v) !== String(id)));
        window.dispatchEvent(
          new CustomEvent(CART_EVENT, { detail: data?.data || null }),
        );
        await fetchCart({ silent: true });
      } catch (e) {
        setMessage(e?.message || t.updateError);
      } finally {
        setRemovingIds((x) => x.filter((v) => String(v) !== String(id)));
      }
    },
    [fetchCart, t.updateError],
  );

  const openProduct = (item) => {
    const p = item?.product || {};
    const slug = p.product_slug || p.slug || item?.product_slug || item?.slug;
    if (slug) navigate(`/products/${slug}`);
  };

  const checkout = () => {
    if (!selectedItems.length) {
      setMessage(t.selectedEmpty);
      return;
    }
    const ids = selectedItems.map(itemId).filter(Boolean);
    if (ids.length)
      navigate(`/checkout?items=${encodeURIComponent(ids.join(","))}`);
  };

  useEffect(() => {
    document.title = lang === "en" ? "Cart - SportHub" : "Giỏ hàng - SportHub";
  }, [lang]);

  if (!loading && authRequired)
    return (
      <>
        <Header />
        <main className="zosan-cart-page">
          <div className="zosan-cart-container">
            <div className="zosan-cart-state">
              <div className="state-icon">
                <ShieldCheck size={33} />
              </div>
              <span className="zosan-cart-eyebrow">SPORTHUB CART</span>
              <h1>{t.loginRequired}</h1>
              <p>
                {lang === "en"
                  ? "Sign in to view and manage your shopping cart."
                  : "Hãy đăng nhập để xem và quản lý giỏ hàng của bạn."}
              </p>
              <div className="state-actions">
                <button
                  className="primary"
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("zosan:open-auth", {
                        detail: { mode: "login" },
                      }),
                    )
                  }
                >
                  {t.login}
                </button>
                <Link className="secondary" to="/products">
                  {t.viewProducts}
                </Link>
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );

  return (
    <>
      <Header />
      <main className="zosan-cart-page">
        <div className="zosan-cart-container">
          <div className="zosan-cart-topbar">
            <button type="button" onClick={() => navigate(-1)}>
              <ArrowLeft size={15} />
              {t.continueShopping}
            </button>
            <span>
              {t.home} / {t.title}
            </span>
          </div>

          <section className="zosan-cart-heading">
            <div>
              <span className="zosan-cart-eyebrow">{t.eyebrow}</span>
              <h1>{t.title}</h1>
              <p>{t.subtitle}</p>
            </div>
            {!loading && items.length > 0 && (
              <div className="heading-stat">
                <strong>{summary.itemCount}</strong>
                <span>{t.products}</span>
              </div>
            )}
          </section>

          {loading && (
            <div className="zosan-cart-layout">
              <section className="zosan-cart-list-card">
                <div className="list-header ghost" />
                <Skeleton />
                <Skeleton />
                <Skeleton />
              </section>
              <aside className="zosan-cart-summary-card ghost-summary">
                <i />
                <i />
                <i />
                <i />
              </aside>
            </div>
          )}

          {!loading && error && (
            <div className="zosan-cart-state">
              <div className="state-icon">
                <AlertCircle size={33} />
              </div>
              <span className="zosan-cart-eyebrow">SPORTHUB CART</span>
              <h2>{t.loadError}</h2>
              <p>{error}</p>
              <button className="primary" onClick={() => fetchCart()}>
                <RefreshCw size={15} />
                {t.retry}
              </button>
            </div>
          )}

          {!loading && !error && !items.length && (
            <div className="zosan-cart-empty">
              <div className="empty-icon">
                <ShoppingBag size={42} />
              </div>
              <span className="zosan-cart-eyebrow">SPORTHUB CART</span>
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyDescription}</p>
              <Link className="primary" to="/products">
                {t.viewProducts}
                <ChevronRight size={16} />
              </Link>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <div className="zosan-cart-layout">
              <section className="zosan-cart-list-card">
                <div className="list-header">
                  <div className="select-all">
                    <button
                      type="button"
                      className={`zosan-cart-checkbox ${allSelected ? "is-checked" : ""}`}
                      onClick={toggleAll}
                    >
                      {allSelected && <Check size={13} />}
                    </button>
                    <button
                      type="button"
                      className="select-label"
                      onClick={toggleAll}
                    >
                      {allSelected ? t.deselectAll : t.selectAll}
                    </button>
                  </div>
                  <div className="list-count">
                    <b>{summary.lineCount}</b> {t.lines}{" "}
                    {selectedIds.length > 0 && (
                      <>
                        {" "}
                        · <b>{selectedIds.length}</b> {t.selected}
                      </>
                    )}
                  </div>
                </div>
                <div>
                  {items.map((item) => (
                    <CartItem
                      key={itemId(item)}
                      item={item}
                      lang={lang}
                      selected={selectedIds.some(
                        (id) => String(id) === String(itemId(item)),
                      )}
                      busy={busyIds.some(
                        (id) => String(id) === String(itemId(item)),
                      )}
                      removing={removingIds.some(
                        (id) => String(id) === String(itemId(item)),
                      )}
                      onSelect={toggleSelect}
                      onIncrease={(i) => updateQuantity(i, quantity(i) + 1)}
                      onDecrease={(i) => updateQuantity(i, quantity(i) - 1)}
                      onRemove={removeItem}
                      onOpen={openProduct}
                    />
                  ))}
                </div>
                <div className="list-footer">
                  <Link to="/products">
                    <ArrowLeft size={15} />
                    {t.continueShopping}
                  </Link>
                  {selectedIds.length > 0 && (
                    <button type="button" onClick={() => setSelectedIds([])}>
                      {t.clearSelection}
                    </button>
                  )}
                </div>
              </section>

              <aside className="summary-column">
                <section className="zosan-cart-summary-card">
                  <div className="summary-heading">
                    <div>
                      <span>SPORTHUB</span>
                      <h2>{t.cartSummary}</h2>
                    </div>
                    <ShoppingBag size={18} />
                  </div>
                  <div className="selected-summary">
                    <span>{t.selected}</span>
                    <b>{selectedItems.length}</b>
                  </div>
                  <div className="summary-row">
                    <span>{t.subtotal}</span>
                    <b>{formatPrice(selectedSubtotal, lang)}</b>
                  </div>
                  <div className="summary-row">
                    <span>{t.shipping}</span>
                    <b>
                      {summary.shippingFee
                        ? formatPrice(summary.shippingFee, lang)
                        : "—"}
                    </b>
                  </div>
                  <div className="summary-row">
                    <span>{t.discount}</span>
                    <b className="discount">
                      {summary.discountAmount
                        ? `-${formatPrice(summary.discountAmount, lang)}`
                        : "—"}
                    </b>
                  </div>
                  {summary.taxAmount > 0 && (
                    <div className="summary-row">
                      <span>{t.tax}</span>
                      <b>{formatPrice(summary.taxAmount, lang)}</b>
                    </div>
                  )}
                  <div className="divider" />
                  <div className="total-row">
                    <div>
                      <span>{t.total}</span>
                      <small>{t.note}</small>
                    </div>
                    <strong>
                      {formatPrice(
                        selectedSubtotal +
                          summary.shippingFee -
                          summary.discountAmount +
                          summary.taxAmount,
                        lang,
                      )}
                    </strong>
                  </div>
                  <button
                    className="checkout"
                    type="button"
                    disabled={!selectedItems.length}
                    onClick={checkout}
                  >
                    {t.checkout}
                    <ChevronRight size={17} />
                  </button>
                  {message && (
                    <div className="message">
                      <AlertCircle size={13} />
                      {message}
                    </div>
                  )}
                </section>

                <section className="benefits">
                  <div>
                    <span>
                      <ShieldCheck size={18} />
                    </span>
                    <div>
                      <b>{t.securePayment}</b>
                      <p>{t.securePaymentDescription}</p>
                    </div>
                  </div>
                  <div>
                    <span>
                      <Package size={18} />
                    </span>
                    <div>
                      <b>{t.authentic}</b>
                      <p>{t.authenticDescription}</p>
                    </div>
                  </div>
                  <div>
                    <span>
                      <Truck size={18} />
                    </span>
                    <div>
                      <b>{t.fastDelivery}</b>
                      <p>{t.fastDeliveryDescription}</p>
                    </div>
                  </div>
                </section>
              </aside>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <CartUpsellFreeship subtotal={selectedSubtotal} />
          )}
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
