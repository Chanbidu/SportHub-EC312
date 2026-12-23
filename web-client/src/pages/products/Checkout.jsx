import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, BookmarkPlus, Check, CreditCard, FileText, MapPin, Package, RefreshCw, ShieldCheck, ShoppingBag, Store, Tag, Trash2, Truck, ChevronRight } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { formatCouponForLocale, useLanguage } from "../../i18n";
import "./style/checkout.css";
import "./style/checkout-phase4.css";

import PaymentInstructions, { openVnpay } from "./components/PaymentInstructions.jsx";
import { prefillShippingProfile } from './checkout-profile.js';
import { formatStoreNameForLocale, getSelectedStore } from "../components/HeaderCommerceTools.jsx";

const API_BASE = "/api";
const CART_EVENT = "zosan-cart-change";
const SERVICE_STORAGE_KEY = "zosan_checkout_service_note";

function formatShippingMethodForLocale(method, isEn) {
  if (!isEn) {
    return {
      name: method?.method_name || "",
      desc: method?.description || "",
    };
  }
  const code = String(method?.method_code || "").trim().toLowerCase();
  if (code === "standard") {
    return {
      name: "Standard Delivery",
      desc: "Nationwide delivery in 2–4 business days (free from 1,000,000₫).",
    };
  }
  if (code === "express" || code === "fast" || code === "24h") {
    return {
      name: "24H Express Delivery",
      desc: "Priority shipping within 24 hours in major cities.",
    };
  }
  if (code === "instant" || code === "2h" || code === "same_day") {
    return {
      name: "2H Instant Delivery",
      desc: "Direct courier delivery within 2 hours inside city limits.",
    };
  }
  return {
    name: method?.method_name || "Shipping",
    desc: method?.description || "",
  };
}

export default function Checkout() {
  const { isEn, locale, tr } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedItemIdsParam = searchParams.get("items");

  useEffect(() => {
    document.title = isEn ? "Checkout - SportHub" : "Thanh toán đơn hàng - SportHub";
  }, [isEn]);

  // State
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successOrder, setSuccessOrder] = useState(null);

  // Cart & items
  const [cartItems, setCartItems] = useState([]);
  const [subtotal, setSubtotal] = useState(0);

  // Form shipping info
  const [shippingInfo, setShippingInfo] = useState({
    recipient_name: "",
    phone: "",
    address_line: "",
    ward: "",
    district: "",
    province: "",
    notes: "",
  });

  const [paymentMethod, setPaymentMethod] = useState("vnpay");
  const [bankTransfer, setBankTransfer] = useState(null);
  const [paymentError, setPaymentError] = useState("");
  const submitLock = useRef(false);
  const checkoutRequest = useRef(null);
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/checkout/payment-options`, { credentials: 'include', cache: 'no-store' })
      .then(res => res.json()).then(data => { if (active) setBankTransfer(data?.success ? data.data?.bank_transfer : null); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponMessage, setCouponMessage] = useState({ type: "", text: "" });
  const [availableCoupons, setAvailableCoupons] = useState([]);

  // Phase 4: O2O Fulfillment, Shipping Methods, Saved Addresses & VAT
  const [fulfillmentMode, setFulfillmentMode] = useState("delivery"); // 'delivery' | 'pickup'
  const [shippingMethods, setShippingMethods] = useState([]);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(1000000);
  const [selectedShippingCode, setSelectedShippingCode] = useState("standard");
  const [pickupLocations, setPickupLocations] = useState([]);
  const [selectedPickupId, setSelectedPickupId] = useState(() => {
    const st = getSelectedStore();
    return st?.location_id || null;
  });
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [savingAddress, setSavingAddress] = useState(false);
  const [needVat, setNeedVat] = useState(false);
  const [vatInfo, setVatInfo] = useState({ company: "", taxCode: "", email: "" });

  // Load shipping methods, available vouchers, saved addresses & O2O service note
  useEffect(() => {
    let active = true;

    try {
      const savedService = localStorage.getItem(SERVICE_STORAGE_KEY);
      if (savedService) {
        setShippingInfo((prev) =>
          prev.notes ? prev : { ...prev, notes: savedService },
        );
      }
    } catch {
      // ignore
    }

    fetch(`${API_BASE}/shipping-methods`, { credentials: "include", headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (!active || !payload?.success || !payload?.data) return;
        const methods = Array.isArray(payload.data.shipping_methods) ? payload.data.shipping_methods : [];
        const locs = Array.isArray(payload.data.pickup_locations)
          ? payload.data.pickup_locations.filter((l) => l.address)
          : [];
        setShippingMethods(methods);
        if (payload.data.free_shipping_threshold) {
          setFreeShippingThreshold(Number(payload.data.free_shipping_threshold));
        }
        if (locs.length > 0) {
          setPickupLocations(locs);
          setSelectedPickupId((cur) =>
            locs.some((l) => l.location_id === cur) ? cur : locs[0].location_id,
          );
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/coupons/available`, { credentials: "include", headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (active && payload?.success && Array.isArray(payload?.data?.coupons)) {
          setAvailableCoupons(payload.data.coupons);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/addresses`, { credentials: "include", headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((payload) => {
        if (active && payload?.success && Array.isArray(payload?.data?.addresses)) {
          setSavedAddresses(payload.data.addresses);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Load user profile & cart
  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      setLoading(true);
      setError("");

      try {
        // 1. Lấy thông tin user hiện tại (nếu có) để tự điền form
        const userRes = await fetch(`${API_BASE}/profile/me`, {
          credentials: "include",
          cache: 'no-store',
          headers: { Accept: "application/json" },
        });
        if (userRes.ok) {
          const userData = await userRes.json();
          if (isMounted && userData?.success && userData?.data) {
            const user = userData.data.user || userData.data;
            setShippingInfo(previous => prefillShippingProfile(previous, user));
          }
        }

        // 2. Lấy dữ liệu giỏ hàng
        const cartRes = await fetch(`${API_BASE}/cart`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });

        if (cartRes.status === 401) {
          throw new Error(
            tr(
              "Vui lòng đăng nhập để thanh toán đơn hàng.",
              "Please sign in to proceed with checkout.",
            ),
          );
        }

        const cartData = await cartRes.json();
        if (!cartRes.ok || cartData?.success === false) {
          throw new Error(
            cartData?.message ||
              tr("Không thể tải giỏ hàng.", "Unable to load your cart."),
          );
        }

        const rawItems =
          cartData?.data?.cart?.items || cartData?.data?.items || [];
        if (!Array.isArray(rawItems) || rawItems.length === 0) {
          throw new Error(
            tr("Giỏ hàng của bạn đang trống.", "Your cart is currently empty."),
          );
        }

        // Lọc theo selected items nếu có query parameter
        let selectedList = rawItems;
        if (selectedItemIdsParam) {
          const idList = selectedItemIdsParam.split(",").map((s) => s.trim());
          const filtered = rawItems.filter((it) =>
            idList.includes(String(it.cart_item_id || it.id)),
          );
          if (filtered.length > 0) {
            selectedList = filtered;
          }
        }

        if (isMounted) {
          setCartItems(selectedList);
          const computedSubtotal = selectedList.reduce((acc, it) => {
            const price = Number(
              it.variant?.price || it.unit_price || it.price || 0,
            );
            const qty = Number(it.quantity || 1);
            return acc + price * qty;
          }, 0);
          setSubtotal(computedSubtotal);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || tr("Đã có lỗi xảy ra.", "Something went wrong."));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [selectedItemIdsParam]);

  // Handle form change
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setShippingInfo((prev) => ({ ...prev, [name]: value }));
  };

  // Validate & apply coupon (supports explicit code from 1-click Voucher Picker)
  const applyCouponCode = async (rawCode) => {
    const code = String(rawCode ?? couponInput).trim().toUpperCase();
    if (!code) return;
    setCouponInput(code);
    setCouponValidating(true);
    setCouponMessage({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/coupons/validate`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          coupon_code: code,
          subtotal: subtotal,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.success === false) {
        setCouponMessage({
          type: "error",
          text:
            data.message ||
            tr("Mã giảm giá không hợp lệ.", "Invalid coupon code."),
        });
        setAppliedCoupon(null);
      } else {
        setAppliedCoupon(data.data);
        setCouponMessage({
          type: "success",
          text: isEn
            ? `Applied code: ${data.data.coupon_code} (-${new Intl.NumberFormat(locale).format(data.data.discount_amount)}₫)`
            : `Đã áp dụng mã: ${data.data.coupon_code} (-${new Intl.NumberFormat(locale).format(data.data.discount_amount)}₫)`,
        });
      }
    } catch {
      setCouponMessage({
        type: "error",
        text: tr("Không thể kiểm tra mã giảm giá.", "Could not validate coupon code."),
      });
    } finally {
      setCouponValidating(false);
    }
  };

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    await applyCouponCode(couponInput);
  };

  const handleSaveCurrentAddress = async () => {
    if (
      !shippingInfo.recipient_name.trim() ||
      !shippingInfo.phone.trim() ||
      !shippingInfo.address_line.trim() ||
      !shippingInfo.province.trim()
    ) {
      setError(
        tr(
          "Vui lòng điền đủ Họ tên, SĐT, Địa chỉ và Tỉnh/Thành trước khi lưu vào sổ địa chỉ.",
          "Please fill in Recipient Name, Phone, Street Address, and Province/City before saving.",
        ),
      );
      return;
    }
    setSavingAddress(true);
    try {
      const res = await fetch(`${API_BASE}/addresses`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          recipient_name: shippingInfo.recipient_name.trim(),
          phone_number: shippingInfo.phone.trim(),
          address_line: shippingInfo.address_line.trim(),
          ward: shippingInfo.ward.trim(),
          district: shippingInfo.district.trim(),
          province: shippingInfo.province.trim(),
          address_label: tr("Địa chỉ giao hàng", "Shipping address"),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (res.ok && payload?.success) {
        const listRes = await fetch(`${API_BASE}/addresses`, { credentials: "include", headers: { Accept: "application/json" } });
        const listData = await listRes.json().catch(() => null);
        if (listData?.success && Array.isArray(listData?.data?.addresses)) {
          setSavedAddresses(listData.data.addresses);
        }
      }
    } catch {
      // ignore
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addressId, e) => {
    e.stopPropagation();
    try {
      await fetch(`${API_BASE}/addresses/${addressId}`, {
        method: "DELETE",
        credentials: "include",
      });
      setSavedAddresses((prev) => prev.filter((a) => a.address_id !== addressId));
    } catch {
      // ignore
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage({ type: "", text: "" });
  };

  // Calculate shipping & totals (normalize method_code case to match DB e.g. 'STANDARD' vs 'standard')
  const normalizeCode = (code) => String(code || "").trim().toLowerCase();
  const deliveryMethods = shippingMethods.filter(
    (m) => normalizeCode(m.method_code) !== "store_pickup",
  );
  const pickupMethod =
    shippingMethods.find((m) => normalizeCode(m.method_code) === "store_pickup") || null;
  const activeMethod =
    fulfillmentMode === "pickup"
      ? pickupMethod
      : deliveryMethods.find(
          (m) => normalizeCode(m.method_code) === normalizeCode(selectedShippingCode),
        ) ||
        deliveryMethods[0] ||
        null;
  const activePickupStore =
    pickupLocations.find((l) => l.location_id === selectedPickupId) ||
    pickupLocations[0] ||
    null;

  const computeMethodFee = (method) => {
    const code = normalizeCode(method?.method_code);
    if (!method || code === "store_pickup") return 0;
    const base = Number(method.base_fee || 0);
    if (code === "standard" && subtotal >= freeShippingThreshold) {
      return 0;
    }
    return Math.max(0, base);
  };

  const discountAmount = appliedCoupon
    ? Number(appliedCoupon.discount_amount)
    : 0;
  const shippingFee = computeMethodFee(activeMethod);
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);
  const freeshipRemaining = Math.max(0, freeShippingThreshold - subtotal);
  const freeshipPercent = Math.min(100, Math.round((subtotal / Math.max(1, freeShippingThreshold)) * 100));

  // Submit Order
  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (submitLock.current) return;
    setError("");

    // Validate inputs
    const isPickup = fulfillmentMode === "pickup";
    if (
      !shippingInfo.recipient_name.trim() ||
      !shippingInfo.phone.trim() ||
      (!isPickup && (!shippingInfo.address_line.trim() || !shippingInfo.province.trim()))
    ) {
      setError(
        isPickup
          ? tr(
              "Vui lòng điền họ tên và số điện thoại người đến nhận hàng tại cửa hàng.",
              "Please enter the recipient's full name and phone number for store pickup.",
            )
          : tr(
              "Vui lòng điền đầy đủ họ tên, số điện thoại, địa chỉ và tỉnh/thành phố.",
              "Please fill in recipient name, phone number, street address, and province/city.",
            ),
      );
      return;
    }

    submitLock.current = true;
    setSubmitting(true);

    try {
      const cartItemIds = cartItems
        .map((item) => Number(item.cart_item_id || item.id))
        .filter((id) => Number.isInteger(id) && id > 0);

      const noteParts = [];
      if (shippingInfo.notes.trim()) noteParts.push(shippingInfo.notes.trim());
      if (isPickup && activePickupStore) {
        noteParts.push(`[O2O 2H Pickup] ${activePickupStore.location_name}`);
      }
      if (needVat && (vatInfo.company.trim() || vatInfo.taxCode.trim())) {
        noteParts.push(
          `[VAT] ${vatInfo.company.trim()} | MST: ${vatInfo.taxCode.trim()} | Email: ${vatInfo.email.trim()}`,
        );
      }

      const resolvedAddressLine = isPickup
        ? `${tr("Nhận tại", "Pickup at")}: ${activePickupStore?.location_name || "SportHub Store"} (${activePickupStore?.address || ""})`
        : shippingInfo.address_line.trim();
      const resolvedProvince = isPickup
        ? (activePickupStore?.address?.includes("Hà Nội") ? "Hà Nội" : "TP. Hồ Chí Minh")
        : shippingInfo.province.trim();

      const orderPayload = {
        cart_item_ids: cartItemIds,

        shipping_recipient_name: shippingInfo.recipient_name.trim(),
        shipping_phone: shippingInfo.phone.trim(),
        shipping_address_line: resolvedAddressLine,
        shipping_ward: isPickup ? "" : shippingInfo.ward.trim(),
        shipping_district: isPickup ? "" : shippingInfo.district.trim(),
        shipping_province: resolvedProvince,

        shipping_method_id: activeMethod?.shipping_method_id || null,
        shipping_method_code: isPickup ? "store_pickup" : selectedShippingCode,
        pickup_location_name: isPickup ? (activePickupStore?.location_name || "") : "",

        payment_method: paymentMethod,

        coupon_code: appliedCoupon?.coupon_code || null,
        notes: noteParts.join(" | ") || null,
      };

      const fingerprint = JSON.stringify(orderPayload);
      if (!checkoutRequest.current || checkoutRequest.current.fingerprint !== fingerprint) {
        const key =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
        checkoutRequest.current = { fingerprint, key };
      }
      orderPayload.checkout_key = checkoutRequest.current.key;

      const res = await fetch(`${API_BASE}/orders`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(orderPayload),
      });

      const data = await res.json();
      if (!res.ok || data.success === false) {
        if (res.status >= 400 && res.status < 500 && res.status !== 409) checkoutRequest.current = null;
        throw new Error(
          data.message ||
            tr("Đặt hàng không thành công.", "Unable to place your order."),
        );
      }

      const createdOrder = data.data;

      window.dispatchEvent(new CustomEvent(CART_EVENT));
      try { localStorage.removeItem(SERVICE_STORAGE_KEY); } catch {}

      setSuccessOrder({ ...createdOrder, status: 'pending', payment_status: createdOrder.payment_status || 'unpaid' });
      checkoutRequest.current = null;
      if (createdOrder.payment_method === "vnpay") {
        try { await openVnpay(createdOrder.order_id); }
        catch (paymentFailure) { setPaymentError(paymentFailure.message); }
      }
    } catch (err) {
      setError(
        err.message ||
          tr("Đã xảy ra sự cố khi đặt hàng.", "An error occurred while placing your order."),
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  if (successOrder) {
    return <>
      <Header />
      <main className="zosan-checkout-page"><div className="zosan-checkout-container">
        <div className="zosan-checkout-success-card">
          <div className="success-icon"><Check size={42} /></div>
          <span className="zosan-checkout-eyebrow">
            {tr("ĐƠN HÀNG ĐÃ ĐƯỢC TẠO", "ORDER CREATED")}
          </span>
          <h1>{tr("Cảm ơn bạn đã đặt hàng!", "Thank you for your order!")}</h1>
          <p className="order-number-banner">
            {tr("Mã đơn hàng:", "Order number:")} <strong>{successOrder.order_number}</strong>
            {successOrder.tracking_number && (
              <> · {tr("Mã vận đơn:", "Tracking number:")} <strong>{successOrder.tracking_number}</strong></>
            )}
          </p>
          <div className="order-summary-box">
            <div className="summary-row">
              <span>{tr("Tổng tiền", "Total")}</span>
              <strong>{new Intl.NumberFormat(locale).format(successOrder.total_amount)}₫</strong>
            </div>
            <div className="summary-row">
              <span>{tr("Phí vận chuyển", "Shipping fee")}</span>
              <strong>
                {Number(successOrder.shipping_fee) > 0
                  ? `${new Intl.NumberFormat(locale).format(successOrder.shipping_fee)}₫`
                  : tr("Miễn phí", "Free")}
              </strong>
            </div>
            <div className="summary-row">
              <span>{tr("Người nhận", "Recipient")}</span>
              <strong>{shippingInfo.recipient_name} · {shippingInfo.phone}</strong>
            </div>
            <div className="summary-row">
              <span>
                {fulfillmentMode === "pickup"
                  ? tr("Điểm nhận O2O", "O2O Pickup Hub")
                  : tr("Địa chỉ giao hàng", "Shipping address")}
              </span>
              <strong>
                {fulfillmentMode === "pickup"
                  ? `${formatStoreNameForLocale(activePickupStore?.location_name || "SportHub Store", isEn)} (${activePickupStore?.address || ""})`
                  : `${shippingInfo.address_line}, ${shippingInfo.province}`}
              </strong>
            </div>
          </div>
          <PaymentInstructions order={successOrder} initialError={paymentError} />
          <div className="success-actions">
            <Link to="/orders" className="zosan-btn-primary">
              {tr("Xem đơn hàng", "View orders")}
            </Link>
            <Link to="/products" className="zosan-btn-secondary">
              {tr("Tiếp tục mua sắm", "Continue shopping")}
            </Link>
          </div>
        </div>
      </div></main><Footer /><ChatBox />
    </>;
  }

  return (
    <>
      <Header />
      <main className="zosan-checkout-page">
        <div className="zosan-checkout-container">
          <div className="zosan-checkout-topbar">
            <button type="button" onClick={() => navigate("/cart")}>
              <ArrowLeft size={16} /> {tr("Quay lại giỏ hàng", "Back to cart")}
            </button>
            <span>{tr("BƯỚC THANH TOÁN AN TOÀN", "SECURE CHECKOUT")}</span>
          </div>

          <div className="zosan-checkout-heading">
            <div>
              <span className="zosan-checkout-eyebrow">SPORTHUB CHECKOUT</span>
              <h1>{tr("Xác nhận đặt hàng", "Confirm Your Order")}</h1>
              <p>
                {tr(
                  "Vui lòng kiểm tra lại thông tin giao hàng và phương thức thanh toán.",
                  "Please review your delivery details and payment method.",
                )}
              </p>
            </div>
          </div>

          {error && (
            <div className="zosan-checkout-alert is-error">
              <AlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="zosan-checkout-loading">
              <RefreshCw size={28} className="is-spinning" />
              <span>{tr("Đang tải thông tin đơn hàng...", "Loading checkout details...")}</span>
            </div>
          ) : cartItems.length === 0 ? (
            <div className="zosan-checkout-card" style={{ padding: "32px", textAlign: "center" }}>
              <p style={{ marginBottom: "16px", fontSize: "15px" }}>
                {tr(
                  "Giỏ hàng của bạn hiện chưa có sản phẩm nào để thanh toán.",
                  "There are no items in your cart to check out.",
                )}
              </p>
              <div className="success-actions" style={{ justifyContent: "center" }}>
                <Link to="/products" className="zosan-btn-primary">
                  {tr("Khám phá sản phẩm", "Explore products")}
                </Link>
                <Link to="/cart" className="zosan-btn-secondary">
                  {tr("Xem giỏ hàng", "View cart")}
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitOrder}
              className="zosan-checkout-layout"
            >
              <div className="checkout-main-column">
                <div className="zosan-checkout-card">
                  <div className="card-header">
                    <Truck size={20} className="card-icon" />
                    <h2>
                      {tr(
                        "1. Hình thức giao nhận O2O & Thông tin người nhận",
                        "1. O2O Fulfillment & Recipient Details",
                      )}
                    </h2>
                  </div>
                  <div className="card-body">
                    <div className="zosan-fulfillment-tabs" role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={fulfillmentMode === "delivery"}
                        className={`zosan-fulfillment-tab ${fulfillmentMode === "delivery" ? "is-active" : ""}`}
                        onClick={() => setFulfillmentMode("delivery")}
                      >
                        <Truck size={20} />
                        <div>
                          <strong>{tr("Giao hàng tận nơi", "Home Delivery")}</strong>
                          <span>
                            {tr(
                              "Tiêu chuẩn / Nhanh 24H / Hỏa tốc 2H",
                              "Standard / 24H Express / 2H Instant",
                            )}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={fulfillmentMode === "pickup"}
                        className={`zosan-fulfillment-tab ${fulfillmentMode === "pickup" ? "is-active" : ""}`}
                        onClick={() => setFulfillmentMode("pickup")}
                      >
                        <Store size={20} />
                        <div>
                          <strong>
                            {tr(
                              "Nhận tại Cụm sân / Store (0đ)",
                              "Court / Store Pickup (Free)",
                            )}
                          </strong>
                          <span>
                            {tr(
                              "Click & Collect • Giữ hàng sau 30p – 2H",
                              "Click & Collect • Ready in 30m – 2H",
                            )}
                          </span>
                        </div>
                      </button>
                    </div>

                    {fulfillmentMode === "pickup" && (
                      <div className="zosan-pickup-grid">
                        {pickupLocations.map((loc) => {
                          const active = loc.location_id === activePickupStore?.location_id;
                          return (
                            <button
                              key={loc.location_id}
                              type="button"
                              className={`zosan-pickup-card ${active ? "is-active" : ""}`}
                              onClick={() => setSelectedPickupId(loc.location_id)}
                            >
                              <MapPin size={16} style={{ color: active ? "#16a34a" : "#0284c7", flexShrink: 0, marginTop: 2 }} />
                              <div>
                                <strong>{formatStoreNameForLocale(loc.location_name, isEn)}</strong>
                                {loc.address && <small>{loc.address}</small>}
                                <span className="zosan-pickup-badge">
                                  {tr(
                                    "✓ Miễn phí 0đ • Sẵn sàng nhận sau 2H",
                                    "✓ Free pickup • Ready within 2H",
                                  )}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {fulfillmentMode === "delivery" && (
                      <div className="zosan-saved-addresses">
                        <div className="zosan-saved-addr-head">
                          <span>
                            <MapPin size={14} />{" "}
                            {tr("Sổ địa chỉ đã lưu", "Saved addresses")} ({savedAddresses.length})
                          </span>
                          <button
                            type="button"
                            className="zosan-save-addr-btn"
                            disabled={savingAddress}
                            onClick={handleSaveCurrentAddress}
                          >
                            <BookmarkPlus size={13} />
                            {savingAddress
                              ? tr("Đang lưu...", "Saving...")
                              : tr("Lưu địa chỉ đang nhập", "Save entered address")}
                          </button>
                        </div>

                        {savedAddresses.length > 0 ? (
                          <div className="zosan-addr-chip-list">
                            {savedAddresses.map((addr) => (
                              <div
                                key={addr.address_id}
                                role="button"
                                tabIndex={0}
                                className="zosan-addr-chip"
                                onClick={() =>
                                  setShippingInfo((prev) => ({
                                    ...prev,
                                    recipient_name: addr.recipient_name || prev.recipient_name,
                                    phone: addr.phone_number || prev.phone,
                                    address_line: addr.address_line || "",
                                    ward: addr.ward || "",
                                    district: addr.district || "",
                                    province: addr.province || "",
                                  }))
                                }
                              >
                                <span>
                                  <strong>{addr.recipient_name}</strong> · {addr.address_line}, {addr.province}
                                </span>
                                <button
                                  type="button"
                                  className="zosan-addr-chip-del"
                                  onClick={(e) => handleDeleteAddress(addr.address_id, e)}
                                  aria-label={tr("Xóa địa chỉ", "Delete address")}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <small style={{ color: "var(--chk-muted, #64748b)", fontSize: 12 }}>
                            {tr(
                              "Điền địa chỉ bên dưới và bấm “Lưu địa chỉ đang nhập” để dùng nhanh cho các đơn sau.",
                              "Enter an address below and click “Save entered address” for faster future checkouts.",
                            )}
                          </small>
                        )}
                      </div>
                    )}

                    <div className="form-grid">
                      <div className="form-group full-width">
                        <label>{tr("Họ và tên người nhận *", "Recipient full name *")}</label>
                        <input
                          type="text"
                          name="recipient_name"
                          value={shippingInfo.recipient_name}
                          onChange={handleInputChange}
                          placeholder={tr("Ví dụ: Nguyễn Văn A", "e.g. Nguyen Van A")}
                          required
                        />
                      </div>

                      <div className="form-group">
                        <label>{tr("Số điện thoại *", "Phone number *")}</label>
                        <input
                          type="tel"
                          name="phone"
                          value={shippingInfo.phone}
                          onChange={handleInputChange}
                          placeholder={tr("Ví dụ: 0912345678", "e.g. 0912345678")}
                          required
                        />
                      </div>

                      {fulfillmentMode === "delivery" && (
                        <>
                          <div className="form-group">
                            <label>{tr("Tỉnh / Thành phố *", "Province / City *")}</label>
                            <input
                              type="text"
                              name="province"
                              value={shippingInfo.province}
                              onChange={handleInputChange}
                              placeholder={tr("Ví dụ: TP. Hồ Chí Minh", "e.g. Ho Chi Minh City")}
                              required
                            />
                          </div>

                          <div className="form-group">
                            <label>{tr("Quận / Huyện", "District")}</label>
                            <input
                              type="text"
                              name="district"
                              value={shippingInfo.district}
                              onChange={handleInputChange}
                              placeholder={tr("Ví dụ: Quận 1", "e.g. District 1")}
                            />
                          </div>

                          <div className="form-group">
                            <label>{tr("Phường / Xã", "Ward")}</label>
                            <input
                              type="text"
                              name="ward"
                              value={shippingInfo.ward}
                              onChange={handleInputChange}
                              placeholder={tr("Ví dụ: Phường Bến Nghé", "e.g. Ben Nghe Ward")}
                            />
                          </div>

                          <div className="form-group full-width">
                            <label>
                              {tr(
                                "Địa chỉ chi tiết (Số nhà, tên đường) *",
                                "Street address (Building, street name) *",
                              )}
                            </label>
                            <input
                              type="text"
                              name="address_line"
                              value={shippingInfo.address_line}
                              onChange={handleInputChange}
                              placeholder={tr(
                                "Ví dụ: 123 Lê Lợi, Tòa nhà Bitexco",
                                "e.g. 123 Le Loi St., Bitexco Tower",
                              )}
                              required
                            />
                          </div>
                        </>
                      )}

                      <div className="form-group full-width">
                        <label>
                          {tr(
                            "Ghi chú đơn hàng / Yêu cầu đan vợt, dán mặt vợt (Tùy chọn)",
                            "Order notes / Stringing or rubber assembly instructions (Optional)",
                          )}
                        </label>
                        <textarea
                          name="notes"
                          rows={2}
                          value={shippingInfo.notes}
                          onChange={handleInputChange}
                          placeholder={tr(
                            "Ví dụ: Đan cước 10.5kg, giao giờ hành chính, gọi trước khi giao...",
                            "e.g. String at 24 lbs, office-hours delivery, call before arrival...",
                          )}
                        />
                      </div>
                    </div>

                    <div className="zosan-vat-box">
                      <label className="zosan-vat-toggle">
                        <input
                          type="checkbox"
                          checked={needVat}
                          onChange={(e) => setNeedVat(e.target.checked)}
                        />
                        <FileText size={15} />
                        <span>
                          {tr("Yêu cầu xuất hóa đơn VAT công ty", "Request company VAT invoice")}
                        </span>
                      </label>
                      {needVat && (
                        <div className="zosan-vat-fields">
                          <input
                            type="text"
                            placeholder={tr("Tên công ty / Đơn vị", "Company / Organization name")}
                            value={vatInfo.company}
                            onChange={(e) => setVatInfo((p) => ({ ...p, company: e.target.value }))}
                          />
                          <input
                            type="text"
                            placeholder={tr("Mã số thuế (MST)", "Tax ID")}
                            value={vatInfo.taxCode}
                            onChange={(e) => setVatInfo((p) => ({ ...p, taxCode: e.target.value }))}
                          />
                          <input
                            type="email"
                            placeholder={tr("Email nhận hóa đơn điện tử", "E-invoice email address")}
                            style={{ gridColumn: "1 / -1" }}
                            value={vatInfo.email}
                            onChange={(e) => setVatInfo((p) => ({ ...p, email: e.target.value }))}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {fulfillmentMode === "delivery" && deliveryMethods.length > 0 && (
                  <div className="zosan-checkout-card">
                    <div className="card-header">
                      <Package size={20} className="card-icon" />
                      <h2>{tr("2. Chọn gói vận chuyển", "2. Select Shipping Method")}</h2>
                    </div>
                    <div className="card-body">
                      <div className="zosan-freeship-bar">
                        {freeshipRemaining > 0 ? (
                          isEn ? (
                            <span>
                              Add <strong>{new Intl.NumberFormat(locale).format(freeshipRemaining)}₫</strong> more for{" "}
                              <strong>Free Standard Shipping</strong> (orders from{" "}
                              {new Intl.NumberFormat(locale).format(freeShippingThreshold)}₫).
                            </span>
                          ) : (
                            <span>
                              Mua thêm <strong>{new Intl.NumberFormat(locale).format(freeshipRemaining)}₫</strong> để được{" "}
                              <strong>Miễn phí vận chuyển Tiêu chuẩn</strong> (áp dụng đơn từ{" "}
                              {new Intl.NumberFormat(locale).format(freeShippingThreshold)}₫).
                            </span>
                          )
                        ) : isEn ? (
                          <span>
                            🎉 Your order qualifies for <strong>Free Nationwide Standard Shipping!</strong>
                          </span>
                        ) : (
                          <span>
                            🎉 Đơn hàng của bạn đã đạt <strong>Miễn phí vận chuyển Tiêu chuẩn toàn quốc!</strong>
                          </span>
                        )}
                        <div className="zosan-freeship-track">
                          <div className="zosan-freeship-fill" style={{ width: `${freeshipPercent}%` }} />
                        </div>
                      </div>

                      <div className="zosan-ship-options">
                        {deliveryMethods.map((m) => {
                          const fee = computeMethodFee(m);
                          const isSelected =
                            normalizeCode(selectedShippingCode) === normalizeCode(m.method_code);
                          const localized = formatShippingMethodForLocale(m, isEn);
                          return (
                            <label
                              key={m.shipping_method_id || m.method_code}
                              className={`zosan-ship-option ${isSelected ? "is-active" : ""}`}
                            >
                              <div className="zosan-ship-option-left">
                                <input
                                  type="radio"
                                  name="shipping_method"
                                  value={m.method_code}
                                  checked={isSelected}
                                  onChange={() => setSelectedShippingCode(normalizeCode(m.method_code))}
                                />
                                <div>
                                  <strong>
                                    {localized.name} {m.provider_name ? `(${m.provider_name})` : ""}
                                  </strong>
                                  <small>{localized.desc}</small>
                                </div>
                              </div>
                              <span className={`zosan-ship-fee ${fee === 0 ? "is-free" : ""}`}>
                                {fee === 0
                                  ? tr("Miễn phí", "Free")
                                  : `${new Intl.NumberFormat(locale).format(fee)}₫`}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                <div className="zosan-checkout-card">
                  <div className="card-header">
                    <CreditCard size={20} className="card-icon" />
                    <h2>
                      {fulfillmentMode === "delivery" ? "3" : "2"}.{" "}
                      {tr("Phương thức thanh toán", "Payment Method")}
                    </h2>
                  </div>
                  <div className="card-body">
                    <div className="payment-options">
                      {bankTransfer && (
                      <label
                        className={`payment-option ${paymentMethod === "vietqr" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="vietqr"
                          checked={paymentMethod === "vietqr"}
                          onChange={() => setPaymentMethod("vietqr")}
                        />
                        <div className="option-info">
                          <div className="vnpay-badge-row">
                            <strong>
                              {tr(
                                "Chuyển khoản VietQR / Quét mã QR ngân hàng",
                                "VietQR Bank Transfer / Scan Bank QR",
                              )}
                            </strong>
                            <span className="badge-tag is-popular">
                              {tr("Shop đối soát", "Store verified")}
                            </span>
                          </div>
                          <span>
                            {tr(
                              "Chuyển khoản đúng nội dung đơn hàng. Shop xác nhận thanh toán sau khi đối soát.",
                              "Transfer using the exact order reference. We confirm payment once reconciled.",
                            )}
                          </span>
                        </div>
                      </label>

                      )}

                      <label
                        className={`payment-option ${paymentMethod === "cod" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="cod"
                          checked={paymentMethod === "cod"}
                          onChange={() => setPaymentMethod("cod")}
                        />
                        <div className="option-info">
                          <strong>
                            {tr("Thanh toán khi nhận hàng (COD)", "Cash on Delivery (COD)")}
                          </strong>
                          <span>
                            {tr(
                              "Thanh toán tiền mặt trực tiếp cho nhân viên giao hàng khi nhận được gói hàng.",
                              "Pay in cash directly to the courier upon receiving your package.",
                            )}
                          </span>
                        </div>
                      </label>

                      <label
                        className={`payment-option ${paymentMethod === "vnpay" ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment_method"
                          value="vnpay"
                          checked={paymentMethod === "vnpay"}
                          onChange={() => setPaymentMethod("vnpay")}
                        />
                        <div className="option-info">
                          <div className="vnpay-badge-row">
                            <strong>{tr("Cổng thanh toán VNPAY", "VNPAY Payment Gateway")}</strong>
                            <span className="badge-tag">
                              {tr("Hỗ trợ QR / ATM / Visa", "QR / ATM / Visa")}
                            </span>
                          </div>
                          <span>
                            {tr(
                              "Chuyển tiếp đến cổng VNPAY an toàn để quét mã QR ngân hàng hoặc thanh toán thẻ nội địa/quốc tế.",
                              "Redirect securely to VNPAY to scan banking QR or pay with domestic/international cards.",
                            )}
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="checkout-summary-column">
                <div className="zosan-checkout-card sticky-card">
                  <div className="card-header">
                    <ShoppingBag size={20} className="card-icon" />
                    <h2>
                      {tr("Đơn hàng của bạn", "Your Order")} ({cartItems.length})
                    </h2>
                  </div>

                  <div className="checkout-items-list">
                    {cartItems.map((item, idx) => {
                      const name =
                        item.product?.product_name ||
                        item.product_name ||
                        tr("Sản phẩm", "Product");
                      const variantName =
                        item.variant?.variant_name || item.variant_name || "";
                      const price = Number(
                        item.variant?.price ||
                          item.unit_price ||
                          item.price ||
                          0,
                      );
                      const qty = Number(item.quantity || 1);
                      const img =
                        item.product?.image_url ||
                        item.image_url ||
                        item.variant?.image_url ||
                        "";

                      return (
                        <div
                          key={item.cart_item_id || idx}
                          className="checkout-item-row"
                        >
                          <div className="item-thumbnail">
                            {img ? (
                              <img src={img} alt={name} />
                            ) : (
                              <Package size={20} />
                            )}
                            <span className="item-badge">{qty}</span>
                          </div>
                          <div className="item-details">
                            <h4>{name}</h4>
                            {variantName && <small>{variantName}</small>}
                          </div>
                          <div className="item-price">
                            {new Intl.NumberFormat(locale).format(price * qty)}₫
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="coupon-section">
                    <label>
                      <Tag size={15} /> {tr("Mã giảm giá (Coupon)", "Promo Code (Coupon)")}
                    </label>
                    {appliedCoupon ? (
                      <div className="applied-coupon-pill">
                        <div>
                          <strong>{appliedCoupon.coupon_code}</strong>
                          <small>
                            {" "}
                            -
                            {new Intl.NumberFormat(locale).format(
                              appliedCoupon.discount_amount,
                            )}
                            ₫
                          </small>
                        </div>
                        <button type="button" onClick={handleRemoveCoupon}>
                          {tr("Gỡ", "Remove")}
                        </button>
                      </div>
                    ) : (
                      <div className="coupon-input-group">
                        <input
                          type="text"
                          placeholder={tr("Nhập mã ưu đãi...", "Enter promo code...")}
                          value={couponInput}
                          onChange={(e) =>
                            setCouponInput(e.target.value.toUpperCase())
                          }
                        />
                        <button
                          type="button"
                          disabled={couponValidating || !couponInput.trim()}
                          onClick={handleApplyCoupon}
                        >
                          {couponValidating ? (
                            <RefreshCw size={14} className="is-spinning" />
                          ) : (
                            tr("Áp dụng", "Apply")
                          )}
                        </button>
                      </div>
                    )}

                    {!appliedCoupon && (
                      <div className="zosan-voucher-picker">
                        {(availableCoupons.length > 0
                          ? availableCoupons
                          : [
                              {
                                code: "ZOSAN10",
                                coupon_name: tr("Giảm 10% (tối đa 200k)", "10% off (max 200k)"),
                                minimum_order_amount: 500000,
                              },
                              {
                                code: "GIAM50K",
                                coupon_name: tr("Giảm thẳng 50.000đ", "50,000₫ instant off"),
                                minimum_order_amount: 400000,
                              },
                              {
                                code: "CHAOMUNG",
                                coupon_name: tr("Ưu đãi 15% thành viên mới", "15% off for new members"),
                                minimum_order_amount: 300000,
                              },
                            ]
                        ).slice(0, 4).map((c) => {
                          const minOrder = Number(c.minimum_order_amount || 0);
                          const eligible = subtotal >= minOrder;
                          return (
                            <div
                              key={c.code}
                              className={`zosan-voucher-pick-row ${!eligible ? "is-ineligible" : ""}`}
                            >
                              <div className="zosan-voucher-pick-info">
                                <strong>{c.code}</strong>
                                <small>
                                  {formatCouponForLocale(c, isEn).name}
                                  {!eligible &&
                                    (isEn
                                      ? ` · Add ${new Intl.NumberFormat(locale).format(minOrder - subtotal)}₫ more`
                                      : ` · Mua thêm ${new Intl.NumberFormat(locale).format(minOrder - subtotal)}₫`)}
                                </small>
                              </div>
                              <button
                                type="button"
                                className="zosan-voucher-pick-btn"
                                disabled={!eligible || couponValidating}
                                onClick={() => applyCouponCode(c.code)}
                              >
                                {eligible
                                  ? tr("Áp dụng", "Apply")
                                  : tr("Chưa đủ", "Locked")}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {couponMessage.text && (
                      <div className={`coupon-feedback ${couponMessage.type}`}>
                        {couponMessage.text}
                      </div>
                    )}
                  </div>

                  <div className="pricing-breakdown">
                    <div className="price-row">
                      <span>{tr("Tạm tính", "Subtotal")}</span>
                      <span>
                        {new Intl.NumberFormat(locale).format(subtotal)}₫
                      </span>
                    </div>

                    {discountAmount > 0 && (
                      <div className="price-row discount-row">
                        <span>{tr("Giảm giá ưu đãi", "Promo discount")}</span>
                        <span>
                          -
                          {new Intl.NumberFormat(locale).format(
                            discountAmount,
                          )}
                          ₫
                        </span>
                      </div>
                    )}

                    <div className="price-row">
                      <span>
                        {tr("Phí vận chuyển", "Shipping fee")}
                        {fulfillmentMode === "pickup"
                          ? tr(" (Nhận tại cụm sân)", " (Venue pickup)")
                          : ""}
                      </span>
                      <span>
                        {shippingFee > 0
                          ? `${new Intl.NumberFormat(locale).format(shippingFee)}₫`
                          : tr("Miễn phí", "Free")}
                      </span>
                    </div>

                    <div className="price-divider" />

                    <div className="price-row grand-total">
                      <span>{tr("Tổng thanh toán", "Total")}</span>
                      <strong>
                        {new Intl.NumberFormat(locale).format(totalAmount)}₫
                      </strong>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="submit-order-button"
                    disabled={submitting || cartItems.length === 0}
                  >
                    {submitting ? (
                      <>
                        <RefreshCw size={18} className="is-spinning" />
                        <span>{tr("Đang xử lý đơn hàng...", "Placing your order...")}</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {paymentMethod === "vietqr"
                            ? tr("Đặt hàng & Lấy mã QR thanh toán", "Place Order & Get Payment QR")
                            : paymentMethod === "vnpay"
                              ? tr("Thanh toán qua VNPAY", "Pay with VNPAY")
                              : tr("Xác nhận đặt hàng (COD)", "Place Order (COD)")}
                        </span>
                        <ChevronRight size={18} />
                      </>
                    )}
                  </button>

                  <div className="trust-footer">
                    <ShieldCheck size={16} />
                    <span>
                      {tr(
                        "Bảo mật thông tin giao dịch & Hoàn tiền 100% nếu lỗi hàng",
                        "Encrypted checkout & 100% refund guarantee on defective items",
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>
      <Footer />
      <ChatBox />
    </>
  );
}
