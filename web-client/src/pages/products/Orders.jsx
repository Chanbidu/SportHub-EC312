import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Package,
  RefreshCw,
  ShoppingBag,
  Trash2,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import "./style/checkout.css";

const API_BASE = "/api";

export default function Orders() {
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);

  // Selected order detail modal / accordion
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [orderDetails, setOrderDetails] = useState({});
  const [loadingDetailId, setLoadingDetailId] = useState(null);

  // Action status
  const [cancellingId, setCancellingId] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [actionMessage, setActionMessage] = useState({ type: "", text: "" });

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    setAuthRequired(false);

    try {
      const res = await fetch(`${API_BASE}/orders?limit=20`, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
      });

      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }

      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || "Không thể tải danh sách đơn hàng.");
      }

      setOrders(data?.data?.orders || []);
    } catch (err) {
      setError(err.message || "Đã xảy ra lỗi khi tải đơn hàng.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Load single order detail
  const handleToggleExpand = async (orderId) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }

    setExpandedOrderId(orderId);

    if (!orderDetails[orderId]) {
      setLoadingDetailId(orderId);
      try {
        const res = await fetch(`${API_BASE}/orders/${orderId}`, {
          method: "GET",
          credentials: "include",
          headers: { Accept: "application/json" },
        });

        const data = await res.json();
        if (res.ok && data?.success) {
          setOrderDetails((prev) => ({ ...prev, [orderId]: data.data }));
        }
      } catch (err) {
        console.error("Failed to load order detail:", err);
      } finally {
        setLoadingDetailId(null);
      }
    }
  };

  // Cancel order
  const handleCancelOrder = async (orderId) => {
    if (!window.confirm("Bạn có chắc chắn muốn hủy đơn hàng này không?")) return;

    setCancellingId(orderId);
    setActionMessage({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/orders/${orderId}/cancel`, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });

      const data = await res.json();

      if (!res.ok || data?.success === false) {
        throw new Error(data?.message || "Không thể hủy đơn hàng.");
      }

      setActionMessage({ type: "success", text: "Đã hủy đơn hàng thành công!" });
      await fetchOrders();
    } catch (err) {
      setActionMessage({ type: "error", text: err.message || "Lỗi khi hủy đơn hàng." });
    } finally {
      setCancellingId(null);
    }
  };

  // Pay unpaid order via VNPAY
  const handlePayVnpay = async (order) => {
    setPayingId(order.order_id);
    setActionMessage({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/checkout`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          order_id: order.order_id,
          return_url: `${window.location.origin}/payment-result`,
          amount: order.total_amount,
          order_desc: `Thanh toan don hang #${order.order_number}`,
        }),
      });

      const data = await res.json();

      if (res.ok && data?.success && data?.data?.payment_url) {
        window.location.href = data.data.payment_url;
      } else {
        throw new Error(data?.message || "Không thể khởi tạo cổng VNPAY.");
      }
    } catch (err) {
      setActionMessage({ type: "error", text: err.message });
      setPayingId(null);
    }
  };

  // Format Status Badge
  const getStatusBadge = (status) => {
    switch (status) {
      case "pending":
        return <span style={{ background: "#fef3c7", color: "#d97706", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Chờ xác nhận</span>;
      case "confirmed":
        return <span style={{ background: "#eff6ff", color: "#2563eb", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Đã xác nhận</span>;
      case "processing":
      case "packing":
        return <span style={{ background: "#f0fdf4", color: "#16a34a", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Đang xử lý</span>;
      case "shipping":
        return <span style={{ background: "#e0e7ff", color: "#4f46e5", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Đang giao hàng</span>;
      case "delivered":
      case "completed":
        return <span style={{ background: "#dcfce7", color: "#15803d", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Đã hoàn thành</span>;
      case "cancelled":
        return <span style={{ background: "#fef2f2", color: "#dc2626", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>Đã hủy</span>;
      default:
        return <span>{status}</span>;
    }
  };

  // Format Payment Badge
  const getPaymentBadge = (status) => {
    switch (status) {
      case "paid":
        return <span style={{ color: "#16a34a", fontWeight: "600" }}>● Đã thanh toán</span>;
      case "unpaid":
        return <span style={{ color: "#d97706", fontWeight: "600" }}>○ Chưa thanh toán</span>;
      case "refunded":
        return <span style={{ color: "#64748b", fontWeight: "600" }}>○ Đã hoàn tiền</span>;
      default:
        return <span>{status}</span>;
    }
  };

  return (
    <>
      <Header />
      <main className="zosan-checkout-page">
        <div className="zosan-checkout-container" style={{ maxWidth: "1000px" }}>
          <div className="zosan-checkout-topbar">
            <button type="button" onClick={() => navigate("/products")}>
              <ArrowLeft size={16} /> Quay lại cửa hàng
            </button>
            <span>LỊCH SỬ ĐƠN HÀNG</span>
          </div>

          <div className="zosan-checkout-heading">
            <div>
              <span className="zosan-checkout-eyebrow">SPORTHUB ORDERS</span>
              <h1>Đơn hàng của tôi</h1>
              <p>Theo dõi quá trình vận chuyển và quản lý trạng thái các đơn hàng bạn đã đặt.</p>
            </div>
          </div>

          {actionMessage.text && (
            <div className={`zosan-checkout-alert ${actionMessage.type === "success" ? "is-warning" : "is-error"}`} style={{ background: actionMessage.type === "success" ? "#f0fdf4" : undefined, color: actionMessage.type === "success" ? "#16a34a" : undefined }}>
              <AlertCircle size={20} />
              <span>{actionMessage.text}</span>
            </div>
          )}

          {loading ? (
            <div className="zosan-checkout-loading">
              <RefreshCw size={28} className="is-spinning" />
              <span>Đang tải danh sách đơn hàng...</span>
            </div>
          ) : authRequired ? (
            <div className="zosan-checkout-success-card">
              <Package size={48} style={{ color: "var(--chk-muted)", margin: "0 auto 16px" }} />
              <h2>Vui lòng đăng nhập</h2>
              <p>Bạn cần đăng nhập tài khoản để xem danh sách đơn hàng của mình.</p>
              <div className="success-actions" style={{ marginTop: "20px" }}>
                <Link to="/" className="zosan-btn-primary">
                  Về trang chủ đăng nhập
                </Link>
              </div>
            </div>
          ) : orders.length === 0 ? (
            <div className="zosan-checkout-success-card">
              <ShoppingBag size={48} style={{ color: "var(--chk-muted)", margin: "0 auto 16px" }} />
              <h2>Chưa có đơn hàng nào</h2>
              <p>Bạn chưa đặt mua đơn hàng thể thao nào tại SportHub.</p>
              <div className="success-actions" style={{ marginTop: "20px" }}>
                <Link to="/products" className="zosan-btn-primary">
                  Khám phá sản phẩm ngay
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {orders.map((ord) => {
                const isExpanded = expandedOrderId === ord.order_id;
                const detail = orderDetails[ord.order_id];
                const canCancel = ["pending", "confirmed"].includes(ord.status);
                const canPay = ord.payment_status === "unpaid" && ord.status !== "cancelled";

                return (
                  <div key={ord.order_id} className="zosan-checkout-card" style={{ marginBottom: "0" }}>
                    <div style={{ padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
                          <strong style={{ fontSize: "16px", color: "var(--chk-primary)" }}>#{ord.order_number}</strong>
                          {getStatusBadge(ord.status)}
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--chk-muted)", display: "flex", gap: "16px" }}>
                          <span>Ngày đặt: {new Date(ord.created_at).toLocaleDateString("vi-VN")}</span>
                          <span>{getPaymentBadge(ord.payment_status)}</span>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                        <strong style={{ fontSize: "18px", color: "var(--chk-text)" }}>
                          {new Intl.NumberFormat("vi-VN").format(ord.total_amount)}đ
                        </strong>

                        <button
                          type="button"
                          onClick={() => handleToggleExpand(ord.order_id)}
                          style={{
                            background: "var(--chk-soft)",
                            border: "1px solid var(--chk-border)",
                            borderRadius: "8px",
                            padding: "8px 14px",
                            fontSize: "13px",
                            fontWeight: "650",
                            color: "var(--chk-text)",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          {isExpanded ? (
                            <>
                              Thu gọn <ChevronUp size={15} />
                            </>
                          ) : (
                            <>
                              Chi tiết <ChevronDown size={15} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Chi tiết đơn hàng khi mở rộng */}
                    {isExpanded && (
                      <div style={{ borderTop: "1px solid var(--chk-border)", padding: "20px 24px", background: "var(--chk-soft)" }}>
                        {loadingDetailId === ord.order_id ? (
                          <div style={{ textAlign: "center", padding: "16px", color: "var(--chk-muted)" }}>
                            <RefreshCw size={18} className="is-spinning" style={{ verticalAlign: "middle", marginRight: "8px" }} />
                            Đang tải chi tiết đơn hàng...
                          </div>
                        ) : detail ? (
                          <div>
                            {/* Danh sách sản phẩm trong đơn */}
                            <h4 style={{ margin: "0 0 12px", fontSize: "14px", color: "var(--chk-text-soft)" }}>Sản phẩm đã mua:</h4>
                            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "18px" }}>
                              {detail.items?.map((it, idx) => (
                                <div key={it.order_item_id || idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#fff", padding: "10px 14px", borderRadius: "10px", border: "1px solid var(--chk-border)" }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                    <div style={{ width: "42px", height: "42px", borderRadius: "8px", background: "#f8fafc", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                      {it.image_url ? (
                                        <img src={it.image_url} alt={it.product_name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                      ) : (
                                        <Package size={18} />
                                      )}
                                    </div>
                                    <div>
                                      <strong style={{ fontSize: "13.5px", color: "var(--chk-text)" }}>{it.product_name}</strong>
                                      {it.variant_name && <div style={{ fontSize: "12px", color: "var(--chk-muted)" }}>{it.variant_name}</div>}
                                      <div style={{ fontSize: "12px", color: "var(--chk-muted)" }}>Số lượng: x{it.quantity}</div>
                                    </div>
                                  </div>
                                  <strong style={{ fontSize: "14px" }}>
                                    {new Intl.NumberFormat("vi-VN").format(it.total_amount || it.unit_price * it.quantity)}đ
                                  </strong>
                                </div>
                              ))}
                            </div>

                            {/* Địa chỉ giao hàng */}
                            <div style={{ fontSize: "13px", color: "var(--chk-text-soft)", marginBottom: "16px" }}>
                              <div><strong>Người nhận:</strong> {detail.shipping_recipient_name} ({detail.shipping_phone})</div>
                              <div><strong>Địa chỉ:</strong> {detail.shipping_address_line}, {detail.shipping_province}</div>
                              {detail.coupon_code && (
                                <div><strong>Mã giảm giá đã dùng:</strong> <span style={{ color: "#16a34a" }}>{detail.coupon_code} (-{new Intl.NumberFormat("vi-VN").format(detail.discount_amount)}đ)</span></div>
                              )}
                              {detail.notes && <div><strong>Ghi chú:</strong> {detail.notes}</div>}
                            </div>

                            {/* Các nút hành động */}
                            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                              {canPay && (
                                <button
                                  type="button"
                                  disabled={payingId === ord.order_id}
                                  onClick={() => handlePayVnpay(ord)}
                                  style={{
                                    background: "var(--chk-blue)",
                                    color: "#fff",
                                    border: "0",
                                    borderRadius: "8px",
                                    padding: "8px 16px",
                                    fontSize: "13px",
                                    fontWeight: "650",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                  }}
                                >
                                  {payingId === ord.order_id ? <RefreshCw size={14} className="is-spinning" /> : <CreditCard size={14} />}
                                  Thanh toán ngay qua VNPAY
                                </button>
                              )}

                              {canCancel && (
                                <button
                                  type="button"
                                  disabled={cancellingId === ord.order_id}
                                  onClick={() => handleCancelOrder(ord.order_id)}
                                  style={{
                                    background: "#fff",
                                    color: "var(--chk-red)",
                                    border: "1px solid #fca5a5",
                                    borderRadius: "8px",
                                    padding: "8px 16px",
                                    fontSize: "13px",
                                    fontWeight: "650",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                  }}
                                >
                                  {cancellingId === ord.order_id ? <RefreshCw size={14} className="is-spinning" /> : <XCircle size={14} />}
                                  Hủy đơn hàng
                                </button>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
