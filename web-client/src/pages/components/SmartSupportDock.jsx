import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Bot,
  Headphones,
  PackageSearch,
  PhoneCall,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "../../i18n";
import GearFinderModal from "../products/components/GearFinderModal.jsx";
import "../style/homepage/smart-support-dock.css";

export default function SmartSupportDock({ onOpenChat, hasUnread }) {
  const { tr } = useLanguage();
  const [hubOpen, setHubOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);

  return (
    <>
      <div
        className="zosan-cx-dock"
        aria-label={tr("Trung tâm Hỗ trợ & CSKH SportHub", "SportHub Support & Customer Care Center")}
      >
        {hubOpen && (
          <div
            className="zosan-cx-menu"
            role="dialog"
            aria-label={tr("Trung tâm CSKH Đa kênh", "Omnichannel Support Center")}
          >
            <div className="zosan-cx-menu-head">
              <div>
                <strong>{tr("Trung tâm Hỗ trợ SportHub", "SportHub Support Center")}</strong>
                <span>
                  {tr(
                    "Phản hồi nhanh 24/7 • Tư vấn trước & sau mua",
                    "Fast 24/7 response • Pre- & post-sale support",
                  )}
                </span>
              </div>
              <button
                type="button"
                className="zosan-cx-close"
                onClick={() => setHubOpen(false)}
                aria-label={tr("Đóng menu hỗ trợ", "Close support menu")}
              >
                <X size={16} />
              </button>
            </div>

            <div className="zosan-cx-group-label">
              {tr("Tư vấn trước mua (Pre-sale)", "Pre-sale Consultation")}
            </div>
            <button
              type="button"
              className="zosan-cx-item is-highlight"
              onClick={() => {
                setHubOpen(false);
                setFinderOpen(true);
              }}
            >
              <Sparkles size={17} />
              <div>
                <strong>
                  {tr(
                    "Gợi ý sản phẩm phù hợp trong 30s với trợ lý AI",
                    "30s AI Gear Finder Recommendation",
                  )}
                </strong>
                <small>
                  {tr(
                    "Gợi ý chuẩn theo lối đánh & ngân sách",
                    "Tailored to your playstyle & budget",
                  )}
                </small>
              </div>
            </button>

            <button
              type="button"
              className="zosan-cx-item"
              onClick={() => {
                setHubOpen(false);
                onOpenChat();
              }}
            >
              <Bot size={17} />
              <div>
                <strong>{tr("Chat AI SportHub 24/7", "SportHub 24/7 AI Chat")}</strong>
                <small>
                  {tr(
                    "Hỏi đáp sản phẩm, đan cước, đặt sân ngay",
                    "Ask about gear, racket stringing, or courts",
                  )}
                </small>
              </div>
            </button>

            <div className="zosan-cx-group-label">
              {tr("Hỗ trợ sau mua (Post-sale)", "Post-sale Support")}
            </div>
            <Link
              to="/order-tracking"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <PackageSearch size={17} />
              <div>
                <strong>{tr("Tra cứu đơn hàng & Vận đơn", "Order & Shipment Tracking")}</strong>
                <small>
                  {tr(
                    "Kiểm tra tiến trình giao hàng 2H / toàn quốc",
                    "Check 2H express or nationwide delivery status",
                  )}
                </small>
              </div>
            </Link>

            <Link
              to="/orders"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <RotateCcw size={17} />
              <div>
                <strong>{tr("Đổi trả & Bảo hành 30 ngày", "30-Day Returns & Warranty")}</strong>
                <small>
                  {tr(
                    "Gửi yêu cầu đổi size hoặc bảo hành trực tuyến",
                    "Submit size exchanges or warranty requests online",
                  )}
                </small>
              </div>
            </Link>

            <Link
              to="/about?tab=CSKH"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <PhoneCall size={17} />
              <div>
                <strong>
                  {tr("Hotline CSKH: 0945 669 525", "Support Hotline: 0945 669 525")}
                </strong>
                <small>
                  {tr(
                    "Chính sách giao nhận, đổi trả & hỗ trợ trực tiếp",
                    "Delivery, returns & direct support policies",
                  )}
                </small>
              </div>
            </Link>
          </div>
        )}

        <button
          type="button"
          className={`zosan-cx-fab ${hubOpen ? "is-open" : ""}`}
          onClick={() => setHubOpen((v) => !v)}
          aria-expanded={hubOpen}
          title={tr("Trung tâm CSKH & Tư vấn SportHub", "SportHub Support & Consultation")}
        >
          {hubOpen ? <X size={21} /> : <Headphones size={21} />}
          <span>{hubOpen ? tr("Đóng", "Close") : tr("Hỗ trợ 24/7", "24/7 Support")}</span>
          {hasUnread && !hubOpen && <i className="zosan-cx-dot" />}
        </button>
      </div>

      <GearFinderModal open={finderOpen} onClose={() => setFinderOpen(false)} />
    </>
  );
}
