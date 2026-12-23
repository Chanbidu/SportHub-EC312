<?php

declare(strict_types=1);

/**
 * SportHub / ZoSan - quản trị đơn đặt sân.
 * Tiến độ sử dụng sân độc lập với thanh toán và sổ hoàn tiền.
 * Router admin/* đã requireAdmin(); controller kiểm tra độc lập lần nữa.
 */
final class AdminBookingController
{
    private PDO $db;
    private DateTimeZone $tz;

    public function __construct()
    {
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin();
        $this->db = (new Database())->getConnection();
        $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        // Cùng múi giờ với BookingController và các mốc DATETIME đang lưu.
        $this->db->exec("SET time_zone = '+07:00'");
        $this->tz = new DateTimeZone('Asia/Ho_Chi_Minh');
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
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function fail(Throwable $error): never
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }
        error_log('AdminBookingController: ' . $error->getMessage());
        $this->respond(500, false, 'Hệ thống không thể xử lý đơn đặt sân lúc này.');
    }

    private function positiveInt(mixed $value, int $fallback, int $maximum): int
    {
        if ($value === null || $value === '') {
            return $fallback;
        }
        $validated = filter_var($value, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1, 'max_range' => $maximum],
        ]);
        if ($validated === false) {
            $this->respond(422, false, 'Tham số số nguyên không hợp lệ.');
        }
        return (int)$validated;
    }

    private function bookingId(): int
    {
        $id = $this->positiveInt($GLOBALS['route_params']['identifier'] ?? null, 0, PHP_INT_MAX);
        if ($id < 1) $this->respond(422, false, 'Mã booking không hợp lệ.');
        return $id;
    }

    private function dateFilter(string $name): ?string
    {
        $value = $_GET[$name] ?? null;
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
            $this->respond(422, false, "{$name} phải có dạng YYYY-MM-DD.");
        }
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, $this->tz);
        if (!$date || $date->format('Y-m-d') !== $value) {
            $this->respond(422, false, "Ngày {$name} không hợp lệ.");
        }
        return $value;
    }

    private function displayStatus(array $row): string
    {
        $status = (string)$row['status'];
        if ($status === 'pending' && !empty($row['expires_at']) &&
            new DateTimeImmutable((string)$row['expires_at'], $this->tz) <= new DateTimeImmutable('now', $this->tz)
            && ($row['payment_status'] ?? 'pending') !== 'paid') {
            return 'expired';
        }
        return $status;
    }

    private function allowedActions(array $row): array
    {
        $status = $this->displayStatus($row);
        $now = new DateTimeImmutable('now', $this->tz);
        $start = new DateTimeImmutable((string)$row['start_time'], $this->tz);
        $end = new DateTimeImmutable((string)$row['end_time'], $this->tz);
        // A customer who never arrives must not be marked paid just to record no-show.
        if ($status === 'confirmed' && $now >= $end && ($row['payment_method'] ?? '') === 'cash'
            && in_array($row['payment_status'] ?? '', ['unpaid', 'pending'], true)) return ['no_show'];
        if (($row['payment_status'] ?? '') !== 'paid') return [];
        if ($status === 'confirmed') {
            if ($now >= $end) return ['no_show'];
            if ($now >= $start->modify('-30 minutes') && $now < $end) return ['checked_in'];
            return [];
        }
        if ($status === 'checked_in' && $now >= $end) return ['completed'];
        return [];
    }

    private function normalizeRow(array $row): array
    {
        $row['booking_id'] = (int)$row['booking_id'];
        $row['court_id'] = (int)$row['court_id'];
        $row['user_id'] = (int)$row['user_id'];
        $row['amount'] = $row['amount'] === null ? null : (float)$row['amount'];
        $row['price_per_hour'] = isset($row['price_per_hour']) ? (float)$row['price_per_hour'] : null;
        $row['display_status'] = $this->displayStatus($row);
        $row['allowed_actions'] = $this->allowedActions($row);
        return $row;
    }

    // GET /api/admin/bookings/csrf
    public function csrf(): never
    {
        if (session_status() === PHP_SESSION_NONE) session_start();
        if (empty($_SESSION['admin_bookings_csrf'])) {
            $_SESSION['admin_bookings_csrf'] = bin2hex(random_bytes(32));
        }
        $this->respond(200, true, 'Đã cấp mã xác thực.', [
            'csrf_token' => $_SESSION['admin_bookings_csrf'],
        ]);
    }

    private function verifyCsrf(): void
    {
        $expected = $_SESSION['admin_bookings_csrf'] ?? null;
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!is_string($expected) || !is_string($provided) || $expected === '' ||
            !hash_equals($expected, $provided)) {
            $this->respond(403, false, 'Phiên xác thực thao tác không hợp lệ. Vui lòng tải lại trang.');
        }
    }

    // GET /api/admin/bookings
    public function index(): never
    {
        $statuses = ['all', 'pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show', 'expired'];
        $payments = ['all', 'unpaid', 'pending', 'paid', 'expired', 'needs_review'];
        $status = $_GET['status'] ?? 'all';
        $payment = $_GET['payment_status'] ?? 'all';
        if (!is_string($status) || !in_array($status, $statuses, true) ||
            !is_string($payment) || !in_array($payment, $payments, true)) {
            $this->respond(422, false, 'Bộ lọc trạng thái không hợp lệ.');
        }
        $page = $this->positiveInt($_GET['page'] ?? null, 1, 1000000);
        $limit = $this->positiveInt($_GET['limit'] ?? null, 10, 50);
        $courtId = $this->positiveInt($_GET['court_id'] ?? null, 0, PHP_INT_MAX);
        $fromDate = $this->dateFilter('from_date');
        $toDate = $this->dateFilter('to_date');
        if ($fromDate !== null && $toDate !== null && $fromDate > $toDate) {
            $this->respond(422, false, 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
        }
        $keyword = trim((string)($_GET['search'] ?? ''));
        if (strlen($keyword) > 400) {
            $this->respond(422, false, 'Từ khóa tìm kiếm quá dài.');
        }
        $orderBy = $_GET['sort'] ?? 'latest';
        $sorts = [
            'latest' => 'b.created_at DESC, b.booking_id DESC',
            'schedule_asc' => 'b.start_time ASC, b.booking_id ASC',
            'schedule_desc' => 'b.start_time DESC, b.booking_id DESC',
        ];
        if (!is_string($orderBy) || !isset($sorts[$orderBy])) {
            $this->respond(422, false, 'Sắp xếp không hợp lệ.');
        }
        $where = [];
        $params = [];
        $effectiveStatus = "CASE WHEN b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= NOW() AND COALESCE(p.status, 'pending') <> 'paid' THEN 'expired' ELSE b.status END";
        if ($status !== 'all') {
            $where[] = "{$effectiveStatus} = :status";
            $params['status'] = $status;
        }
        if ($payment !== 'all') {
            $effectivePayment = "CASE WHEN b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= NOW() AND COALESCE(p.status, 'pending') IN ('pending', 'unpaid') THEN 'expired' ELSE p.status END";
            $where[] = "{$effectivePayment} = :payment_status";
            $params['payment_status'] = $payment;
        }
        if ($courtId > 0) {
            $where[] = 'b.court_id = :court_id';
            $params['court_id'] = $courtId;
        }
        if ($fromDate !== null) {
            $where[] = 'b.start_time >= :from_time';
            $params['from_time'] = $fromDate . ' 00:00:00';
        }
        if ($toDate !== null) {
            $where[] = 'b.start_time < :to_time';
            $params['to_time'] = (new DateTimeImmutable($toDate, $this->tz))
                ->modify('+1 day')->format('Y-m-d 00:00:00');
        }
        if ($keyword !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $keyword);
            $where[] = '(CAST(b.booking_id AS CHAR) LIKE :search_id OR c.court_name LIKE :search_court '
                . 'OR u.email LIKE :search_email OR p.transfer_code LIKE :search_transfer '
                . 'OR p.vnp_txn_ref LIKE :search_vnp_ref OR p.vnp_transaction_no LIKE :search_vnp_no '
                . "OR CONCAT_WS(' ', u.first_name, u.last_name) LIKE :search_name)";
            foreach (['search_id','search_court','search_email','search_transfer','search_vnp_ref','search_vnp_no','search_name'] as $name) {
                $params[$name] = '%' . $escaped . '%';
            }
        }
        $sqlWhere = $where ? ' WHERE ' . implode(' AND ', $where) : '';
        $joins = ' FROM bookings b JOIN courts c ON c.court_id = b.court_id '
            . 'JOIN users u ON u.user_id = b.user_id '
            . 'LEFT JOIN booking_payments p ON p.booking_id = b.booking_id ';
        $financeJoins = ' LEFT JOIN ('
            . 'SELECT r1.booking_id, r1.status AS refund_request_status, r1.customer_confirm_status '
            . 'FROM booking_refund_requests r1 '
            . 'INNER JOIN (SELECT booking_id, MAX(request_id) AS max_id FROM booking_refund_requests GROUP BY booking_id) r2 ON r2.max_id = r1.request_id'
            . ') rr ON rr.booking_id = b.booking_id '
            . 'LEFT JOIN ('
            . "SELECT booking_id, SUM(amount) AS refunded_amount FROM booking_refunds WHERE status IN ('completed','demo_completed') GROUP BY booking_id"
            . ') rf ON rf.booking_id = b.booking_id ';
        $offset = ($page - 1) * $limit;
        try {
            $count = $this->db->prepare('SELECT COUNT(*)' . $joins . $sqlWhere);
            $count->execute($params);
            $total = (int)$count->fetchColumn();

            $stmt = $this->db->prepare('SELECT b.booking_id, b.user_id, b.court_id, b.start_time, b.end_time, '
                . 'b.status, b.expires_at, b.created_at, b.updated_at, '
                . 'c.court_name, c.court_type, c.price_per_hour, c.address_line, c.district, c.province, '
                . 'u.email, u.first_name, u.last_name, u.phone_number, '
                . 'p.payment_id, p.status AS payment_status, p.payment_method, p.collected_by, p.amount, p.transfer_code, p.vnp_txn_ref, p.vnp_transaction_no, p.paid_at, '
                . 'p.email_status, rr.refund_request_status, rr.customer_confirm_status, COALESCE(rf.refunded_amount, 0) AS refunded_amount'
                . $joins . $financeJoins . $sqlWhere . ' ORDER BY ' . $sorts[$orderBy]
                . ' LIMIT :limit OFFSET :offset');
            foreach ($params as $key => $value) {
                $stmt->bindValue(':' . $key, $value, PDO::PARAM_STR);
            }
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();
            $rows = array_map(fn (array $r): array => $this->normalizeRow($r), $stmt->fetchAll(PDO::FETCH_ASSOC));

            $summary = $this->db->query("SELECT COUNT(*) AS total,
                COALESCE(SUM(b.status = 'pending' AND (b.expires_at IS NULL OR b.expires_at > NOW())), 0) AS pending,
                COALESCE(SUM(b.status IN ('confirmed', 'checked_in') AND b.end_time >= NOW()), 0) AS upcoming,
                COALESCE(SUM(b.status = 'completed'), 0) AS completed,
                COALESCE(SUM(b.start_time >= CURRENT_DATE() AND b.start_time < DATE_ADD(CURRENT_DATE(), INTERVAL 1 DAY)
                    AND b.status NOT IN ('cancelled', 'expired')
                    AND NOT (b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= NOW())), 0) AS today,
                COALESCE(SUM(p.status = 'needs_review'), 0) AS needs_review
                FROM bookings b LEFT JOIN booking_payments p ON p.booking_id = b.booking_id")
                ->fetch(PDO::FETCH_ASSOC) ?: [];
            foreach ($summary as $key => $value) $summary[$key] = (int)$value;
            $courts = $this->db->query('SELECT court_id, court_name FROM courts ORDER BY court_name, court_id LIMIT 500')
                ->fetchAll(PDO::FETCH_ASSOC);
            $this->respond(200, true, 'Lấy danh sách đặt sân thành công.', [
                'bookings' => $rows,
                'summary' => $summary,
                'courts' => $courts,
                'pagination' => [
                    'page' => $page, 'limit' => $limit, 'total' => $total,
                    'total_pages' => max(1, (int)ceil($total / $limit)),
                ],
                'timezone' => 'Asia/Ho_Chi_Minh',
            ]);
        } catch (Throwable $error) {
            $this->fail($error);
        }
    }

    // GET /api/admin/bookings/{identifier}
    public function show(): never
    {
        $id = $this->bookingId();
        try {
            $stmt = $this->db->prepare('SELECT b.*, c.court_name, c.court_type, c.address_line, '
                . 'c.district, c.province, c.price_per_hour, c.status AS court_status, '
                . 'u.email, u.first_name, u.last_name, u.phone_number, '
                . 'p.payment_id, p.status AS payment_status, p.payment_method, p.collected_by, p.amount, p.transfer_code, '
                . 'p.vnp_txn_ref, p.vnp_transaction_no, p.vnp_response_code, '
                . 'p.sepay_transaction_id, p.transfer_reference, p.paid_at, p.email_status, p.created_at AS payment_created_at '
                . 'FROM bookings b JOIN courts c ON c.court_id = b.court_id '
                . 'JOIN users u ON u.user_id = b.user_id '
                . 'LEFT JOIN booking_payments p ON p.booking_id = b.booking_id '
                . 'WHERE b.booking_id = :id LIMIT 1');
            $stmt->execute(['id' => $id]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) $this->respond(404, false, 'Không tìm thấy đơn đặt sân.');
            $this->respond(200, true, 'Chi tiết đơn đặt sân.', $this->normalizeRow($row));
        } catch (Throwable $error) {
            $this->fail($error);
        }
    }

    // PATCH /api/admin/bookings/{identifier}/status
    public function updateStatus(): never
    {
        $this->verifyCsrf();
        $id = $this->bookingId();
        $contentType = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        if ($contentType !== 'application/json') {
            $this->respond(415, false, 'Yêu cầu phải gửi application/json.');
        }
        try {
            $data = json_decode((string)file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            $this->respond(400, false, 'Dữ liệu JSON không hợp lệ.');
        }
        if (!is_array($data)) {
            $this->respond(422, false, 'Dữ liệu gửi lên không hợp lệ.');
        }
        $next = $data['status'] ?? null;
        $expected = $data['expected_status'] ?? null;
        $transitions = ['confirmed' => ['checked_in', 'no_show'], 'checked_in' => ['completed']];
        if (!is_string($next) || !is_string($expected) ||
            !isset($transitions[$expected]) || !in_array($next, $transitions[$expected], true)) {
            $this->respond(422, false, 'Chỉ hỗ trợ check-in, hoàn thành sau giờ kết thúc hoặc đánh dấu vắng mặt.');
        }
        try {
            $this->db->beginTransaction();
            $lookup = $this->db->prepare('SELECT court_id FROM bookings WHERE booking_id=?');
            $lookup->execute([$id]);
            $courtId = $lookup->fetchColumn();
            $courtLock = $this->db->prepare('SELECT court_id FROM courts WHERE court_id=? FOR UPDATE');
            $courtLock->execute([$courtId === false ? 0 : (int)$courtId]);
            $stmt = $this->db->prepare('SELECT b.booking_id, b.status, b.start_time, b.end_time, '
                . 'p.payment_id, p.payment_method, p.status AS payment_status FROM bookings b '
                . 'LEFT JOIN booking_payments p ON p.booking_id = b.booking_id '
                . 'WHERE b.booking_id = :id FOR UPDATE');
            $stmt->execute(['id' => $id]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                $this->db->rollBack();
                $this->respond(404, false, 'Đơn đặt sân không tồn tại.');
            }
            if ((string)$row['status'] !== $expected) {
                $this->db->rollBack();
                $this->respond(409, false, 'Trạng thái booking đã thay đổi. Hãy tải lại dữ liệu.');
            }
            $allowed = $this->allowedActions($row);
            if (!in_array($next, $allowed, true)) {
                $this->db->rollBack();
                $this->respond(409, false, 'Chưa đến thời điểm hoặc không thể chuyển sang trạng thái này.');
            }
            $update = $this->db->prepare('UPDATE bookings SET status = :next '
                . 'WHERE booking_id = :id AND status = :expected');
            $update->execute(['next' => $next, 'id' => $id, 'expected' => $expected]);
            if ($update->rowCount() !== 1) {
                $this->db->rollBack();
                $this->respond(409, false, 'Trạng thái booking vừa thay đổi.');
            }
            require_once __DIR__ . '/../services/BookingFinance.php';
            BookingFinance::event($this->db, $id, isset($row['payment_id']) ? (int)$row['payment_id'] : null,
                'booking_status_changed', '0', $row['payment_method'] ?? null, (int)$_SESSION['user_id'],
                'status:' . $id . ':' . $next, ['previous_status' => $expected, 'status' => $next]);
            $this->db->commit();
            $this->respond(200, true, 'Đã cập nhật tiến độ sử dụng sân.', [
                'booking_id' => $id, 'status' => $next,
            ]);
        } catch (Throwable $error) {
            $this->fail($error);
        }
    }
}
