import React, { Suspense, lazy, useLayoutEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useLanguage } from "./i18n";

// Import của Admin (lazy-loaded để tách bundle Recharts/Tiptap khỏi trang người dùng)
const AdminLayout = lazy(() => import("./layout/AdminLayout"));
const DashboardAdmin = lazy(() => import("./pages/admin/DashboardAdmin"));
const AdminProducts = lazy(() => import("./pages/admin/Products"));
const AdminBookingPayments = lazy(() => import("./pages/admin/BookingPayments"));
const AdminCommunityPosts = lazy(() => import("./pages/admin/CommunityPosts.jsx"));
const AdminCoupons = lazy(() => import("./pages/admin/Coupons.jsx"));
const AdminOrders = lazy(() => import("./pages/admin/Orders.jsx"));
const AdminReturns = lazy(() => import("./pages/admin/Returns.jsx"));
const AdminCustomers = lazy(() => import("./pages/admin/Customers.jsx"));
const AdminCourts = lazy(() => import("./pages/admin/Courts.jsx"));
const AdminBookings = lazy(() => import("./pages/admin/Bookings.jsx"));
const AdminRoute = lazy(() => import("./pages/components/AdminRoute.jsx"));

// Import của User (Home tải trực tiếp để vào trang chủ tức thì, không nháy màn hình Đang tải;
// riêng cảnh WebGL 3D HomeArena3D đã được lazy-load tách chunk bên trong home.jsx)
import Home from "./pages/home.jsx";
const About = lazy(() => import("./pages/about.jsx"));
const RedirectPage = lazy(() => import("./pages/redirect.jsx"));
const Profile = lazy(() => import("./pages/profile.jsx"));
const Settings = lazy(() => import("./pages/settings.jsx"));
const Notifications = lazy(() => import("./pages/Notifications.jsx"));
const Products = lazy(() => import("./pages/products/Products.jsx"));
const ProductDetail = lazy(() => import("./pages/products/ProductDetail.jsx"));
const Cart = lazy(() => import("./pages/products/Cart.jsx"));
const Checkout = lazy(() => import("./pages/products/Checkout.jsx"));
const Orders = lazy(() => import("./pages/products/Orders.jsx"));
const OrderTracking = lazy(() => import("./pages/products/OrderTracking.jsx"));
const PaymentResult = lazy(() => import("./pages/products/PaymentResult.jsx"));
const Chatbox = lazy(() => import("./pages/components/ChatBox.jsx"));
const Courts = lazy(() => import("./pages/courts/Courts.jsx"));
const OwnerCourts = lazy(() => import("./pages/courts/OwnerCourts.jsx"));
const CourtBookingDetails = lazy(() => import("./pages/courts/CourtBookingDetails.jsx"));
const CourtBookingPaymentResult = lazy(() => import("./pages/courts/CourtBookingPaymentResult.jsx"));
const CourtBookings = lazy(() => import("./pages/courts/CourtBookings.jsx"));

// Import của Community
const CommunityFeed = lazy(() => import("./pages/community/CommunityFeed.jsx"));
const CommunityPostDetail = lazy(() => import("./pages/community/CommunityPostDetail.jsx"));
const CommunityWrite = lazy(() => import("./pages/community/CommunityWrite.jsx"));
const CommunityMyPosts = lazy(() => import("./pages/community/CommunityMyPosts.jsx"));

function RouteFallback() {
  const { isEn } = useLanguage();
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--theme-bg, #070b14)",
        color: "var(--theme-muted, #94a3b8)",
        fontSize: "14px",
        fontWeight: 600,
      }}
    >
      {isEn ? "Loading…" : "Đang tải…"}
    </div>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: "auto" });
        return undefined;
      }
    }

    const resetTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    resetTop();
    const raf = requestAnimationFrame(resetTop);
    const timer = setTimeout(resetTop, 60);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [pathname, hash]);

  return null;
}

export default function Web() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
      {/* === CÁC ROUTE CỦA USER BÌNH THƯỜNG === */}
      <Route path="/" element={<Home />} />
      <Route path="/redirect" element={<RedirectPage />} />
      <Route path="/about" element={<About />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/products" element={<Products />} />
      <Route path="/courts" element={<Courts />} />
      <Route path="/court-booking" element={<CourtBookingDetails />} />
      <Route path="/court-bookings" element={<CourtBookings />} />
      <Route path="/court-booking/payment-result" element={<CourtBookingPaymentResult />} />
      <Route path="/owner/courts" element={<OwnerCourts />} />
      <Route path="/products/:slug" element={<ProductDetail />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/order-tracking" element={<OrderTracking />} />
      <Route path="/payment-result" element={<PaymentResult />} />
      <Route path="/chat" element={<Chatbox initiallyOpen />} />

      {/* === CÁC ROUTE CỦA COMMUNITY === */}
      <Route path="/community" element={<CommunityFeed />} />
      <Route path="/community/write" element={<CommunityWrite />} />
      <Route path="/community/my-posts" element={<CommunityMyPosts />} />
      <Route path="/community/edit/:id" element={<CommunityWrite />} />
      <Route path="/community/posts/:id" element={<CommunityPostDetail />} />

      {/* ===== CÁC ROUTE CỦA ADMIN ===== */}
      <Route element={<AdminRoute />}>
        <Route
          path="/admin"
          element={
            <AdminLayout>
              <DashboardAdmin />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/products"
          element={
            <AdminLayout>
              <AdminProducts />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/orders"
          element={
            <AdminLayout>
              <AdminOrders />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/customers"
          element={
            <AdminLayout>
              <AdminCustomers />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/coupons"
          element={
            <AdminLayout>
              <AdminCoupons />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/booking-payments"
          element={
            <AdminLayout>
              <AdminBookingPayments />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/community"
          element={
            <AdminLayout>
              <AdminCommunityPosts />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/returns"
          element={
            <AdminLayout>
              <AdminReturns />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/courts"
          element={
            <AdminLayout>
              <AdminCourts />
            </AdminLayout>
          }
        />

        <Route
          path="/admin/bookings"
          element={
            <AdminLayout>
              <AdminBookings />
            </AdminLayout>
          }
        />
      </Route>

      <Route path="/blog" element={<Navigate to="/community" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
