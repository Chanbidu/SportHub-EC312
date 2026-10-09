import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { DollarSign, ShoppingBag, Users, PackageOpen, Loader2, Tag, CheckCircle, Truck, Clock, XCircle } from 'lucide-react';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#64748B'];

const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-white p-6 rounded-xl shadow-sm flex items-center">
    <div className={`p-4 rounded-full ${color} text-white mr-4`}>
      <Icon size={24} />
    </div>
    <div>
      <p className="text-gray-500 text-sm">{title}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
    </div>
  </div>
);

export default function AdminManagement() {
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard', 'orders', 'coupons'
  
  // State Dashboard
  const [dashboardData, setDashboardData] = useState({
    stats: { totalRevenue: '0 ₫', newOrders: 0, totalCustomers: 0, totalStock: 0 },
    revenueData: [],
    orderStatusData: []
  });
  const [isLoading, setIsLoading] = useState(true);

  // State Orders & Coupons
  const [orders, setOrders] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [couponCode, setCouponCode] = useState("");
  const [discountValue, setDiscountValue] = useState("");
  const [couponMessage, setCouponMessage] = useState("");

  useEffect(() => {
    fetchAllAdminData();
  }, []);

  const fetchAllAdminData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch Dashboard
      const resDash = await fetch('/api/admin/dashboard', { credentials: 'include' });
      const dataDash = await resDash.json();
      if (dataDash.success) setDashboardData(dataDash.data);

      // 2. Fetch Orders
      const resOrders = await fetch('/api/admin/orders', { credentials: 'include' });
      const dataOrders = await resOrders.json();
      if (dataOrders.success) setOrders(Array.isArray(dataOrders.data) ? dataOrders.data : []);

      // 3. Fetch Coupons
      const resCoupons = await fetch('/api/admin/coupons', { credentials: 'include' });
      const dataCoupons = await resCoupons.json();
      if (dataCoupons.success) setCoupons(Array.isArray(dataCoupons.data) ? dataCoupons.data : []);
    } catch (error) {
      console.error("Lỗi tải dữ liệu Admin:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Cập nhật trạng thái đơn hàng động qua API
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        // Tải lại danh sách đơn hàng sau khi đổi trạng thái thành công
        const resOrders = await fetch('/api/admin/orders', { credentials: 'include' });
        const dataOrders = await resOrders.json();
        if (dataOrders.success) setOrders(dataOrders.data);
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert("Lỗi kết nối máy chủ khi cập nhật trạng thái đơn hàng.");
    }
  };

  // Tạo mã giảm giá mới
  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    setCouponMessage("");
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: couponCode, discount_value: discountValue, discount_type: "percentage" })
      });
      const data = await res.json();
      if (data.success) {
        setCouponMessage("Tạo mã giảm giá thành công!");
        setCouponCode("");
        setDiscountValue("");
        // Tải lại danh sách mã
        const resCoupons = await fetch('/api/admin/coupons', { credentials: 'include' });
        const dataCoupons = await resCoupons.json();
        if (dataCoupons.success) setCoupons(dataCoupons.data);
      } else {
        setCouponMessage(data.message || "Không thể tạo mã giảm giá.");
      }
    } catch (err) {
      setCouponMessage("Lỗi kết nối máy chủ.");
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-full py-20">
        <Loader2 className="animate-spin text-blue-500" size={40} />
        <span className="ml-3 text-gray-500">Đang đồng bộ dữ liệu hệ thống Admin...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">Trang Quản Trị Hệ Thống</h1>
        
        {/* Tab điều hướng nội bộ */}
        <div className="flex gap-2 bg-gray-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition ${activeTab === 'dashboard' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            Tổng quan
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition ${activeTab === 'orders' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            Quản lý đơn hàng ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('coupons')}
            className={`px-4 py-2 text-sm font-semibold rounded-md transition ${activeTab === 'coupons' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            Mã giảm giá ({coupons.length})
          </button>
        </div>
      </div>

      {/* TAB 1: DASHBOARD THỐNG KÊ */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <StatCard title="Tổng doanh thu" value={dashboardData.stats.totalRevenue} icon={DollarSign} color="bg-blue-500" />
            <StatCard title="Đơn hàng chờ xử lý" value={dashboardData.stats.newOrders} icon={ShoppingBag} color="bg-green-500" />
            <StatCard title="Khách hàng" value={dashboardData.stats.totalCustomers} icon={Users} color="bg-purple-500" />
            <StatCard title="Tồn kho" value={dashboardData.stats.totalStock} icon={PackageOpen} color="bg-orange-500" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm lg:col-span-2">
              <h2 className="text-lg font-semibold mb-4 text-gray-700">Doanh thu 6 tháng gần nhất</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboardData.revenueData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`${new Intl.NumberFormat('vi-VN').format(value)} ₫`, 'Doanh thu']} />
                    <Line type="monotone" dataKey="revenue" stroke="#3B82F6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm">
              <h2 className="text-lg font-semibold mb-4 text-gray-700">Trạng thái đơn hàng</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={dashboardData.orderStatusData} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                      {dashboardData.orderStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QUẢN LÝ ĐƠN HÀNG THỰC TẾ */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden p-6">
          <h2 className="text-lg font-semibold mb-4 text-gray-700">Danh sách đơn hàng toàn hệ thống</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b text-gray-600 text-sm bg-gray-50">
                  <th className="py-3 px-4">Mã đơn</th>
                  <th className="py-3 px-4">Khách hàng</th>
                  <th className="py-3 px-4">Tổng tiền</th>
                  <th className="py-3 px-4">Trạng thái hiện tại</th>
                  <th className="py-3 px-4">Thao tác cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {(!Array.isArray(orders) || orders.length === 0) ? (
                  <tr>
                    <td colSpan="5" className="text-center py-8 text-gray-500">Chưa có đơn hàng nào trong cơ sở dữ liệu.</td>
                  </tr>
                ) : (
                  orders.map(order => (
                    <tr key={order.order_id} className="border-b hover:bg-gray-50 text-sm">
                      <td className="py-3 px-4 font-medium">#{order.order_id}</td>
                      <td className="py-3 px-4 text-gray-600">{order.email || order.first_name || 'Khách vãng lai'}</td>
                      <td className="py-3 px-4 font-semibold text-blue-900">
                        {Number(order.total_amount || 0).toLocaleString("vi-VN")} đ
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          order.status === 'completed' ? 'bg-green-100 text-green-800' :
                          order.status === 'shipping' ? 'bg-blue-100 text-blue-800' :
                          order.status === 'processing' ? 'bg-yellow-100 text-yellow-800' :
                          order.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                          {order.status || 'pending'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select 
                          value={order.status || 'pending'}
                          onChange={(e) => handleUpdateStatus(order.order_id, e.target.value)}
                          className="p-1.5 border rounded-md text-xs bg-white font-medium focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="pending">Chờ duyệt (Pending)</option>
                          <option value="processing">Đang xử lý (Processing)</option>
                          <option value="shipping">Đang giao (Shipping)</option>
                          <option value="completed">Đã giao (Completed)</option>
                          <option value="cancelled">Đã hủy (Cancelled)</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: QUẢN LÝ MÃ GIẢM GIÁ (COUPONS) */}
      {activeTab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm lg:col-span-1">
            <h2 className="text-lg font-semibold mb-4 text-gray-700 flex items-center gap-2">
              <Tag size={20} /> Tạo mã giảm giá mới
            </h2>
            {couponMessage && (
              <div className={`p-3 rounded-lg mb-4 text-sm ${couponMessage.includes('thành công') ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {couponMessage}
              </div>
            )}
            <form onSubmit={handleCreateCoupon} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mã code</label>
                <input 
                  type="text" 
                  value={couponCode} 
                  onChange={e => setCouponCode(e.target.value)} 
                  placeholder="VD: SPORTHUB2026" 
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" 
                  required 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Giá trị giảm (%)</label>
                <input 
                  type="number" 
                  value={discountValue} 
                  onChange={e => setDiscountValue(e.target.value)} 
                  placeholder="VD: 15" 
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" 
                  required 
                />
              </div>
              <button type="submit" className="w-full bg-blue-900 text-white py-2.5 rounded-lg font-medium hover:bg-blue-800 transition">
                Phát Hành Mã Giảm Giá
              </button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm lg:col-span-2">
            <h2 className="text-lg font-semibold mb-4 text-gray-700">Danh sách mã giảm giá hiện có</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b text-gray-600 text-sm bg-gray-50">
                    <th className="py-3 px-4">Mã Code</th>
                    <th className="py-3 px-4">Giá trị giảm</th>
                    <th className="py-3 px-4">Loại hình</th>
                    <th className="py-3 px-4">Ngày tạo</th>
                  </tr>
                </thead>
                <tbody>
                  {(!Array.isArray(coupons) || coupons.length === 0) ? (
                    <tr>
                      <td colSpan="4" className="text-center py-8 text-gray-500">Chưa có mã giảm giá nào được tạo.</td>
                    </tr>
                  ) : (
                    coupons.map(coupon => (
                      <tr key={coupon.coupon_id} className="border-b hover:bg-gray-50 text-sm">
                        <td className="py-3 px-4 font-bold text-blue-900">{coupon.code}</td>
                        <td className="py-3 px-4 font-medium">{coupon.discount_value}%</td>
                        <td className="py-3 px-4 text-gray-600">{coupon.discount_type}</td>
                        <td className="py-3 px-4 text-gray-500">{coupon.created_at}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}