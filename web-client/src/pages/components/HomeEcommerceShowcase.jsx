import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Flame,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Wrench,
} from "lucide-react";
import GearFinderModal from "../products/components/GearFinderModal.jsx";
import "../style/homepage/home-ecommerce.css";

const QUICK_CATEGORIES = [
  {
    title: "Vợt cầu lông",
    subtitle: "Yonex, Victor, Li-Ning",
    to: "/products?category=vot-cau-long",
    badge: "Đan miễn phí",
    accent: "#0284c7",
  },
  {
    title: "Dụng cụ bóng bàn",
    subtitle: "Butterfly, DHS, Yasaka",
    to: "/products?category=bong-ban",
    badge: "Dán mặt vợt 0đ",
    accent: "#dc2626",
  },
  {
    title: "Vợt Pickleball",
    subtitle: "Joola, Selkirk Carbon",
    to: "/products?category=pickleball",
    badge: "Hot 2026",
    accent: "#16a34a",
  },
  {
    title: "Giày thể thao",
    subtitle: "Cầu lông & Chạy bộ",
    to: "/products?category=giay-the-thao",
    badge: "Chính hãng",
    accent: "#ea580c",
  },
  {
    title: "Phụ kiện & Cước",
    subtitle: "Quấn cán, balo, bóng",
    to: "/products?category=phu-kien-the-thao",
    badge: "Từ 25.000đ",
    accent: "#7c3aed",
  },
  {
    title: "Tra cứu đơn hàng",
    subtitle: "Kiểm tra vận đơn 24/7",
    to: "/order-tracking",
    badge: "O2O 2H",
    accent: "#0f766e",
  },
];

const SPORT_TABS = [
  { key: "", label: "Tất cả nổi bật" },
  { key: "vot-cau-long", label: "Cầu lông" },
  { key: "bong-ban", label: "Bóng bàn" },
  { key: "pickleball", label: "Pickleball" },
  { key: "giay-the-thao", label: "Giày thể thao" },
];

const O2O_PILLARS = [
  {
    icon: Store,
    title: "Mua Online — Nhận tại Cụm sân 2H",
    desc: "Click & Collect miễn phí 0đ tại hệ thống cửa hàng & cụm sân SportHub, kiểm tra hàng trực tiếp tại quầy.",
  },
  {
    icon: Wrench,
    title: "Đan vợt & Dán mặt vợt chuẩn Pro",
    desc: "Tùy chọn mức căng cước kg theo lối đánh hoặc dán mặt vợt bóng bàn keo sữa chuyên dụng miễn phí ngay lúc đặt.",
  },
  {
    icon: BadgeCheck,
    title: "Kiểm định Chính hãng 100%",
    desc: "Mỗi sản phẩm đều trải qua quy trình kiểm định tem nhãn & nguồn gốc rõ ràng trước khi xuất kho.",
  },
  {
    icon: Truck,
    title: "Freeship đơn ≥ 1 triệu & Đổi trả 30 ngày",
    desc: "Giao tiêu chuẩn toàn quốc, giao nhanh 24H, hỏa tốc 2H nội thành và hỗ trợ đổi trả/bảo hành trực tuyến.",
  },
];

function formatMoney(v) {
  const n = Number(v || 0);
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

function useFlashCountdown() {
  const [secondsLeft, setSecondsLeft] = useState(2 * 3600 + 42 * 60 + 18);
  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 3 * 3600));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const h = String(Math.floor(secondsLeft / 3600)).padStart(2, "0");
  const m = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0");
  const s = String(secondsLeft % 60).padStart(2, "0");
  return { h, m, s };
}

export default function HomeEcommerceShowcase() {
  const countdown = useFlashCountdown();
  const [activeTab, setActiveTab] = useState("");
  const [products, setProducts] = useState([]);
  const [flashProducts, setFlashProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingTab, setLoadingTab] = useState(true);
  const [copiedCode, setCopiedCode] = useState("");
  const [finderOpen, setFinderOpen] = useState(false);

  // Load Flash Sale & Available Coupons once
  useEffect(() => {
    let active = true;
    fetch("/api/products?sort=popular&limit=8", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list =
          payload?.data?.products ||
          payload?.data?.items ||
          (Array.isArray(payload?.data) ? payload.data : []);
        if (Array.isArray(list)) {
          setFlashProducts(list.slice(0, 4));
        }
      })
      .catch(() => {});

    fetch("/api/coupons/available", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list = payload?.data?.coupons || [];
        if (Array.isArray(list) && list.length > 0) {
          setCoupons(list.slice(0, 4));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Load Tabbed Products from DB
  useEffect(() => {
    let active = true;
    setLoadingTab(true);
    const params = new URLSearchParams({ limit: "8", sort: "featured" });
    if (activeTab) params.set("category", activeTab);

    fetch(`/api/products?${params.toString()}`, { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list =
          payload?.data?.products ||
          payload?.data?.items ||
          (Array.isArray(payload?.data) ? payload.data : []);
        setProducts(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoadingTab(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab]);

  const fallbackCoupons = useMemo(
    () => [
      {
        code: "ZOSAN10",
        coupon_name: "Giảm 10% toàn sàn thể thao",
        description: "Tối đa 200.000đ cho đơn từ 500.000đ",
        minimum_order_amount: 500000,
      },
      {
        code: "GIAM50K",
        coupon_name: "Giảm thẳng 50.000đ",
        description: "Áp dụng đơn dụng cụ thể thao từ 400.000đ",
        minimum_order_amount: 400000,
      },
      {
        code: "FREESHIP30K",
        coupon_name: "Hỗ trợ ship 30.000đ",
        description: "Áp dụng đơn giao tận nơi từ 300.000đ",
        minimum_order_amount: 300000,
      },
      {
        code: "CHAOMUNG",
        coupon_name: "Ưu đãi khách hàng mới 15%",
        description: "Giảm tối đa 150.000đ cho đơn từ 300.000đ",
        minimum_order_amount: 300000,
      },
    ],
    [],
  );

  const displayCoupons = coupons.length > 0 ? coupons : fallbackCoupons;

  const handleCopyCoupon = (code) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // ignore clipboard errors
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 2200);
  };

  return (
    <div className="zosan-ecom-wrap">
      {/* 0. INTERACTIVE SMART GEAR FINDER BANNER */}
      <section className="zosan-ecom-section">
        <div className="zosan-finder-cta">
          <div>
            <span className="zosan-ecom-eyebrow">
              <Sparkles size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
              TƯ VẤN CHỌN DỤNG CỤ THÔNG MINH
            </span>
            <h3>Chưa biết chọn cây vợt hay đôi giày nào hợp tay?</h3>
            <p>
              Trả lời 3 câu hỏi ngắn về bộ môn, lối đánh &amp; ngân sách — SportHub gợi ý ngay top sản phẩm khớp đến 99%.
            </p>
          </div>
          <button
            type="button"
            className="zosan-finder-cta-btn"
            onClick={() => setFinderOpen(true)}
          >
            <Sparkles size={17} /> Gợi ý sản phẩm phù hợp trong 30s với trợ lý AI
          </button>
        </div>
      </section>

      {/* 1. QUICK CATEGORIES BAR */}
      <section className="zosan-ecom-section">
        <div className="zosan-ecom-head">
          <div>
            <span className="zosan-ecom-eyebrow">DANH MỤC ĐA MÔN THỂ THAO</span>
            <h2>Mua sắm nhanh theo bộ môn</h2>
          </div>
          <Link to="/products" className="zosan-ecom-more">
            Xem toàn bộ danh mục <ArrowRight size={15} />
          </Link>
        </div>

        <div className="zosan-quick-cat-grid">
          {QUICK_CATEGORIES.map((cat) => (
            <Link key={cat.title} to={cat.to} className="zosan-quick-cat-card">
              <span
                className="zosan-quick-cat-badge"
                style={{ backgroundColor: `${cat.accent}1a`, color: cat.accent }}
              >
                {cat.badge}
              </span>
              <h3>{cat.title}</h3>
              <p>{cat.subtitle}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. FLASH SALE GIỜ VÀNG (Tmall / Shopee / JD) */}
      {flashProducts.length > 0 && (
        <section className="zosan-ecom-section zosan-flash-box">
          <div className="zosan-flash-header">
            <div className="zosan-flash-title">
              <Flame size={24} className="zosan-flash-icon" />
              <div>
                <h2>FLASH SALE GIỜ VÀNG</h2>
                <p>Giá sốc giới hạn — Kiểm định chính hãng &amp; Đan/Dán vợt miễn phí</p>
              </div>
            </div>
            <div className="zosan-flash-timer" aria-label="Thời gian còn lại">
              <Clock size={15} />
              <span>Kết thúc sau</span>
              <b>{countdown.h}</b>:<b>{countdown.m}</b>:<b>{countdown.s}</b>
            </div>
          </div>

          <div className="zosan-product-grid-4">
            {flashProducts.map((p, idx) => {
              const slug = p.product_slug || p.slug || p.product_id;
              const price = Number(p.base_price ?? p.min_price ?? p.price ?? 0);
              const compare = Number(p.compare_at_price || 0);
              const discountPct =
                compare > price && price > 0
                  ? Math.round(((compare - price) / compare) * 100)
                  : 12 + idx * 3;
              const soldPct = Math.min(92, 48 + idx * 14);
              const img = getThumb(p);

              return (
                <Link key={slug} to={`/products/${slug}`} className="zosan-retail-card">
                  <div className="zosan-retail-thumb">
                    <span className="zosan-discount-pill">-{discountPct}%</span>
                    <span className="zosan-verified-pill">
                      <ShieldCheck size={12} /> Chính hãng
                    </span>
                    {img ? (
                      <img
                        src={img}
                        alt={p.product_name || p.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <Package size={28} />
                    )}
                  </div>
                  <div className="zosan-retail-body">
                    <span className="zosan-retail-brand">{p.brand_name || "ZoSan"}</span>
                    <h3>{p.product_name || p.name}</h3>
                    <div className="zosan-retail-prices">
                      <strong>{formatMoney(price)}</strong>
                      {compare > price && <del>{formatMoney(compare)}</del>}
                    </div>
                    <div className="zosan-sold-bar">
                      <div className="zosan-sold-fill" style={{ width: `${soldPct}%` }} />
                      <span>Đã bán {soldPct}% suất ưu đãi</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. KHO VOUCHER 1 CHẠM (Shopee / Tmall / FPT Shop) */}
      <section className="zosan-ecom-section">
        <div className="zosan-ecom-head">
          <div>
            <span className="zosan-ecom-eyebrow">ƯU ĐÃI THANH TOÁN &amp; VẬN CHUYỂN</span>
            <h2>Kho Voucher ZoSan — Lưu mã dùng ngay</h2>
          </div>
          <Link to="/checkout" className="zosan-ecom-more">
            Áp dụng khi thanh toán <ArrowRight size={15} />
          </Link>
        </div>

        <div className="zosan-voucher-grid">
          {displayCoupons.map((c) => {
            const isCopied = copiedCode === c.code;
            return (
              <div key={c.code} className="zosan-voucher-card">
                <div className="zosan-voucher-left">
                  <Tag size={18} />
                  <strong>{c.code}</strong>
                </div>
                <div className="zosan-voucher-right">
                  <h4>{c.coupon_name || `Mã ưu đãi ${c.code}`}</h4>
                  <p>{c.description || "Áp dụng cho sản phẩm thể thao chính hãng."}</p>
                  <div className="zosan-voucher-actions">
                    <button
                      type="button"
                      className={`zosan-voucher-copy ${isCopied ? "is-copied" : ""}`}
                      onClick={() => handleCopyCoupon(c.code)}
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      {isCopied ? "Đã sao chép" : "Sao chép mã"}
                    </button>
                    <Link to="/products" className="zosan-voucher-use">
                      Dùng ngay
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. KỆ SẢN PHẨM THẬT THEO MÔN THỂ THAO */}
      <section className="zosan-ecom-section">
        <div className="zosan-ecom-head zosan-shelf-head">
          <div>
            <span className="zosan-ecom-eyebrow">TỔNG HỢP SẢN PHẨM ĐA NGÀNH</span>
            <h2>Gợi ý hôm nay cho bạn</h2>
          </div>
          <div className="zosan-sport-tabs" role="tablist">
            {SPORT_TABS.map((tab) => (
              <button
                key={tab.key || "all"}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`zosan-sport-tab ${activeTab === tab.key ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loadingTab ? (
          <div className="zosan-shelf-loading">
            <RefreshCw size={22} className="zosan-spin" /> Đang tải sản phẩm...
          </div>
        ) : products.length === 0 ? (
          <div className="zosan-shelf-empty">
            Chưa có sản phẩm trong danh mục này.{" "}
            <Link to="/products">Xem tất cả sản phẩm →</Link>
          </div>
        ) : (
          <div className="zosan-product-grid-4">
            {products.map((p) => {
              const slug = p.product_slug || p.slug || p.product_id;
              const price = Number(p.base_price ?? p.min_price ?? p.price ?? 0);
              const compare = Number(p.compare_at_price || 0);
              const rating = Number(p.rating_average || 4.8).toFixed(1);
              const img = getThumb(p);

              return (
                <Link key={slug} to={`/products/${slug}`} className="zosan-retail-card">
                  <div className="zosan-retail-thumb">
                    {p.is_new ? <span className="zosan-new-pill">MỚI</span> : null}
                    <span className="zosan-verified-pill">
                      <Sparkles size={12} /> O2O 2H
                    </span>
                    {img ? (
                      <img
                        src={img}
                        alt={p.product_name || p.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <Package size={28} />
                    )}
                  </div>
                  <div className="zosan-retail-body">
                    <span className="zosan-retail-brand">
                      {p.brand_name || p.category_name || "SportHub"}
                    </span>
                    <h3>{p.product_name || p.name}</h3>
                    <div className="zosan-retail-prices">
                      <strong>{formatMoney(price)}</strong>
                      {compare > price && <del>{formatMoney(compare)}</del>}
                    </div>
                    <div className="zosan-retail-meta">
                      <span className="zosan-retail-rating">
                        <Star size={13} fill="currentColor" /> {rating}
                      </span>
                      <span className="zosan-retail-sold">
                        Đã bán {Number(p.purchase_count ?? p.sold_count ?? 24)}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. MÔ HÌNH O2O BỔ TRỢ BÁN HÀNG */}
      <section className="zosan-ecom-section">
        <div className="zosan-o2o-pillars">
          {O2O_PILLARS.map((item) => (
            <div key={item.title} className="zosan-o2o-pillar">
              <span className="zosan-o2o-icon">
                <item.icon size={22} />
              </span>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <GearFinderModal open={finderOpen} onClose={() => setFinderOpen(false)} />
    </div>
  );
}
