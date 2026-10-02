<?php

class AdminProductController
{
    public function index()
    {
        // 1. Khai báo header trả về JSON
        header('Content-Type: application/json; charset=utf-8');

        try {
            // 2. Gọi file kết nối Database theo đúng cấu trúc thư mục của nhóm
            require_once __DIR__ . '/../database/config.php';
            
            // Lấy biến kết nối toàn cục (thường là $pdo hoặc $conn)
            global $pdo; 

            // 3. Câu lệnh SQL Query lấy dữ liệu (Nối 4 bảng)
            $sql = "
                SELECT 
                    pv.sku AS id, 
                    p.product_name AS name, 
                    c.category_name AS category, 
                    p.base_price AS price, 
                    IFNULL(SUM(vi.quantity), 0) AS stock, 
                    p.status
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.category_id
                LEFT JOIN product_variants pv ON p.product_id = pv.product_id
                LEFT JOIN variant_inventories vi ON pv.variant_id = vi.variant_id
                GROUP BY p.product_id, pv.sku, p.product_name, c.category_name, p.base_price, p.status, p.created_at
                ORDER BY p.created_at DESC
            ";

            // 4. Thực thi Query
            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // 5. Format lại dữ liệu cho đẹp để đưa lên React
            $formattedProducts = array_map(function ($item) {
                return [
                    'id' => $item['id'] ?? 'Chưa có SKU',
                    'name' => $item['name'],
                    'category' => $item['category'] ?? 'Không phân loại',
                    'price' => number_format((float)$item['price'], 0, ',', '.') . ' ₫',
                    'stock' => (int)$item['stock'],
                    'status' => $item['status'] === 'active' ? 'Còn hàng' : 'Hết hàng'
                ];
            }, $rows);

            // 6. Trả kết quả về Frontend
            http_response_code(200);
            echo json_encode($formattedProducts, JSON_UNESCAPED_UNICODE);

        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'message' => 'Lỗi truy xuất dữ liệu từ Database',
                'error' => $e->getMessage()
            ], JSON_UNESCAPED_UNICODE);
        }
    }
}