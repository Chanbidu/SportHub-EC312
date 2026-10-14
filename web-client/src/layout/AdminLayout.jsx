import React, { useState } from 'react';
import { LayoutDashboard, Package, ShoppingCart, Users, Menu, CreditCard, FileText } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const AdminLayout = ({ children }) => {
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation(); // Lấy đường dẫn hiện tại để làm sáng menu active

  const menuItems = [
    { name: 'Tổng quan', icon: LayoutDashboard, path: '/admin' },
    { name: 'Sản phẩm', icon: Package, path: '/admin/products' },
    { name: 'Đơn hàng', icon: ShoppingCart, path: '/admin/orders' },
    { name: 'Khách hàng', icon: Users, path: '/admin/customers' },
    { name: 'Thanh toán sân', icon: CreditCard, path: '/admin/booking-payments' },
    {
  name: 'Bài viết cộng đồng',
  icon: FileText,
  path: '/admin/community',
},
  ];

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className={`${isSidebarOpen ? 'w-64' : 'w-20'} bg-white shadow-lg transition-all duration-300 flex flex-col`}>
        <div className="h-16 flex items-center justify-center border-b font-bold text-xl text-blue-600">
          {isSidebarOpen ? 'SportHub Admin' : 'SH'}
        </div>
        <nav className="flex-1 p-4 space-y-2">
          {menuItems.map((item, index) => {
            const isActive = location.pathname === item.path;
            return (
              <Link 
                key={index} 
                to={item.path}
                className={`w-full flex items-center p-3 rounded-lg transition-colors ${
                  isActive 
                    ? 'bg-blue-50 text-blue-600 font-semibold' 
                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                <item.icon size={20} />
                {isSidebarOpen && <span className="ml-3">{item.name}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white shadow-sm flex items-center px-6">
          <button onClick={() => setSidebarOpen(!isSidebarOpen)} className="text-gray-500 hover:text-gray-700 focus:outline-none">
            <Menu size={24} />
          </button>
          <div className="ml-auto flex items-center space-x-4">
            <img src="https://ui-avatars.com/api/?name=Tu+Bui&background=0D8ABC&color=fff" alt="Admin" className="w-8 h-8 rounded-full" />
            <span className="font-medium text-gray-700">Bảo Tú</span>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-6">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
