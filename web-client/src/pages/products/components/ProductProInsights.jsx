import React, { useMemo, useState } from "react";
import { Ruler } from "lucide-react";
import { tr as translate, useLanguage } from "../../../i18n";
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

function detectSizeMode(product, options) {
  const key = `${product?.category_slug || ""} ${product?.category_name || ""} ${product?.product_slug || ""} ${product?.product_name || ""}`.toLowerCase();
  if (
    key.includes("giay") ||
    key.includes("giày") ||
    key.includes("chay-bo") ||
    key.includes("pegasus") ||
    key.includes("ultraboost") ||
    key.includes("adizero") ||
    key.includes("shb")
  ) {
    return "shoe";
  }
  if (
    key.includes("quan-ao") ||
    key.includes("quần") ||
    key.includes("áo") ||
    key.includes("ao-") ||
    key.includes("quan-") ||
    key.includes("trang-phuc") ||
    key.includes("polo") ||
    key.includes("jersey") ||
    key.includes("short")
  ) {
    return "apparel";
  }
  // Fallback: inspect option values to see if numeric EU shoe sizes or S/M/L/XL exist
  const sizeOpt = Array.isArray(options)
    ? options.find((opt) => /size|kích|cỡ/i.test(String(opt?.option_name || "")))
    : null;
  if (sizeOpt && Array.isArray(sizeOpt.values) && sizeOpt.values.length > 0) {
    const vals = sizeOpt.values.map((v) => String(v?.value_name || "").trim().toUpperCase());
    if (vals.some((v) => /^(3[5-9]|4[0-7])(\.5)?$/.test(v))) return "shoe";
    if (vals.some((v) => /^(XS|S|M|L|XL|XXL|2XL|3XL)$/.test(v))) return "apparel";
  }
  return null;
}

function recommendApparelSize(heightCm, weightKg, fitPref) {
  const score = (heightCm - 150) * 0.45 + (weightKg - 45) * 0.9 + (fitPref === "relaxed" ? 6 : fitPref === "slim" ? -5 : 0);
  if (score < 16) return { size: "S", chest: "86–91 cm", waist: "71–76 cm" };
  if (score < 28) return { size: "M", chest: "92–97 cm", waist: "77–82 cm" };
  if (score < 42) return { size: "L", chest: "98–104 cm", waist: "83–89 cm" };
  if (score < 56) return { size: "XL", chest: "105–112 cm", waist: "90–96 cm" };
  return { size: "XXL", chest: "113–120 cm", waist: "97–104 cm" };
}

export default function ProductProInsights({ product, options = [], language: languageProp, onPickSize }) {
  const { language: ctxLanguage } = useLanguage();
  const effectiveLanguage =
    languageProp === "en" || languageProp === "vi" ? languageProp : ctxLanguage;
  const isEn = effectiveLanguage === "en";
  const tr = (viText, enText, params) => translate(viText, enText, params, effectiveLanguage);

  const [footLength, setFootLength] = useState(26.0);
  const [footWidth, setFootWidth] = useState("standard");

  const [heightCm, setHeightCm] = useState(172);
  const [weightKg, setWeightKg] = useState(66);
  const [fitPref, setFitPref] = useState("regular");

  const mode = useMemo(() => detectSizeMode(product, options), [product, options]);

  const shoeRec = useMemo(() => {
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
        ? isEn
          ? "Wide foot (+0.5 cm added for comfortable lateral movement)."
          : "Form chân bè ngang: đã cộng thêm +0.5 cm giúp thoải mái khi di chuyển ngang."
        : footWidth === "slim"
          ? isEn
            ? "Slim foot: pick the suggested size with mid-weight sports socks."
            : "Form chân thon gọn: chọn đúng size gợi ý kết hợp tất thể thao dày vừa."
          : isEn
            ? "Standard fit: leaves ~0.5 cm toe room with sports socks."
            : "Form tiêu chuẩn: chừa khoảng 0.5 cm mũi giày khi mang tất thi đấu.";

    return { ...match, tip };
  }, [footLength, footWidth, isEn]);

  const apparelRec = useMemo(
    () => recommendApparelSize(heightCm, weightKg, fitPref),
    [heightCm, weightKg, fitPref],
  );

  if (!mode) return null;

  const matchedSizeLabel = mode === "shoe" ? String(shoeRec.eu) : apparelRec.size;
  const canApply = typeof onPickSize === "function" && onPickSize(matchedSizeLabel, { dryRun: true });

  return (
    <section
      id="sporthub-size-finder"
      className="zosan-size-finder"
      aria-label={tr("Hướng dẫn chọn size", "Size guide")}
    >
      <div className="zosan-size-finder-head">
        <div className="zosan-size-finder-title">
          <Ruler size={18} aria-hidden="true" />
          <div>
            <h2>
              {mode === "shoe"
                ? tr("Bảng tính chọn size giày", "Shoe Size Finder")
                : tr("Bảng tính chọn size trang phục", "Apparel Size Finder")}
            </h2>
            <p>
              {mode === "shoe"
                ? tr(
                    "Điều chỉnh chiều dài và form bàn chân để quy đổi nhanh size phù hợp.",
                    "Adjust foot length and width to find your closest size.",
                  )
                : tr(
                    "Điều chỉnh chiều cao và cân nặng để gợi ý size mặc vừa vặn.",
                    "Adjust height and weight to find your recommended fit.",
                  )}
            </p>
          </div>
        </div>

        {canApply && (
          <button
            type="button"
            className="zosan-size-apply-btn"
            onClick={() => onPickSize(matchedSizeLabel)}
          >
            {tr("Chọn size {size}", "Select size {size}", { size: matchedSizeLabel })}
          </button>
        )}
      </div>

      {mode === "shoe" ? (
        <div className="zosan-size-finder-body">
          <div className="zosan-size-controls">
            <div className="zosan-size-slider-group">
              <div className="zosan-size-slider-row">
                <label htmlFor="zosan-foot-cm">
                  {tr("Chiều dài bàn chân (gót đến mũi)", "Foot length (heel to toe)")}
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
            </div>

            <div className="zosan-size-seg-group">
              <span>{tr("Form bàn chân", "Foot width")}</span>
              <div className="zosan-size-seg-pills">
                {[
                  { key: "slim", label: tr("Thon gọn", "Slim") },
                  { key: "standard", label: tr("Tiêu chuẩn", "Standard") },
                  { key: "wide", label: tr("Bè ngang", "Wide") },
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
          </div>

          <div className="zosan-size-output">
            <div className="zosan-size-grid">
              <div className="zosan-size-cell is-primary">
                <span>EU / VN</span>
                <strong>{shoeRec.eu}</strong>
              </div>
              <div className="zosan-size-cell">
                <span>US</span>
                <strong>{shoeRec.us}</strong>
              </div>
              <div className="zosan-size-cell">
                <span>UK</span>
                <strong>{shoeRec.uk}</strong>
              </div>
              <div className="zosan-size-cell">
                <span>CM</span>
                <strong>{shoeRec.cm}</strong>
              </div>
            </div>
            <p className="zosan-size-note">{shoeRec.tip}</p>
          </div>
        </div>
      ) : (
        <div className="zosan-size-finder-body">
          <div className="zosan-size-controls">
            <div className="zosan-size-slider-group">
              <div className="zosan-size-slider-row">
                <label htmlFor="zosan-height-cm">
                  {tr("Chiều cao", "Height")}
                </label>
                <strong>{heightCm} cm</strong>
              </div>
              <input
                id="zosan-height-cm"
                type="range"
                min="150"
                max="195"
                step="1"
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
              />
            </div>

            <div className="zosan-size-slider-group">
              <div className="zosan-size-slider-row">
                <label htmlFor="zosan-weight-kg">
                  {tr("Cân nặng", "Weight")}
                </label>
                <strong>{weightKg} kg</strong>
              </div>
              <input
                id="zosan-weight-kg"
                type="range"
                min="45"
                max="105"
                step="1"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
              />
            </div>

            <div className="zosan-size-seg-group">
              <span>{tr("Kiểu mặc mong muốn", "Preferred fit")}</span>
              <div className="zosan-size-seg-pills">
                {[
                  { key: "slim", label: tr("Ôm gọn", "Fitted") },
                  { key: "regular", label: tr("Vừa vặn", "Regular") },
                  { key: "relaxed", label: tr("Thoải mái", "Relaxed") },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={fitPref === opt.key ? "is-active" : ""}
                    onClick={() => setFitPref(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="zosan-size-output">
            <div className="zosan-size-grid is-apparel">
              <div className="zosan-size-cell is-primary">
                <span>{tr("Size gợi ý", "Suggested")}</span>
                <strong>{apparelRec.size}</strong>
              </div>
              <div className="zosan-size-cell">
                <span>{tr("Vòng ngực", "Chest")}</span>
                <strong>{apparelRec.chest}</strong>
              </div>
              <div className="zosan-size-cell">
                <span>{tr("Vòng eo", "Waist")}</span>
                <strong>{apparelRec.waist}</strong>
              </div>
            </div>
            <p className="zosan-size-note">
              {tr(
                "Nếu số đo nằm giữa 2 size, nên chọn nhỉnh hơn 1 size để vận động thoải mái.",
                "If between sizes, size up for easier movement during play.",
              )}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
