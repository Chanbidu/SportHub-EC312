import React, { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Check, Copy, Gift, Store, Tag, Wrench } from "lucide-react";
import "./product-phase3.css";

const SERVICE_STORAGE_KEY = "zosan_checkout_service_note";

const BADMINTON_TENSIONS = [
  { value: "", label: "Không đan cước (Chỉ lấy khung)" },
  { value: "Đan cước 10kg (Mới chơi / Trợ lực)", label: "10 kg — Mới chơi" },
  { value: "Đan cước 10.5kg (Phong trào phổ biến)", label: "10.5 kg — Phong trào" },
  { value: "Đan cước 11kg (Khá / Công thủ toàn diện)", label: "11 kg — Khá" },
  { value: "Đan cước 11.5kg (Tấn công mạnh)", label: "11.5 kg — Chuyên" },
];

const TABLE_TENNIS_SERVICES = [
  { value: "", label: "Không cần dán sẵn" },
  { value: "Dán sẵn 1 mặt vợt bằng keo sữa + viền bảo vệ (Miễn phí)", label: "Dán 1 mặt + viền (0đ)" },
  { value: "Dán sẵn 2 mặt vợt bằng keo sữa + viền bảo vệ (Miễn phí)", label: "Dán 2 mặt + viền (0đ)" },
];

const DEFAULT_O2O_SERVICES = [
  { value: "", label: "Giao hàng tiêu chuẩn / Nhận tại nhà" },
  { value: "Ưu tiên giữ hàng Click & Collect — Nhận tại Cụm sân ZoSan trong 2H", label: "Giữ hàng nhận tại Cụm sân 2H (0đ)" },
];

export default function ProductO2OExtras({ product }) {
  const [selectedService, setSelectedService] = useState("");
  const [coupons, setCoupons] = useState([]);
  const [copiedCode, setCopiedCode] = useState("");

  const sportType = useMemo(() => {
    const slug = `${product?.category_slug || ""} ${product?.product_slug || ""} ${product?.product_name || ""}`.toLowerCase();
    if (slug.includes("bong-ban") || slug.includes("bóng bàn") || slug.includes("viscaria") || slug.includes("tenergy") || slug.includes("hurricane")) {
      return "table_tennis";
    }
    if (slug.includes("vot-cau-long") || slug.includes("vợt cầu lông") || slug.includes("cau-long")) {
      return "badminton";
    }
    return "general";
  }, [product]);

  const serviceConfig = useMemo(() => {
    if (sportType === "badminton") {
      return {
        title: "Dịch vụ đan cước chuẩn thi đấu (Miễn phí công đan)",
        hint: "Tặng kèm 01 quấn cán + bao nhung bảo vệ khi đặt mua vợt tại SportHub.",
        options: BADMINTON_TENSIONS,
      };
    }
    if (sportType === "table_tennis") {
      return {
        title: "Dịch vụ dán mặt vợt chuyên nghiệp (Miễn phí keo sữa)",
        hint: "Kỹ thuật viên dán mặt chuẩn thi đấu, cắt viền sắc nét và tặng băng viền bảo vệ.",
        options: TABLE_TENNIS_SERVICES,
      };
    }
    return {
      title: "Tùy chọn nhận hàng O2O tại hệ thống SportHub",
      hint: "Có thể thử size và kiểm tra trực tiếp tại hệ thống cửa hàng / cụm sân liên kết.",
      options: DEFAULT_O2O_SERVICES,
    };
  }, [sportType]);

  useEffect(() => {
    let active = true;
    fetch("/api/coupons/available", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (active && Array.isArray(payload?.data?.coupons)) {
          setCoupons(payload.data.coupons.slice(0, 3));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSelectService = (val) => {
    setSelectedService(val);
    try {
      if (val) {
        localStorage.setItem(
          SERVICE_STORAGE_KEY,
          `${product?.product_name || "Sản phẩm"}: ${val}`,
        );
      } else {
        localStorage.removeItem(SERVICE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopy = (code) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // Ignore clipboard errors
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 2000);
  };

  return (
    <div className="zosan-o2o-extras">
      {/* 1. Authentic Verified Badge (Dewu / Poizon style) */}
      <div className="zosan-authentic-banner">
        <BadgeCheck size={18} />
        <div>
          <strong>Kiểm định Chính hãng 100% — ZoSan Authentic Verified</strong>
          <span>Hoàn tiền 200% nếu phát hiện hàng giả • Đổi trả miễn phí 30 ngày</span>
        </div>
      </div>

      {/* 2. O2O Technical Service Selector */}
      <div className="zosan-service-box">
        <div className="zosan-service-head">
          <Wrench size={16} />
          <strong>{serviceConfig.title}</strong>
        </div>
        <p className="zosan-service-hint">
          <Gift size={13} /> {serviceConfig.hint}
        </p>
        <div className="zosan-service-options">
          {serviceConfig.options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              className={`zosan-service-chip ${selectedService === opt.value ? "is-active" : ""}`}
              onClick={() => handleSelectService(opt.value)}
            >
              {selectedService === opt.value && <Check size={13} />}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
        {selectedService && (
          <div className="zosan-service-saved">
            <Store size={13} /> Đã ghi nhận yêu cầu kỹ thuật — sẽ tự động điền vào ghi chú đơn hàng lúc thanh toán.
          </div>
        )}
      </div>

      {/* 3. Available Vouchers right on Product Detail */}
      {coupons.length > 0 && (
        <div className="zosan-detail-vouchers">
          <div className="zosan-detail-vouchers-head">
            <Tag size={15} />
            <strong>Ưu đãi &amp; Mã giảm giá khả dụng</strong>
          </div>
          <div className="zosan-detail-voucher-list">
            {coupons.map((c) => {
              const copied = copiedCode === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  className={`zosan-detail-voucher-pill ${copied ? "is-copied" : ""}`}
                  onClick={() => handleCopy(c.code)}
                  title={c.description || c.coupon_name}
                >
                  <span>{c.code}</span>
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
