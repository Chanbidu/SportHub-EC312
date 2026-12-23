<?php

declare(strict_types=1);

/**
 * SportHub — Customer administration.
 * Routes are protected by requireAdmin() in routes/api.php and here.
 * Only role=member may be viewed or changed through this controller.
 */
final class AdminCustomerController
{
    private PDO $db;

    public function __construct()
    {
        require_once __DIR__ . '/../database/config.php';
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin();
        date_default_timezone_set('Asia/Ho_Chi_Minh');
        $this->db = (new Database())->getConnection();
        $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->db->exec("SET time_zone = '+07:00'");
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, private');
    }

    private function send(int $status, bool $success, string $message, array $data = []): never
    {
        http_response_code($status);
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function internalError(Throwable $error): never
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }
        error_log('AdminCustomerController: ' . $error->getMessage());
        $this->send(500, false, 'Không thể xử lý dữ liệu khách hàng lúc này.');
    }

    private function charLength(string $value): int
    {
        // mbstring is optional in the current PHP Docker image.
        if (function_exists('mb_strlen')) {
            return mb_strlen($value, 'UTF-8');
        }
        $length = preg_match_all('/[\s\S]/u', $value);
        return $length === false ? strlen($value) : $length;
    }

    private function numberParam(string $name, int $default, int $max): int
    {
        if (!isset($_GET[$name])) {
            return $default;
        }
        $value = filter_var($_GET[$name], FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1, 'max_range' => $max],
        ]);
        if ($value === false) {
            $this->send(422, false, "Tham số {$name} không hợp lệ.");
        }
        return (int) $value;
    }

    private function customerId(): int
    {
        $raw = $GLOBALS['route_params']['identifier'] ?? null;
        $id = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($id === false || $id === null) {
            $this->send(422, false, 'Mã khách hàng không hợp lệ.');
        }
        return (int) $id;
    }

    private function cleanCustomer(array $row): array
    {
        foreach (['user_id', 'is_banned', 'loyalty_coin', 'order_count', 'booking_count'] as $key) {
            if (isset($row[$key])) {
                $row[$key] = (int) $row[$key];
            }
        }
        foreach (['lifetime_spend', 'order_spend', 'booking_spend'] as $key) {
            if (isset($row[$key])) {
                $row[$key] = (float) $row[$key];
            }
        }
        return $row;
    }

    /** GET /api/admin/customers/csrf */
    public function csrf(): void
    {
        if (!isset($_SESSION['admin_customer_csrf_token']) || !is_string($_SESSION['admin_customer_csrf_token'])) {
            $_SESSION['admin_customer_csrf_token'] = bin2hex(random_bytes(32));
        }
        $this->send(200, true, 'Lấy mã xác thực thành công.', [
            'csrf_token' => $_SESSION['admin_customer_csrf_token'],
        ]);
    }

    private function verifyCsrf(): void
    {
        $expected = $_SESSION['admin_customer_csrf_token'] ?? '';
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($expected) || !is_string($provided) || $expected === '' || $provided === ''
            || !hash_equals($expected, $provided)) {
            $this->send(403, false, 'Mã xác thực không hợp lệ. Vui lòng tải lại trang.');
        }
    }

    /** GET /api/admin/customers?search=...&status=all|active|banned&page=1&limit=15 */
    public function index(): void
    {
        $search = trim((string) ($_GET['search'] ?? ''));
        $status = (string) ($_GET['status'] ?? 'all');
        if ($this->charLength($search) > 100) {
            $this->send(422, false, 'Từ khóa tìm kiếm không được quá 100 ký tự.');
        }
        if (!in_array($status, ['all', 'active', 'banned'], true)) {
            $this->send(422, false, 'Bộ lọc trạng thái không hợp lệ.');
        }
        $page = $this->numberParam('page', 1, 100000);
        $limit = $this->numberParam('limit', 15, 50);
        $offset = ($page - 1) * $limit;

        $clauses = ["u.role = 'member'"];
        $params = [];
        if ($status === 'active') {
            $clauses[] = 'u.is_banned = 0';
        } elseif ($status === 'banned') {
            $clauses[] = 'u.is_banned = 1';
        }
        if ($search !== '') {
            $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $search);
            $value = '%' . $escaped . '%';
            // Unique placeholders: works with PDO emulated prepares disabled too.
            $clauses[] = "(u.email LIKE :email ESCAPE '!'
                OR u.phone_number LIKE :phone ESCAPE '!'
                OR CONCAT_WS(' ', u.first_name, u.last_name) LIKE :fullname ESCAPE '!'
                OR CAST(u.user_id AS CHAR) LIKE :user_id ESCAPE '!')";
            $params = ['email' => $value, 'phone' => $value, 'fullname' => $value, 'user_id' => $value];
        }
        $where = implode(' AND ', $clauses);

        try {
            $counts = $this->db->query("SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_banned = 0), 0) AS active,
                COALESCE(SUM(is_banned = 1), 0) AS banned,
                COALESCE(SUM(created_at >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01')), 0) AS new_this_month
                FROM users WHERE role = 'member'")->fetch(PDO::FETCH_ASSOC) ?: [];

            $countStmt = $this->db->prepare("SELECT COUNT(*) FROM users u WHERE {$where}");
            $countStmt->execute($params);
            $total = (int) $countStmt->fetchColumn();

            $sql = "SELECT
                u.user_id, u.first_name, u.last_name, u.email, u.phone_number, u.avatar_url,
                u.auth_provider, u.membership_tier, u.loyalty_coin, u.is_banned,
                u.banned_at, u.banned_reason, u.created_at, u.last_login_at,
                COALESCE(os.order_count, 0) AS order_count,
                COALESCE(bs.booking_count, 0) AS booking_count,
                COALESCE(os.order_spend, 0) AS order_spend,
                COALESCE(bs.booking_spend, 0) AS booking_spend,
                (COALESCE(os.order_spend, 0) + COALESCE(bs.booking_spend, 0)) AS lifetime_spend
                FROM users u
                LEFT JOIN (
                    SELECT o.user_id,
                        COUNT(*) AS order_count,
                        COALESCE(SUM(CASE
                            WHEN o.payment_status IN ('paid','partially_refunded','refunded')
                            THEN GREATEST(
                                0,
                                (CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                                - LEAST(
                                    CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END,
                                    GREATEST(
                                        0,
                                        COALESCE(o.refund_amount, 0),
                                        COALESCE(pt.refunded_amount, 0),
                                        CASE WHEN o.payment_status = 'refunded'
                                            THEN (CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                                            ELSE 0 END
                                    )
                                )
                            )
                            ELSE 0 END), 0) AS order_spend
                    FROM orders o
                    LEFT JOIN (
                        SELECT order_id, SUM(amount) AS refunded_amount
                        FROM payment_transactions
                        WHERE status = 'refunded' AND currency = 'VND'
                        GROUP BY order_id
                    ) pt ON pt.order_id = o.order_id
                    GROUP BY o.user_id
                ) os ON os.user_id = u.user_id
                LEFT JOIN (
                    SELECT b.user_id,
                        COUNT(DISTINCT b.booking_id) AS booking_count,
                        COALESCE(SUM(CASE
                            WHEN bp.status IN ('paid','needs_review')
                            THEN GREATEST(0, bp.amount - COALESCE(br.refunded_amount, 0))
                            ELSE 0 END), 0) AS booking_spend
                    FROM bookings b
                    LEFT JOIN booking_payments bp ON bp.booking_id = b.booking_id
                    LEFT JOIN (
                        SELECT booking_id, SUM(amount) AS refunded_amount
                        FROM booking_refunds
                        WHERE status = 'completed' AND is_demo = 0
                        GROUP BY booking_id
                    ) br ON br.booking_id = b.booking_id
                    GROUP BY b.user_id
                ) bs ON bs.user_id = u.user_id
                WHERE {$where}
                ORDER BY u.created_at DESC, u.user_id DESC LIMIT :limit OFFSET :offset";
            $stmt = $this->db->prepare($sql);
            foreach ($params as $key => $value) {
                $stmt->bindValue(':' . $key, $value, PDO::PARAM_STR);
            }
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();
            $customers = array_map(fn(array $row): array => $this->cleanCustomer($row), $stmt->fetchAll(PDO::FETCH_ASSOC));

            $this->send(200, true, 'Lấy danh sách khách hàng thành công.', [
                'customers' => $customers,
                'stats' => [
                    'total' => (int) ($counts['total'] ?? 0),
                    'active' => (int) ($counts['active'] ?? 0),
                    'banned' => (int) ($counts['banned'] ?? 0),
                    'new_this_month' => (int) ($counts['new_this_month'] ?? 0),
                ],
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                    'total_pages' => max(1, (int) ceil($total / $limit)),
                ],
            ]);
        } catch (Throwable $error) {
            $this->internalError($error);
        }
    }

    /** GET /api/admin/customers/{identifier} */
    public function show(): void
    {
        $id = $this->customerId();
        try {
            $stmt = $this->db->prepare("SELECT user_id, first_name, last_name, email, phone_number,
                avatar_url, auth_provider, role, is_banned, banned_at, banned_reason,
                loyalty_coin, membership_tier, account_activated_at,
                created_at, updated_at, last_login_at
                FROM users WHERE user_id = :id AND role = 'member' LIMIT 1");
            $stmt->execute(['id' => $id]);
            $customer = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$customer) {
                $this->send(404, false, 'Không tìm thấy tài khoản thành viên.');
            }

            $stmt = $this->db->prepare("SELECT
                COUNT(*) AS order_count,
                COALESCE(SUM(CASE
                    WHEN o.payment_status IN ('paid','partially_refunded','refunded')
                    THEN GREATEST(
                        0,
                        (CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                        - LEAST(
                            CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END,
                            GREATEST(
                                0,
                                COALESCE(o.refund_amount, 0),
                                COALESCE(pt.refunded_amount, 0),
                                CASE WHEN o.payment_status = 'refunded'
                                    THEN (CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                                    ELSE 0 END
                            )
                        )
                    )
                    ELSE 0 END), 0) AS order_spend
                FROM orders o
                LEFT JOIN (
                    SELECT order_id, SUM(amount) AS refunded_amount
                    FROM payment_transactions
                    WHERE status = 'refunded' AND currency = 'VND'
                    GROUP BY order_id
                ) pt ON pt.order_id = o.order_id
                WHERE o.user_id = :id");
            $stmt->execute(['id' => $id]);
            $summary = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];

            $stmt = $this->db->prepare('SELECT order_id, order_number, order_type, status, payment_status,
                payment_method, total_amount, refund_amount, created_at
                FROM orders WHERE user_id = :id ORDER BY order_id DESC LIMIT 20');
            $stmt->execute(['id' => $id]);
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $stmt = $this->db->prepare("SELECT
                COUNT(DISTINCT b.booking_id) AS booking_count,
                COALESCE(SUM(CASE
                    WHEN bp.status IN ('paid','needs_review')
                    THEN GREATEST(0, bp.amount - COALESCE(br.refunded_amount, 0))
                    ELSE 0 END), 0) AS booking_spend
                FROM bookings b
                LEFT JOIN booking_payments bp ON bp.booking_id = b.booking_id
                LEFT JOIN (
                    SELECT booking_id, SUM(amount) AS refunded_amount
                    FROM booking_refunds
                    WHERE status = 'completed' AND is_demo = 0
                    GROUP BY booking_id
                ) br ON br.booking_id = b.booking_id
                WHERE b.user_id = :id");
            $stmt->execute(['id' => $id]);
            $bookingSummary = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
            $bookingCount = (int) ($bookingSummary['booking_count'] ?? 0);
            $bookingSpend = (float) ($bookingSummary['booking_spend'] ?? 0);

            $stmt = $this->db->prepare("SELECT b.booking_id, b.court_id, c.court_name, b.start_time, b.end_time, b.status, b.created_at,
                bp.amount, bp.payment_method, bp.status AS payment_status,
                COALESCE(br.refunded_amount, 0) AS refunded_amount
                FROM bookings b
                LEFT JOIN courts c ON c.court_id = b.court_id
                LEFT JOIN booking_payments bp ON bp.booking_id = b.booking_id
                LEFT JOIN (
                    SELECT booking_id, SUM(amount) AS refunded_amount
                    FROM booking_refunds
                    WHERE status = 'completed' AND is_demo = 0
                    GROUP BY booking_id
                ) br ON br.booking_id = b.booking_id
                WHERE b.user_id = :id ORDER BY b.booking_id DESC LIMIT 20");
            $stmt->execute(['id' => $id]);
            $bookings = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $orderSpend = (float) ($summary['order_spend'] ?? 0);
            $summary['order_count'] = (int) ($summary['order_count'] ?? 0);
            $summary['order_spend'] = $orderSpend;
            $summary['booking_spend'] = $bookingSpend;
            $summary['lifetime_spend'] = round($orderSpend + $bookingSpend, 2);
            $summary['booking_count'] = $bookingCount;
            $this->send(200, true, 'Lấy chi tiết khách hàng thành công.', [
                'customer' => $this->cleanCustomer($customer),
                'summary' => $summary,
                'orders' => $orders,
                'bookings' => $bookings,
            ]);
        } catch (Throwable $error) {
            $this->internalError($error);
        }
    }

    /** PATCH /api/admin/customers/{identifier}/status */
    public function updateStatus(): void
    {
        $id = $this->customerId();
        $this->verifyCsrf();
        $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($type !== 'application/json') {
            $this->send(415, false, 'Vui lòng gửi dữ liệu JSON.');
        }
        try {
            $body = json_decode((string) file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            $this->send(400, false, 'JSON không hợp lệ.');
        }
        if (!is_array($body) || !isset($body['is_banned'], $body['expected_is_banned'])
            || !is_bool($body['is_banned']) || !is_bool($body['expected_is_banned'])) {
            $this->send(422, false, 'Trạng thái tài khoản không hợp lệ.');
        }
        $ban = $body['is_banned'];
        $reason = trim((string) ($body['reason'] ?? ''));
        if ($ban && ($this->charLength($reason) < 8 || $this->charLength($reason) > 500)) {
            $this->send(422, false, 'Lý do khóa tài khoản phải dài từ 8 đến 500 ký tự.');
        }

        try {
            $this->db->beginTransaction();
            $stmt = $this->db->prepare('SELECT user_id, role, is_banned FROM users WHERE user_id = :id FOR UPDATE');
            $stmt->execute(['id' => $id]);
            $customer = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$customer || $customer['role'] !== 'member') {
                $this->db->rollBack();
                $this->send(404, false, 'Không tìm thấy tài khoản thành viên.');
            }
            $current = ((int) $customer['is_banned'] === 1);
            if ($current !== $body['expected_is_banned']) {
                $this->db->rollBack();
                $this->send(409, false, 'Tài khoản đã được cập nhật ở phiên khác. Vui lòng tải lại.');
            }
            if ($current === $ban) {
                $this->db->rollBack();
                $this->send(409, false, 'Trạng thái tài khoản không thay đổi.');
            }
            // Session version revocation stops existing sessions for this member.
            $stmt = $this->db->prepare('UPDATE users
                SET is_banned = :is_banned,
                    banned_at = :banned_at,
                    banned_reason = :banned_reason,
                    session_version = session_version + 1
                WHERE user_id = :id AND role = \'member\'');
            $stmt->bindValue(':is_banned', $ban ? 1 : 0, PDO::PARAM_INT);
            $stmt->bindValue(':banned_at', $ban ? date('Y-m-d H:i:s') : null, $ban ? PDO::PARAM_STR : PDO::PARAM_NULL);
            $stmt->bindValue(':banned_reason', $ban ? $reason : null, $ban ? PDO::PARAM_STR : PDO::PARAM_NULL);
            $stmt->bindValue(':id', $id, PDO::PARAM_INT);
            $stmt->execute();
            if ($ban) {
                $revoke = $this->db->prepare('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = :id AND revoked_at IS NULL');
                $revoke->execute(['id' => $id]);
            }
            $this->db->commit();
            $operator = (int) ($_SESSION['user_id'] ?? 0);
            error_log('SportHub admin customer status: operator=' . $operator . ' target=' . $id . ' banned=' . ($ban ? '1' : '0'));
            $this->send(200, true, $ban ? 'Đã khóa tài khoản thành viên.' : 'Đã mở khóa tài khoản thành viên.', [
                'user_id' => $id,
                'is_banned' => $ban,
            ]);
        } catch (Throwable $error) {
            $this->internalError($error);
        }
    }
}
