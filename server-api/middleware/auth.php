<?php
declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/AccountSession.php';

// A separate name avoids redeclaring auth-controller.php::sendJsonResponse().
function zosanAuthError(string $message, int $statusCode): never
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['success' => false, 'message' => $message, 'data' => []], JSON_UNESCAPED_UNICODE);
    exit;
}

function zosanDestroySession(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies') && !headers_sent()) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?? '/',
            'domain' => $params['domain'] ?? '',
            'secure' => (bool) ($params['secure'] ?? false),
            'httponly' => (bool) ($params['httponly'] ?? true),
            'samesite' => $params['samesite'] ?: 'Lax',
        ]);
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

function requireAuth(): array
{
    if (session_status() === PHP_SESSION_NONE && !session_start()) {
        zosanAuthError('Không thể mở phiên đăng nhập.', 500);
    }
    $userId = filter_var($_SESSION['user_id'] ?? null, FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]);
    $version = $_SESSION['session_version'] ?? null;
    // Never upgrade a legacy/revoked session to the current DB version.
    if (!$userId || !(is_int($version) || is_string($version))
        || !ctype_digit((string) $version) || (int) $version < 1) {
        zosanDestroySession();
        zosanAuthError('Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.', 401);
    }

    try {
        $conn = (new Database())->getConnection();
        $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $stmt = $conn->prepare(
            'SELECT user_id, role, is_banned, session_version FROM users WHERE user_id = :id LIMIT 1'
        );
        $stmt->execute(['id' => $userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
    } catch (Throwable $e) {
        error_log('requireAuth: ' . $e->getMessage());
        zosanAuthError('Không thể xác thực tài khoản lúc này.', 500);
    }
    if (!$user || (string) $user['session_version'] !== (string) $version) {
        zosanDestroySession();
        zosanAuthError('Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.', 401);
    }
    if ((int) $user['is_banned'] === 1) {
        zosanDestroySession();
        zosanAuthError('Tài khoản của bạn đã bị khóa.', 403);
    }
    $_SESSION['role'] = $user['role'];
    AccountSession::track($conn, (int) $user['user_id']);
    return $user;
}

function requireAdmin(): array
{
    $user = requireAuth();
    if ($user['role'] !== 'admin') {
        zosanAuthError('Bạn không có quyền truy cập khu vực này.', 403);
    }
    return $user;
}
