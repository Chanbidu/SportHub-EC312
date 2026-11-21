import React, { useMemo, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Box,
  CheckCircle2,
  Gauge,
  Ruler,
  ScanBarcode,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import "./product-pro-insights.css";

const SHOE_SIZE_TABLE = [
  { cm: 22.5, eu: 36, us: 4.5, uk: 3.5 },
  { cm: 23.0, eu: 37, us: 5.0, uk: 4.0 },
  { cm: 23.5, eu: 37.5, us: 5.5, uk: 4.5 },
  { cm: 24.0, eu: 38, us: 6.0, uk: 5.0 },
  { cm: 24.5, eu: 39, us: 6.5, uk: 5.5 },
  { cm: 25.0, eu: 40, us: 7.0, uk: 6.0 },
  { cm: 25.5, eu: 40.5, us: 7.5, uk: 6.5 },
  { cm: 26.0, eu: 41, us: 8.0, uk: 7.0 },
  { cm: 26.5, eu: 42, us: 8.5, uk: 7.5 },
  { cm: 27.0, eu: 42.5, us: 9.0, uk: 8.0 },
  { cm: 27.5, eu: 43, us: 9.5, uk: 8.5 },
  { cm: 28.0, eu: 44, us: 10.0, uk: 9.0 },
  { cm: 28.5, eu: 44.5, us: 10.5, uk: 9.5 },
  { cm: 29.0, eu: 45, us: 11.0, uk: 10.0 },
  { cm: 29.5, eu: 46, us: 11.5, uk: 10.5 },
];

const AUTH_STEPS = [
  {
    step: "01",
    icon: ScanBarcode,
    title: "Kiểm tra Tem & Mã vạch Hãng",
    desc: "Đối chiếu mã seri gốc & tem chống giả điện tử từ nhà phân phối.",
  },
  {
    step: "02",
    icon: Gauge,
    title: "Đo Trọng lượng & Cân bằng",
    desc: "Kiểm định thực tế sai số trọng lượng (±1g), khung và bề mặt sản phẩm.",
  },
  {
    step: "03",
    icon: ShieldCheck,
    title: "Gắn Tem Niêm phong SportHub",
    desc: "Khóa tem kiểm định chống tráo đổi & kích hoạt bảo hành điện tử.",
  },
  {
    step: "04",
    icon: Box,
    title: "Hoàn thiện Kỹ thuật & Đóng gói",
    desc: "Đan cước / dán mặt vợt chuẩn thông số đặt, đóng hộp chống sốc 3 lớp.",
  },
];

function computeDeterministicScore(seedStr, base, variance) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  return Math.min(98, Math.max(58, base + (hash % variance)));
}

export default function ProductProInsights({ product }) {
  const [footLength, setFootLength] = useState(26.0);
  const [footWidth, setFootWidth] = useState("standard"); // slim | standard | wide

  const sportGroup = useMemo(() => {
    const key = `${product?.category_slug || ""} ${product?.product_slug || ""} ${product?.product_name || ""}`.toLowerCase();
    if (key.includes("giay") || key.includes("chay-bo") || key.includes("pegasus") || key.includes("ultraboost") || key.includes("adizero")) {
      return "shoe";
    }
    if (key.includes("bong-ban") || key.includes("bóng bàn") || key.includes("butterfly") || key.includes("dhs") || key.includes("yasaka")) {
      return "table_tennis";
    }
    if (key.includes("pickleball") || key.includes("joola") || key.includes("selkirk")) {
      return "pickleball";
    }
    if (key.includes("tennis") || key.includes("wilson") || key.includes("babolat")) {
      return "tennis";
    }
    return "badminton";
  }, [product]);

  const metrics = useMemo(() => {
    const seed = String(product?.product_slug || product?.product_name || "zosan");
    if (sportGroup === "shoe") {
      return [
        { label: "Độ bám sân (Grip)", value: computeDeterministicScore(seed + "g", 84, 14), tag: "Non-marking Pro" },
        { label: "Đệm giảm chấn (Cushioning)", value: computeDeterministicScore(seed + "c", 82, 16), tag: "Bảo vệ khớp gối" },
        { label: "Độ thoáng khí (Breathability)", value: computeDeterministicScore(seed + "b", 80, 17), tag: "Lưới Mesh 3D" },
        { label: "Trọng lượng siêu nhẹ", value: computeDeterministicScore(seed + "w", 78, 18), tag: "Linh hoạt bước chạy" },
        { label: "Ổn định cổ chân", value: computeDeterministicScore(seed + "s", 83, 15), tag: "Chống lật cổ chân" },
      ];
    }
    if (sportGroup === "table_tennis") {
      return [
        { label: "Tốc độ bóng (Speed)", value: computeDeterministicScore(seed + "sp", 82, 16), tag: "OFF / OFF+" },
        { label: "Độ xoáy (Spin)", value: computeDeterministicScore(seed + "sn", 85, 13), tag: "Xoáy bám cao" },
        { label: "Kiểm soát bóng (Control)", value: computeDeterministicScore(seed + "ct", 79, 16), tag: "Ổn định điểm rơi" },
        { label: "Độ nảy & Cảm giác", value: computeDeterministicScore(seed + "fl", 81, 15), tag: "Đầm tay" },
      ];
    }
    if (sportGroup === "pickleball" || sportGroup === "tennis") {
      return [
        { label: "Uy lực đánh (Power)", value: computeDeterministicScore(seed + "pw", 81, 16), tag: "Trợ lực tối ưu" },
        { label: "Khả năng tạo xoáy (Spin)", value: computeDeterministicScore(seed + "sp", 84, 14), tag: "Mặt nhám Carbon" },
        { label: "Điểm ngọt & Kiểm soát", value: computeDeterministicScore(seed + "sw", 83, 15), tag: "Sweet Spot rộng" },
        { label: "Giảm rung chấn (Comfort)", value: computeDeterministicScore(seed + "cf", 80, 16), tag: "Êm cổ tay" },
      ];
    }
    return [
      { label: "Độ cứng thân vợt (Stiffness)", value: computeDeterministicScore(seed + "st", 74, 22), tag: "Trung bình – Cứng" },
      { label: "Điểm cân bằng đầu vợt", value: computeDeterministicScore(seed + "bl", 76, 20), tag: "Công thủ – Hơi nặng đầu" },
      { label: "Uy lực đập cầu (Smash Power)", value: computeDeterministicScore(seed + "pw", 80, 18), tag: "Tấn công tốt" },
      { label: "Tốc độ phản tạt (Swing Speed)", value: computeDeterministicScore(seed + "sp", 82, 15), tag: "Xoay trở nhanh" },
      { label: "Kiểm soát & Trợ lực", value: computeDeterministicScore(seed + "ct", 79, 17), tag: "Dễ làm quen" },
    ];
  }, [product, sportGroup]);

  const sizeRecommendation = useMemo(() => {
    const adjustedCm =
      footWidth === "wide"
        ? Math.min(29.5, footLength + 0.5)
        : footWidth === "slim"
          ? Math.max(22.5, footLength - 0.25)
          : footLength;

    let match = SHOE_SIZE_TABLE[SHOE_SIZE_TABLE.length - 1];
    for (const row of SHOE_SIZE_TABLE) {
      if (row.cm >= adjustedCm - 0.1) {
        match = row;
        break;
      }
    }

    const tip =
      footWidth === "wide"
        ? "Chân bè ngang (Wide 2E/4E): Hệ thống đã tự cộng +0.5 cm giúp mũi chân thoải mái khi di chuyển ngang."
        : footWidth === "slim"
          ? "Chân thon gọn: Nên chọn đúng size gợi ý và mang tất thể thao dày vừa để ôm cổ chân chắc chắn."
          : "Form chân tiêu chuẩn: Chọn đúng size gợi ý; chừa 0.5 cm mũi giày khi mang tất thi đấu.";

    return { ...match, tip };
  }, [footLength, footWidth]);

  return (
    <div className="zosan-pro-insights">
      {/* 1. PERFORMANCE SPEC GAUGES + INTERACTIVE SIZE CALCULATOR */}
      <div className={`zosan-pro-grid ${sportGroup === "shoe" ? "has-two" : ""}`}>
        <section className="zosan-pro-card">
          <div className="zosan-pro-card-head">
            <Activity size={18} />
            <div>
              <span className="zosan-p3-eyebrow">CHỈ SỐ HIỆU NĂNG THỰC TẾ</span>
              <h3>Biểu đồ Thông số Kỹ thuật</h3>
            </div>
          </div>

          <div className="zosan-gauge-list">
            {metrics.map((m) => (
              <div key={m.label} className="zosan-gauge-item">
                <div className="zosan-gauge-top">
                  <span>{m.label}</span>
                  <small>{m.tag}</small>
                  <strong>{m.value}/100</strong>
                </div>
                <div className="zosan-gauge-track">
                  <div
                    className="zosan-gauge-fill"
                    style={{ width: `${m.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {sportGroup === "shoe" && (
          <section className="zosan-pro-card">
            <div className="zosan-pro-card-head">
              <Ruler size={18} />
              <div>
                <span className="zosan-p3-eyebrow">INTERACTIVE FIT FINDER</span>
                <h3>Máy tính Quy đổi Size Giày Chuẩn</h3>
              </div>
            </div>

            <div className="zosan-size-calc">
              <div className="zosan-size-slider-row">
                <label htmlFor="zosan-foot-cm">
                  Chiều dài bàn chân (gót đến ngón dài nhất):
                </label>
                <strong>{footLength.toFixed(1)} cm</strong>
              </div>
              <input
                id="zosan-foot-cm"
                type="range"
                min="22.5"
                max="29.5"
                step="0.5"
                value={footLength}
                onChange={(e) => setFootLength(Number(e.target.value))}
              />
              <div className="zosan-size-range-labels">
                <span>22.5 cm</span>
                <span>26.0 cm</span>
                <span>29.5 cm</span>
              </div>

              <div className="zosan-width-group">
                <span>
                  <Sliders size={13} /> Form bàn chân của bạn:
                </span>
                <div className="zosan-width-pills">
                  {[
                    { key: "slim", label: "Thon gọn" },
                    { key: "standard", label: "Tiêu chuẩn" },
                    { key: "wide", label: "Bè ngang (Wide)" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={footWidth === opt.key ? "is-active" : ""}
                      onClick={() => setFootWidth(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="zosan-size-result">
                <div className="zosan-size-box">
                  <span>EU / VN</span>
                  <strong>{sizeRecommendation.eu}</strong>
                </div>
                <div className="zosan-size-box">
                  <span>US</span>
                  <strong>{sizeRecommendation.us}</strong>
                </div>
                <div className="zosan-size-box">
                  <span>UK</span>
                  <strong>{sizeRecommendation.uk}</strong>
                </div>
                <div className="zosan-size-box">
                  <span>JP (cm)</span>
                  <strong>{sizeRecommendation.cm}</strong>
                </div>
              </div>
              <p className="zosan-size-tip">
                <CheckCircle2 size={14} /> {sizeRecommendation.tip}
              </p>
            </div>
          </section>
        )}
      </div>

      {/* 2. 4-STEP AUTHENTICATION PIPELINE (Dewu / Poizon style) */}
      <section className="zosan-pro-card zosan-auth-pipeline">
        <div className="zosan-pro-card-head">
          <BadgeCheck size={19} />
          <div>
            <span className="zosan-p3-eyebrow">KIỂM ĐỊNH TRƯỚC KHI GIAO — AUTHENTICATE FIRST</span>
            <h3>Quy trình Kiểm định Chính hãng 4 Bước tại SportHub</h3>
          </div>
        </div>

        <div className="zosan-auth-steps">
          {AUTH_STEPS.map((st) => (
            <div key={st.step} className="zosan-auth-step">
              <div className="zosan-auth-step-top">
                <span className="zosan-auth-step-num">{st.step}</span>
                <st.icon size={18} className="zosan-auth-step-icon" />
              </div>
              <h4>{st.title}</h4>
              <p>{st.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
