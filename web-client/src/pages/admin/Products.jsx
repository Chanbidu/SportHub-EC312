import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit, Trash2, Loader2 } from 'lucide-react';

const Products = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Gọi API lấy dữ liệu thật từ PHP Backend
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await fetch('http://localhost/api/admin/products');
        const result = await response.json();
        
        // Cấu trúc JSON của nhóm có dạng { success: true, message: "...", data: [...] }
        if (result.success) {
          setProducts(result.data);
        } else {
          console.error("Lỗi từ server:", result.message);
        }
      } catch (error) {
        console.error("Lỗi khi tải dữ liệu sản phẩm:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProducts();
  }, []);

  // Lọc sản phẩm theo thanh tìm kiếm
  const filteredProducts = products.filter(product => 
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Quản lý sản phẩm</h1>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center hover:bg-blue-700 transition">
          <Plus size={20} className="mr-2" /> Thêm sản phẩm
        </button>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="mb-6 flex gap-4">
        <div className="relative flex-1 max-w-md">
          <input 
            type="text" 
            placeholder="Tìm kiếm theo mã SKU hoặc tên..." 
            className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Search className="absolute left-3 top-2.5 text-gray-400" size={20} />
        </div>
      </div>

      {/* Xử lý trạng thái Loading và Bảng dữ liệu */}
      {isLoading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="animate-spin text-blue-500" size={40} />
          <span className="ml-3 text-gray-500">Đang tải dữ liệu...</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600 border-b">
                <th className="p-4 font-medium">Mã SKU</th>
                <th className="p-4 font-medium">Tên sản phẩm</th>
                <th className="p-4 font-medium">Danh mục</th>
                <th className="p-4 font-medium">Giá bán (₫)</th>
                <th className="p-4 font-medium">Tồn kho</th>
                <th className="p-4 font-medium">Trạng thái</th>
                <th className="p-4 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <tr key={product.id} className="border-b hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-900">{product.id}</td>
                    <td className="p-4">{product.name}</td>
                    <td className="p-4"><span className="bg-gray-100 px-3 py-1 rounded-full text-sm">{product.category}</span></td>
                    <td className="p-4">{product.price}</td>
                    <td className="p-4">{product.stock}</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-sm ${product.status === 'Còn hàng' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {product.status}
                      </span>
                    </td>
                    <td className="p-4 flex gap-3">
                      <button className="text-blue-500 hover:text-blue-700"><Edit size={18} /></button>
                      <button className="text-red-500 hover:text-red-700"><Trash2 size={18} /></button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-500">Không tìm thấy sản phẩm nào!</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Phân trang tĩnh (Sẽ gắn logic API sau nếu cần) */}
      {!isLoading && (
        <div className="flex justify-between items-center mt-6 text-gray-600 text-sm">
          <p>Hiển thị danh sách sản phẩm</p>
          <div className="flex gap-2">
            <button className="px-3 py-1 border rounded hover:bg-gray-50 disabled:opacity-50">Trước</button>
            <button className="px-3 py-1 border rounded bg-blue-600 text-white">1</button>
            <button className="px-3 py-1 border rounded hover:bg-gray-50">Sau</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Products;