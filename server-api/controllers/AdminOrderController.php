<?php
declare(strict_types=1);

class AdminOrderController {
    private function getConnection(): PDO {
        require_once __DIR__ . '/../database/config.php';
        $db = new Database();
        return $db->getConnection();
    }

    // GET /api/admin/orders -> Lấy toàn bộ đơn hàng hệ thống
    public function index(): void {
        try {
            $conn = $this->getConnection();
            $stmt = $conn->prepare("SELECT o.*, u.email, u.first_name, u.last_name FROM orders o LEFT JOIN users u ON o.user_id = u.user_id ORDER BY o.created_at DESC");
            $stmt->execute();
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode(["success" => true, "data" => $orders], JSON_UNESCAPED_UNICODE);
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Lỗi lấy danh sách đơn hàng: " . $e->getMessage()]);
        }
        exit;
    }

    // PATCH /api/admin/orders/{id}/status -> Cập nhật trạng thái đơn (pending, processing, shipping, completed, cancelled)
    public function updateStatus(): void {
        global $route_params;
        $orderId = $route_params['identifier'] ?? null;

        $data = json_decode(file_get_contents("php://input"), true);
        $newStatus = $data['status'] ?? '';

        if (!$orderId || !in_array($newStatus, ['pending', 'processing', 'shipping', 'completed', 'cancelled'])) {
            http_response_code(400);
            echo json_encode(["success" => false, "message" => "Dữ liệu hoặc trạng thái không hợp lệ."]);
            exit;
        }

        try {
            $conn = $this->getConnection();
            $stmt = $conn->prepare("UPDATE orders SET status = :status WHERE order_id = :id");
            $stmt->execute(['status' => $newStatus, 'id' => $orderId]);

            echo json_encode(["success" => true, "message" => "Cập nhật trạng thái đơn hàng thành công!"]);
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Lỗi cập nhật: " . $e->getMessage()]);
        }
        exit;
    }
}