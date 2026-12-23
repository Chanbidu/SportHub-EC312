import React, { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./product-phase3.css";

const SERVICE_STORAGE_KEY = "zosan_checkout_service_note";

/**
 * Minimal monochrome racket customization selector.
 * Only renders for badminton/table-tennis rackets so shoes, apparel & accessories stay clean.
 */
export default function ProductO2OExtras({ product }) {
  const { tr } = useLanguage();
  const [selectedServiceId, setSelectedServiceId] = useState("");

  const sportType = useMemo(() => {
    const slug = `${product?.category_slug || ""} ${product?.product_slug || ""} ${product?.product_name || ""}`.toLowerCase();
    if (
      slug.includes("bong-ban") ||
      slug.includes("bóng bàn") ||
      slug.includes("viscaria") ||
      slug.includes("tenergy") ||
      slug.includes("hurricane")
    ) {
      return "table_tennis";
    }
    if (
      (slug.includes("vot-cau-long") || slug.includes("vợt cầu lông") || slug.includes("vot-")) &&
      !slug.includes("giay") &&
      !slug.includes("giày") &&
      !slug.includes("tui") &&
      !slug.includes("balo")
    ) {
      return "badminton";
    }
    return null;
  }, [product]);

  if (!sportType) return null;

  const badmintonTensions = [
    { id: "", note: "", label: tr("Chỉ lấy khung", "Frame only") },
    { id: "10kg", note: tr("Đan cước 10kg (Mới chơi)", "Stringing 10kg (Beginner)"), label: "10 kg" },
    { id: "10.5kg", note: tr("Đan cước 10.5kg (Phong trào)", "Stringing 10.5kg (Intermediate)"), label: "10.5 kg" },
    { id: "11kg", note: tr("Đan cước 11kg (Khá)", "Stringing 11kg (Advanced)"), label: "11 kg" },
    { id: "11.5kg", note: tr("Đan cước 11.5kg (Tấn công)", "Stringing 11.5kg (Power Attack)"), label: "11.5 kg" },
  ];

  const tableTennisServices = [
    { id: "", note: "", label: tr("Không dán sẵn", "No pre-gluing") },
    { id: "1side", note: tr("Dán sẵn 1 mặt vợt (Miễn phí)", "Pre-glue 1 rubber side (Free)"), label: tr("Dán 1 mặt", "Glue 1 side") },
    { id: "2sides", note: tr("Dán sẵn 2 mặt vợt (Miễn phí)", "Pre-glue 2 rubber sides (Free)"), label: tr("Dán 2 mặt", "Glue 2 sides") },
  ];

  const serviceConfig =
    sportType === "badminton"
      ? { title: tr("Đan cước miễn phí công", "Free labor stringing"), options: badmintonTensions }
      : { title: tr("Dán mặt vợt miễn phí", "Free rubber assembly"), options: tableTennisServices };

  const handleSelectService = (opt) => {
    setSelectedServiceId(opt.id);
    try {
      if (opt.note) {
        localStorage.setItem(
          SERVICE_STORAGE_KEY,
          `${product?.product_name || tr("Sản phẩm", "Product")}: ${opt.note}`,
        );
      } else {
        localStorage.removeItem(SERVICE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="zosan-service-inline">
      <div className="zosan-service-inline-head">
        <strong>{serviceConfig.title}</strong>
        <span>
          {selectedServiceId ? tr("Đã ghi chú vào đơn", "Added to order note") : tr("Tùy chọn", "Optional")}
        </span>
      </div>
      <div className="zosan-service-inline-list">
        {serviceConfig.options.map((opt) => (
          <button
            key={opt.id || "none"}
            type="button"
            className={`zosan-service-inline-btn${selectedServiceId === opt.id ? " is-active" : ""}`}
            onClick={() => handleSelectService(opt)}
          >
            {selectedServiceId === opt.id && <Check size={13} aria-hidden="true" />}
            <span>{opt.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
