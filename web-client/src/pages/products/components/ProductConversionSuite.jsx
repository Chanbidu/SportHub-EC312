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
import "./conversion-suite.css";

function formatMoney(v) {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(Number(v || 0)))}đ`;
}

function getThumb(p) {
  if (p?.image_url) return p.image_url;
  if (p?.primary_image) return p.primary_image;
  if (Array.isArray(p?.images) && p.images[0]) {
    return typeof p.images[0] === "string" ? p.images[0] : p.images[0].image_url;
  }
  return "";
}

export default function ProductConversionSuite({ product, currentPrice = 0 }) {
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
    const addonOriginal = picked.reduce(
      (sum, it) => sum + Number(it.base_price ?? it.min_price ?? 0),
      0,
    );
    const addonDiscount = Math.round(addonOriginal * 0.15);
    return {
      count: picked.length,
      total: price + addonOriginal - addonDiscount,
      saved: addonDiscount,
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
      {/* 1. COMBO MUA KÈM DEAL SỐC (-15%) */}
      {bundleItems.length > 0 && (
        <section className="zosan-cs-card">
          <div className="zosan-cs-section-head">
            <div>
              <span className="zosan-p3-eyebrow">
                <Gift size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                MUA KÈM DEAL SỐC — TIẾT KIỆM THÊM 15%
              </span>
              <h3>Combo mua kèm đề xuất cùng sản phẩm này</h3>
            </div>
            {bundleSummary.count > 0 && (
              <div className="zosan-cs-bundle-total">
                <span>
                  Tổng Combo ({bundleSummary.count + 1} món):{" "}
                  <strong>{formatMoney(bundleSummary.total)}</strong>
                </span>
                <small>Tiết kiệm ngay {formatMoney(bundleSummary.saved)}</small>
              </div>
            )}
          </div>

          <div className="zosan-cs-bundle-grid">
            {bundleItems.map((item) => {
              const slug = item.product_slug || item.slug;
              const checked = selectedSlugs.includes(slug);
              const orig = Number(item.base_price ?? item.min_price ?? 0);
              const sale = Math.round(orig * 0.85);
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
                      <strong>{formatMoney(sale)}</strong>
                      <del>{formatMoney(orig)}</del>
                      <span className="zosan-cs-bundle-tag">-15%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. BẢNG TÍNH TRẢ GÓP 0% (Cho sản phẩm >= 3.000.000đ) + TỔNG HỢP ĐIỂM BÁN O2O */}
      <div className={`zosan-cs-two-col ${price >= 3000000 ? "has-two" : ""}`}>
        {price >= 3000000 && (
          <section className="zosan-cs-card">
            <div className="zosan-cs-head-inline" style={{ marginBottom: 14 }}>
              <Calculator size={18} />
              <div>
                <span className="zosan-p3-eyebrow">HỖ TRỢ TÀI CHÍNH LINH HOẠT</span>
                <h3 style={{ margin: 0, fontSize: 17 }}>Bảng tính Trả góp 0% Lãi suất</h3>
              </div>
            </div>

            <div className="zosan-cs-inst-controls">
              <div>
                <label>Trả trước:</label>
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
                <label>Kỳ hạn:</label>
                <div className="zosan-cs-pill-group">
                  {[3, 6, 9, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={months === m ? "is-active" : ""}
                      onClick={() => setMonths(m)}
                    >
                      {m} tháng
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="zosan-cs-inst-result">
              <div>
                <span>Trả trước ({downPct}%)</span>
                <strong>{formatMoney(installment.downAmount)}</strong>
              </div>
              <div>
                <span>Góp mỗi tháng ({months} kỳ)</span>
                <strong className="is-highlight">{formatMoney(installment.perMonth)}/tháng</strong>
              </div>
              <div>
                <span>Lãi suất áp dụng</span>
                <strong className="is-free">0% (Thẻ tín dụng / VNPAY)</strong>
              </div>
            </div>
          </section>
        )}

        {/* 3. TỔNG HỢP ĐIỂM BÁN & ĐỐI TÁC THỂ THAO O2O */}
        <section className="zosan-cs-card">
          <div className="zosan-cs-head-inline" style={{ marginBottom: 14 }}>
            <Building2 size={18} />
            <div>
              <span className="zosan-p3-eyebrow">TỔNG HỢP NGUỒN HÀNG &amp; ĐIỂM BÁN O2O</span>
              <h3 style={{ margin: 0, fontSize: 17 }}>Hệ thống Cụm sân &amp; Đối tác đang có hàng</h3>
            </div>
          </div>

          <div className="zosan-cs-store-list">
            {(partnerStores.length > 0
              ? partnerStores
              : [
                  { location_id: 1, location_name: "SportHub Flagship & Cụm sân Quận 1", address: "128 Nguyễn Trãi, Q.1, TP.HCM" },
                  { location_id: 2, location_name: "SportHub Store & Cụm sân Thủ Đức", address: "45 Võ Văn Ngân, TP. Thủ Đức" },
                  { location_id: 3, location_name: "SportHub Store & Cụm sân Cầu Giấy", address: "88 Xuân Thủy, Cầu Giấy, Hà Nội" },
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
                  <strong>{formatMoney(price)}</strong>
                  <span>
                    <Sparkles size={11} /> Sẵn hàng • Nhận 2H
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
