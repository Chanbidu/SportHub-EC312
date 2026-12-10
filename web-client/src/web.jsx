import React from "react";
import { Routes, Route } from "react-router-dom";

// Import của Admin
import AdminLayout from "./layout/AdminLayout";
import DashboardAdmin from "./pages/admin/DashboardAdmin";
import AdminProducts from "./pages/admin/Products";
import AdminBookingPayments from "./pages/admin/BookingPayments";
import AdminCommunityPosts from "./pages/admin/CommunityPosts.jsx";
import AdminCoupons from "./pages/admin/Coupons.jsx";
// Import của User
import Home from "./pages/home.jsx";
import About from "./pages/about.jsx";
import RedirectPage from "./pages/redirect.jsx";
import Profile from "./pages/profile.jsx";
import Settings from "./pages/settings.jsx";
import Notifications from "./pages/Notifications.jsx";
import Products from "./pages/products/Products.jsx";
import ProductDetail from "./pages/products/ProductDetail.jsx";
import Cart from "./pages/products/Cart.jsx";
import Checkout from "./pages/products/Checkout.jsx";
import Orders from "./pages/products/Orders.jsx";
import OrderTracking from "./pages/products/OrderTracking.jsx";
import PaymentResult from "./pages/products/PaymentResult.jsx";
import Chatbox from "./pages/components/ChatBox.jsx";
import Courts from "./pages/courts/Courts.jsx";
import OwnerCourts from "./pages/courts/OwnerCourts.jsx";
import CourtBookingDetails from "./pages/courts/CourtBookingDetails.jsx";
import CourtBookingPaymentResult from "./pages/courts/CourtBookingPaymentResult.jsx";
import CourtBookings from "./pages/courts/CourtBookings.jsx";

// Import của Community
import CommunityFeed from "./pages/community/CommunityFeed.jsx";
import CommunityPostDetail from "./pages/community/CommunityPostDetail.jsx";
import CommunityWrite from "./pages/community/CommunityWrite.jsx";
import CommunityMyPosts from "./pages/community/CommunityMyPosts.jsx";

import AdminRoute from "./pages/components/AdminRoute.jsx";
import AdminOrders from "./pages/admin/Orders.jsx";
import AdminCustomers from "./pages/admin/Customers.jsx";
import AdminCourts from "./pages/admin/Courts.jsx";
import AdminBookings from "./pages/admin/Bookings.jsx";
import AdminReturns from "./pages/admin/Returns.jsx";
export default function Web() {
  return (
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
      <Route path="/chat" element={<Chatbox />} />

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
    </Routes>
  );
}
