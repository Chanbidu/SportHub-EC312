import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Package, Sparkles } from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./conversion-suite.css";

const RECENT_KEY = "zosan_recently_viewed_v1";

const SPOTLIGHT_BRANDS = [
  { slug: "", label: null },
  { slug: "yonex", label: "YONEX" },
  { slug: "victor", label: "VICTOR" },
  { slug: "li-ning", label: "LI-NING" },
  { slug: "butterfly", label: "BUTTERFLY" },
  { slug: "joola", label: "JOOLA" },
  { slug: "selkirk", label: "SELKIRK" },
  { slug: "wilson", label: "WILSON" },
  { slug: "babolat", label: "BABOLAT" },
  { slug: "adidas", label: "ADIDAS" },
  { slug: "nike", label: "NIKE" },
  { slug: "mizuno", label: "MIZUNO" },
  { slug: "kumpoo", label: "KUMPOO" },
];

function formatMoney(v, locale = "vi-VN", isEn = false, contactText = "") {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return contactText;
  const formatted = new Intl.NumberFormat(locale).format(n);
  return isEn ? `${formatted} VND` : `${formatted}đ`;
}

export function recordRecentlyViewed(product) {
  if (!product) return;
  const slug = product.product_slug || product.slug;
  if (!slug) return;
  const img =
    product.image_url ||
    product.primary_image ||
    (Array.isArray(product.images) && product.images[0]
      ? typeof product.images[0] === "string"
        ? product.images[0]
        : product.images[0].image_url
      : "");

  const snapshot = {
    slug,
    name: product.product_name || product.name || slug,
    brand: product.brand_name || "",
    price: Number(product.base_price ?? product.min_price ?? product.price ?? 0),
    image: img || "",
  };

  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list)
      ? list.filter((it) => it && it.slug !== slug)
      : [];
    const next = [snapshot, ...filtered].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function BrandSpotlightStrip({ activeBrand, onSelectBrand }) {
  const { tr } = useLanguage();

  return (
    <div className="zosan-brand-strip" aria-label={tr("Thương hiệu nổi bật", "Featured brands")}>
      <span className="zosan-brand-strip-label">
        <Sparkles size={13} /> {tr("Hãng nổi bật:", "Top brands:")}
      </span>
      <div className="zosan-brand-strip-scroll">
        {SPOTLIGHT_BRANDS.map((b) => (
          <button
            key={b.slug || "all"}
            type="button"
            className={`zosan-brand-pill ${activeBrand === b.slug ? "is-active" : ""}`}
            onClick={() => onSelectBrand(b.slug)}
          >
            {b.slug === "" ? tr("Tất cả hãng", "All brands") : b.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function RecentlyViewedStrip() {
  const { isEn, locale, tr } = useLanguage();
  const [items, setItems] = useState([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setItems(parsed.slice(0, 6));
    } catch {
      // ignore
    }
  }, []);

  if (items.length === 0) return null;

  const contactLabel = tr("Liên hệ", "Contact us");

  return (
    <section
      className="zosan-recent-section"
      aria-label={tr("Sản phẩm bạn vừa xem", "Recently viewed products")}
    >
      <div className="zosan-cs-head-inline" style={{ marginBottom: 14 }}>
        <Clock size={17} />
        <div>
          <span className="zosan-p3-eyebrow">
            {tr("GỢI Ý TIẾP TỤC MUA SẮM", "CONTINUE SHOPPING")}
          </span>
          <h3 style={{ margin: 0, fontSize: 18 }}>
            {tr("Sản phẩm bạn vừa xem gần đây", "Recently viewed products")}
          </h3>
        </div>
      </div>

      <div className="zosan-recent-grid">
        {items.map((it) => (
          <Link key={it.slug} to={`/products/${it.slug}`} className="zosan-recent-card">
            <div className="zosan-recent-thumb">
              {it.image ? <img src={it.image} alt={it.name} loading="lazy" /> : <Package size={22} />}
            </div>
            <div className="zosan-recent-info">
              {it.brand && <span>{it.brand}</span>}
              <h4>{it.name}</h4>
              <strong>{formatMoney(it.price, locale, isEn, contactLabel)}</strong>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
