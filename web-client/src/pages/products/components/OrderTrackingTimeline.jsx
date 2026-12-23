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
import { useLanguage } from "../../../i18n";
import "./order-phase5.css";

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

function formatDateTime(val, locale = "vi-VN") {
  if (!val) return "";
  const raw = String(val).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(raw)
    ? `${raw.replace(" ", "T")}Z`
    : raw.replace(" ", "T");
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString(locale, {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function OrderTrackingTimeline({ order }) {
  const { locale, tr } = useLanguage();
  if (!order) return null;

  const steps = [
    { key: "pending", label: tr("Đặt hàng", "Order Placed"), icon: ShoppingBag },
    { key: "confirmed", label: tr("Xác nhận", "Confirmed"), icon: ClipboardCheck },
    { key: "packing", label: tr("Đóng gói / Kỹ thuật", "Packing / Pro Setup"), icon: PackageCheck },
    { key: "shipping", label: tr("Đang giao", "Shipping"), icon: Truck },
    { key: "completed", label: tr("Hoàn thành", "Completed"), icon: CheckCircle2 },
  ];

  const status = String(order.status || "").toLowerCase();
  const isTerminalCancel = ["cancelled", "refunded", "failed"].includes(status);
  const currentIndex = resolveStepIndex(status);
  const shipment = order.shipment || null;
  const events = Array.isArray(order.tracking_events) ? order.tracking_events : [];

  return (
    <div className="zosan-timeline-box">
      <div className="zosan-timeline-head">
        <div>
          <span className="zosan-p5-eyebrow">
            {tr("TIẾN TRÌNH XỬ LÝ & VẬN ĐƠN", "ORDER & SHIPMENT PROGRESS")}
          </span>
          <h4>
            {shipment?.tracking_number
              ? tr("Mã vận đơn: {code}", "Tracking number: {code}", {
                  code: shipment.tracking_number,
                })
              : tr("Đơn hàng #{code}", "Order #{code}", { code: order.order_number })}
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
            {tr("Đơn hàng đang ở trạng thái", "This order is currently")}{" "}
            <strong>
              {status === "cancelled"
                ? tr("Đã hủy", "Cancelled")
                : status === "refunded"
                  ? tr("Đã hoàn tiền", "Refunded")
                  : tr("Thất bại", "Failed")}
            </strong>
            .
          </span>
        </div>
      ) : (
        <ol className="zosan-stepper" aria-label={tr("Tiến trình đơn hàng", "Order progress")}>
          {steps.map((st, idx) => {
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
          <h5>{tr("Lịch sử vận đơn chi tiết", "Detailed tracking history")}</h5>
          <ul>
            {events.map((ev, idx) => (
              <li key={ev.tracking_event_id ?? idx} className={idx === 0 ? "is-latest" : ""}>
                <span className="zosan-event-dot" />
                <div className="zosan-event-body">
                  <strong>{ev.description || ev.status}</strong>
                  <div className="zosan-event-meta">
                    <span>
                      <Clock size={12} /> {formatDateTime(ev.event_time, locale)}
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
