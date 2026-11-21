import React from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MapPin,
  PackageCheck,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import "./order-phase5.css";

const STEPS = [
  { key: "pending", label: "Đặt hàng", icon: ShoppingBag },
  { key: "confirmed", label: "Xác nhận", icon: ClipboardCheck },
  { key: "packing", label: "Đóng gói / Kỹ thuật", icon: PackageCheck },
  { key: "shipping", label: "Đang giao", icon: Truck },
  { key: "completed", label: "Hoàn thành", icon: CheckCircle2 },
];

function resolveStepIndex(status) {
  switch (String(status || "").toLowerCase()) {
    case "pending":
      return 0;
    case "confirmed":
      return 1;
    case "processing":
    case "packing":
      return 2;
    case "shipping":
      return 3;
    case "delivered":
    case "completed":
      return 4;
    default:
      return -1;
  }
}

function formatDateTime(val) {
  if (!val) return "";
  const d = new Date(String(val).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function OrderTrackingTimeline({ order }) {
  if (!order) return null;
  const status = String(order.status || "").toLowerCase();
  const isTerminalCancel = ["cancelled", "refunded", "failed"].includes(status);
  const currentIndex = resolveStepIndex(status);
  const shipment = order.shipment || null;
  const events = Array.isArray(order.tracking_events) ? order.tracking_events : [];

  return (
    <div className="zosan-timeline-box">
      <div className="zosan-timeline-head">
        <div>
          <span className="zosan-p5-eyebrow">TIẾN TRÌNH XỬ LÝ &amp; VẬN ĐƠN</span>
          <h4>
            {shipment?.tracking_number
              ? `Mã vận đơn: ${shipment.tracking_number}`
              : `Đơn hàng #${order.order_number}`}
          </h4>
        </div>
        {shipment && (
          <div className="zosan-timeline-carrier">
            <Truck size={14} />
            <span>
              {shipment.method_name || shipment.carrier_name || "SportHub Logistics"}
            </span>
          </div>
        )}
      </div>

      {isTerminalCancel ? (
        <div className="zosan-timeline-cancelled">
          <XCircle size={18} />
          <span>
            Đơn hàng đang ở trạng thái{" "}
            <strong>
              {status === "cancelled"
                ? "Đã hủy"
                : status === "refunded"
                  ? "Đã hoàn tiền"
                  : "Thất bại"}
            </strong>
            .
          </span>
        </div>
      ) : (
        <ol className="zosan-stepper" aria-label="Tiến trình đơn hàng">
          {STEPS.map((st, idx) => {
            const Icon = st.icon;
            const done = idx <= currentIndex;
            const active = idx === currentIndex;
            return (
              <li
                key={st.key}
                className={`zosan-stepper-item ${done ? "is-done" : ""} ${active ? "is-current" : ""}`}
              >
                <span className="zosan-stepper-icon">
                  <Icon size={16} />
                </span>
                <span className="zosan-stepper-label">{st.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {events.length > 0 && (
        <div className="zosan-events-list">
          <h5>Lịch sử vận đơn chi tiết</h5>
          <ul>
            {events.map((ev, idx) => (
              <li key={ev.tracking_event_id ?? idx} className={idx === 0 ? "is-latest" : ""}>
                <span className="zosan-event-dot" />
                <div className="zosan-event-body">
                  <strong>{ev.description || ev.status}</strong>
                  <div className="zosan-event-meta">
                    <span>
                      <Clock size={12} /> {formatDateTime(ev.event_time)}
                    </span>
                    {ev.location && (
                      <span>
                        <MapPin size={12} /> {ev.location}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
