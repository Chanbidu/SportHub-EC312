<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/NotificationService.php';

/**
 * SportHub In-App Notifications Controller
 *
 * GET    /api/notifications
 * GET    /api/notifications/unread-count
 * PATCH  /api/notifications/{identifier}/read
 * POST   /api/notifications/read-all
 * DELETE /api/notifications/{identifier}
 */
final class NotificationController
{
    private PDO $pdo;
    private array $actor;

    public function __construct()
    {
        date_default_timezone_set('Asia/Ho_Chi_Minh');
        $this->actor = requireAuth();
        $this->pdo = (new Database())->getConnection();
        $this->pdo->exec("SET time_zone = '+07:00'");
        header('Cache-Control: no-store');
    }

    private function respond(int $status, bool $success, string $message, array $data = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    private function ensureCsrfToken(): string
    {
        if (empty($_SESSION['notifications_csrf'])) {
            $_SESSION['notifications_csrf'] = bin2hex(random_bytes(32));
        }
        return (string)$_SESSION['notifications_csrf'];
    }

    private function verifyCsrf(): void
    {
        $expected = (string)($_SESSION['notifications_csrf'] ?? '');
        $provided = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            $this->respond(419, false, 'Phiên xác thực đã hết hạn. Vui lòng tải lại trang thông báo.');
        }
    }

    private function notificationId(): int
    {
        $id = filter_var($GLOBALS['route_params']['identifier'] ?? null, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if (!$id) {
            $this->respond(422, false, 'Mã thông báo không hợp lệ.');
        }
        return (int)$id;
    }

    public function index(): never
    {
        $userId = (int)$this->actor['user_id'];
        $category = trim((string)($_GET['category'] ?? ''));
        if ($category !== '' && !in_array($category, NotificationService::VALID_CATEGORIES, true)) {
            $this->respond(422, false, 'Danh mục thông báo không hợp lệ.');
        }

        $page = filter_var($_GET['page'] ?? 1, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: 1;
        $limit = filter_var($_GET['limit'] ?? 20, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 50]]) ?: 20;
        $unreadOnly = in_array(strtolower((string)($_GET['unread_only'] ?? '')), ['1', 'true', 'yes'], true);

        try {
            $result = NotificationService::listForUser($this->pdo, $userId, [
                'category' => $category,
                'unread_only' => $unreadOnly,
                'page' => (int)$page,
                'limit' => (int)$limit,
            ]);
            $result['csrf_token'] = $this->ensureCsrfToken();
            $this->respond(200, true, 'Danh sách thông báo của bạn.', $result);
        } catch (Throwable $e) {
            error_log('NotificationController::index ' . $e->getMessage());
            $this->respond(500, false, 'Không thể tải danh sách thông báo.');
        }
    }

    public function unreadCount(): never
    {
        $userId = (int)$this->actor['user_id'];
        $count = NotificationService::unreadCount($this->pdo, $userId);
        $this->respond(200, true, 'Số lượng thông báo chưa đọc.', [
            'unread_count' => $count,
            'csrf_token' => $this->ensureCsrfToken(),
        ]);
    }

    public function markRead(): never
    {
        $this->verifyCsrf();
        $userId = (int)$this->actor['user_id'];
        $id = $this->notificationId();
        try {
            $ok = NotificationService::markRead($this->pdo, $userId, $id);
            if (!$ok) {
                $this->respond(404, false, 'Không tìm thấy thông báo.');
            }
            $this->respond(200, true, 'Đã đánh dấu thông báo đã đọc.', [
                'notification_id' => $id,
                'unread_count' => NotificationService::unreadCount($this->pdo, $userId),
            ]);
        } catch (Throwable $e) {
            error_log('NotificationController::markRead ' . $e->getMessage());
            $this->respond(500, false, 'Không thể cập nhật trạng thái thông báo.');
        }
    }

    public function markAllRead(): never
    {
        $this->verifyCsrf();
        $userId = (int)$this->actor['user_id'];
        try {
            $updated = NotificationService::markAllRead($this->pdo, $userId);
            $this->respond(200, true, 'Đã đánh dấu tất cả thông báo là đã đọc.', [
                'updated_count' => $updated,
                'unread_count' => 0,
            ]);
        } catch (Throwable $e) {
            error_log('NotificationController::markAllRead ' . $e->getMessage());
            $this->respond(500, false, 'Không thể đánh dấu tất cả thông báo đã đọc.');
        }
    }

    public function delete(): never
    {
        $this->verifyCsrf();
        $userId = (int)$this->actor['user_id'];
        $id = $this->notificationId();
        try {
            $deleted = NotificationService::deleteOne($this->pdo, $userId, $id);
            if (!$deleted) {
                $this->respond(404, false, 'Không tìm thấy thông báo để xóa.');
            }
            $this->respond(200, true, 'Đã xóa thông báo.', [
                'notification_id' => $id,
                'unread_count' => NotificationService::unreadCount($this->pdo, $userId),
            ]);
        } catch (Throwable $e) {
            error_log('NotificationController::delete ' . $e->getMessage());
            $this->respond(500, false, 'Không thể xóa thông báo.');
        }
    }
}
