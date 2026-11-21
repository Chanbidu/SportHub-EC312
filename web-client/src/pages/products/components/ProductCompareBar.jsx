import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Package, Scale, Star, Trash2, X } from "lucide-react";
import "./product-phase3.css";

function formatMoney(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return "Liên hệ";
  return `${new Intl.NumberFormat("vi-VN").format(n)}đ`;
}

export default function ProductCompareBar({
  items,
  isOpen,
  onOpenModal,
  onCloseModal,
  onRemove,
  onClear,
}) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <>
      <div className="zosan-compare-bar" role="region" aria-label="So sánh sản phẩm">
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
                  <span>{formatMoney(item.price)}</span>
                </div>
                <button
                  type="button"
                  className="zosan-compare-chip-remove"
                  onClick={() => onRemove(item.slug)}
                  aria-label={`Bỏ ${item.name} khỏi so sánh`}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {Array.from({ length: Math.max(0, 3 - items.length) }).map((_, i) => (
              <div key={`empty-${i}`} className="zosan-compare-slot-empty">
                + Chọn thêm SP ({items.length}/3)
              </div>
            ))}
          </div>

          <div className="zosan-compare-actions">
            <button
              type="button"
              className="zosan-compare-clear"
              onClick={onClear}
            >
              <Trash2 size={14} /> Xóa hết
            </button>
            <button
              type="button"
              className="zosan-compare-submit"
              disabled={items.length < 2}
              onClick={onOpenModal}
            >
              <Scale size={15} /> So sánh ngay ({items.length})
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
            aria-label="Bảng so sánh sản phẩm"
          >
            <div className="zosan-compare-modal-head">
              <div>
                <span className="zosan-p3-eyebrow">SO SÁNH SẢN PHẨM CHI TIẾT</span>
                <h2>Đối chiếu chi tiết {items.length} sản phẩm</h2>
              </div>
              <button
                type="button"
                className="zosan-compare-close"
                onClick={onCloseModal}
                aria-label="Đóng bảng so sánh"
              >
                <X size={20} />
              </button>
            </div>

            <div className="zosan-compare-table-wrap">
              <table className="zosan-compare-table">
                <thead>
                  <tr>
                    <th>Tiêu chí</th>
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
                            Bỏ chọn
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Giá bán</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <strong className="zosan-compare-price">
                          {formatMoney(item.price)}
                        </strong>
                        {item.compareAtPrice > item.price && (
                          <div className="zosan-compare-old-price">
                            {formatMoney(item.compareAtPrice)}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Thương hiệu</td>
                    {items.map((item) => (
                      <td key={item.slug}>{item.brand || "ZoSan"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Danh mục</td>
                    {items.map((item) => (
                      <td key={item.slug}>{item.category || "Thể thao"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Đánh giá</td>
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
                    <td>Tình trạng kho</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <span
                          className={`zosan-compare-stock ${
                            item.inStock ? "is-ok" : "is-out"
                          }`}
                        >
                          {item.inStock ? (
                            <>
                              <Check size={13} /> Còn hàng (O2O 2H)
                            </>
                          ) : (
                            "Hết hàng"
                          )}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Mô tả nổi bật</td>
                    {items.map((item) => (
                      <td key={item.slug} className="zosan-compare-desc">
                        {item.description ||
                          "Sản phẩm chính hãng kiểm định ZoSan, hỗ trợ giao nhanh và nhận tại cụm sân."}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Hành động</td>
                    {items.map((item) => (
                      <td key={item.slug}>
                        <Link
                          to={`/products/${item.slug}`}
                          className="zosan-compare-detail-link"
                          onClick={onCloseModal}
                        >
                          Xem chi tiết <ArrowRight size={14} />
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
