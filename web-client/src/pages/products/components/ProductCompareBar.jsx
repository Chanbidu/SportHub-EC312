import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Package, Scale, Star, Trash2, X } from "lucide-react";
import { formatCategoryForLocale, useLanguage } from "../../../i18n";
import "./product-phase3.css";

function formatMoney(v, locale = "vi-VN", isEn = false, contactText = "") {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return contactText;
  const formatted = new Intl.NumberFormat(locale).format(n);
  return isEn ? `${formatted} VND` : `${formatted}đ`;
}

export default function ProductCompareBar({
  items,
  isOpen,
  onOpenModal,
  onCloseModal,
  onRemove,
  onClear,
}) {
  const { isEn, locale, tr } = useLanguage();
  if (!Array.isArray(items) || items.length === 0) return null;

  const contactLabel = tr("Liên hệ", "Contact us");

  return (
    <>
      <div
        className="zosan-compare-bar"
        role="region"
        aria-label={tr("So sánh sản phẩm", "Compare products")}
      >
        <div className="zosan-compare-bar-inner">
          <div className="zosan-compare-slots">
            {items.map((item) => (
              <div key={item.slug} className="zosan-compare-chip">
                <div className="zosan-compare-chip-thumb">
                  {item.image ? (
                    <img src={item.image} alt={item.name} />
                  ) : (
                    <Package size={16} />
                  )}
                </div>
                <div className="zosan-compare-chip-info">
                  <strong>{item.name}</strong>
                  <span>{formatMoney(item.price, locale, isEn, contactLabel)}</span>
                </div>
                <button
                  type="button"
                  className="zosan-compare-chip-remove"
                  onClick={() => onRemove(item.slug)}
                  aria-label={tr("Bỏ {name} khỏi so sánh", "Remove {name} from comparison", {
                    name: item.name,
                  })}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {Array.from({ length: Math.max(0, 3 - items.length) }).map((_, i) => (
              <div key={`empty-${i}`} className="zosan-compare-slot-empty">
                {tr("+ Chọn thêm SP ({count}/3)", "+ Add product ({count}/3)", {
                  count: items.length,
                })}
              </div>
            ))}
          </div>

          <div className="zosan-compare-actions">
            <button
              type="button"
              className="zosan-compare-clear"
              onClick={onClear}
            >
              <Trash2 size={14} /> {tr("Xóa hết", "Clear all")}
            </button>
            <button
              type="button"
              className="zosan-compare-submit"
              disabled={items.length < 2}
              onClick={onOpenModal}
            >
              <Scale size={15} />{" "}
              {tr("So sánh ngay ({count})", "Compare now ({count})", { count: items.length })}
            </button>
          </div>
        </div>
      </div>

      {isOpen && (
        <div
          className="zosan-compare-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseModal();
          }}
        >
          <div
            className="zosan-compare-modal"
            role="dialog"
            aria-modal="true"
            aria-label={tr("Bảng so sánh sản phẩm", "Product comparison table")}
          >
            <div className="zosan-compare-modal-head">
              <div>
                <span className="zosan-p3-eyebrow">
                  {tr("SO SÁNH SẢN PHẨM CHI TIẾT", "DETAILED PRODUCT COMPARISON")}
                </span>
                <h2>
                  {tr(
                    "Đối chiếu chi tiết {count} sản phẩm",
                    "Side-by-side comparison of {count} products",
                    { count: items.length },
                  )}
                </h2>
              </div>
              <button
                type="button"
                className="zosan-compare-close"
                onClick={onCloseModal}
                aria-label={tr("Đóng bảng so sánh", "Close comparison modal")}
              >
                <X size={20} />
              </button>
            </div>

            <div className="zosan-compare-table-wrap">
              <table className="zosan-compare-table">
                <thead>
                  <tr>
                    <th>{tr("Tiêu chí", "Specification")}</th>
                    {items.map((item) => (
                      <th key={item.slug}>
                        <div className="zosan-compare-col-head">
                          <div className="zosan-compare-col-img">
                            {item.image ? (
                              <img src={item.image} alt={item.name} />
                            ) : (
                              <Package size={28} />
                            )}
                          </div>
                          <strong>{item.name}</strong>
                          <button
                            type="button"
                            className="zosan-compare-col-rm"
                            onClick={() => onRemove(item.slug)}
                          >
                            {tr("Bỏ chọn", "Remove")}
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{tr("Giá bán", "Price")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <strong className="zosan-compare-price">
                          {formatMoney(item.price, locale, isEn, contactLabel)}
                        </strong>
                        {item.compareAtPrice > item.price && (
                          <div className="zosan-compare-old-price">
                            {formatMoney(item.compareAtPrice, locale, isEn, contactLabel)}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Thương hiệu", "Brand")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>{item.brand || "ZoSan"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Danh mục", "Category")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        {formatCategoryForLocale(item.category, isEn) || tr("Thể thao", "Sports")}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Đánh giá", "Rating")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <span className="zosan-compare-rating">
                          <Star size={14} fill="currentColor" />{" "}
                          {Number(item.rating || 4.8).toFixed(1)} / 5.0
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Tình trạng kho", "Stock status")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <span
                          className={`zosan-compare-stock ${
                            item.inStock ? "is-ok" : "is-out"
                          }`}
                        >
                          {item.inStock ? (
                            <>
                              <Check size={13} /> {tr("Còn hàng (O2O 2H)", "In stock (2H O2O Pickup)")}
                            </>
                          ) : (
                            tr("Hết hàng", "Out of stock")
                          )}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Mô tả nổi bật", "Highlights")}</td>
                    {items.map((item) => (
                      <td key={item.slug} className="zosan-compare-desc">
                        {item.description ||
                          tr(
                            "Sản phẩm chính hãng kiểm định ZoSan, hỗ trợ giao nhanh và nhận tại cụm sân.",
                            "Authentic ZoSan-verified product with express delivery and court hub pickup.",
                          )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>{tr("Hành động", "Action")}</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <Link
                          to={`/products/${item.slug}`}
                          className="zosan-compare-detail-link"
                          onClick={onCloseModal}
                        >
                          {tr("Xem chi tiết", "View details")} <ArrowRight size={14} />
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
