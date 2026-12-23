import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  Calculator,
  Check,
  Gift,
  MapPin,
  Package,
  Sparkles,
  Store,
} from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./conversion-suite.css";

function formatMoney(v, locale = "vi-VN", isEn = false) {
  const formatted = new Intl.NumberFormat(locale).format(Math.round(Number(v || 0)));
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

export default function ProductConversionSuite({ product, currentPrice = 0, inStock = true }) {
  const { isEn, locale, tr } = useLanguage();
  const [bundleItems, setBundleItems] = useState([]);
  const [selectedSlugs, setSelectedSlugs] = useState([]);
  const [partnerStores, setPartnerStores] = useState([]);

  // 0% Installment Calculator state (for products >= 3,000,000đ)
  const [downPct, setDownPct] = useState(20);
  const [months, setMonths] = useState(6);

  const price = Number(currentPrice || product?.base_price || 0);

  useEffect(() => {
    let active = true;
    fetch("/api/products?category=phu-kien-the-thao&limit=4", {
      headers: { Accept: "application/json" },
    })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list = (payload?.data?.products || []).filter(
          (p) => (p.product_slug || p.slug) !== (product?.product_slug || product?.slug),
        );
        const top3 = list.slice(0, 3);
        setBundleItems(top3);
        if (top3[0]) {
          setSelectedSlugs([top3[0].product_slug || top3[0].slug]);
        }
      })
      .catch(() => {});

    fetch("/api/shipping-methods", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const locs = (payload?.data?.pickup_locations || []).filter((l) => l.address);
        if (locs.length > 0) setPartnerStores(locs.slice(0, 4));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [product?.product_slug, product?.slug]);

  const toggleBundleItem = (slug) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const bundleSummary = useMemo(() => {
    const picked = bundleItems.filter((it) =>
      selectedSlugs.includes(it.product_slug || it.slug),
    );
    const addonTotal = picked.reduce(
      (sum, it) => sum + Number(it.base_price ?? it.min_price ?? 0),
      0,
    );
    return {
      count: picked.length,
      total: price + addonTotal,
    };
  }, [bundleItems, selectedSlugs, price]);

  const installment = useMemo(() => {
    const downAmount = Math.round((price * downPct) / 100);
    const loanAmount = Math.max(0, price - downAmount);
    const perMonth = Math.round(loanAmount / months);
    return { downAmount, loanAmount, perMonth };
  }, [price, downPct, months]);

  return (
    <div className="zosan-conv-suite">
      {/* 1. Recommended Add-on Accessories */}
      {bundleItems.length > 0 && (
        <section className="zosan-cs-card">
          <div className="zosan-cs-section-head">
            <div>
              <span className="zosan-p3-eyebrow">
                <Gift size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                {tr("PHỤ KIỆN ĐỀ XUẤT CÙNG BỘ MÔN", "RECOMMENDED SPORT ACCESSORIES")}
              </span>
              <h3>{tr("Phụ kiện thường mua kèm sản phẩm này", "Frequently bought together")}</h3>
            </div>
            {bundleSummary.count > 0 && (
              <div className="zosan-cs-bundle-total">
                <span>
                  {tr("Ước tính ({count} món):", "Estimated ({count} items):", {
                    count: bundleSummary.count + 1,
                  })}{" "}
                  <strong>{formatMoney(bundleSummary.total, locale, isEn)}</strong>
                </span>
                <small>
                  {tr(
                    "Áp dụng mã giảm giá thêm tại bước thanh toán",
                    "Apply extra promo codes at checkout",
                  )}
                </small>
              </div>
            )}
          </div>

          <div className="zosan-cs-bundle-grid">
            {bundleItems.map((item) => {
              const slug = item.product_slug || item.slug;
              const checked = selectedSlugs.includes(slug);
              const orig = Number(item.base_price ?? item.min_price ?? 0);
              const img = getThumb(item);
              return (
                <div
                  key={slug}
                  className={`zosan-cs-bundle-item ${checked ? "is-selected" : ""}`}
                >
                  <button
                    type="button"
                    className="zosan-cs-bundle-check"
                    onClick={() => toggleBundleItem(slug)}
                    aria-pressed={checked}
                  >
                    {checked && <Check size={13} />}
                  </button>
                  <Link to={`/products/${slug}`} className="zosan-cs-bundle-thumb">
                    {img ? <img src={img} alt={item.product_name} /> : <Package size={20} />}
                  </Link>
                  <div className="zosan-cs-bundle-info">
                    <Link to={`/products/${slug}`}>{item.product_name}</Link>
                    <div className="zosan-cs-bundle-prices">
                      <strong>{formatMoney(orig, locale, isEn)}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. 0% Installment Calculator (>= 3,000,000 VND) + O2O Partner Stores */}
      <div className={`zosan-cs-two-col ${price >= 3000000 ? "has-two" : ""}`}>
        {price >= 3000000 && (
          <section className="zosan-cs-card">
            <div className="zosan-cs-head-inline" style={{ marginBottom: 14 }}>
              <Calculator size={18} />
              <div>
                <span className="zosan-p3-eyebrow">
                  {tr("HỖ TRỢ TÀI CHÍNH LINH HOẠT", "FLEXIBLE FINANCING")}
                </span>
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  {tr("Bảng tính Trả góp 0% Lãi suất", "0% Interest Installment Calculator")}
                </h3>
              </div>
            </div>

            <div className="zosan-cs-inst-controls">
              <div>
                <label>{tr("Trả trước:", "Down payment:")}</label>
                <div className="zosan-cs-pill-group">
                  {[0, 20, 30].map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={downPct === p ? "is-active" : ""}
                      onClick={() => setDownPct(p)}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label>{tr("Kỳ hạn:", "Term:")}</label>
                <div className="zosan-cs-pill-group">
                  {[3, 6, 9, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={months === m ? "is-active" : ""}
                      onClick={() => setMonths(m)}
                    >
                      {tr("{m} tháng", "{m} mos", { m })}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="zosan-cs-inst-result">
              <div>
                <span>{tr("Trả trước ({pct}%)", "Down payment ({pct}%)", { pct: downPct })}</span>
                <strong>{formatMoney(installment.downAmount, locale, isEn)}</strong>
              </div>
              <div>
                <span>
                  {tr("Góp mỗi tháng ({m} kỳ)", "Monthly payment ({m} mos)", { m: months })}
                </span>
                <strong className="is-highlight">
                  {formatMoney(installment.perMonth, locale, isEn)}
                  {tr("/tháng", "/mo")}
                </strong>
              </div>
              <div>
                <span>{tr("Lãi suất áp dụng", "Interest rate")}</span>
                <strong className="is-free">
                  {tr("0% (Thẻ tín dụng / VNPAY)", "0% (Credit Card / VNPAY)")}
                </strong>
              </div>
            </div>
          </section>
        )}

        {/* 3. O2O Court Hubs & Partner Stores */}
        <section className="zosan-cs-card">
          <div className="zosan-cs-head-inline" style={{ marginBottom: 14 }}>
            <Building2 size={18} />
            <div>
              <span className="zosan-p3-eyebrow">
                {tr("TỔNG HỢP NGUỒN HÀNG & ĐIỂM BÁN O2O", "O2O STOCK & PICKUP LOCATIONS")}
              </span>
              <h3 style={{ margin: 0, fontSize: 17 }}>
                {tr("Hệ thống Cụm sân & Đối tác đang có hàng", "Available at Court Hubs & Partner Stores")}
              </h3>
            </div>
          </div>

          <div className="zosan-cs-store-list">
            {(partnerStores.length > 0
              ? partnerStores
              : [
                  {
                    location_id: 1,
                    location_name: tr(
                      "SportHub Flagship & Cụm sân Quận 1",
                      "SportHub Flagship & District 1 Court Hub",
                    ),
                    address: tr("128 Nguyễn Trãi, Q.1, TP.HCM", "128 Nguyen Trai, Dist. 1, HCMC"),
                  },
                  {
                    location_id: 2,
                    location_name: tr(
                      "SportHub Store & Cụm sân Thủ Đức",
                      "SportHub Store & Thu Duc Court Hub",
                    ),
                    address: tr("45 Võ Văn Ngân, TP. Thủ Đức", "45 Vo Van Ngan, Thu Duc City"),
                  },
                  {
                    location_id: 3,
                    location_name: tr(
                      "SportHub Store & Cụm sân Cầu Giấy",
                      "SportHub Store & Cau Giay Court Hub",
                    ),
                    address: tr("88 Xuân Thủy, Cầu Giấy, Hà Nội", "88 Xuan Thuy, Cau Giay, Hanoi"),
                  },
                ]
            ).map((st, idx) => (
              <div key={st.location_id || idx} className="zosan-cs-store-row">
                <div className="zosan-cs-store-left">
                  <Store size={15} />
                  <div>
                    <strong>{st.location_name}</strong>
                    <small>
                      <MapPin size={11} /> {st.address}
                    </small>
                  </div>
                </div>
                <div className="zosan-cs-store-right">
                  <strong>{formatMoney(price, locale, isEn)}</strong>
                  <span style={!inStock ? { color: "#f59e0b" } : undefined}>
                    <Sparkles size={11} />{" "}
                    {inStock
                      ? tr("Sẵn hàng • Nhận 2H", "In stock • 2H Pickup")
                      : tr("Tạm hết hàng • Liên hệ giữ hàng", "Temporarily out of stock • Contact to reserve")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
