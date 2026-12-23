import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Package,
  Scale,
  Star,
  Store,
  X,
} from "lucide-react";
import { formatCategoryForLocale, useLanguage } from "../../../i18n";
import { formatStoreNameForLocale } from "../../components/HeaderCommerceTools.jsx";
import "./gear-finder.css";

function formatMoney(v, locale = "vi-VN", isEn = false, contactText = "") {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return contactText;
  const formatted = new Intl.NumberFormat(locale).format(n);
  return isEn ? `${formatted} VND` : `${formatted}đ`;
}

export default function ProductQuickViewModal({
  product,
  image,
  price,
  compareAtPrice,
  brand,
  category,
  rating,
  inStock,
  selectedStoreName,
  compared,
  onToggleCompare,
  onClose,
}) {
  const { isEn, locale, tr } = useLanguage();

  useEffect(() => {
    if (!product) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  if (!product) return null;

  const contactLabel = tr("Liên hệ", "Contact us");
  const slug = product.product_slug || product.slug || product.product_id;
  const discount =
    compareAtPrice > price && price > 0
      ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
      : 0;

  return (
    <div
      className="zosan-gf-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zosan-qv-modal"
        role="dialog"
        aria-modal="true"
        aria-label={tr("Xem nhanh sản phẩm", "Product quick view")}
      >
        <button
          type="button"
          className="zosan-qv-close"
          onClick={onClose}
          aria-label={tr("Đóng", "Close")}
        >
          <X size={20} />
        </button>

        <div className="zosan-qv-grid">
          <div className="zosan-qv-media">
            {discount > 0 && <span className="zosan-qv-badge">-{discount}%</span>}
            {image ? (
              <img src={image} alt={product.product_name} />
            ) : (
              <Package size={46} />
            )}
          </div>

          <div className="zosan-qv-content">
            <span className="zosan-qv-meta">
              {brand || "SportHub"} •{" "}
              {formatCategoryForLocale(category, isEn) || tr("Thể thao", "Sports")}
            </span>
            <h2>{product.product_name}</h2>

            <div className="zosan-qv-rating-row">
              <span className="zosan-qv-stars">
                <Star size={14} fill="currentColor" /> {Number(rating || 4.8).toFixed(1)}
              </span>
              <span className="zosan-qv-verified">
                <BadgeCheck size={14} /> {tr("Kiểm định chính hãng", "Authenticity verified")}
              </span>
            </div>

            <div className="zosan-qv-price-row">
              <strong>{formatMoney(price, locale, isEn, contactLabel)}</strong>
              {compareAtPrice > price && (
                <del>{formatMoney(compareAtPrice, locale, isEn, contactLabel)}</del>
              )}
            </div>

            <p className="zosan-qv-desc">
              {product.short_description ||
                product.description ||
                tr(
                  "Sản phẩm thể thao chính hãng, hỗ trợ tư vấn kỹ thuật và bảo hành minh bạch trên toàn hệ thống SportHub.",
                  "Authentic sports gear with expert technical guidance and transparent warranty across all SportHub locations.",
                )}
            </p>

            <div className="zosan-qv-o2o-box">
              <Store size={16} />
              <div>
                <strong>
                      {inStock
                        ? tr("Có sẵn hôm nay tại {store}", "In stock today at {store}", {
                            store:
                              (selectedStoreName
                                ? formatStoreNameForLocale(selectedStoreName, isEn)
                                : "") ||
                              tr("Hệ thống Cụm sân SportHub", "SportHub Court Hubs"),
                          })
                        : tr("Tạm hết hàng tại chi nhánh này", "Temporarily out of stock at this branch")}
                </strong>
                <span>
                  {tr(
                    "Đặt online nhận ngay sau 30 phút – 2H (0đ) • Hỗ trợ đan/dán vợt miễn phí",
                    "Order online & pick up in 30 mins – 2H (Free) • Free racket stringing/assembly",
                  )}
                </span>
              </div>
            </div>

            <div className="zosan-qv-actions">
              <Link to={`/products/${slug}`} className="zosan-qv-primary" onClick={onClose}>
                {tr("Xem chi tiết & Chọn phiên bản", "View details & Select options")}{" "}
                <ArrowRight size={16} />
              </Link>
              {typeof onToggleCompare === "function" && (
                <button
                  type="button"
                  className={`zosan-qv-secondary ${compared ? "is-active" : ""}`}
                  onClick={() => onToggleCompare(product)}
                >
                  {compared ? <Check size={15} /> : <Scale size={15} />}
                  {compared ? tr("Đã chọn so sánh", "Added to compare") : tr("So sánh", "Compare")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
