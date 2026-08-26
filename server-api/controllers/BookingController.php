<?php
// Tích hợp file cấu hình
require_once '../database/config.php';

class BookingController {
    private $conn;

    public function __construct() {
        // Mỗi khi gọi Controller, nó tự động lấy kết nối DB
        $database = new Database();
        $this->conn = $database->getConnection();
    }

    public function getAvailableCourts() {
        // Sử dụng $this->conn để query dữ liệu an toàn
        $query = "SELECT * FROM courts WHERE status = 'available'";
        $stmt = $this->conn->prepare($query);
        $stmt->execute();
        
        $courts = $stmt->fetchAll();
        
        http_response_code(200);
        echo json_encode([
            "status" => "success",
            "data" => $courts
        ]);
    }
}