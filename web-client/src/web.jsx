import React from "react";
import { Routes, Route } from "react-router-dom";

// Import của Admin
import AdminLayout from './layout/AdminLayout';
import DashboardAdmin from './pages/admin/DashboardAdmin';
import Products from './pages/admin/Products'; // Đổi tên thành AdminProducts để tránh đụng hàng

// Import của User
import Home from "./pages/home.jsx";
import About from "./pages/about.jsx";
import RedirectPage from "./pages/redirect.jsx";
import Profile from "./pages/profile.jsx";
import Settings from "./pages/settings.jsx";
import Products from "./pages/products/Products.jsx"; // Giữ nguyên Products của user
import ProductDetail from "./pages/products/ProductDetail.jsx";
import Cart from "./pages/products/Cart.jsx";
import Checkout from "./pages/products/Checkout.jsx";
import Orders from "./pages/products/Orders.jsx";
import PaymentResult from "./pages/products/PaymentResult.jsx";
import Chatbox from "./pages/components/ChatBox.jsx";

export default function Web() {
  return (
    <Routes>
      {/* === CÁC ROUTE CỦA USER BÌNH THƯỜNG === */}
      <Route path="/" element={<Home />} />
      <Route path="/redirect" element={<RedirectPage />} />
      <Route path="/about" element={<About />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/products" element={<Products />} />
      <Route path="/products/:slug" element={<ProductDetail />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/payment-result" element={<PaymentResult />} />
      <Route path="/chat" element={<Chatbox />} />

      {/* === CÁC ROUTE CỦA ADMIN  === */}
      <Route path="/admin" element={
        <AdminLayout>
          <DashboardAdmin />
        </AdminLayout>
      } />

      <Route path="/admin/products" element={
        <AdminLayout>
          <AdminProducts /> 
        </AdminLayout>
      } />
    </Routes>
  );
}