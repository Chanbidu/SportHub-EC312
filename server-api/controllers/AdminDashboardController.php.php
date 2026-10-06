<?php

class AdminDashboardController
{
    public function index()
    {
        header('Content-Type: application/json; charset=utf-8');

        try {
            require_once __DIR__ . '/../database/config.php';
            $db = new Database();
            $pdo = $db->getConnection();

            // 1. Thống kê 4 thẻ trên cùng
            $stmt = $pdo->query("SELECT SUM(total_amount) as total_revenue FROM orders WHERE status IN ('delivered', 'completed')");
            $totalRevenue = $stmt->fetch()['total_revenue'] ?? 0;

            $stmt = $pdo->query("SELECT COUNT(*) as new_orders FROM orders WHERE status = 'pending'");
            $newOrders = $stmt->fetch()['new_orders'] ?? 0;

            $stmt = $pdo->query("SELECT COUNT(*) as total_customers FROM users WHERE role = 'member'");
            $totalCustomers = $stmt->fetch()['total_customers'] ?? 0;

            $stmt = $pdo->query("SELECT SUM(quantity) as total_stock FROM variant_inventories");
            $totalStock = $stmt->fetch()['total_stock'] ?? 0;

            // 2. Biểu đồ tròn: Gom nhóm trạng thái đơn hàng
            $stmt = $pdo->query("SELECT status, COUNT(*) as count FROM orders GROUP BY status");
            $orderStatusRaw = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            $statusMap = [
                'pending' => 'Chờ xử lý', 'confirmed' => 'Đã xác nhận',
                'processing' => 'Đang xử lý', 'packing' => 'Đang đóng gói',
                'shipping' => 'Đang giao', 'delivered' => 'Đã giao',
                'completed' => 'Hoàn thành', 'cancelled' => 'Đã hủy', 'refunded' => 'Hoàn tiền'
            ];
            
            $orderStatusData = [];
            foreach($orderStatusRaw as $row) {
                $orderStatusData[] = [
                    'name' => $statusMap[$row['status']] ?? $row['status'],
                    'value' => (int)$row['count']
                ];
            }

            // 3. Biểu đồ đường: Doanh thu 6 tháng gần nhất
            $revenueQuery = "
                SELECT DATE_FORMAT(created_at, 'T%m') as month, SUM(total_amount) as revenue
                FROM orders
                WHERE status IN ('delivered', 'completed') AND created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                GROUP BY DATE_FORMAT(created_at, 'T%m')
                ORDER BY MIN(created_at) ASC
            ";
            $stmt = $pdo->query($revenueQuery);
            $revenueDataRaw = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            $revenueData = [];
            foreach($revenueDataRaw as $row) {
                $revenueData[] = [
                    'month' => $row['month'],
                    'revenue' => (int)$row['revenue']
                ];
            }

            // Gói gọn data trả về
            http_response_code(200);
            echo json_encode([
                'success' => true,
                'message' => 'Lấy dữ liệu Dashboard thành công',
                'data' => [
                    'stats' => [
                        'totalRevenue' => number_format((float)$totalRevenue, 0, ',', '.') . ' ₫',
                        'newOrders' => (int)$newOrders,
                        'totalCustomers' => number_format((int)$totalCustomers, 0, ',', '.'),
                        'totalStock' => number_format((int)$totalStock, 0, ',', '.')
                    ],
                    'orderStatusData' => empty($orderStatusData) ? [['name' => 'Chưa có đơn', 'value' => 1]] : $orderStatusData,
                    'revenueData' => empty($revenueData) ? [['month' => 'Tháng này', 'revenue' => 0]] : $revenueData
                ]
            ], JSON_UNESCAPED_UNICODE);

        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'message' => 'Lỗi truy xuất dữ liệu',
                'data' => [],
                'error' => $e->getMessage()
            ], JSON_UNESCAPED_UNICODE);
        }
    }
}