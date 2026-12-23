import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowUpRight, CalendarCheck2, ShoppingBag } from "lucide-react";

import "./style/home.css";
import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";
import HomeEcommerceShowcase from "./components/HomeEcommerceShowcase.jsx";
import CinematicPreloader from "./components/home/CinematicPreloader.jsx";
import { MagneticWrap } from "./components/home/MagneticCursor.jsx";

import { getLanguage } from "../i18n";
import { useTheme } from "../context/ThemeContext.jsx";

gsap.registerPlugin(ScrollTrigger);

const Yonex65Stage = lazy(() => import("./components/home/Yonex65Stage.jsx"));

const LANGUAGE_EVENT = "zosan:language-change";
const HERO_PRODUCT_SLUG = "giay-cau-long-yonex-shb-65z4-wide-2025";

const EDITORIAL_CHAPTERS = [
  {
    id: "chapter-hero",
    align: "left",
    vi: {
      eyebrow: "YONEX SHB 65Z4 WIDE · 2025",
      headline: ["BỨT PHÁ", "MỌI BƯỚC", "CHẠY."],
      sub: "",
    },
    en: {
      eyebrow: "YONEX SHB 65Z4 WIDE · 2025",
      headline: ["GRAVITY’S", "WORST", "NIGHTMARE."],
      sub: "",
    },
  },
  {
    id: "chapter-sole",
    align: "right",
    vi: {
      eyebrow: "02 · RADIAL BLADE SOLE",
      headline: ["BÁM SÂN", "TUYỆT ĐỐI."],
      sub: "Đế cao su vàng hổ phách Radial Blade tăng độ ma sát tức thì trong mọi pha xoay trở và đổi hướng gắt.",
    },
    en: {
      eyebrow: "02 · RADIAL BLADE SOLE",
      headline: ["BOLD", "TRACTION."],
      sub: "Gum amber Radial Blade outsole locks onto court surfaces for razor-sharp cuts and explosive stops.",
    },
  },
  {
    id: "chapter-cushion",
    align: "left",
    vi: {
      eyebrow: "03 · POWER CUSHION+",
      headline: ["ÊM ÁI CẢ", "TRẬN ĐẤU."],
      sub: "Lớp đệm Power Cushion+ hấp thụ chấn động khi tiếp đất và chuyển hóa thành sức bật tức thì.",
    },
    en: {
      eyebrow: "03 · POWER CUSHION+",
      headline: ["ALL-DAY", "COMFORT."],
      sub: "Power Cushion+ shock absorption returns rebound energy on every jump smash and lunge.",
    },
  },
  {
    id: "chapter-fit",
    align: "right",
    vi: {
      eyebrow: "04 · TOE ASSIST SHAPE 4E",
      headline: ["CHUẨN PHOM", "BẢN WIDE."],
      sub: "Thiết kế mũi giày Wide giải phóng áp lực bàn chân bè, giữ gót chắc chắn từ sân tập đến giải đấu.",
    },
    en: {
      eyebrow: "04 · TOE ASSIST SHAPE 4E",
      headline: ["STAND OUT", "IN WIDE FIT."],
      sub: "Wide 4E Toe Assist Shape relieves forefoot pressure while locking the heel counter steady.",
    },
  },
  {
    id: "chapter-finale",
    align: "left",
    isFinale: true,
    vi: {
      eyebrow: "YONEX SHB 65Z4 WIDE 2025",
      headline: ["SỞ HỮU", "NGAY HÔM NAY."],
      sub: "",
    },
    en: {
      eyebrow: "YONEX SHB 65Z4 WIDE 2025",
      headline: ["GRAB YOUR", "PAIR NOW."],
      sub: "",
    },
  },
];

function formatVnd(amount) {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(Number(amount) || 0))}đ`;
}

export default function Home() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [language, setLanguage] = useState(() => getLanguage());
  const isVi = language === "vi";

  const [heroProduct, setHeroProduct] = useState({
    product_name: "Giày cầu lông Yonex SHB 65Z4 Wide 2025",
    product_slug: HERO_PRODUCT_SLUG,
    base_price: 2565000,
  });
  const [courts, setCourts] = useState([]);
  const [courtsLoading, setCourtsLoading] = useState(true);

  const [activeChapter, setActiveChapter] = useState(0);
  const [canvasActive, setCanvasActive] = useState(true);
  const [canvasOpacity, setCanvasOpacity] = useState(1);
  const [editorialOpacity, setEditorialOpacity] = useState(1);

  const pageRef = useRef(null);
  const storyTrackRef = useRef(null);
  const lenisRef = useRef(null);
  const scrollStateRef = useRef({ progress: 0, velocity: 0 });

  useEffect(() => {
    const syncLang = () => setLanguage(getLanguage());
    window.addEventListener(LANGUAGE_EVENT, syncLang);
    window.addEventListener("storage", syncLang);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, syncLang);
      window.removeEventListener("storage", syncLang);
    };
  }, []);

  useEffect(() => {
    document.title = isVi
      ? "ZoSan | Yonex SHB 65Z4 Wide 2025 — Trải nghiệm 3D & Hệ sinh thái Thể thao O2O"
      : "ZoSan | Yonex SHB 65Z4 Wide 2025 — 3D Showcase & O2O Sports Ecosystem";
  }, [isVi]);

  // Fetch real DB price for Yonex SHB 65Z4 Wide 2025 + live courts for Store below
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch(`/api/products/${HERO_PRODUCT_SLUG}`, { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/courts", { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([prodPayload, courtPayload]) => {
      if (!alive) return;
      const prod = prodPayload?.data?.product || prodPayload?.data || prodPayload?.product || null;
      if (prod && (prod.product_name || prod.name)) {
        setHeroProduct(prod);
      }
      const cList = Array.isArray(courtPayload?.data?.courts)
        ? courtPayload.data.courts
        : Array.isArray(courtPayload?.data)
          ? courtPayload.data
          : Array.isArray(courtPayload?.courts)
            ? courtPayload.courts
            : Array.isArray(courtPayload)
              ? courtPayload
              : [];
      setCourts(cList);
      setCourtsLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Lenis Smooth Scroll + GSAP ScrollTrigger driving 5-chapter macro-to-wide camera
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let lenis = null;
    let rafCb = null;

    if (!prefersReduced) {
      lenis = new Lenis({
        duration: 1.12,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.35,
      });
      lenisRef.current = lenis;

      lenis.on("scroll", (e) => {
        scrollStateRef.current.velocity = e.velocity || 0;
        ScrollTrigger.update();
      });

      rafCb = (time) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(rafCb);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      const trackEl = storyTrackRef.current;
      if (!trackEl) return;

      let prevChapter = 0;
      let prevActive = true;
      let prevOpacityBucket = 100;
      let prevEditorialBucket = 100;

      ScrollTrigger.create({
        trigger: trackEl,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          // 500vh spacer track -> #home-commerce-stage enters bottom of viewport at EXACTLY p = 0.80 (400vh)!
          // Map all 5 cinematic 3D chapters cleanly across p in [0.00 .. 0.76] so Chapter 5 shines BEFORE Ecommerce arrives.
          const filmProgress = Math.min(1, p / 0.76);
          scrollStateRef.current.progress = filmProgress;

          // Fade editorial text & CTA buttons completely away RIGHT AS Ecommerce begins rising (p: 0.785 -> 0.82)
          const edFade = p <= 0.785 ? 1 : Math.max(0, 1 - (p - 0.785) / 0.035);
          const edBucket = Math.round(edFade * 20) * 5;
          if (edBucket !== prevEditorialBucket) {
            prevEditorialBucket = edBucket;
            setEditorialOpacity(edBucket / 100);
          }

          const nextChapter =
            p >= 0.82
              ? 5
              : filmProgress < 0.14
                ? 0
                : filmProgress < 0.38
                  ? 1
                  : filmProgress < 0.62
                    ? 2
                    : filmProgress < 0.84
                      ? 3
                      : 4;

          if (nextChapter !== prevChapter) {
            prevChapter = nextChapter;
            setActiveChapter(nextChapter);
          }

          // Smoothly fade & pause WebGL as Ecommerce rises to fill the screen (p: 0.86 -> 0.98)
          const fade = p <= 0.86 ? 1 : Math.max(0, 1 - (p - 0.86) / 0.12);
          const opacityBucket = Math.round(fade * 20) * 5;
          if (opacityBucket !== prevOpacityBucket) {
            prevOpacityBucket = opacityBucket;
            setCanvasOpacity(opacityBucket / 100);
          }

          const shouldBeActive = p < 0.99;
          if (shouldBeActive !== prevActive) {
            prevActive = shouldBeActive;
            setCanvasActive(shouldBeActive);
          }
        },
      });
    }, pageRef);

    return () => {
      ctx.revert();
      if (rafCb) gsap.ticker.remove(rafCb);
      if (lenis) {
        lenis.stop();
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, []);

  const jumpToSection = useCallback((id) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: 0, duration: 1.15 });
    } else {
      target.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  const livePrice = Number(
    heroProduct?.sale_price > 0 && heroProduct.sale_price < heroProduct.base_price
      ? heroProduct.sale_price
      : heroProduct?.base_price ?? 2565000,
  );

  return (
    <div
      ref={pageRef}
      className={`home-page jordan-page ${isLight ? "is-light" : "is-dark"}`}
    >
      <CinematicPreloader isVi={isVi} />
      <Header />

      {/* Fixed Full-Bleed 3D Stage (Sunset Sky + Glowing 65Z4 + Real Yonex 65Z4 GLB + Glass Discs + Boulders) */}
      <Suspense
        fallback={
          <div className={`jordan-stage-fixed ${isLight ? "is-light" : "is-dark"}`}>
            <div className="jordan-stage-sky" />
            <div className="jordan-stage-vignette" />
          </div>
        }
      >
        <Yonex65Stage
          isLight={isLight}
          scrollStateRef={scrollStateRef}
          isActive={canvasActive}
          canvasOpacity={canvasOpacity}
        />
      </Suspense>

      {/* Fixed Editorial Story Overlay — Vanishes immediately as Ecommerce enters the viewport! */}
      <div
        className={`jordan-editorial-layer ${canvasActive && activeChapter <= 4 && editorialOpacity > 0 ? "is-visible" : "is-hidden"}`}
        style={{
          opacity: editorialOpacity,
          transform: editorialOpacity < 1 ? `translateY(${Math.round((1 - editorialOpacity) * -28)}px)` : "translateY(0)",
        }}
        aria-live="polite"
      >
        {EDITORIAL_CHAPTERS.map((ch, idx) => {
          const copy = isVi ? ch.vi : ch.en;
          const isCurrent = activeChapter === idx;
          return (
            <div
              key={ch.id}
              className={`jordan-copy-block is-${ch.align} ${isCurrent ? "is-active" : ""}`}
            >
              <span className="jordan-eyebrow">
                {ch.isFinale ? `${copy.eyebrow} · ${formatVnd(livePrice)}` : copy.eyebrow}
              </span>

              {idx === 0 ? (
                <h1 className="jordan-display">
                  {copy.headline.map((line) => (
                    <span key={line} className="jordan-display-line">
                      {line}
                    </span>
                  ))}
                </h1>
              ) : (
                <h2 className="jordan-display">
                  {copy.headline.map((line) => (
                    <span key={line} className="jordan-display-line">
                      {line}
                    </span>
                  ))}
                </h2>
              )}

              {copy.sub && <p className="jordan-serif-sub">{copy.sub}</p>}

              {ch.isFinale && (
                <div className="jordan-finale-actions">
                  <MagneticWrap>
                    <Link
                      to={`/products/${heroProduct?.product_slug || HERO_PRODUCT_SLUG}`}
                      className="jordan-buy-pill"
                    >
                      <ShoppingBag size={16} />
                      <span>{isVi ? "Mua ngay" : "Buy Now"}</span>
                      <ArrowUpRight size={16} />
                    </Link>
                  </MagneticWrap>
                  <MagneticWrap>
                    <Link to="/courts" className="jordan-sec-pill">
                      <CalendarCheck2 size={15} />
                      <span>{isVi ? "Đặt sân" : "Book Court"}</span>
                    </Link>
                  </MagneticWrap>
                  <button
                    type="button"
                    className="jordan-store-link"
                    onClick={() => jumpToSection("home-commerce-stage")}
                  >
                    <span>{isVi ? "Cửa hàng O2O" : "Full Store"}</span>
                    <ArrowDown size={14} />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Minimal 5-Dot Chapter Indicator (bottom-center, super subtle) */}
        <div className="jordan-chapter-dots" role="navigation" aria-label="3D Chapters">
          {EDITORIAL_CHAPTERS.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              className={`jordan-dot ${activeChapter === idx ? "is-active" : ""}`}
              onClick={() => jumpToSection(ch.id)}
              aria-label={`Chapter ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      <main className="home-main-content">
        {/* 5 Clean Scroll Spacer Sections (500vh total — mirrors jordans.peachworlds.com) */}
        <div ref={storyTrackRef} className="jordan-story-track">
          {EDITORIAL_CHAPTERS.map((ch) => (
            <section key={ch.id} id={ch.id} className="jordan-spacer-section" aria-hidden="true" />
          ))}
        </div>

        {/* CHAPTER 06: FULL ZOSAN O2O E-COMMERCE ECOSYSTEM SHEET (0% WebGL GPU cost) */}
        <div id="home-commerce-stage" className="flight-commerce-sheet">
          <HomeEcommerceShowcase
            language={language}
            courts={courts}
            courtsLoading={courtsLoading}
          />
        </div>
      </main>

      <div className="flight-footer-wrap">
        <Footer />
      </div>
      <ChatBox />
    </div>
  );
}
