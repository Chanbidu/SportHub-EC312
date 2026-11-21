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
import "./gear-finder.css";

const SPORTS = [
  {
    key: "vot-cau-long",
    label: "Cầu lông",
    desc: "Vợt công thủ, phản tạt, đập cầu uy lực",
    icon: "🏸",
  },
  {
    key: "bong-ban",
    label: "Bóng bàn",
    desc: "Cốt vợt Carbon, mặt vợt xoáy bám",
    icon: "🏓",
  },
  {
    key: "pickleball",
    label: "Pickleball",
    desc: "Vợt Carbon T700 kiểm soát & dink chuẩn",
    icon: "🎾",
  },
  {
    key: "giay-the-thao",
    label: "Giày thể thao",
    desc: "Chạy bộ, tập luyện & bám sân cầu lông",
    icon: "👟",
  },
];

const LEVELS = [
  { key: "beginner", label: "Mới chơi / Giải trí", desc: "Ưu tiên dễ thuần, trợ lực tốt, kiểm soát ổn định" },
  { key: "intermediate", label: "Phong trào (1–3 năm)", desc: "Cân bằng giữa lực đánh và tốc độ xoay trở" },
  { key: "pro", label: "Bán chuyên / Thi đấu", desc: "Hiệu suất cao, thân cứng, độ chính xác tuyệt đối" },
];

const STYLES = [
  { key: "attack", label: "Tấn công mạnh mẽ", desc: "Ưu tiên uy lực, tốc độ bóng / cú đập uy lực" },
  { key: "allround", label: "Công thủ toàn diện", desc: "Linh hoạt mọi tình huống, dễ làm quen" },
  { key: "control", label: "Kiểm soát & Phản tạt", desc: "Bền bỉ, điều cầu / reset bóng chuẩn xác" },
];

const BUDGETS = [
  { key: "low", label: "Dưới 1.000.000đ", min: 0, max: 1000000 },
  { key: "mid", label: "1.000.000đ – 2.500.000đ", min: 1000000, max: 2500000 },
  { key: "high", label: "2.500.000đ – 4.500.000đ", min: 2500000, max: 4500000 },
  { key: "premium", label: "Cao cấp (Trên 4.500.000đ)", min: 4500000, max: 99999999 },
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

export default function GearFinderModal({ open, onClose }) {
  const [step, setStep] = useState(1);
  const [sport, setSport] = useState("vot-cau-long");
  const [level, setLevel] = useState("intermediate");
  const [style, setStyle] = useState("allround");
  const [budget, setBudget] = useState("mid");
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState([]);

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
    const budgetObj = BUDGETS.find((b) => b.key === budget) || BUDGETS[1];

    return catalog
      .map((p) => {
        const price = Number(p.base_price ?? p.min_price ?? p.price ?? 0);
        const nameLower = `${p.product_name || ""} ${p.short_description || ""}`.toLowerCase();
        let score = 74;
        const reasons = [];

        // Budget scoring
        if (price >= budgetObj.min && price <= budgetObj.max) {
          score += 14;
          reasons.push("Đúng tầm ngân sách bạn chọn");
        } else if (Math.abs(price - (budgetObj.min + budgetObj.max) / 2) < 1200000) {
          score += 7;
          reasons.push("Gần mức ngân sách mục tiêu");
        }

        // Playstyle & level heuristics
        if (style === "attack" && (nameLower.includes("pro") || nameLower.includes("power") || nameLower.includes("extreme") || nameLower.includes("alc") || nameLower.includes("tenergy"))) {
          score += 7;
          reasons.push("Tối ưu cho lối đánh tấn công mạnh");
        } else if (style === "control" && (nameLower.includes("control") || nameLower.includes("precision") || nameLower.includes("comfort") || nameLower.includes("16mm"))) {
          score += 7;
          reasons.push("Tăng độ kiểm soát & cảm giác bóng");
        } else {
          score += 5;
          reasons.push("Cân bằng công thủ dễ thuần");
        }

        if (level === "pro" && price >= 2500000) {
          score += 4;
          reasons.push("Cấu hình đáp ứng trình độ thi đấu");
        } else if (level === "beginner" && price <= 1800000) {
          score += 4;
          reasons.push("Dễ làm quen cho người mới bắt đầu");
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
  }, [catalog, budget, style, level]);

  if (!open) return null;

  return (
    <div
      className="zosan-gf-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="zosan-gf-modal" role="dialog" aria-modal="true" aria-label="Trợ lý chọn dụng cụ thể thao">
        <div className="zosan-gf-head">
          <div>
            <span className="zosan-gf-eyebrow">
              <Sparkles size={13} /> SMART GEAR FINDER
            </span>
            <h2>Trợ lý tư vấn chọn dụng cụ chuẩn trong 30 giây</h2>
          </div>
          <button type="button" className="zosan-gf-close" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="zosan-gf-progress">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={`zosan-gf-step-dot ${step >= s ? "is-active" : ""}`}>
              <span>{s === 4 ? "✓" : s}</span>
              <small>
                {s === 1 ? "Bộ môn" : s === 2 ? "Lối đánh" : s === 3 ? "Ngân sách" : "Gợi ý"}
              </small>
            </div>
          ))}
        </div>

        <div className="zosan-gf-body">
          {step === 1 && (
            <div className="zosan-gf-stage">
              <h3>1. Bạn đang tìm dụng cụ cho môn thể thao nào?</h3>
              <div className="zosan-gf-grid-2">
                {SPORTS.map((item) => (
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
              <h3>2. Trình độ &amp; phong cách chơi của bạn?</h3>
              <div className="zosan-gf-sublabel">Trình độ hiện tại</div>
              <div className="zosan-gf-grid-3">
                {LEVELS.map((lv) => (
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
                Lối đánh ưu tiên
              </div>
              <div className="zosan-gf-grid-3">
                {STYLES.map((st) => (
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
              <h3>3. Mức ngân sách dự kiến của bạn?</h3>
              <div className="zosan-gf-grid-2">
                {BUDGETS.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    className={`zosan-gf-option ${budget === b.key ? "is-selected" : ""}`}
                    onClick={() => setBudget(b.key)}
                  >
                    <Target size={20} className="zosan-gf-target-icon" />
                    <div>
                      <strong>{b.label}</strong>
                      <p>Tối ưu hiệu năng / giá thành trong phân khúc</p>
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
                <h3>Đề xuất tốt nhất dành riêng cho bạn</h3>
                <button type="button" className="zosan-gf-retry" onClick={() => setStep(1)}>
                  <RefreshCw size={14} /> Chọn lại tiêu chí
                </button>
              </div>

              {loading ? (
                <div className="zosan-gf-loading">
                  <RefreshCw size={22} className="zosan-p3-spin" /> Đang phân tích kho sản phẩm...
                </div>
              ) : recommendations.length === 0 ? (
                <div className="zosan-gf-loading">
                  Chưa tìm thấy sản phẩm phù hợp. Hãy thử đổi mức ngân sách hoặc bộ môn!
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
                          <span className="zosan-gf-match-badge">{matchScore}% Phù hợp</span>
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
                            <strong>{formatMoney(product.base_price ?? product.min_price)}</strong>
                            <span className="zosan-gf-rec-star">
                              <Star size={12} fill="currentColor" />{" "}
                              {Number(product.rating_average || 4.8).toFixed(1)}
                            </span>
                          </div>
                          <div className="zosan-gf-rec-o2o">
                            <Store size={12} /> Có sẵn nhận nhanh 2H • Hỗ trợ kỹ thuật 0đ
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
                <ArrowLeft size={15} /> Quay lại
              </button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <button type="button" className="zosan-gf-btn-next" onClick={() => setStep(step + 1)}>
                Tiếp tục <ArrowRight size={15} />
              </button>
            ) : (
              <button type="button" className="zosan-gf-btn-next" onClick={runRecommendation}>
                <Sparkles size={15} /> Xem gợi ý phù hợp nhất
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
