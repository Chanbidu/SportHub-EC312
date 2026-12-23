import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Package, Sparkles, Tag, Truck } from "lucide-react";
import { formatCouponForLocale, useLanguage } from "../../../i18n";
import "./conversion-suite.css";

const FREESHIP_THRESHOLD = 1000000;

function formatMoney(v, locale = "vi-VN", isEn = false) {
  const formatted = new Intl.NumberFormat(locale).format(Number(v || 0));
  return isEn ? `${formatted} VND` : `${formatted}đ`;
}

function getThumb(p) {
  if (p?.image_url) return p.image_url;
  if (p?.primary_image) return p.primary_image;
  if (Array.isArray(p?.images) && p.images[0]) {
    return typeof p.images[0] === "string" ? p.images[0] : p.images[0].image_url;
  }
  return "";
}

export default function CartUpsellFreeship({ subtotal = 0 }) {
  const { isEn, locale, tr } = useLanguage();
  const [addons, setAddons] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [copiedCode, setCopiedCode] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/products?category=phu-kien-the-thao&limit=4", {
      headers: { Accept: "application/json" },
    })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list = payload?.data?.products || payload?.data?.items || [];
        if (Array.isArray(list)) setAddons(list.slice(0, 4));
      })
      .catch(() => {});

    fetch("/api/coupons/available", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (active && Array.isArray(payload?.data?.coupons)) {
          setCoupons(payload.data.coupons.slice(0, 3));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const remaining = Math.max(0, FREESHIP_THRESHOLD - Number(subtotal || 0));
  const pct = Math.min(100, Math.round((Number(subtotal || 0) / FREESHIP_THRESHOLD) * 100));

  const copyCode = (code) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 2000);
  };

  return (
    <div className="zosan-cart-upsell-wrap">
      {/* 1. Freeship Progress Bar */}
      <div className="zosan-cs-card zosan-cs-freeship">
        <div className="zosan-cs-freeship-row">
          <Truck size={18} />
          {remaining > 0 ? (
            isEn ? (
              <span>
                Add <strong>{formatMoney(remaining, locale, isEn)}</strong> more for{" "}
                <strong>Free nationwide shipping</strong> (or choose Free Court Hub Pickup at checkout).
              </span>
            ) : (
              <span>
                Mua thêm <strong>{formatMoney(remaining, locale, isEn)}</strong> để được{" "}
                <strong>Miễn phí vận chuyển toàn quốc</strong> (hoặc chọn Nhận tại Cụm sân 0đ ở bước thanh toán).
              </span>
            )
          ) : isEn ? (
            <span>
              🎉 Congratulations! Your order qualifies for{" "}
              <strong>Free standard nationwide shipping!</strong>
            </span>
          ) : (
            <span>
              🎉 Chúc mừng! Đơn hàng của bạn đã đạt <strong>Miễn phí vận chuyển tiêu chuẩn toàn quốc!</strong>
            </span>
          )}
        </div>
        <div className="zosan-cs-track">
          <div className="zosan-cs-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* 2. Quick Voucher Strip */}
      {coupons.length > 0 && (
        <div className="zosan-cs-card zosan-cs-cart-vouchers">
          <div className="zosan-cs-head-inline">
            <Tag size={15} />
            <strong>
              {tr("Mã giảm giá khả dụng cho giỏ hàng của bạn:", "Available discount codes for your cart:")}
            </strong>
          </div>
          <div className="zosan-cs-voucher-row">
            {coupons.map((c) => {
              const copied = copiedCode === c.code;
              const locCoupon = formatCouponForLocale(c, isEn);
              return (
                <button
                  key={c.code}
                  type="button"
                  className={`zosan-cs-voucher-chip ${copied ? "is-copied" : ""}`}
                  onClick={() => copyCode(c.code)}
                  title={locCoupon.desc || locCoupon.name}
                >
                  <span>
                    <b>{c.code}</b> · {locCoupon.name}
                  </span>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Upsell Accessories to Reach Freeship */}
      {addons.length > 0 && (
        <div className="zosan-cs-card">
          <div className="zosan-cs-head-inline" style={{ marginBottom: 12 }}>
            <Sparkles size={16} />
            <strong>
              {tr(
                "Gợi ý phụ kiện mua kèm (Cước, Quấn cán, Balo, Túi vợt)",
                "Recommended add-on accessories (Strings, Overgrips, Backpacks, Racket Bags)",
              )}
            </strong>
          </div>
          <div className="zosan-cs-addon-grid">
            {addons.map((item) => {
              const slug = item.product_slug || item.slug || item.product_id;
              const img = getThumb(item);
              const price = Number(item.base_price ?? item.min_price ?? 0);
              return (
                <Link key={slug} to={`/products/${slug}`} className="zosan-cs-addon-card">
                  <div className="zosan-cs-addon-thumb">
                    {img ? <img src={img} alt={item.product_name} loading="lazy" /> : <Package size={22} />}
                  </div>
                  <div className="zosan-cs-addon-body">
                    <h4>{item.product_name}</h4>
                    <strong>{formatMoney(price, locale, isEn)}</strong>
                    <span>{tr("Xem & Thêm vào giỏ →", "View & Add to cart →")}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
