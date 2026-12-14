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
import GearFinderModal from "../products/components/GearFinderModal.jsx";
import "../style/homepage/smart-support-dock.css";

export default function SmartSupportDock({ onOpenChat, hasUnread }) {
  const [hubOpen, setHubOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);

  return (
    <>
      <div className="zosan-cx-dock" aria-label="Trung tâm Hỗ trợ & CSKH SportHub">
        {hubOpen && (
          <div className="zosan-cx-menu" role="dialog" aria-label="Trung tâm CSKH Đa kênh">
            <div className="zosan-cx-menu-head">
              <div>
                <strong>Trung tâm Hỗ trợ SportHub</strong>
                <span>Phản hồi nhanh 24/7 • Tư vấn trước &amp; sau mua</span>
              </div>
              <button
                type="button"
                className="zosan-cx-close"
                onClick={() => setHubOpen(false)}
                aria-label="Đóng menu hỗ trợ"
              >
                <X size={16} />
              </button>
            </div>

            <div className="zosan-cx-group-label">Tư vấn trước mua (Pre-sale)</div>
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
                <strong>Gợi ý sản phẩm phù hợp trong 30s với trợ lý AI</strong>
                <small>Gợi ý chuẩn theo lối đánh &amp; ngân sách</small>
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
                <strong>Chat AI SportHub 24/7</strong>
                <small>Hỏi đáp sản phẩm, đan cước, đặt sân ngay</small>
              </div>
            </button>

            <div className="zosan-cx-group-label">Hỗ trợ sau mua (Post-sale)</div>
            <Link
              to="/order-tracking"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <PackageSearch size={17} />
              <div>
                <strong>Tra cứu đơn hàng &amp; Vận đơn</strong>
                <small>Kiểm tra tiến trình giao hàng 2H / toàn quốc</small>
              </div>
            </Link>

            <Link
              to="/orders"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <RotateCcw size={17} />
              <div>
                <strong>Đổi trả &amp; Bảo hành 30 ngày</strong>
                <small>Gửi yêu cầu đổi size hoặc bảo hành trực tuyến</small>
              </div>
            </Link>

            <Link
              to="/about?tab=CSKH"
              className="zosan-cx-item"
              onClick={() => setHubOpen(false)}
            >
              <PhoneCall size={17} />
              <div>
                <strong>Hotline CSKH: 0945 669 525</strong>
                <small>Chính sách giao nhận, đổi trả &amp; hỗ trợ trực tiếp</small>
              </div>
            </Link>
          </div>
        )}

        <button
          type="button"
          className={`zosan-cx-fab ${hubOpen ? "is-open" : ""}`}
          onClick={() => setHubOpen((v) => !v)}
          aria-expanded={hubOpen}
          title="Trung tâm CSKH & Tư vấn SportHub"
        >
          {hubOpen ? <X size={21} /> : <Headphones size={21} />}
          <span>{hubOpen ? "Đóng" : "Hỗ trợ 24/7"}</span>
          {hasUnread && !hubOpen && <i className="zosan-cx-dot" />}
        </button>
      </div>

      <GearFinderModal open={finderOpen} onClose={() => setFinderOpen(false)} />
    </>
  );
}
