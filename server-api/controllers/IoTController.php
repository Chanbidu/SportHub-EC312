<?php
// server-api/controllers/IoTController.php

class IoTController {
    
    public function unlockCourt() {
        // Lấy dữ liệu body (JSON) do React gửi lên
        $data = json_decode(file_get_contents("php://input"));
        
        // Kiểm tra xem client có gửi đủ mã sân và mã đặt chỗ không
        if(isset($data->court_id) && isset($data->booking_code)) {
            
            // Tương lai: Kiểm tra Database xem mã booking_code có đúng giờ không
            
            http_response_code(200);
            echo json_encode([
                "status" => "success",
                "message" => "Đã mở khóa tự động sân " . $data->court_id . ". Hệ thống đèn chiếu sáng đã được kích hoạt."
            ]);
        } else {
            http_response_code(400);
            echo json_encode([
                "status" => "error",
                "message" => "Dữ liệu không hợp lệ. Vui lòng cung cấp mã sân và mã đặt chỗ."
            ]);
        }
    }
}