<?php
// server-api/routes/Auth.php

require_once __DIR__ . '/../controllers/auth-controller.php';

$parts = $parts ?? [];
$method = strtoupper($method ?? $_SERVER['REQUEST_METHOD']);
$action = $parts[1] ?? '';

switch ($action) {
    case 'login':
        if ($method === 'POST') {
            handleLogin();
        }
        sendJsonResponse(false, 'Method not allowed', [], 405);
        break;

    case 'register':
        if ($method === 'POST') {
            handleRegister();
        }
        sendJsonResponse(false, 'Method not allowed', [], 405);
        break;

    case 'reset':
        if ($method === 'POST') {
            handleReset();
        }
        sendJsonResponse(false, 'Method not allowed', [], 405);
        break;

    case 'google':
        // Google Identity Services gửi credential lên endpoint bằng POST.
        if ($method === 'POST') {
            handleGoogleLogin();
        }
        sendJsonResponse(false, 'Method not allowed', [], 405);
        break;

    case 'logout':
        if ($method === 'POST') {
            handleLogout();
        }
        sendJsonResponse(false, 'Method not allowed', [], 405);
        break;

    default:
        sendJsonResponse(false, 'Chức năng xác thực không tồn tại', [], 404);
        break;
}
