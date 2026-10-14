<?php
declare(strict_types=1);

class AdminCouponController {
    private function getConnection(): PDO {
        require_once __DIR__ . '/../database/config.php';
        $db = new Database();
        return $db->getConnection();
    }

    // GET /api/admin/coupons
    public function index(): void {
        try {
            $conn = $this->getConnection();
            $stmt = $conn->prepare("SELECT * FROM coupons ORDER BY created_at DESC");
            $stmt->execute();
            $coupons = $stmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode(["success" => true, "data" => $coupons], JSON_UNESCAPED_UNICODE);
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Lỗi lấy danh sách mã giảm giá."]);
        }
        exit;
    }

    // POST /api/admin/coupons
    public function store(): void {
        $data = json_decode(file_get_contents("php://input"), true);
        $code = trim($data['code'] ?? '');
        $discountType = $data['discount_type'] ?? 'percentage'; // percentage hoặc fixed
        $discountValue = floatval($data['discount_value'] ?? 0);
        $minOrderValue = floatval($data['min_order_value'] ?? 0);
        $expiresAt = $data['expires_at'] ?? null;

        if ($code === '' || $discountValue <= 0) {
            http_response_code(400);
            echo json_encode(["success" => false, "message" => "Vui lòng nhập mã và giá trị giảm hợp lệ."]);
            exit;
        }

        try {
            $conn = $this->getConnection();
            $stmt = $conn->prepare("INSERT INTO coupons (code, discount_type, discount_value, min_order_value, expires_at) VALUES (:code, :type, :value, :min_val, :expires)");
            $stmt->execute([
                'code' => strtoupper($code),
                'type' => $discountType,
                'value' => $discountValue,
                'min_val' => $minOrderValue,
                'expires' => $expiresAt
            ]);

            echo json_encode(["success" => true, "message" => "Tạo mã giảm giá thành công!"]);
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Mã giảm giá đã tồn tại hoặc lỗi hệ thống."]);
        }
        exit;
    }

    // DELETE /api/admin/coupons/{id}
    public function delete(): void {
        global $route_params;
        $couponId = $route_params['identifier'] ?? null;

        try {
            $conn = $this->getConnection();
            $stmt = $conn->prepare("DELETE FROM coupons WHERE coupon_id = :id");
            $stmt->execute(['id' => $couponId]);

            echo json_encode(["success" => true, "message" => "Đã xóa mã giảm giá."]);
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(["success" => false, "message" => "Lỗi xóa mã giảm giá."]);
        }
        exit;
    }
}