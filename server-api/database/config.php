<?php
// server-api/config/Database.php

class Database {
    // Thông tin kết nối lấy từ file docker-compose.yml
    // Chú ý: host là 'db' tương ứng với tên service MySQL trong Docker
    private $host = "db"; 
    private $db_name = "zosan_community";
    private $username = "root";
    private $password = "rootpassword";
    public $conn;

    // Phương thức khởi tạo và lấy kết nối cơ sở dữ liệu
    public function getConnection() {
        $this->conn = null;

        try {
            // Thiết lập chuỗi kết nối DSN (Data Source Name)
            $dsn = "mysql:host=" . $this->host . ";dbname=" . $this->db_name . ";charset=utf8mb4";
            
            // Khởi tạo đối tượng PDO
            $this->conn = new PDO($dsn, $this->username, $this->password);
            
            // 1. Chế độ ném ngoại lệ (Exception) để dễ dàng try/catch bắt lỗi
            $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            
            // 2. Mặc định fetch dữ liệu về dưới dạng mảng kết hợp (Associative Array)
            $this->conn->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            
            // 3. Tắt mô phỏng Prepare Statement (Bảo mật cốt lõi chống SQL Injection)
            $this->conn->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);

        } catch(PDOException $exception) {
            // Khi có lỗi kết nối, hệ thống sẽ trả về chuẩn JSON thay vì in ra mã lỗi thô
            http_response_code(500);
            echo json_encode([
                "status" => "error",
                "message" => "Hệ thống đang bảo trì hoặc mất kết nối CSDL: " . $exception->getMessage()
            ]);
            // Dừng hoàn toàn tiến trình nếu không có Database
            exit; 
        }

        return $this->conn;
    }
}