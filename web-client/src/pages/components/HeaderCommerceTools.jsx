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
    title: "Cầu lông",
    slug: "vot-cau-long",
    links: [
      { label: "Vợt cầu lông chính hãng", to: "/products?category=vot-cau-long" },
      { label: "Giày cầu lông chuyên dụng", to: "/products?category=giay-cau-long" },
      { label: "Phụ kiện & Cước đan vợt", to: "/products?category=phu-kien-the-thao" },
    ],
  },
  {
    title: "Bóng bàn",
    slug: "bong-ban",
    links: [
      { label: "Tất cả dụng cụ bóng bàn", to: "/products?category=bong-ban" },
      { label: "Cốt vợt bóng bàn (Butterfly, DHS)", to: "/products?category=cot-vot-bong-ban" },
      { label: "Mặt vợt bóng bàn (Dán miễn phí)", to: "/products?category=mat-vot-bong-ban" },
    ],
  },
  {
    title: "Pickleball & Chạy bộ",
    slug: "pickleball",
    links: [
      { label: "Vợt Pickleball Carbon", to: "/products?category=pickleball" },
      { label: "Giày thể thao & Chạy bộ", to: "/products?category=giay-the-thao" },
      { label: "Training & Fitness", to: "/products?category=training" },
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

function formatMoney(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return "Liên hệ";
  return `${new Intl.NumberFormat("vi-VN").format(n)}đ`;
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

export function HeaderLiveSearch({ language = "vi" }) {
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
            language === "en"
              ? "Search rackets, shoes, table tennis..."
              : "Tìm vợt cầu lông, bóng bàn, giày..."
          }
          aria-label="Tìm kiếm sản phẩm"
        />
        {query && (
          <button
            type="button"
            className="zosan-live-search-clear"
            onClick={() => {
              setQuery("");
              setResults([]);
            }}
            aria-label="Xóa từ khóa"
          >
            <X size={13} />
          </button>
        )}
      </form>

      {open && query.trim().length >= 2 && (
        <div className="zosan-live-search-dropdown" role="listbox">
          {loading ? (
            <div className="zosan-live-search-empty">Đang tìm sản phẩm...</div>
          ) : results.length === 0 ? (
            <div className="zosan-live-search-empty">
              Không tìm thấy sản phẩm cho &ldquo;{query.trim()}&rdquo;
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
                      <span>{formatMoney(price)}</span>
                    </div>
                  </Link>
                );
              })}
              <button
                type="button"
                className="zosan-live-search-all"
                onClick={handleSubmit}
              >
                Xem tất cả kết quả cho &ldquo;{query.trim()}&rdquo;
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
  if (!open) return null;
  return (
    <div className="zosan-mega-menu" role="region" aria-label="Danh mục sản phẩm">
      <div className="zosan-mega-grid">
        {MEGA_COLUMNS.map((col) => (
          <div key={col.slug} className="zosan-mega-col">
            <h4>{col.title}</h4>
            <ul>
              {col.links.map((lnk) => (
                <li key={lnk.to}>
                  <Link to={lnk.to} onClick={onClose}>
                    <ChevronRight size={13} />
                    <span>{lnk.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="zosan-mega-col zosan-mega-brands">
          <h4>Thương hiệu nổi bật</h4>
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
              <p>Đặt online, nhận hàng &amp; đan vợt ngay tại cụm sân ZoSan — 0đ phí ship.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="zosan-mega-footer">
        <Link to="/products?on_sale=1" onClick={onClose} className="zosan-mega-promo">
          <Sparkles size={14} /> Săn Deal Flash Sale giảm đến 30%
        </Link>
        <Link to="/order-tracking" onClick={onClose} className="zosan-mega-track">
          <Tag size={14} /> Tra cứu đơn hàng &amp; Bảo hành
        </Link>
      </div>
    </div>
  );
}

export function HeaderStoreSelector() {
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

  const shortLabel = String(selected?.location_name || "Cụm sân Q.1")
    .replace("ZoSan Flagship & ", "")
    .replace("ZoSan Store & ", "");

  return (
    <div ref={ref} className="zosan-store-picker">
      <button
        type="button"
        className="zosan-store-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="Chọn cụm sân / cửa hàng gần bạn để xem tồn kho nhận nhanh 2H"
      >
        <MapPin size={14} aria-hidden="true" />
        <span className="zosan-store-btn-text">{shortLabel}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>

      {open && (
        <div className="zosan-store-dropdown" role="menu">
          <div className="zosan-store-drop-head">
            <strong>Chọn Cụm sân / Cửa hàng gần bạn</strong>
            <span>Xem tồn kho thực tế &amp; nhận hàng O2O miễn phí sau 2H</span>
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
                    <strong>{st.location_name}</strong>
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

export function HeaderTrackOrderButton({ language = "vi" }) {
  return (
    <Link
      to="/order-tracking"
      className="zosan-track-order-btn"
      title={language === "en" ? "Track order" : "Tra cứu đơn hàng"}
    >
      <PackageSearch size={16} aria-hidden="true" />
      <span>{language === "en" ? "Track" : "Tra cứu đơn"}</span>
    </Link>
  );
}
