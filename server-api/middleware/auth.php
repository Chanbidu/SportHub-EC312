<?php
// server-api/middleware/auth.php

require_once __DIR__ . '/../database/config.php';

// Helper để trả về JSON (nếu chưa được nạp từ auth-controller)
if (!function_exists('sendJsonResponse')) {
    function sendJsonResponse($success, $message, $data = [], $statusCode = 200) {
        http_response_code($statusCode);
        echo json_encode(["success" => $success, "message" => $message, "data" => $data]);
        exit();
    }
}

// Middleware kiểm tra quyền đăng nhập
function requireAuth() {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    
    // Nếu không có session user_id, trả về 401 để React tự redirect về trang Login
    if (!isset($_SESSION['user_id'])) {
        sendJsonResponse(false, "Unauthorized: Vui lòng đăng nhập để thực hiện thao tác này", [], 401);
    }

    // Kiểm tra xem tài khoản có bị khóa không
    $db = new Database();
    $conn = $db->getConnection();
    
    $stmt = $conn->prepare("SELECT is_banned FROM users WHERE id = :id");
    $stmt->execute(['id' => $_SESSION['user_id']]);
    
    if ((int)$stmt->fetchColumn() === 1) {
        session_destroy();
        sendJsonResponse(false, "Tài khoản của bạn đã bị đình chỉ hoạt động.", [], 403);
    }
}

// Middleware kiểm tra quyền Admin
function requireAdmin() {
    // Chạy requireAuth trước để đảm bảo đã đăng nhập
    requireAuth();
    
    if (($_SESSION['role'] ?? 'user') !== 'admin') {
        sendJsonResponse(false, "Forbidden: Bạn không có quyền truy cập khu vực này", [], 403);
    }
}