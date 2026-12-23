import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Package,
  RefreshCw,
  Sparkles,
  Star,
  Store,
  Target,
  X,
} from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./gear-finder.css";

const BUDGET_RANGES = [
  { key: "low", min: 0, max: 1000000 },
  { key: "mid", min: 1000000, max: 2500000 },
  { key: "high", min: 2500000, max: 4500000 },
  { key: "premium", min: 4500000, max: 99999999 },
];

function formatMoney(v, locale = "vi-VN", isEn = false, contactText = "") {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return contactText;
  const formatted = new Intl.NumberFormat(locale).format(n);
  return isEn ? `${formatted} VND` : `${formatted}đ`;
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

export default function GearFinderModal({ open, onClose }) {
  const { isEn, locale, tr } = useLanguage();
  const [step, setStep] = useState(1);
  const [sport, setSport] = useState("vot-cau-long");
  const [level, setLevel] = useState("intermediate");
  const [style, setStyle] = useState("allround");
  const [budget, setBudget] = useState("mid");
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState([]);

  const sports = [
    {
      key: "vot-cau-long",
      label: tr("Cầu lông", "Badminton"),
      desc: tr("Vợt công thủ, phản tạt, đập cầu uy lực", "All-round, counter-drive & powerful smash rackets"),
      icon: "🏸",
    },
    {
      key: "bong-ban",
      label: tr("Bóng bàn", "Table Tennis"),
      desc: tr("Cốt vợt Carbon, mặt vợt xoáy bám", "Carbon blades & high-spin grippy rubbers"),
      icon: "🏓",
    },
    {
      key: "pickleball",
      label: tr("Pickleball", "Pickleball"),
      desc: tr("Vợt Carbon T700 kiểm soát & dink chuẩn", "Carbon T700 paddles for crisp control & dinks"),
      icon: "🎾",
    },
    {
      key: "giay-the-thao",
      label: tr("Giày thể thao", "Sports Shoes"),
      desc: tr("Chạy bộ, tập luyện & bám sân cầu lông", "Running, training & high-grip court shoes"),
      icon: "👟",
    },
  ];

  const levels = [
    {
      key: "beginner",
      label: tr("Mới chơi / Giải trí", "Beginner / Recreational"),
      desc: tr("Ưu tiên dễ thuần, trợ lực tốt, kiểm soát ổn định", "Easy to play, forgiving power assist & steady control"),
    },
    {
      key: "intermediate",
      label: tr("Phong trào (1–3 năm)", "Intermediate (1–3 yrs)"),
      desc: tr("Cân bằng giữa lực đánh và tốc độ xoay trở", "Balanced hitting power and quick maneuverability"),
    },
    {
      key: "pro",
      label: tr("Bán chuyên / Thi đấu", "Advanced / Competitive"),
      desc: tr("Hiệu suất cao, thân cứng, độ chính xác tuyệt đối", "High performance, stiff feel & pinpoint precision"),
    },
  ];

  const styles = [
    {
      key: "attack",
      label: tr("Tấn công mạnh mẽ", "Aggressive Attack"),
      desc: tr("Ưu tiên uy lực, tốc độ bóng / cú đập uy lực", "Maximizes power, ball speed & heavy smashes"),
    },
    {
      key: "allround",
      label: tr("Công thủ toàn diện", "All-Round Balance"),
      desc: tr("Linh hoạt mọi tình huống, dễ làm quen", "Versatile in every rally, quick to adapt"),
    },
    {
      key: "control",
      label: tr("Kiểm soát & Phản tạt", "Control & Counter"),
      desc: tr("Bền bỉ, điều cầu / reset bóng chuẩn xác", "Consistent placement, soft touch & accurate resets"),
    },
  ];

  const budgets = [
    { key: "low", label: tr("Dưới 1.000.000đ", "Under 1,000,000 VND"), min: 0, max: 1000000 },
    { key: "mid", label: tr("1.000.000đ – 2.500.000đ", "1,000,000 – 2,500,000 VND"), min: 1000000, max: 2500000 },
    { key: "high", label: tr("2.500.000đ – 4.500.000đ", "2,500,000 – 4,500,000 VND"), min: 2500000, max: 4500000 },
    { key: "premium", label: tr("Cao cấp (Trên 4.500.000đ)", "Premium (Over 4,500,000 VND)"), min: 4500000, max: 99999999 },
  ];

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const runRecommendation = async () => {
    setStep(4);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/products?category=${encodeURIComponent(sport)}&limit=40`,
        { headers: { Accept: "application/json" } },
      );
      const payload = await res.json().catch(() => null);
      let list =
        payload?.data?.products ||
        payload?.data?.items ||
        (Array.isArray(payload?.data) ? payload.data : []);
      if (!Array.isArray(list) || list.length === 0) {
        const allRes = await fetch("/api/products?limit=40", {
          headers: { Accept: "application/json" },
        });
        const allPayload = await allRes.json().catch(() => null);
        list = allPayload?.data?.products || [];
      }
      setCatalog(Array.isArray(list) ? list : []);
    } catch {
      setCatalog([]);
    } finally {
      setLoading(false);
    }
  };

  const recommendations = useMemo(() => {
    if (!catalog.length) return [];
    const budgetObj = BUDGET_RANGES.find((b) => b.key === budget) || BUDGET_RANGES[1];

    return catalog
      .map((p) => {
        const price = Number(p.base_price ?? p.min_price ?? p.price ?? 0);
        const nameLower = `${p.product_name || ""} ${p.short_description || ""}`.toLowerCase();
        let score = 74;
        const reasons = [];

        // Budget scoring
        if (price >= budgetObj.min && price <= budgetObj.max) {
          score += 14;
          reasons.push(isEn ? "Fits your selected budget" : "Đúng tầm ngân sách bạn chọn");
        } else if (Math.abs(price - (budgetObj.min + budgetObj.max) / 2) < 1200000) {
          score += 7;
          reasons.push(isEn ? "Close to your target budget" : "Gần mức ngân sách mục tiêu");
        }

        // Playstyle & level heuristics
        if (style === "attack" && (nameLower.includes("pro") || nameLower.includes("power") || nameLower.includes("extreme") || nameLower.includes("alc") || nameLower.includes("tenergy"))) {
          score += 7;
          reasons.push(isEn ? "Optimized for aggressive attacking play" : "Tối ưu cho lối đánh tấn công mạnh");
        } else if (style === "control" && (nameLower.includes("control") || nameLower.includes("precision") || nameLower.includes("comfort") || nameLower.includes("16mm"))) {
          score += 7;
          reasons.push(isEn ? "Enhanced control & ball feel" : "Tăng độ kiểm soát & cảm giác bóng");
        } else {
          score += 5;
          reasons.push(isEn ? "Balanced offense & defense, easy to adapt" : "Cân bằng công thủ dễ thuần");
        }

        if (level === "pro" && price >= 2500000) {
          score += 4;
          reasons.push(isEn ? "Spec-matched for competitive play" : "Cấu hình đáp ứng trình độ thi đấu");
        } else if (level === "beginner" && price <= 1800000) {
          score += 4;
          reasons.push(isEn ? "Beginner-friendly and easy to handle" : "Dễ làm quen cho người mới bắt đầu");
        }

        const rating = Number(p.rating_average || 4.7);
        if (rating >= 4.7) score += 2;

        return {
          product: p,
          matchScore: Math.min(99, score),
          reason: reasons.slice(0, 2).join(" • "),
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 4);
  }, [catalog, budget, style, level, isEn]);

  if (!open) return null;

  return (
    <div
      className="zosan-gf-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zosan-gf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={tr("Trợ lý chọn dụng cụ thể thao", "Smart sports gear finder")}
      >
        <div className="zosan-gf-head">
          <div>
            <span className="zosan-gf-eyebrow">
              <Sparkles size={13} /> SMART GEAR FINDER
            </span>
            <h2>
              {tr(
                "Trợ lý tư vấn chọn dụng cụ chuẩn trong 30 giây",
                "Find your ideal sports gear in 30 seconds",
              )}
            </h2>
          </div>
          <button
            type="button"
            className="zosan-gf-close"
            onClick={onClose}
            aria-label={tr("Đóng", "Close")}
          >
            <X size={20} />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="zosan-gf-progress">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={`zosan-gf-step-dot ${step >= s ? "is-active" : ""}`}>
              <span>{s === 4 ? "✓" : s}</span>
              <small>
                {s === 1
                  ? tr("Bộ môn", "Sport")
                  : s === 2
                    ? tr("Lối đánh", "Playstyle")
                    : s === 3
                      ? tr("Ngân sách", "Budget")
                      : tr("Gợi ý", "Matches")}
              </small>
            </div>
          ))}
        </div>

        <div className="zosan-gf-body">
          {step === 1 && (
            <div className="zosan-gf-stage">
              <h3>
                {tr(
                  "1. Bạn đang tìm dụng cụ cho môn thể thao nào?",
                  "1. Which sport are you shopping for?",
                )}
              </h3>
              <div className="zosan-gf-grid-2">
                {sports.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`zosan-gf-option ${sport === item.key ? "is-selected" : ""}`}
                    onClick={() => setSport(item.key)}
                  >
                    <span className="zosan-gf-emoji">{item.icon}</span>
                    <div>
                      <strong>{item.label}</strong>
                      <p>{item.desc}</p>
                    </div>
                    {sport === item.key && <Check size={18} className="zosan-gf-check" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="zosan-gf-stage">
              <h3>
                {tr(
                  "2. Trình độ & phong cách chơi của bạn?",
                  "2. What is your skill level & playstyle?",
                )}
              </h3>
              <div className="zosan-gf-sublabel">{tr("Trình độ hiện tại", "Current skill level")}</div>
              <div className="zosan-gf-grid-3">
                {levels.map((lv) => (
                  <button
                    key={lv.key}
                    type="button"
                    className={`zosan-gf-option is-compact ${level === lv.key ? "is-selected" : ""}`}
                    onClick={() => setLevel(lv.key)}
                  >
                    <strong>{lv.label}</strong>
                    <p>{lv.desc}</p>
                  </button>
                ))}
              </div>

              <div className="zosan-gf-sublabel" style={{ marginTop: 18 }}>
                {tr("Lối đánh ưu tiên", "Preferred playstyle")}
              </div>
              <div className="zosan-gf-grid-3">
                {styles.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    className={`zosan-gf-option is-compact ${style === st.key ? "is-selected" : ""}`}
                    onClick={() => setStyle(st.key)}
                  >
                    <strong>{st.label}</strong>
                    <p>{st.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="zosan-gf-stage">
              <h3>
                {tr("3. Mức ngân sách dự kiến của bạn?", "3. What is your target budget?")}
              </h3>
              <div className="zosan-gf-grid-2">
                {budgets.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    className={`zosan-gf-option ${budget === b.key ? "is-selected" : ""}`}
                    onClick={() => setBudget(b.key)}
                  >
                    <Target size={20} className="zosan-gf-target-icon" />
                    <div>
                      <strong>{b.label}</strong>
                      <p>
                        {tr(
                          "Tối ưu hiệu năng / giá thành trong phân khúc",
                          "Best performance-to-value ratio in this tier",
                        )}
                      </p>
                    </div>
                    {budget === b.key && <Check size={18} className="zosan-gf-check" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="zosan-gf-stage">
              <div className="zosan-gf-result-head">
                <h3>
                  {tr(
                    "Đề xuất tốt nhất dành riêng cho bạn",
                    "Top recommendations tailored for you",
                  )}
                </h3>
                <button type="button" className="zosan-gf-retry" onClick={() => setStep(1)}>
                  <RefreshCw size={14} /> {tr("Chọn lại tiêu chí", "Change criteria")}
                </button>
              </div>

              {loading ? (
                <div className="zosan-gf-loading">
                  <RefreshCw size={22} className="zosan-p3-spin" />{" "}
                  {tr("Đang phân tích kho sản phẩm...", "Analyzing product catalog...")}
                </div>
              ) : recommendations.length === 0 ? (
                <div className="zosan-gf-loading">
                  {tr(
                    "Chưa tìm thấy sản phẩm phù hợp. Hãy thử đổi mức ngân sách hoặc bộ môn!",
                    "No matching products found. Try adjusting your budget or sport!",
                  )}
                </div>
              ) : (
                <div className="zosan-gf-results-grid">
                  {recommendations.map(({ product, matchScore, reason }) => {
                    const slug = product.product_slug || product.slug || product.product_id;
                    const img = getThumb(product);
                    return (
                      <Link
                        key={slug}
                        to={`/products/${slug}`}
                        className="zosan-gf-rec-card"
                        onClick={onClose}
                      >
                        <div className="zosan-gf-rec-thumb">
                          <span className="zosan-gf-match-badge">
                            {tr("{score}% Phù hợp", "{score}% Match", { score: matchScore })}
                          </span>
                          {img ? (
                            <img
                              src={img}
                              alt={product.product_name}
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <Package size={26} />
                          )}
                        </div>
                        <div className="zosan-gf-rec-info">
                          <span className="zosan-gf-rec-brand">{product.brand_name || "SportHub"}</span>
                          <h4>{product.product_name}</h4>
                          <p className="zosan-gf-rec-reason">{reason}</p>
                          <div className="zosan-gf-rec-foot">
                            <strong>
                              {formatMoney(
                                product.base_price ?? product.min_price,
                                locale,
                                isEn,
                                tr("Liên hệ", "Contact us"),
                              )}
                            </strong>
                            <span className="zosan-gf-rec-star">
                              <Star size={12} fill="currentColor" />{" "}
                              {Number(product.rating_average || 4.8).toFixed(1)}
                            </span>
                          </div>
                          <div className="zosan-gf-rec-o2o">
                            <Store size={12} />{" "}
                            {tr(
                              "Có sẵn nhận nhanh 2H • Hỗ trợ kỹ thuật 0đ",
                              "Ready for 2H pickup • Free pro setup",
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {step < 4 && (
          <div className="zosan-gf-foot">
            {step > 1 ? (
              <button type="button" className="zosan-gf-btn-back" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={15} /> {tr("Quay lại", "Back")}
              </button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <button type="button" className="zosan-gf-btn-next" onClick={() => setStep(step + 1)}>
                {tr("Tiếp tục", "Continue")} <ArrowRight size={15} />
              </button>
            ) : (
              <button type="button" className="zosan-gf-btn-next" onClick={runRecommendation}>
                <Sparkles size={15} /> {tr("Xem gợi ý phù hợp nhất", "See best matches")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
