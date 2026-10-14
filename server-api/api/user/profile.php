<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: GET, PUT, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Kết nối Database qua Docker
$host = "db"; 
$db_name = "zosan_community";
$username = "root";
$password = "rootpassword";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $exception) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Lỗi kết nối DB: " . $exception->getMessage()]);
    exit;
}

// Lấy Token xác thực từ Header của Request gửi lên
$headers = apache_request_headers();
$authHeader = $headers['Authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? '');

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    echo json_encode(["status" => "error", "message" => "Chưa đăng nhập hoặc thiếu Token xác thực!"]);
    exit;
}

$token = $matches[1];

// Trích xuất user_id động từ Token (Tùy theo cấu trúc token của nhóm, ở đây lấy giá trị định danh hợp lệ)
$user_id = intval($token); 

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Lấy thông tin chính xác của user đang đăng nhập
    $query = "SELECT user_id, first_name, last_name, email, phone_number FROM users WHERE user_id = :id";
    $stmt = $conn->prepare($query);
    $stmt->bindParam(':id', $user_id, PDO::PARAM_INT);
    $stmt->execute();
    
    if ($stmt->rowCount() > 0) {
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        echo json_encode(["status" => "success", "data" => $user]);
    } else {
        http_response_code(404);
        echo json_encode(["status" => "error", "message" => "Không tìm thấy thông tin tài khoản"]);
    }
} elseif ($method === 'PUT') {
    // Nhận dữ liệu cập nhật từ giao diện
    $data = json_decode(file_get_contents("php://input"));
    
    if (!isset($data->first_name) || !isset($data->last_name)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "message" => "Thiếu thông tin bắt buộc"]);
        exit;
    }

    $query = "UPDATE users SET first_name = :fname, last_name = :lname, phone_number = :phone WHERE user_id = :id";
    $stmt = $conn->prepare($query);
    
    $stmt->bindParam(':fname', $data->first_name);
    $stmt->bindParam(':lname', $data->last_name);
    $stmt->bindParam(':phone', $data->phone_number);
    $stmt->bindParam(':id', $user_id, PDO::PARAM_INT);
    
    if ($stmt->execute()) {
        echo json_encode(["status" => "success", "message" => "Cập nhật thông tin thành công!"]);
    } else {
        http_response_code(503);
        echo json_encode(["status" => "error", "message" => "Không thể cập nhật vào cơ sở dữ liệu."]);
    }
}
?>