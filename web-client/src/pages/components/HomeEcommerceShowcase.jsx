import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BadgeCheck,
  Bot,
  CalendarCheck2,
  Check,
  Copy,
  Flame,
  Package,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
} from "lucide-react";
import GearFinderModal from "../products/components/GearFinderModal.jsx";
import HomeLiveCourtPreview from "./home/HomeLiveCourtPreview.jsx";
import { RevealSection } from "./home/TiltCard.jsx";
import { formatCouponForLocale } from "../../i18n";
import "../style/homepage/home-ecommerce.css";

const PARTNER_BRANDS = [
  { name: "YONEX", slug: "yonex" },
  { name: "VICTOR", slug: "victor" },
  { name: "LI-NING", slug: "li-ning" },
  { name: "BUTTERFLY", slug: "butterfly" },
  { name: "JOOLA", slug: "joola" },
  { name: "SELKIRK", slug: "selkirk" },
  { name: "MIZUNO", slug: "mizuno" },
  { name: "ADIDAS", slug: "adidas" },
  { name: "NIKE", slug: "nike" },
  { name: "DHS", slug: "dhs" },
];

const DEPARTMENT_INDEX = [
  {
    num: "01",
    titleVi: "Vợt cầu lông Pro",
    titleEn: "Badminton Rackets",
    subtitleVi: "Yonex Astrox · Nanoflare · Victor · Li-Ning",
    subtitleEn: "Yonex Astrox · Nanoflare · Victor · Li-Ning",
    metaVi: "Đan cước chuẩn kg miễn phí",
    metaEn: "Free custom stringing",
    to: "/products?category=vot-cau-long",
  },
  {
    num: "02",
    titleVi: "Giày sân đấu chuyên dụng",
    titleEn: "Court Footwear",
    subtitleVi: "Yonex 65Z4 Wide · Aerus Z · Mizuno · Li-Ning",
    subtitleEn: "Yonex 65Z4 Wide · Aerus Z · Mizuno · Li-Ning",
    metaVi: "Form Wide & Đế Radial Blade",
    metaEn: "Wide Fit & Radial Blade",
    to: "/products?category=giay-cau-long",
  },
  {
    num: "03",
    titleVi: "Vợt Pickleball Carbon",
    titleEn: "Pickleball Paddles",
    subtitleVi: "Joola Perseus Pro · Selkirk Vanguard Control",
    subtitleEn: "Joola Perseus Pro · Selkirk Vanguard Control",
    metaVi: "Chuẩn thi đấu USAPA 16mm",
    metaEn: "USAPA 16mm Tournament Spec",
    to: "/products?category=pickleball",
  },
  {
    num: "04",
    titleVi: "Bóng bàn thi đấu",
    titleEn: "Table Tennis",
    subtitleVi: "Butterfly Viscaria ALC · Tenergy 05 · DHS Neo",
    subtitleEn: "Butterfly Viscaria ALC · Tenergy 05 · DHS Neo",
    metaVi: "Dán mặt keo sữa chuyên dụng 0đ",
    metaEn: "Complimentary rubber assembly",
    to: "/products?category=bong-ban",
  },
  {
    num: "05",
    titleVi: "Giày chạy & Training",
    titleEn: "Running & Training",
    subtitleVi: "Adidas Adizero Pro 4 · Ultraboost 5 · Nike Pegasus",
    subtitleEn: "Adidas Adizero Pro 4 · Ultraboost 5 · Nike Pegasus",
    metaVi: "Hiệu năng nhẹ & hoàn trả lực",
    metaEn: "Lightweight energy return",
    to: "/products?category=giay-the-thao",
  },
  {
    num: "06",
    titleVi: "Tra cứu đơn & Nhận sân 2H",
    titleEn: "O2O Order Tracking",
    subtitleVi: "Click & Collect trực tiếp tại cụm sân SportHub",
    subtitleEn: "2-Hour Click & Collect at SportHub Venues",
    metaVi: "Theo dõi vận đơn 24/7",
    metaEn: "Live 24/7 order status",
    to: "/order-tracking",
  },
];

const SPORT_TABS = [
  { key: "", vi: "Tất cả tách nền", en: "All Studio Cutouts" },
  { key: "vot-cau-long", vi: "Vợt cầu lông", en: "Rackets" },
  { key: "giay-the-thao", vi: "Giày chạy bộ", en: "Running" },
  { key: "giay-cau-long", vi: "Giày cầu lông", en: "Court Shoes" },
  { key: "pickleball", vi: "Pickleball", en: "Pickleball" },
  { key: "bong-ban", vi: "Bóng bàn", en: "Table Tennis" },
];

const O2O_PILLARS = [
  {
    num: "01",
    labelVi: "CLICK & COLLECT 2H",
    labelEn: "2H VENUE PICKUP",
    titleVi: "Đặt online — Nhận ngay tại cụm sân sau 2 giờ",
    titleEn: "Order online — Pick up at your court in 2 hours",
    descVi: "Kiểm tra hàng trực tiếp tại quầy SportHub trước khi ra sân, miễn phí 0đ phí vận chuyển.",
    descEn: "Inspect gear live at SportHub flagship venues before match time with zero pickup fee.",
  },
  {
    num: "02",
    labelVi: "PRO STRINGING LAB",
    labelEn: "PRO STRINGING LAB",
    titleVi: "Đan vợt chuẩn kg & Dán mặt bóng bàn miễn phí",
    titleEn: "Precision tension stringing & pro rubber gluing",
    descVi: "Tùy chọn lực căng cước điện tử theo lối đánh hoặc dán mặt keo sữa thi đấu ngay khi đặt.",
    descEn: "Digital electronic tension stringing or tournament rubber assembly completed before dispatch.",
  },
  {
    num: "03",
    labelVi: "VERIFIED AUTHENTIC",
    labelEn: "100% AUTHENTIC",
    titleVi: "Kiểm định tem hãng & nguồn gốc phân phối 100%",
    titleEn: "Distributor barcode & spec verification",
    descVi: "Mỗi đôi giày và cây vợt đều qua kiểm tra trọng lượng, điểm cân bằng và tem chống giả.",
    descEn: "Every racket and court shoe passes balance-point inspection and authenticity verification.",
  },
  {
    num: "04",
    labelVi: "30-DAY GUARANTEE",
    labelEn: "30-DAY RETURNS",
    titleVi: "Freeship đơn từ 1 triệu & Đổi size linh hoạt 30 ngày",
    titleEn: "Free shipping ≥ 1M & effortless 30-day exchanges",
    descVi: "Giao hỏa tốc nội thành 2H, giao toàn quốc 24H và hỗ trợ đổi size trực tuyến nhanh gọn.",
    descEn: "2H city express, 24H nationwide delivery, and frictionless 30-day size exchanges.",
  },
];

// Mass-duplicated placeholder images in legacy seed rows — NEVER showcase these on homepage cards!
const GENERIC_PLACEHOLDER_IMGS = new Set([
  "/uploads/products/nike-pegasus-41/1.jpg",
  "/uploads/products/li-ning-axforce-100/1.jpg",
  "/uploads/products/yonex-power-cushion-socks/1.jpg",
  "/uploads/products/victor-a970-nitro-lite/1.jpg",
  "/uploads/products/yonex-power-cushion-65-z3/1.jpg",
]);

// Curated 100% transparent-RGBA cutout slots — 0 duplicates between Deal Hot & Featured Lookbook!
const DEAL_CUTOUT_SLUGS = [
  "yonex-nanoflare-1000-z",
  "vot-cau-long-victor-auraspeed-3200",
  "adidas-ultraboost-5",
  "vot-cau-long-felet-arcana",
];

// 8 distinct transparent RGBA cutouts for Compact 4x2 Studio Gallery (0% overlap with Deal Hot!)
const FEATURED_CUTOUT_SLUGS = [
  "yonex-astrox-100-zz",
  "adidas-adizero-adios-pro-4",
  "vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026",
  "vot-cau-long-hundred-nitrix-80-bullet-chinh-hang",
  "victor-thruster-ryuga-ii-pro",
  "vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang",
  "vot-cau-long-kumpoo-peach-blossom-chinh-hang",
  "vot-cau-long-victor-drivex-12-o-zheng-siwei",
];

const RACKET_TAB_PRIORITY_SLUGS = [
  "yonex-astrox-100-zz",
  "vot-cau-long-victor-thruster-ryuga-ii-pro-co26-victor-china-open-2026",
  "vot-cau-long-hundred-nitrix-80-bullet-chinh-hang",
  "vot-cau-long-forza-precision-ti-x5-chinh-hang",
  "victor-thruster-ryuga-ii-pro",
  "vot-cau-long-apacs-pro-commander-6-4-new-chinh-hang",
  "vot-cau-long-kumpoo-peach-blossom-chinh-hang",
  "vot-cau-long-victor-drivex-12-o-zheng-siwei",
];

function formatMoney(v, isEn = false) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return isEn ? "Contact" : "Liên hệ";
  return `${new Intl.NumberFormat(isEn ? "en-US" : "vi-VN").format(Math.round(n))}₫`;
}

function getThumb(p) {
  if (p?.image_url) return p.image_url;
  if (p?.primary_image) return p.primary_image;
  if (Array.isArray(p?.images) && p.images[0]) {
    return typeof p.images[0] === "string" ? p.images[0] : p.images[0].image_url;
  }
  const slug = p?.product_slug || p?.slug;
  return slug ? `/uploads/products/${slug}/1.webp` : "";
}

// Compute authentic 2nd studio angle for multi-angle .webp shoes so hover swaps cleanly!
function getAltThumb(primaryUrl) {
  if (!primaryUrl || typeof primaryUrl !== "string") return "";
  if (primaryUrl.endsWith("/1.webp")) {
    return primaryUrl.replace("/1.webp", "/2.webp");
  }
  return "";
}

// Classify image rendering mode cleanly into 3 studio tiers:
// 1. "cutout" -> True RGBA transparent-background PNG (55 verified products) — floating cyclorama + silhouette drop-shadow!
// 2. "alabaster" -> Pure-white studio .webp court shoes — warm gallery stone + mix-blend-mode:multiply!
// 3. "studio-photo" -> Moody dark-studio full-bleed photos (Pickleball / Table Tennis)
function getStageMode(url) {
  if (!url || typeof url !== "string") return "studio-photo";
  if (url.endsWith("/2.png") && !url.includes("bag1399")) return "cutout";
  if (url.endsWith(".webp")) return "alabaster";
  return "studio-photo";
}

function getDiscountPct(p) {
  const price = Number(p?.base_price ?? p?.min_price ?? 0);
  const compare = Number(p?.compare_at_price || 0);
  if (compare > price && compare > 0) {
    return Math.round(((compare - price) / compare) * 100);
  }
  return Number(p?.discount_percent || 0);
}

function isAuthenticUniqueImage(p) {
  const url = getThumb(p);
  return Boolean(url) && !GENERIC_PLACEHOLDER_IMGS.has(url);
}

// Round-robin interleave remaining products by brand so expanded studio gallery has crisp visual variety
function interleaveByBrand(items) {
  const buckets = new Map();
  for (const item of items) {
    const key = String(item.brand_name || "OTHER").toUpperCase();
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  const queues = Array.from(buckets.values());
  const out = [];
  let added = true;
  while (added) {
    added = false;
    for (const q of queues) {
      if (q.length > 0) {
        out.push(q.shift());
        added = true;
      }
    }
  }
  return out;
}

/* ============================================================
   EDITORIAL PRODUCT IMAGE STAGE (Transparent Cutout Cyclorama vs Alabaster vs Studio Photo)
   ============================================================ */
function EditorialProductMedia({ product, isEn, badgeText, badgeTone = "hot", tall = false }) {
  const primary = getThumb(product);
  const stageMode = getStageMode(primary);
  const alt = stageMode === "alabaster" ? getAltThumb(primary) : "";
  const [altOk, setAltOk] = useState(Boolean(alt));

  useEffect(() => {
    setAltOk(Boolean(alt));
  }, [alt]);

  return (
    <div
      className={`ed-card-stage is-${stageMode} ${tall ? "is-tall" : ""} ${altOk ? "has-alt" : ""}`}
    >
      {stageMode === "cutout" && (
        <>
          <span className="ed-cutout-aura" aria-hidden="true" />
          <span className="ed-cutout-floor" aria-hidden="true" />
        </>
      )}

      {primary ? (
        <>
          <img
            src={primary}
            alt={product.product_name}
            loading="lazy"
            className="ed-img-primary"
          />
          {altOk && (
            <img
              src={alt}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="ed-img-alt"
              onError={() => setAltOk(false)}
            />
          )}
        </>
      ) : (
        <Package size={36} className="ed-img-fallback" />
      )}

      {badgeText && (
        <span className={`ed-stage-pill is-${badgeTone}`}>{badgeText}</span>
      )}

      <span className="ed-stage-hover-cta">
        <span>{isEn ? "Inspect Product" : "Xem chi tiết"}</span>
        <ArrowUpRight size={14} />
      </span>
    </div>
  );
}

export default function HomeEcommerceShowcase({
  language = "vi",
  courts = [],
  courtsLoading = false,
}) {
  const isEn = language === "en";
  const [activeTab, setActiveTab] = useState("");
  const [cutoutPool, setCutoutPool] = useState([]);
  const [tabProducts, setTabProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loadingPool, setLoadingPool] = useState(true);
  const [loadingTab, setLoadingTab] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const [finderOpen, setFinderOpen] = useState(false);

  useEffect(() => {
    const onOpenFinder = () => setFinderOpen(true);
    window.addEventListener("zosan:open-gear-finder", onOpenFinder);
    return () => window.removeEventListener("zosan:open-gear-finder", onOpenFinder);
  }, []);

  // Load ALL 55 verified background-removed transparent RGBA cutout products in 1 fast API call!
  useEffect(() => {
    let active = true;
    setLoadingPool(true);

    fetch("/api/products?cutout=1&sort=price_desc&limit=64", {
      headers: { Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!active) return;
        const list = payload?.data?.products || [];
        const clean = [];
        const seenId = new Set();
        const seenImg = new Set();

        for (const item of list) {
          if (!isAuthenticUniqueImage(item)) continue;
          const img = getThumb(item);
          if (getStageMode(img) !== "cutout") continue;
          const pid = String(item.product_id ?? item.product_slug ?? "");
          if (!pid || seenId.has(pid) || seenImg.has(img)) continue;
          seenId.add(pid);
          seenImg.add(img);
          clean.push(item);
        }
        setCutoutPool(clean);
      })
      .catch(() => {
        if (active) setCutoutPool([]);
      })
      .finally(() => {
        if (active) setLoadingPool(false);
      });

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

  // Load specific sport tab products when switching to categories outside the transparent PNG pool
  useEffect(() => {
    if (!activeTab || activeTab === "vot-cau-long" || activeTab === "giay-the-thao") {
      setTabProducts([]);
      setLoadingTab(false);
      return undefined;
    }
    let active = true;
    setLoadingTab(true);
    fetch(`/api/products?category=${encodeURIComponent(activeTab)}&sort=featured&limit=40`, {
      headers: { Accept: "application/json" },
    })
      .then((r) => r.json())
      .then((payload) => {
        if (!active) return;
        const list = payload?.data?.products || [];
        const clean = [];
        const seenImg = new Set();
        for (const item of list) {
          if (!isAuthenticUniqueImage(item)) continue;
          const img = getThumb(item);
          if (activeTab === "giay-cau-long" && !img.endsWith(".webp")) continue;
          if (seenImg.has(img)) continue;
          seenImg.add(img);
          clean.push(item);
        }
        setTabProducts(clean);
      })
      .catch(() => {
        if (active) setTabProducts([]);
      })
      .finally(() => {
        if (active) setLoadingTab(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab]);

  // 1) DEAL HOT — 4 curated 100% transparent RGBA cutout products from 4 DISTINCT brands (0 overlap with Featured!)
  const dealProducts = useMemo(() => {
    const picked = [];
    const usedIds = new Set();

    for (const slug of DEAL_CUTOUT_SLUGS) {
      const match = cutoutPool.find((p) => p.product_slug === slug);
      if (match) {
        usedIds.add(String(match.product_id ?? match.product_slug));
        picked.push(match);
      }
    }

    if (picked.length < 4) {
      const byDiscount = [...cutoutPool].sort((a, b) => getDiscountPct(b) - getDiscountPct(a));
      for (const p of byDiscount) {
        if (picked.length >= 4) break;
        const id = String(p.product_id ?? p.product_slug);
        if (usedIds.has(id) || FEATURED_CUTOUT_SLUGS.includes(p.product_slug)) continue;
        usedIds.add(id);
        picked.push(p);
      }
    }

    return picked;
  }, [cutoutPool]);

  // 2) FEATURED EDITORIAL LOOKBOOK — 100% ZERO overlap with Deal Hot, 100% unique real photos!
  const featuredProducts = useMemo(() => {
    const dealIds = new Set(dealProducts.map((d) => String(d.product_id ?? d.product_slug)));
    const dealImgs = new Set(dealProducts.map((d) => getThumb(d)));

    let source;
    if (!activeTab) {
      source = cutoutPool;
    } else if (activeTab === "vot-cau-long" || activeTab === "giay-the-thao") {
      source = cutoutPool.filter((p) => p.category_slug === activeTab);
    } else {
      source = tabProducts;
    }

    const eligible = source.filter((p) => {
      const id = String(p.product_id ?? p.product_slug);
      const img = getThumb(p);
      return !dealIds.has(id) && !dealImgs.has(img);
    });

    if (activeTab && activeTab !== "vot-cau-long") {
      // Running shoes tab has 2 transparent cutouts total (1 in Deal Hot, 1 here — show both Adidas cutouts when explicitly filtering Running)
      if (activeTab === "giay-the-thao" && eligible.length < 2) {
        return source.slice(0, 8);
      }
      return eligible.slice(0, 8);
    }

    const prioritySlugs = activeTab === "vot-cau-long" ? RACKET_TAB_PRIORITY_SLUGS : FEATURED_CUTOUT_SLUGS;
    const picked = [];
    const pickedIds = new Set();

    for (const slug of prioritySlugs) {
      const match = eligible.find((p) => p.product_slug === slug);
      if (match && !pickedIds.has(String(match.product_id))) {
        pickedIds.add(String(match.product_id));
        picked.push(match);
      }
    }

    const rest = interleaveByBrand(
      eligible.filter((p) => !pickedIds.has(String(p.product_id ?? p.product_slug))),
    );
    return [...picked, ...rest].slice(0, 8);
  }, [cutoutPool, tabProducts, dealProducts, activeTab]);

  const fallbackCoupons = useMemo(
    () => [
      {
        code: "ZOSAN10",
        coupon_name: isEn ? "10% off storewide" : "Giảm 10% toàn hệ thống",
        description: isEn ? "Max 200k VND · Orders ≥ 500k" : "Tối đa 200.000đ · Đơn từ 500.000đ",
      },
      {
        code: "GIAM50K",
        coupon_name: isEn ? "50,000đ instant off" : "Giảm thẳng 50.000đ",
        description: isEn ? "Orders from 400,000đ" : "Áp dụng dụng cụ thể thao từ 400.000đ",
      },
      {
        code: "FREESHIP30K",
        coupon_name: isEn ? "30,000đ delivery off" : "Hỗ trợ ship 30.000đ",
        description: isEn ? "Delivered orders ≥ 300k" : "Đơn giao tận nơi từ 300.000đ",
      },
      {
        code: "CHAOMUNG",
        coupon_name: isEn ? "15% New Athlete Pass" : "Ưu đãi thành viên mới 15%",
        description: isEn ? "Max 150k · Orders ≥ 300k" : "Tối đa 150.000đ · Đơn từ 300.000đ",
      },
    ],
    [isEn],
  );

  const displayCoupons = coupons.length > 0 ? coupons : fallbackCoupons;

  const handleCopyCoupon = (code) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 2200);
  };

  const leadDeal = dealProducts[0] || null;
  const sideDeals = dealProducts.slice(1, 4);

  return (
    <div className="ed-ecom-root">
      {/* ============================================================
          0. KINETIC MONUMENTAL BRAND TICKER
         ============================================================ */}
      <section
        className="ed-marquee"
        aria-label={isEn ? "Official partner brands" : "Thương hiệu đối tác chính hãng"}
      >
        <div className="ed-marquee-track">
          {[...PARTNER_BRANDS, ...PARTNER_BRANDS].map((brand, idx) => (
            <Link
              key={`${brand.slug}-${idx}`}
              to={`/products?brand=${encodeURIComponent(brand.slug)}`}
              className="ed-marquee-item"
            >
              <span>{brand.name}</span>
              <i className="ed-marquee-diamond" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* ============================================================
          1. EDITORIAL DEPARTMENT INDEX + AI CONCIERGE (ROA / ON INSPIRED)
         ============================================================ */}
      <RevealSection>
        <section className="ed-section ed-dept-section">
          <div className="ed-dept-grid">
            {/* Left Manifesto & AI Gear Concierge */}
            <div className="ed-dept-concierge">
              <div className="ed-concierge-glow" aria-hidden="true" />
              <span className="ed-index-tag">
                01 / {isEn ? "CURATED DEPARTMENTS" : "CHUYÊN TRANG BỘ MÔN"}
              </span>
              <h2 className="ed-display-h2">
                {isEn ? "ENGINEERED FOR THE COURT." : "CHỌN ĐÚNG VŨ KHÍ — LÀM CHỦ SÂN ĐẤU."}
              </h2>
              <p className="ed-editorial-lead">
                {isEn
                  ? "Not sure which racket balance or shoe width matches your footwork? Answer 3 quick questions with our AI Gear Lab."
                  : "Chưa biết chọn cây vợt nặng đầu hay đôi giày form Wide phù hợp lối đánh? Trả lời 3 câu hỏi ngắn cùng trợ lý SportHub AI."}
              </p>

              <div className="ed-concierge-actions">
                <button
                  type="button"
                  className="ed-cream-pill"
                  onClick={() => setFinderOpen(true)}
                >
                  <Sparkles size={15} />
                  <span>{isEn ? "Launch AI Gear Finder" : "Tư vấn chọn đồ AI (3 bước)"}</span>
                  <ArrowUpRight size={15} />
                </button>
                <Link to="/chat" className="ed-ghost-pill">
                  <Bot size={15} />
                  <span>{isEn ? "Ask AI Coach" : "Chat Trợ lý AI"}</span>
                </Link>
              </div>
            </div>

            {/* Right Architectural Numbered Department Index */}
            <div className="ed-dept-index">
              {DEPARTMENT_INDEX.map((dept) => (
                <Link key={dept.num} to={dept.to} className="ed-dept-row">
                  <span className="ed-dept-num">{dept.num}</span>
                  <div className="ed-dept-copy">
                    <h3>{isEn ? dept.titleEn : dept.titleVi}</h3>
                    <p>{isEn ? dept.subtitleEn : dept.subtitleVi}</p>
                  </div>
                  <span className="ed-dept-meta">{isEn ? dept.metaEn : dept.metaVi}</span>
                  <span className="ed-dept-arrow" aria-hidden="true">
                    <ArrowUpRight size={18} />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </RevealSection>

      {/* ============================================================
          2. COMPACT FLASH DROP STAGE — DEAL HOT (WIDESCREEN BANNER + 3-COL TICKET STRIP)
             Distinct contained layout so Section 02 & Section 03 feel 100% independent!
         ============================================================ */}
      {!loadingPool && leadDeal && (
        <RevealSection delay={40}>
          <section className="ed-section ed-drop-section">
            <div className="ed-drop-shell">
              <div className="ed-drop-shell-glow" aria-hidden="true" />

              <div className="ed-section-head ed-drop-head">
                <div className="ed-head-left">
                  <span className="ed-index-tag is-hot">
                    <Flame size={13} />
                    02 / {isEn ? "FLASH ARCHIVE DROP" : "DEAL HOT ĐỘC QUYỀN HÔM NAY"}
                  </span>
                  <h2 className="ed-display-h2">
                    {isEn ? "PRO ARCHIVE DEALS." : "ƯU ĐÃI SÂU TỪ KHO CHÍNH HÃNG."}
                  </h2>
                </div>

                <Link to="/products?on_sale=1" className="ed-text-link">
                  <span>{isEn ? "View all deals" : "Xem toàn bộ ưu đãi"}</span>
                  <ArrowUpRight size={15} />
                </Link>
              </div>

              {/* TOP TIER: Compact Widescreen Spotlight Banner */}
              {(() => {
                const slug = leadDeal.product_slug || leadDeal.slug;
                const price = Number(leadDeal.base_price ?? leadDeal.min_price ?? 0);
                const compare = Number(leadDeal.compare_at_price || 0);
                const disc = getDiscountPct(leadDeal);
                const img = getThumb(leadDeal);
                const stageMode = getStageMode(img);
                return (
                  <Link to={`/products/${slug}`} className="ed-drop-banner">
                    <div className={`ed-drop-banner-visual is-${stageMode}`}>
                      {stageMode === "cutout" && (
                        <>
                          <span className="ed-cutout-aura" aria-hidden="true" />
                          <span className="ed-cutout-floor" aria-hidden="true" />
                        </>
                      )}
                      {img ? (
                        <img src={img} alt={leadDeal.product_name} loading="lazy" />
                      ) : (
                        <Package size={32} />
                      )}
                      <span className="ed-stage-pill is-hot">
                        {disc > 0 ? `-${disc}% FLASH DROP` : "SPOTLIGHT"}
                      </span>
                    </div>

                    <div className="ed-drop-banner-copy">
                      <div className="ed-drop-hero-meta">
                        <span className="ed-brand-mono">01 · {leadDeal.brand_name || "SPORTHUB"}</span>
                        <span className="ed-verified-mono">
                          <BadgeCheck size={13} /> {isEn ? "100% Authentic" : "Chính hãng 100%"}
                        </span>
                      </div>
                      <h3>{leadDeal.product_name}</h3>
                      <div className="ed-drop-spec-strip">
                        <span>{isEn ? "2H Venue Pickup" : "Nhận tại sân 2H"}</span>
                        <span>{isEn ? "Free Stringing" : "Đan cước / Kiểm định 0đ"}</span>
                        <span>{isEn ? "30D Exchange" : "Đổi size 30 ngày"}</span>
                      </div>
                      <div className="ed-drop-hero-foot">
                        <div className="ed-price-stack">
                          <strong>{formatMoney(price, isEn)}</strong>
                          {compare > price && <del>{formatMoney(compare, isEn)}</del>}
                        </div>
                        <span className="ed-cream-pill is-sm">
                          <span>{isEn ? "Shop Drop" : "Săn deal ngay"}</span>
                          <ArrowUpRight size={14} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* BOTTOM TIER: 3 Compact Horizontal Drop Tickets in 1 Crisp Row */}
              <div className="ed-drop-strip">
                {sideDeals.map((p, idx) => {
                  const slug = p.product_slug || p.slug;
                  const price = Number(p.base_price ?? p.min_price ?? 0);
                  const compare = Number(p.compare_at_price || 0);
                  const disc = getDiscountPct(p);
                  const img = getThumb(p);
                  const stageMode = getStageMode(img);

                  return (
                    <Link key={p.product_id || slug} to={`/products/${slug}`} className="ed-drop-mini">
                      <div className={`ed-drop-mini-thumb is-${stageMode}`}>
                        {stageMode === "cutout" && <span className="ed-cutout-aura is-sm" aria-hidden="true" />}
                        {img ? (
                          <img src={img} alt={p.product_name} loading="lazy" />
                        ) : (
                          <Package size={22} />
                        )}
                      </div>
                      <div className="ed-drop-mini-body">
                        <div className="ed-drop-side-top">
                          <span className="ed-brand-mono">
                            0{idx + 2} · {p.brand_name || "SPORTHUB"}
                          </span>
                          {disc > 0 && <span className="ed-disc-tag">-{disc}%</span>}
                        </div>
                        <h4>{p.product_name}</h4>
                        <div className="ed-drop-side-foot">
                          <div className="ed-price-inline">
                            <strong>{formatMoney(price, isEn)}</strong>
                            {compare > price && <del>{formatMoney(compare, isEn)}</del>}
                          </div>
                          <span className="ed-side-arrow">
                            <ArrowUpRight size={14} />
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        </RevealSection>
      )}

      {/* ============================================================
          3. COMPACT 4-COLUMN FLOATING STUDIO GALLERY — SẢN PHẨM NỔI BẬT
             Open frameless Swiss/On-Running catalog aesthetic (100% distinct from Section 02!)
         ============================================================ */}
      <RevealSection delay={40}>
        <section className="ed-section ed-gallery-section">
          <div className="ed-section-head">
            <div className="ed-head-left">
              <span className="ed-index-tag">
                03 / {isEn ? "STUDIO CUTOUT ARCHIVE" : "BỘ SƯU TẬP NỔI BẬT"}
              </span>
              <h2 className="ed-display-h2">
                {isEn ? "FEATURED BY DISCIPLINE." : "SẢN PHẨM NỔI BẬT THEO BỘ MÔN."}
              </h2>
            </div>

            <div className="ed-head-right">
              <div className="ed-underline-tabs" role="tablist">
                {SPORT_TABS.map((tab) => (
                  <button
                    key={tab.key || "all"}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={activeTab === tab.key ? "is-active" : ""}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {isEn ? tab.en : tab.vi}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingPool || loadingTab ? (
            <div className="ed-studio-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="ed-skeleton-block"
                  style={{ minHeight: 280 }}
                />
              ))}
            </div>
          ) : (
            <div className="ed-studio-grid">
              {featuredProducts.map((p, idx) => {
                const slug = p.product_slug || p.slug;
                const price = Number(p.base_price ?? p.min_price ?? 0);
                const compare = Number(p.compare_at_price || 0);
                const disc = getDiscountPct(p);
                const ratingAvg = Number(p.rating_average || 0);
                const isFirst = idx === 0 && !activeTab;

                return (
                  <Link
                    key={p.product_id || slug}
                    to={`/products/${slug}`}
                    className="ed-studio-item"
                  >
                    <EditorialProductMedia
                      product={p}
                      isEn={isEn}
                      badgeText={
                        isFirst
                          ? isEn
                            ? "FLAGSHIP"
                            : "FLAGSHIP"
                          : disc > 0
                            ? `-${disc}%`
                            : p.is_new
                              ? "NEW"
                              : ""
                      }
                      badgeTone={isFirst ? "amber" : disc > 0 ? "hot" : "neutral"}
                    />
                    <div className="ed-studio-meta">
                      <div className="ed-mag-meta-top">
                        <span className="ed-brand-mono">
                          {String(idx + 1).padStart(2, "0")} · {p.brand_name || "SPORTHUB"}
                        </span>
                        {ratingAvg > 0 ? (
                          <span className="ed-rating-mono">
                            <Star size={11} fill="currentColor" /> {ratingAvg.toFixed(1)}
                          </span>
                        ) : (
                          <span className="ed-ship-mono">{isEn ? "2H Pickup" : "Nhận 2H"}</span>
                        )}
                      </div>
                      <h3>{p.product_name}</h3>
                      <div className="ed-studio-foot">
                        <div className="ed-price-inline">
                          <strong>{formatMoney(price, isEn)}</strong>
                          {compare > price && <del>{formatMoney(compare, isEn)}</del>}
                        </div>
                        <span className="ed-studio-arrow" aria-hidden="true">
                          <ArrowUpRight size={14} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="ed-section-foot-cta">
            <Link
              to={activeTab ? `/products?category=${activeTab}` : "/products"}
              className="ed-ghost-pill is-sm"
            >
              <span>
                {isEn ? "Explore Full 500+ Product Catalog" : "Khám phá toàn bộ 500+ sản phẩm chính hãng"}
              </span>
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </section>
      </RevealSection>

      {/* ============================================================
          4. INTERACTIVE SPLIT ARENA SHOWCASE (REAL LIVE COURTS)
         ============================================================ */}
      <RevealSection delay={50}>
        <HomeLiveCourtPreview
          courts={courts}
          loading={courtsLoading}
          language={language}
        />
      </RevealSection>

      {/* ============================================================
          5. VIP MATCH PASS VOUCHERS (PERFORATED TICKET DESIGN)
         ============================================================ */}
      <RevealSection delay={50}>
        <section className="ed-section ed-pass-section">
          <div className="ed-section-head">
            <div className="ed-head-left">
              <span className="ed-index-tag">
                05 / {isEn ? "MEMBER MATCH PASS" : "VÉ ƯU ĐÃI THÀNH VIÊN"}
              </span>
              <h2 className="ed-display-h2">
                {isEn ? "CLAIM YOUR VOUCHERS." : "SĂN VOUCHER — ÁP DỤNG TẠI GIỎ HÀNG."}
              </h2>
            </div>
            <Link to="/checkout" className="ed-text-link">
              <span>{isEn ? "Go to Checkout" : "Dùng ngay ở Thanh toán"}</span>
              <ArrowUpRight size={15} />
            </Link>
          </div>

          <div className="ed-ticket-grid">
            {displayCoupons.map((c) => {
              const isCopied = copiedCode === c.code;
              const localizedCoupon = formatCouponForLocale(c, isEn);
              return (
                <div key={c.code} className="ed-ticket-card">
                  <div className="ed-ticket-stub">
                    <Tag size={15} />
                    <strong>{c.code}</strong>
                  </div>
                  <div className="ed-ticket-perf" aria-hidden="true" />
                  <div className="ed-ticket-main">
                    <h4>{localizedCoupon.name}</h4>
                    <p>{localizedCoupon.desc}</p>
                    <div className="ed-ticket-actions">
                      <button
                        type="button"
                        className={`ed-ticket-copy ${isCopied ? "is-copied" : ""}`}
                        onClick={() => handleCopyCoupon(c.code)}
                      >
                        {isCopied ? (
                          <>
                            <Check size={13} />
                            <span>{isEn ? "Saved" : "Đã lưu mã"}</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>{isEn ? "Copy code" : "Lưu mã"}</span>
                          </>
                        )}
                      </button>
                      <Link to="/products" className="ed-ticket-shop">
                        {isEn ? "Shop" : "Dùng ngay"} <ArrowUpRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </RevealSection>

      {/* ============================================================
          6. SWISS EDITORIAL O2O PROMISE GRID (NO BOXES — HAIRLINE SPEC SHEET)
         ============================================================ */}
      <RevealSection delay={50}>
        <section className="ed-section ed-pillars-section">
          <div className="ed-pillars-grid">
            {O2O_PILLARS.map((item) => (
              <div key={item.num} className="ed-pillar-col">
                <div className="ed-pillar-top">
                  <span className="ed-pillar-num">{item.num}</span>
                  <span className="ed-pillar-label">
                    {isEn ? item.labelEn : item.labelVi}
                  </span>
                </div>
                <h3>{isEn ? item.titleEn : item.titleVi}</h3>
                <p>{isEn ? item.descEn : item.descVi}</p>
              </div>
            ))}
          </div>
        </section>
      </RevealSection>

      {/* ============================================================
          7. SUNSET-OBSIDIAN CLOSING EDITORIAL BANNER (ECHOES 3D HERO SKY!)
         ============================================================ */}
      <RevealSection delay={50}>
        <section className="ed-section ed-closing-wrap">
          <div className="ed-closing-banner">
            <div className="ed-closing-glow" aria-hidden="true" />
            <div className="ed-closing-copy">
              <span className="ed-index-tag">
                06 / {isEn ? "SPORTHUB O2O ECOSYSTEM" : "HỆ SINH THÁI THỂ THAO O2O"}
              </span>
              <h2>
                {isEn
                  ? "GEAR UP. BOOK YOUR COURT. OWN THE MATCH."
                  : "TRANG BỊ CHUẨN PRO. GIỮ SÂN ĐẸP. LÀM CHỦ TRẬN ĐẤU."}
              </h2>
              <p>
                {isEn
                  ? "Order authentic rackets & footwear online for 2-hour pickup at your court, or chat with our AI advisor 24/7."
                  : "Đặt vợt & giày chính hãng trực tuyến nhận ngay tại cụm sân sau 2 giờ, hoặc hỏi Trợ lý AI thể thao 24/7."}
              </p>
            </div>
            <div className="ed-closing-actions">
              <Link to="/products" className="ed-cream-pill is-lg">
                <ShoppingBag size={16} />
                <span>{isEn ? "Shop Gear" : "Mua dụng cụ"}</span>
                <ArrowUpRight size={16} />
              </Link>
              <Link to="/courts" className="ed-ghost-pill is-lg">
                <CalendarCheck2 size={16} />
                <span>{isEn ? "Book Court" : "Đặt sân ngay"}</span>
              </Link>
              <Link to="/community" className="ed-text-link">
                <RefreshCw size={14} />
                <span>{isEn ? "Community" : "Cộng đồng"}</span>
              </Link>
            </div>
          </div>
        </section>
      </RevealSection>

      <GearFinderModal open={finderOpen} onClose={() => setFinderOpen(false)} />
    </div>
  );
}
