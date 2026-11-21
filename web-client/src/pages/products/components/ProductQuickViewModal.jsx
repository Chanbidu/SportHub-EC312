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
import "./gear-finder.css";

function formatMoney(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return "Liên hệ";
  return `${new Intl.NumberFormat("vi-VN").format(n)}đ`;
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
  useEffect(() => {
    if (!product) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  if (!product) return null;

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
      <div className="zosan-qv-modal" role="dialog" aria-modal="true" aria-label="Xem nhanh sản phẩm">
        <button type="button" className="zosan-qv-close" onClick={onClose} aria-label="Đóng">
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
              {brand || "SportHub"} • {category || "Thể thao"}
            </span>
            <h2>{product.product_name}</h2>

            <div className="zosan-qv-rating-row">
              <span className="zosan-qv-stars">
                <Star size={14} fill="currentColor" /> {Number(rating || 4.8).toFixed(1)}
              </span>
              <span className="zosan-qv-verified">
                <BadgeCheck size={14} /> Kiểm định chính hãng
              </span>
            </div>

            <div className="zosan-qv-price-row">
              <strong>{formatMoney(price)}</strong>
              {compareAtPrice > price && <del>{formatMoney(compareAtPrice)}</del>}
            </div>

            <p className="zosan-qv-desc">
              {product.short_description ||
                product.description ||
                "Sản phẩm thể thao chính hãng, hỗ trợ tư vấn kỹ thuật và bảo hành minh bạch trên toàn hệ thống SportHub."}
            </p>

            <div className="zosan-qv-o2o-box">
              <Store size={16} />
              <div>
                <strong>
                  {inStock
                    ? `Có sẵn hôm nay tại ${selectedStoreName || "Hệ thống Cụm sân SportHub"}`
                    : "Tạm hết hàng tại chi nhánh này"}
                </strong>
                <span>Đặt online nhận ngay sau 30 phút – 2H (0đ) • Hỗ trợ đan/dán vợt miễn phí</span>
              </div>
            </div>

            <div className="zosan-qv-actions">
              <Link to={`/products/${slug}`} className="zosan-qv-primary" onClick={onClose}>
                Xem chi tiết &amp; Chọn phiên bản <ArrowRight size={16} />
              </Link>
              {typeof onToggleCompare === "function" && (
                <button
                  type="button"
                  className={`zosan-qv-secondary ${compared ? "is-active" : ""}`}
                  onClick={() => onToggleCompare(product)}
                >
                  {compared ? <Check size={15} /> : <Scale size={15} />}
                  {compared ? "Đã chọn so sánh" : "So sánh"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
