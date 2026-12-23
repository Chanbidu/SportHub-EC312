import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarCheck2, Clock3, MapPin, Trophy } from "lucide-react";

const COURT_FILTERS = [
  { key: "", vi: "Tất cả", en: "All" },
  { key: "Cầu lông", vi: "Cầu lông", en: "Badminton" },
  { key: "Pickleball", vi: "Pickleball", en: "Pickleball" },
  { key: "Bóng đá", vi: "Bóng đá", en: "Football" },
  { key: "Tennis", vi: "Tennis", en: "Tennis" },
];

function formatMoney(v, isEn = false) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return isEn ? "Contact" : "Liên hệ";
  return `${new Intl.NumberFormat(isEn ? "en-US" : "vi-VN").format(Math.round(n))}₫`;
}

function formatSportLabel(type, isEn) {
  if (!isEn) return type || "Thể thao";
  const key = String(type || "").trim().toLowerCase();
  const map = {
    "cầu lông": "Badminton",
    "bóng đá": "Football",
    "bóng bàn": "Table Tennis",
    "bóng rổ": "Basketball",
    "bóng chuyền": "Volleyball",
    pickleball: "Pickleball",
    tennis: "Tennis",
  };
  return map[key] || type || "Sports";
}

export default function HomeLiveCourtPreview({ courts = [], loading = false, language = "vi" }) {
  const [sportFilter, setSportFilter] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const isEn = language === "en";

  const visibleCourts = useMemo(() => {
    const filtered = sportFilter
      ? courts.filter(
          (c) => String(c.court_type || "").toLowerCase() === sportFilter.toLowerCase(),
        )
      : courts;
    return filtered.slice(0, 5);
  }, [courts, sportFilter]);

  useEffect(() => {
    setActiveIdx(0);
  }, [sportFilter, courts.length]);

  const activeCourt = visibleCourts[activeIdx] || visibleCourts[0] || null;
  const activeAddr = activeCourt
    ? [activeCourt.district, activeCourt.province].filter(Boolean).join(", ") ||
      activeCourt.address_line ||
      (isEn ? "SportHub O2O Partner Venue" : "Hệ thống sân liên kết SportHub")
    : "";
  const activePrice = activeCourt ? activeCourt.price_from ?? activeCourt.price_per_hour ?? 0 : 0;

  return (
    <section className="ed-section ed-arena-section">
      <div className="ed-section-head">
        <div className="ed-head-left">
          <span className="ed-index-tag">
            04 / {isEn ? "LIVE O2O ARENA" : "HỆ THỐNG CỤM SÂN O2O"}
          </span>
          <h2 className="ed-display-h2">
            {isEn ? "BOOK REAL COURTS." : "GIỮ SÂN ĐẸP — RA SÂN NGAY."}
          </h2>
        </div>

        <div className="ed-head-right">
          <div className="ed-underline-tabs" role="tablist">
            {COURT_FILTERS.map((f) => (
              <button
                key={f.key || "all"}
                type="button"
                role="tab"
                aria-selected={sportFilter === f.key}
                className={sportFilter === f.key ? "is-active" : ""}
                onClick={() => setSportFilter(f.key)}
              >
                {isEn ? f.en : f.vi}
              </button>
            ))}
          </div>
          <Link to="/courts" className="ed-text-link">
            <span>{isEn ? "All Arenas" : "Toàn bộ cụm sân"}</span>
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="ed-arena-split">
          <div className="ed-skeleton-block" style={{ height: 420 }} />
          <div className="ed-skeleton-block" style={{ height: 420 }} />
        </div>
      ) : visibleCourts.length === 0 ? (
        <div className="ed-arena-empty">
          <Trophy size={26} />
          <p>
            {isEn
              ? "No courts match this sport right now. Browse all live venues."
              : "Chưa có cụm sân thuộc bộ môn này trong danh sách nhanh. Mở toàn bộ bản đồ sân đang hoạt động."}
          </p>
          <Link to="/courts" className="ed-cream-pill">
            <span>{isEn ? "Browse all arenas" : "Mở bản đồ sân"}</span>
            <ArrowUpRight size={15} />
          </Link>
        </div>
      ) : (
        <div className="ed-arena-split">
          {/* Left: Architectural Numbered Venue Index */}
          <div
            className="ed-arena-list"
            role="listbox"
            aria-label={isEn ? "Court venue list" : "Danh sách cụm sân"}
          >
            {visibleCourts.map((court, idx) => {
              const addr =
                [court.district, court.province].filter(Boolean).join(", ") ||
                court.address_line ||
                "SportHub";
              const price = court.price_from ?? court.price_per_hour ?? 0;
              const isSelected = idx === activeIdx;

              return (
                <button
                  key={court.court_id || idx}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`ed-arena-row ${isSelected ? "is-active" : ""}`}
                  onClick={() => setActiveIdx(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                >
                  <span className="ed-arena-num">0{idx + 1}</span>
                  <div className="ed-arena-row-info">
                    <div className="ed-arena-row-top">
                      <span className="ed-arena-sport-pill">
                        {formatSportLabel(court.court_type, isEn)}
                      </span>
                      <span className="ed-arena-live-dot">
                        <i /> {isEn ? "Live" : "Đang mở"}
                      </span>
                    </div>
                    <h3>{court.court_name}</h3>
                    <span className="ed-arena-addr">
                      <MapPin size={12} /> {addr}
                    </span>
                  </div>
                  <div className="ed-arena-row-price">
                    <strong>{formatMoney(price, isEn)}</strong>
                    <small>/{isEn ? "hr" : "giờ"}</small>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Cinema-Ratio Live Venue Spotlight Stage */}
          {activeCourt && (
            <div className="ed-arena-stage">
              <div className="ed-arena-stage-media">
                {activeCourt.image_url ? (
                  <img
                    key={activeCourt.court_id}
                    src={activeCourt.image_url}
                    alt={activeCourt.court_name}
                    className="ed-arena-stage-img"
                  />
                ) : (
                  <div className="ed-arena-stage-fallback">
                    <Trophy size={42} />
                  </div>
                )}
                <div className="ed-arena-stage-scrim" aria-hidden="true" />

                <div className="ed-arena-stage-top">
                  <span className="ed-arena-badge-glass">
                    <CalendarCheck2 size={13} />
                    {formatSportLabel(activeCourt.court_type, isEn)}
                  </span>
                  <span className="ed-arena-badge-live">
                    <i /> {isEn ? "Instant Slot Confirmation" : "Xác nhận giờ tức thì"}
                  </span>
                </div>

                <div className="ed-arena-stage-foot">
                  <div className="ed-arena-stage-meta">
                    <span className="ed-arena-stage-loc">
                      <MapPin size={14} /> {activeAddr}
                    </span>
                    <h3>{activeCourt.court_name}</h3>
                    <div className="ed-arena-stage-price">
                      <span>{isEn ? "Starting from" : "Giá giữ sân từ"}</span>
                      <strong>
                        {formatMoney(activePrice, isEn)}
                        <em>/{isEn ? "hr" : "giờ"}</em>
                      </strong>
                    </div>
                  </div>

                  <Link to="/courts" className="ed-cream-pill">
                    <Clock3 size={15} />
                    <span>{isEn ? "Book Slot" : "Giữ sân ngay"}</span>
                    <ArrowUpRight size={15} />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
