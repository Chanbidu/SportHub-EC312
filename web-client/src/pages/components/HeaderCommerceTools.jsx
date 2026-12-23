import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  ChevronDown,
  ChevronRight,
  MapPin,
  PackageSearch,
  Search,
  Sparkles,
  Store,
  Tag,
  X,
} from "lucide-react";
import { useLanguage } from "../../i18n";
import "../style/homepage/header-commerce.css";

export const STORE_STORAGE_KEY = "zosan_selected_store";
export const STORE_EVENT = "zosan:store-change";

const DEFAULT_STORES = [
  {
    location_id: 21,
    location_code: "ZOSAN-HCM-Q1",
    location_name: "Cụm sân & Store Quận 1",
    address: "128 Nguyễn Trãi, Quận 1, TP.HCM",
  },
  {
    location_id: 22,
    location_code: "ZOSAN-HCM-TD",
    location_name: "Cụm sân & Store Thủ Đức",
    address: "45 Võ Văn Ngân, TP. Thủ Đức",
  },
  {
    location_id: 23,
    location_code: "ZOSAN-HCM-GV",
    location_name: "Cụm sân & Store Gò Vấp",
    address: "210 Quang Trung, Q. Gò Vấp",
  },
  {
    location_id: 24,
    location_code: "ZOSAN-HN-CG",
    location_name: "Cụm sân & Store Cầu Giấy",
    address: "88 Xuân Thủy, Cầu Giấy, Hà Nội",
  },
];

export function formatStoreNameForLocale(name, isEn) {
  const raw = String(name || "").trim();
  if (!raw) return isEn ? "District 1 Hub" : "Cụm sân Q.1";
  const cleaned = raw
    .replace("ZoSan Flagship & ", "")
    .replace("ZoSan Store & ", "");
  if (!isEn) return cleaned;
  return cleaned
    .replace(/^Kho TP\.?\s*Hồ Chí Minh/i, "HCMC Warehouse")
    .replace(/^Kho Hà Nội/i, "Hanoi Warehouse")
    .replace(/^Kho Đà Nẵng/i, "Da Nang Warehouse")
    .replace(/^Kho\s+/i, "Warehouse ")
    .replace(/Cụm sân\s*&\s*Store/i, "Courts & Store")
    .replace(/Cụm sân/i, "Court Hub")
    .replace(/Quận\s*(\d+)/gi, "District $1")
    .replace(/Q\.\s*(\d+)/gi, "District $1")
    .replace(/Thủ Đức/gi, "Thu Duc")
    .replace(/Gò Vấp/gi, "Go Vap")
    .replace(/Cầu Giấy/gi, "Cau Giay")
    .replace(/TP\.?\s*Hồ Chí Minh|TP\.?\s*HCM/gi, "HCMC")
    .replace(/Hà Nội/gi, "Hanoi");
}

export function getSelectedStore() {
  try {
    const raw = localStorage.getItem(STORE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.location_name) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_STORES[0];
}

const MEGA_COLUMNS = [
  {
    titleVi: "Cầu lông",
    titleEn: "Badminton",
    slug: "vot-cau-long",
    links: [
      {
        labelVi: "Vợt cầu lông chính hãng",
        labelEn: "Authentic Badminton Rackets",
        to: "/products?category=vot-cau-long",
      },
      {
        labelVi: "Giày cầu lông chuyên dụng",
        labelEn: "Pro Badminton Shoes",
        to: "/products?category=giay-cau-long",
      },
      {
        labelVi: "Phụ kiện & Cước đan vợt",
        labelEn: "Accessories & Strings",
        to: "/products?category=phu-kien-the-thao",
      },
    ],
  },
  {
    titleVi: "Bóng bàn",
    titleEn: "Table Tennis",
    slug: "bong-ban",
    links: [
      {
        labelVi: "Tất cả dụng cụ bóng bàn",
        labelEn: "All Table Tennis Gear",
        to: "/products?category=bong-ban",
      },
      {
        labelVi: "Cốt vợt bóng bàn (Butterfly, DHS)",
        labelEn: "Table Tennis Blades (Butterfly, DHS)",
        to: "/products?category=cot-vot-bong-ban",
      },
      {
        labelVi: "Mặt vợt bóng bàn (Dán miễn phí)",
        labelEn: "Table Tennis Rubbers (Free Assembly)",
        to: "/products?category=mat-vot-bong-ban",
      },
    ],
  },
  {
    titleVi: "Pickleball & Chạy bộ",
    titleEn: "Pickleball & Running",
    slug: "pickleball",
    links: [
      {
        labelVi: "Vợt Pickleball Carbon",
        labelEn: "Carbon Pickleball Paddles",
        to: "/products?category=pickleball",
      },
      {
        labelVi: "Giày thể thao & Chạy bộ",
        labelEn: "Sports & Running Shoes",
        to: "/products?category=giay-the-thao",
      },
      {
        labelVi: "Training & Fitness",
        labelEn: "Training & Fitness",
        to: "/products?category=training",
      },
    ],
  },
];

const FEATURED_BRANDS = [
  { label: "Yonex", slug: "yonex" },
  { label: "Victor", slug: "victor" },
  { label: "Li-Ning", slug: "li-ning" },
  { label: "Butterfly", slug: "butterfly" },
  { label: "DHS", slug: "dhs" },
  { label: "Joola", slug: "joola" },
  { label: "Adidas", slug: "adidas" },
  { label: "Nike", slug: "nike" },
];

function formatMoney(value, isEn = false) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return isEn ? "Contact us" : "Liên hệ";
  return `${new Intl.NumberFormat(isEn ? "en-US" : "vi-VN").format(n)}₫`;
}

function getThumb(p) {
  if (p?.image_url) return p.image_url;
  if (p?.primary_image) return p.primary_image;
  if (Array.isArray(p?.images) && p.images[0]) {
    return typeof p.images[0] === "string" ? p.images[0] : p.images[0].image_url;
  }
  const slug = p?.product_slug || p?.slug;
  return slug ? `/uploads/products/${slug}/1.png` : "";
}

export function HeaderLiveSearch({ language: languageProp }) {
  const { language: ctxLanguage, tr } = useLanguage();
  const language = languageProp || ctxLanguage;
  const isEn = language === "en";
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/products?search=${encodeURIComponent(trimmed)}&limit=5`,
          { signal: controller.signal, headers: { Accept: "application/json" } },
        );
        const payload = await res.json().catch(() => null);
        const list =
          payload?.data?.products ||
          payload?.data?.items ||
          (Array.isArray(payload?.data) ? payload.data : []);
        setResults(Array.isArray(list) ? list.slice(0, 5) : []);
      } catch {
        // Ignore aborted searches
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    setOpen(false);
    navigate(trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : "/products");
  };

  return (
    <div ref={containerRef} className="zosan-live-search">
      <form onSubmit={handleSubmit} className="zosan-live-search-form" role="search">
        <Search size={15} className="zosan-live-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={
            isEn
              ? "Search rackets, shoes, table tennis..."
              : "Tìm vợt cầu lông, bóng bàn, giày..."
          }
          aria-label={tr("Tìm kiếm sản phẩm", "Search products")}
        />
        {query && (
          <button
            type="button"
            className="zosan-live-search-clear"
            onClick={() => {
              setQuery("");
              setResults([]);
            }}
            aria-label={tr("Xóa từ khóa", "Clear search query")}
          >
            <X size={13} />
          </button>
        )}
      </form>

      {open && query.trim().length >= 2 && (
        <div className="zosan-live-search-dropdown" role="listbox">
          {loading ? (
            <div className="zosan-live-search-empty">
              {tr("Đang tìm sản phẩm...", "Searching products...")}
            </div>
          ) : results.length === 0 ? (
            <div className="zosan-live-search-empty">
              {isEn
                ? `No products found for “${query.trim()}”`
                : `Không tìm thấy sản phẩm cho “${query.trim()}”`}
            </div>
          ) : (
            <>
              {results.map((item) => {
                const slug = item.product_slug || item.slug || item.product_id;
                const price = item.base_price ?? item.min_price ?? item.price;
                const img = getThumb(item);
                return (
                  <Link
                    key={slug}
                    to={`/products/${slug}`}
                    className="zosan-live-search-item"
                    onClick={() => setOpen(false)}
                  >
                    <div className="zosan-live-search-thumb">
                      {img ? (
                        <img
                          src={img}
                          alt={item.product_name || item.name}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : null}
                    </div>
                    <div className="zosan-live-search-meta">
                      <strong>{item.product_name || item.name}</strong>
                      <span>{formatMoney(price, isEn)}</span>
                    </div>
                  </Link>
                );
              })}
              <button
                type="button"
                className="zosan-live-search-all"
                onClick={handleSubmit}
              >
                {isEn
                  ? `View all results for “${query.trim()}”`
                  : `Xem tất cả kết quả cho “${query.trim()}”`}
                <ChevronRight size={14} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function HeaderMegaMenu({ open, onClose }) {
  const { isEn, tr } = useLanguage();
  if (!open) return null;
  return (
    <div
      className="zosan-mega-menu"
      role="region"
      aria-label={tr("Danh mục sản phẩm", "Product categories")}
    >
      <div className="zosan-mega-grid">
        {MEGA_COLUMNS.map((col) => (
          <div key={col.slug} className="zosan-mega-col">
            <h4>{isEn ? col.titleEn : col.titleVi}</h4>
            <ul>
              {col.links.map((lnk) => (
                <li key={lnk.to}>
                  <Link to={lnk.to} onClick={onClose}>
                    <ChevronRight size={13} />
                    <span>{isEn ? lnk.labelEn : lnk.labelVi}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="zosan-mega-col zosan-mega-brands">
          <h4>{tr("Thương hiệu nổi bật", "Featured Brands")}</h4>
          <div className="zosan-mega-brand-chips">
            {FEATURED_BRANDS.map((b) => (
              <Link
                key={b.slug}
                to={`/products?brand=${b.slug}`}
                className="zosan-mega-brand-chip"
                onClick={onClose}
              >
                {b.label}
              </Link>
            ))}
          </div>
          <div className="zosan-mega-o2o-box">
            <Store size={15} />
            <div>
              <strong>O2O Click &amp; Collect 2H</strong>
              <p>
                {tr(
                  "Đặt online, nhận hàng & đan vợt ngay tại cụm sân SportHub — 0đ phí ship.",
                  "Order online, pick up & get racket stringing at SportHub courts — free shipping.",
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="zosan-mega-footer">
        <Link to="/products?on_sale=1" onClick={onClose} className="zosan-mega-promo">
          <Sparkles size={14} />{" "}
          {tr("Săn Deal Flash Sale giảm đến 30%", "Flash Sale Deals up to 30% off")}
        </Link>
        <Link to="/order-tracking" onClick={onClose} className="zosan-mega-track">
          <Tag size={14} /> {tr("Tra cứu đơn hàng & Bảo hành", "Order Tracking & Warranty")}
        </Link>
      </div>
    </div>
  );
}

export function HeaderStoreSelector({ language: languageProp }) {
  const { language: ctxLanguage, tr } = useLanguage();
  const isEn = (languageProp || ctxLanguage) === "en";
  const [stores, setStores] = useState(DEFAULT_STORES);
  const [selected, setSelected] = useState(getSelectedStore);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    let active = true;
    fetch("/api/shipping-methods", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const locs = payload?.data?.pickup_locations;
        if (Array.isArray(locs) && locs.length > 0) {
          const flagship = locs.filter((l) => l.address);
          if (flagship.length > 0) setStores(flagship);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const chooseStore = (st) => {
    setSelected(st);
    setOpen(false);
    try {
      localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(st));
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: st }));
  };

  const shortLabel = formatStoreNameForLocale(selected?.location_name, isEn);

  return (
    <div ref={ref} className="zosan-store-picker">
      <button
        type="button"
        className="zosan-store-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={tr(
          "Chọn cụm sân / cửa hàng gần bạn để xem tồn kho nhận nhanh 2H",
          "Choose a nearby court hub or store to view 2H pickup stock",
        )}
      >
        <MapPin size={14} aria-hidden="true" />
        <span className="zosan-store-btn-text">{shortLabel}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>

      {open && (
        <div className="zosan-store-dropdown" role="menu">
          <div className="zosan-store-drop-head">
            <strong>
              {tr("Chọn Cụm sân / Cửa hàng gần bạn", "Select Your Nearest Hub / Store")}
            </strong>
            <span>
              {tr(
                "Xem tồn kho thực tế & nhận hàng O2O miễn phí sau 2H",
                "View live stock & enjoy free 2H O2O store pickup",
              )}
            </span>
          </div>
          <div className="zosan-store-list">
            {stores.map((st) => {
              const isCurrent =
                (st.location_code && st.location_code === selected?.location_code) ||
                st.location_name === selected?.location_name;
              return (
                <button
                  key={st.location_id || st.location_name}
                  type="button"
                  className={`zosan-store-item ${isCurrent ? "is-active" : ""}`}
                  onClick={() => chooseStore(st)}
                >
                  <div>
                    <strong>{formatStoreNameForLocale(st.location_name, isEn)}</strong>
                    {st.address && <small>{st.address}</small>}
                  </div>
                  {isCurrent && <Check size={15} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function HeaderTrackOrderButton({ language: languageProp }) {
  const { language: ctxLanguage } = useLanguage();
  const isEn = (languageProp || ctxLanguage) === "en";
  return (
    <Link
      to="/order-tracking"
      className="zosan-track-order-btn"
      title={isEn ? "Track order" : "Tra cứu đơn hàng"}
    >
      <PackageSearch size={16} aria-hidden="true" />
      <span>{isEn ? "Track Order" : "Tra cứu đơn"}</span>
    </Link>
  );
}
