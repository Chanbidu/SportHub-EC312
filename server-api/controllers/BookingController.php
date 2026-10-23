<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';

final class BookingController
{
    private PDO $pdo;

    public function __construct()
    {
        date_default_timezone_set('Asia/Ho_Chi_Minh');
        $this->pdo = (new Database())->getConnection();
        $this->pdo->exec("SET time_zone = '+07:00'");
    }

    private function respond(bool $success, string $message, mixed $data = [], int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => $success, 'message' => $message, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    private function webhookAck(): never
    {
        http_response_code(200);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"success":true}';
        exit;
    }

    private function body(): array
    {
        $data = json_decode(file_get_contents('php://input'), true);
        return is_array($data) ? $data : [];
    }

    private function requireUser(): int
    {
        if (session_status() !== PHP_SESSION_ACTIVE) session_start();
        $userId = (int)($_SESSION['user_id'] ?? 0);
        if ($userId < 1) $this->respond(false, 'Vui lòng đăng nhập để tiếp tục.', [], 401);
        return $userId;
    }

    private function requireAdmin(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE) session_start();
        if (($_SESSION['role'] ?? '') !== 'admin') $this->respond(false, 'Bạn không có quyền thực hiện thao tác này.', [], 403);
    }

    private function expirePending(): void
    {
        $this->pdo->exec("UPDATE bookings SET status = 'expired' WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= NOW()");
        $this->pdo->exec("UPDATE booking_payments p JOIN bookings b ON b.booking_id = p.booking_id SET p.status = 'expired' WHERE p.status = 'pending' AND b.status = 'expired'");
    }

    public function getAreas(): never
    {
        $rows = $this->pdo->query("SELECT DISTINCT province, district FROM courts WHERE status = 'active' AND (province IS NOT NULL OR district IS NOT NULL) ORDER BY province, district")->fetchAll(PDO::FETCH_ASSOC);
        $this->respond(true, 'Danh sách khu vực.', $rows);
    }

    public function getAvailableCourts(): never
    {
        $this->expirePending();
        $params = [];
        $where = ["c.status = 'active'"];
        foreach (['province' => 'province', 'district' => 'district', 'court_type' => 'court_type'] as $input => $column) {
            $value = trim((string)($_GET[$input] ?? ''));
            if ($value !== '') { $where[] = "c.$column = :$input"; $params[$input] = $value; }
        }
        $search = trim((string)($_GET['search'] ?? ''));
        if ($search !== '') {
            $where[] = '(c.court_name LIKE :search_name OR c.address_line LIKE :search_address OR c.description LIKE :search_description)';
            $params['search_name'] = '%' . $search . '%';
            $params['search_address'] = '%' . $search . '%';
            $params['search_description'] = '%' . $search . '%';
        }
        $hasLocation = isset($_GET['latitude'], $_GET['longitude']) && is_numeric($_GET['latitude']) && is_numeric($_GET['longitude']);
        $lat = $hasLocation ? (float)$_GET['latitude'] : 0.0;
        $lng = $hasLocation ? (float)$_GET['longitude'] : 0.0;
        $radius = max(1, min(100, (float)($_GET['radius_km'] ?? 20)));
        $distanceSql = $hasLocation ? '(6371 * ACOS(LEAST(1, GREATEST(-1, COS(RADIANS(:lat_a_sel)) * COS(RADIANS(c.latitude)) * COS(RADIANS(c.longitude) - RADIANS(:lng_sel)) + SIN(RADIANS(:lat_b_sel)) * SIN(RADIANS(c.latitude))))))' : 'NULL';
        if ($hasLocation) {
            $params += ['lat_a_sel' => $lat, 'lng_sel' => $lng, 'lat_b_sel' => $lat];
            $where[] = 'c.latitude IS NOT NULL AND c.longitude IS NOT NULL';
            $where[] = '(6371 * ACOS(LEAST(1, GREATEST(-1, COS(RADIANS(:lat_a_filter)) * COS(RADIANS(c.latitude)) * COS(RADIANS(c.longitude) - RADIANS(:lng_filter)) + SIN(RADIANS(:lat_b_filter)) * SIN(RADIANS(c.latitude)))))) <= :radius';
            $params += ['lat_a_filter' => $lat, 'lng_filter' => $lng, 'lat_b_filter' => $lat];
            $params['radius'] = $radius;
        }
        $sql = "SELECT c.court_id, c.court_name, c.court_type, c.price_per_hour, c.address_line, c.district, c.province, c.latitude, c.longitude, c.image_url, c.description, $distanceSql AS distance_km FROM courts c WHERE " . implode(' AND ', $where) . ' ORDER BY ' . ($hasLocation ? 'distance_km, ' : '') . 'c.court_name';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $courts = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($courts as &$court) {
            $court['court_id'] = (int)$court['court_id'];
            $court['price_per_hour'] = (float)$court['price_per_hour'];
            $court['distance_km'] = $court['distance_km'] === null ? null : round((float)$court['distance_km'], 1);
        }
        $this->respond(true, 'Danh sách sân.', $courts);
    }

    public function getCourtDetails(): never
    {
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $stmt = $this->pdo->prepare("SELECT court_id, court_name, court_type, address_line, district, province, latitude, longitude, image_url, description, price_per_hour FROM courts WHERE court_id = ? AND status = 'active'");
        $stmt->execute([$courtId]);
        $court = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$court) $this->respond(false, 'Không tìm thấy sân.', [], 404);

        $hours = $this->pdo->prepare('SELECT day_of_week, opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id = ? ORDER BY day_of_week');
        $hours->execute([$courtId]);
        $images = $this->pdo->prepare('SELECT image_url FROM court_images WHERE court_id = ? ORDER BY sort_order, image_id');
        $images->execute([$courtId]);
        $court['court_id'] = (int)$court['court_id'];
        $court['price_per_hour'] = (float)$court['price_per_hour'];
        $court['images'] = $images->fetchAll(PDO::FETCH_COLUMN);
        if (!$court['images'] && $court['image_url']) $court['images'] = [$court['image_url']];
        $court['operating_hours'] = $hours->fetchAll(PDO::FETCH_ASSOC);
        $this->respond(true, 'Thông tin chi tiết sân.', $court);
    }

    public function getCourtSlots(): never
    {
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $date = (string)($_GET['date'] ?? '');
        $durationHours = filter_var($_GET['duration_hours'] ?? 1, FILTER_VALIDATE_INT);
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone('Asia/Ho_Chi_Minh'));
        if (!$courtId || !$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d') || $durationHours === false || $durationHours < 1 || $durationHours > 12) $this->respond(false, 'Ngày, sân hoặc thời lượng không hợp lệ.', [], 422);
        $courtStmt = $this->pdo->prepare("SELECT court_id FROM courts WHERE court_id = ? AND status = 'active'");
        $courtStmt->execute([$courtId]);
        if (!$courtStmt->fetchColumn()) $this->respond(false, 'Không tìm thấy sân.', [], 404);
        $this->expirePending();
        $schedule = $this->pdo->prepare('SELECT opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id = ? AND day_of_week = ?');
        $schedule->execute([$courtId, (int)$parsed->format('w')]);
        $hours = $schedule->fetch(PDO::FETCH_ASSOC);
        if (!$hours || (int)$hours['is_closed'] === 1) $this->respond(true, 'Sân nghỉ trong ngày đã chọn.', []);
        $start = new DateTimeImmutable($date . ' ' . $hours['opens_at'], new DateTimeZone('Asia/Ho_Chi_Minh'));
        $close = new DateTimeImmutable($date . ' ' . $hours['closes_at'], new DateTimeZone('Asia/Ho_Chi_Minh'));
        $bookings = $this->pdo->prepare("SELECT start_time, end_time FROM bookings WHERE court_id = ? AND status IN ('confirmed', 'checked_in', 'pending') AND (status <> 'pending' OR expires_at > NOW()) AND start_time < ? AND end_time > ?");
        $bookings->execute([$courtId, $close->format('Y-m-d H:i:s'), $start->format('Y-m-d H:i:s')]);
        $busy = $bookings->fetchAll(PDO::FETCH_ASSOC);
        $slots = [];
        while ($start->modify("+$durationHours hour") <= $close) {
            $end = $start->modify("+$durationHours hour");
            $available = $start > new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'));
            foreach ($busy as $booking) {
                if ($booking['start_time'] < $end->format('Y-m-d H:i:s') && $booking['end_time'] > $start->format('Y-m-d H:i:s')) { $available = false; break; }
            }
            $slots[] = ['start_time' => $start->format('Y-m-d H:i:s'), 'end_time' => $end->format('Y-m-d H:i:s'), 'duration_hours' => $durationHours, 'available' => $available];
            $start = $start->modify('+1 hour');
        }
        $this->respond(true, 'Khung giờ của sân.', $slots);
    }

    public function createBooking(): never
    {
        $userId = $this->requireUser();
        $body = $this->body();
        $courtId = (int)($body['court_id'] ?? 0);
        $date = (string)($body['date'] ?? '');
        $time = (string)($body['start_time'] ?? '');
        $durationHours = filter_var($body['duration_hours'] ?? 1, FILTER_VALIDATE_INT);
        $customerName = trim((string)($body['customer_name'] ?? ''));
        $customerEmail = trim((string)($body['customer_email'] ?? ''));
        $customerPhone = trim((string)($body['customer_phone'] ?? ''));
        $customerNote = trim((string)($body['customer_note'] ?? ''));
        if ($customerName !== '' && (mb_strlen($customerName) < 2 || mb_strlen($customerName) > 150)) $this->respond(false, 'Họ tên cần có từ 2 đến 150 ký tự.', [], 422);
        if ($customerEmail !== '' && (strlen($customerEmail) > 255 || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL))) $this->respond(false, 'Email liên hệ không hợp lệ.', [], 422);
        if (strlen($customerPhone) > 30 || mb_strlen($customerNote) > 1000) $this->respond(false, 'Thông tin liên hệ vượt quá độ dài cho phép.', [], 422);
        $slot = DateTimeImmutable::createFromFormat('!Y-m-d H:i', "$date $time", new DateTimeZone('Asia/Ho_Chi_Minh'));
        if (!$courtId || $durationHours === false || $durationHours < 1 || $durationHours > 12 || !$slot || $slot->format('Y-m-d H:i') !== "$date $time" || $slot <= new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'))) $this->respond(false, 'Sân, khung giờ hoặc thời lượng không hợp lệ.', [], 422);
        $end = $slot->modify("+$durationHours hour");
        if ($end->format('Y-m-d') !== $date) $this->respond(false, 'Khung giờ vượt quá ngày hoạt động.', [], 422);
        try {
            $this->pdo->beginTransaction();
            $this->expirePending();
            $courtStmt = $this->pdo->prepare("SELECT court_id, price_per_hour FROM courts WHERE court_id = ? AND status = 'active' FOR UPDATE");
            $courtStmt->execute([$courtId]);
            $court = $courtStmt->fetch(PDO::FETCH_ASSOC);
            if (!$court) { $this->pdo->rollBack(); $this->respond(false, 'Sân không còn hoạt động.', [], 404); }
            $schedule = $this->pdo->prepare('SELECT opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id = ? AND day_of_week = ?');
            $schedule->execute([$courtId, (int)$slot->format('w')]);
            $hours = $schedule->fetch(PDO::FETCH_ASSOC);
            if (!$hours || (int)$hours['is_closed'] || $slot->format('H:i:s') < $hours['opens_at'] || $end->format('H:i:s') > $hours['closes_at']) { $this->pdo->rollBack(); $this->respond(false, 'Sân không mở cửa trong khung giờ này.', [], 409); }
            $busy = $this->pdo->prepare("SELECT booking_id FROM bookings WHERE court_id = ? AND status IN ('confirmed', 'checked_in', 'pending') AND (status <> 'pending' OR expires_at > NOW()) AND start_time < ? AND end_time > ? LIMIT 1 FOR UPDATE");
            $busy->execute([$courtId, $end->format('Y-m-d H:i:s'), $slot->format('Y-m-d H:i:s')]);
            if ($busy->fetchColumn()) { $this->pdo->rollBack(); $this->respond(false, 'Khung giờ vừa được khách khác đặt. Vui lòng chọn giờ khác.', [], 409); }
            $insert = $this->pdo->prepare("INSERT INTO bookings (user_id, court_id, start_time, end_time, status, expires_at, customer_name, customer_email, customer_phone, customer_note) VALUES (?, ?, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 15 MINUTE), ?, ?, ?, ?)");
            $insert->execute([$userId, $courtId, $slot->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s'), $customerName ?: null, $customerEmail ?: null, $customerPhone ?: null, $customerNote ?: null]);
            $bookingId = (int)$this->pdo->lastInsertId();
            $code = 'ZS' . date('ymd') . strtoupper(bin2hex(random_bytes(4)));
            $amount = (float)$court['price_per_hour'] * $durationHours;
            $payment = $this->pdo->prepare("INSERT INTO booking_payments (booking_id, transfer_code, amount) VALUES (?, ?, ?)");
            $payment->execute([$bookingId, $code, $amount]);
            $this->pdo->commit();
            $bankAccount = getenv('SEPAY_BANK_ACCOUNT') ?: '';
            $bankCode = getenv('SEPAY_BANK_CODE') ?: '';
            $qr = $bankAccount !== '' && $bankCode !== '' ? 'https://vietqr.app/img?acc=' . rawurlencode($bankAccount) . '&bank=' . rawurlencode($bankCode) . '&amount=' . rawurlencode((string)(int)round($amount)) . '&des=' . rawurlencode($code) : null;
            $this->respond(true, 'Đã giữ khung giờ trong 15 phút. Hoàn tất chuyển khoản để xác nhận.', ['booking_id' => $bookingId, 'status' => 'pending', 'duration_hours' => $durationHours, 'amount' => $amount, 'transfer_code' => $code, 'expires_at' => date('Y-m-d H:i:s', time() + 900), 'bank_account' => $bankAccount, 'bank_code' => $bankCode, 'bank_name' => getenv('SEPAY_BANK_NAME') ?: '', 'account_holder' => getenv('SEPAY_ACCOUNT_HOLDER') ?: '', 'qr_url' => $qr], 201);
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            error_log('Booking creation failed: ' . $e->getMessage());
            $this->respond(false, 'Không thể giữ khung giờ lúc này. Vui lòng thử lại.', [], 500);
        }
    }

    public function getMyBookings(): never
    {
        $userId = $this->requireUser();
        $this->expirePending();
        $stmt = $this->pdo->prepare("SELECT b.booking_id, b.court_id, c.court_name, c.court_type, c.address_line, b.start_time, b.end_time, b.status, b.expires_at, p.amount, p.transfer_code, p.status AS payment_status, p.email_status FROM bookings b JOIN courts c ON c.court_id = b.court_id LEFT JOIN booking_payments p ON p.booking_id = b.booking_id WHERE b.user_id = ? ORDER BY b.start_time DESC");
        $stmt->execute([$userId]);
        $this->respond(true, 'Lịch đặt sân của bạn.', $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function cancelBooking(): never
    {
        $userId = $this->requireUser();
        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $stmt = $this->pdo->prepare("UPDATE bookings SET status = 'cancelled' WHERE booking_id = ? AND user_id = ? AND status = 'pending'");
        $stmt->execute([$bookingId, $userId]);
        if (!$stmt->rowCount()) $this->respond(false, 'Không tìm thấy booking đang chờ thanh toán hoặc booking không thể hủy.', [], 404);
        $this->pdo->prepare("UPDATE booking_payments SET status = 'expired' WHERE booking_id = ? AND status = 'pending'")->execute([$bookingId]);
        $this->respond(true, 'Đã hủy giữ chỗ.', ['booking_id' => $bookingId]);
    }

    public function getBookingPaymentStatus(): never
    {
        $userId = $this->requireUser();
        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $this->expirePending();
        $stmt = $this->pdo->prepare('SELECT b.booking_id, b.status AS booking_status, b.expires_at, p.status AS payment_status, p.email_status FROM bookings b JOIN booking_payments p ON p.booking_id = b.booking_id WHERE b.booking_id = ? AND b.user_id = ?');
        $stmt->execute([$bookingId, $userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) $this->respond(false, 'Không tìm thấy booking.', [], 404);
        $this->respond(true, 'Trạng thái booking.', $row);
    }

    public function getOwnerCourts(): never
    {
        $userId = $this->requireUser();
        $stmt = $this->pdo->prepare('SELECT * FROM courts WHERE owner_user_id = ? ORDER BY court_name');
        $stmt->execute([$userId]);
        $courts = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $hours = $this->pdo->prepare('SELECT day_of_week, opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id = ? ORDER BY day_of_week');
        foreach ($courts as &$court) { $hours->execute([(int)$court['court_id']]); $court['operating_hours'] = $hours->fetchAll(PDO::FETCH_ASSOC); }
        $this->respond(true, 'Sân do bạn quản lý.', $courts);
    }

    public function createCourtAsAdmin(): never
    {
        $this->requireAdmin();
        $data = $this->body();
        $required = ['owner_user_id', 'court_name', 'court_type', 'address_line', 'price_per_hour'];
        foreach ($required as $field) if (!isset($data[$field]) || trim((string)$data[$field]) === '') $this->respond(false, "Thiếu thông tin sân: $field", [], 422);
        if (!is_numeric($data['price_per_hour']) || (float)$data['price_per_hour'] <= 0) $this->respond(false, 'Giá thuê phải lớn hơn 0.', [], 422);
        if (isset($data['latitude']) && $data['latitude'] !== null && ($data['latitude'] < -90 || $data['latitude'] > 90)) $this->respond(false, 'Vĩ độ không hợp lệ.', [], 422);
        if (isset($data['longitude']) && ($data['longitude'] < -180 || $data['longitude'] > 180)) $this->respond(false, 'Kinh độ không hợp lệ.', [], 422);
        $stmt = $this->pdo->prepare('INSERT INTO courts (owner_user_id, court_name, court_type, address_line, district, province, latitude, longitude, image_url, description, price_per_hour) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([(int)$data['owner_user_id'], trim((string)$data['court_name']), trim((string)$data['court_type']), trim((string)$data['address_line']), $data['district'] ?? null, $data['province'] ?? null, $data['latitude'] ?? null, $data['longitude'] ?? null, $data['image_url'] ?? null, $data['description'] ?? null, (float)$data['price_per_hour']]);
        $this->respond(true, 'Đã tạo sân và gán chủ sân.', ['court_id' => (int)$this->pdo->lastInsertId()], 201);
    }

    public function assignCourtOwnerAsAdmin(): never
    {
        $this->requireAdmin();
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $ownerId = (int)($this->body()['owner_user_id'] ?? 0);
        if (!$courtId || !$ownerId) $this->respond(false, 'Mã sân hoặc chủ sân không hợp lệ.', [], 422);
        $stmt = $this->pdo->prepare('UPDATE courts SET owner_user_id = ? WHERE court_id = ?');
        $stmt->execute([$ownerId, $courtId]);
        if (!$stmt->rowCount()) $this->respond(false, 'Không tìm thấy sân hoặc chủ sân mới không tồn tại.', [], 404);
        $this->respond(true, 'Đã gán chủ sân.', ['court_id' => $courtId, 'owner_user_id' => $ownerId]);
    }

    public function updateOwnerCourt(): never
    {
        $userId = $this->requireUser();
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $data = $this->body();
        $fields = ['court_name', 'court_type', 'address_line', 'district', 'province', 'latitude', 'longitude', 'image_url', 'description', 'price_per_hour'];
        $updates = [];
        $values = [];
        foreach ($fields as $field) if (array_key_exists($field, $data)) { $updates[] = "$field = ?"; $values[] = $data[$field]; }
        if (!$updates) $this->respond(false, 'Không có trường thông tin để cập nhật.', [], 422);
        if (isset($data['latitude']) && ($data['latitude'] < -90 || $data['latitude'] > 90)) $this->respond(false, 'Vĩ độ không hợp lệ.', [], 422);
        if (isset($data['longitude']) && ($data['longitude'] < -180 || $data['longitude'] > 180)) $this->respond(false, 'Kinh độ không hợp lệ.', [], 422);
        if (isset($data['price_per_hour']) && (!is_numeric($data['price_per_hour']) || $data['price_per_hour'] <= 0)) $this->respond(false, 'Giá thuê phải lớn hơn 0.', [], 422);
        $values[] = $courtId; $values[] = $userId;
        $stmt = $this->pdo->prepare('UPDATE courts SET ' . implode(', ', $updates) . ' WHERE court_id = ? AND owner_user_id = ?');
        $stmt->execute($values);
        if (!$stmt->rowCount()) $this->respond(false, 'Không tìm thấy sân của bạn hoặc dữ liệu không thay đổi.', [], 404);
        $this->respond(true, 'Đã cập nhật thông tin sân.', ['court_id' => $courtId]);
    }

    public function updateOwnerHours(): never
    {
        $userId = $this->requireUser();
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $data = $this->body();
        $days = $data['operating_hours'] ?? null;
        if (!is_array($days) || count($days) !== 7) $this->respond(false, 'Cần gửi lịch cho đủ 7 ngày trong tuần.', [], 422);
        $owner = $this->pdo->prepare('SELECT court_id FROM courts WHERE court_id = ? AND owner_user_id = ?');
        $owner->execute([$courtId, $userId]);
        if (!$owner->fetchColumn()) $this->respond(false, 'Bạn không có quyền quản lý sân này.', [], 403);
        foreach ($days as $day) {
            $weekday = (int)($day['day_of_week'] ?? -1);
            $closed = !empty($day['is_closed']);
            if ($weekday < 0 || $weekday > 6 || (!$closed && (empty($day['opens_at']) || empty($day['closes_at']) || $day['closes_at'] <= $day['opens_at']))) $this->respond(false, 'Lịch hoạt động có ngày hoặc giờ không hợp lệ.', [], 422);
        }
        $this->pdo->beginTransaction();
        try {
            $upsert = $this->pdo->prepare('INSERT INTO court_operating_hours (court_id, day_of_week, opens_at, closes_at, is_closed) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE opens_at = VALUES(opens_at), closes_at = VALUES(closes_at), is_closed = VALUES(is_closed)');
            foreach ($days as $day) $upsert->execute([$courtId, (int)$day['day_of_week'], !empty($day['is_closed']) ? null : $day['opens_at'], !empty($day['is_closed']) ? null : $day['closes_at'], !empty($day['is_closed']) ? 1 : 0]);
            $this->pdo->commit();
            $this->respond(true, 'Đã cập nhật lịch hoạt động.', ['court_id' => $courtId]);
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            $this->respond(false, 'Không thể cập nhật lịch hoạt động.', [], 500);
        }
    }

    public function sepayWebhook(): never
    {
        $secret = (string)(getenv('SEPAY_WEBHOOK_SECRET') ?: '');
        $signature = (string)($_SERVER['HTTP_X_SEPAY_SIGNATURE'] ?? '');
        $timestamp = (int)($_SERVER['HTTP_X_SEPAY_TIMESTAMP'] ?? 0);
        $raw = file_get_contents('php://input');
        if ($secret === '' || abs(time() - $timestamp) > 300 || !hash_equals('sha256=' . hash_hmac('sha256', $timestamp . '.' . $raw, $secret), $signature)) $this->respond(false, 'Webhook signature không hợp lệ.', [], 401);
        $event = json_decode($raw, true);
        if (!is_array($event) || strtolower((string)($event['transferType'] ?? '')) !== 'in') $this->webhookAck();
        $transactionId = trim((string)($event['id'] ?? ''));
        $content = strtoupper(trim((string)($event['code'] ?? '') . ' ' . (string)($event['content'] ?? '')));
        $amount = (float)($event['transferAmount'] ?? 0);
        $expectedAccount = (string)(getenv('SEPAY_BANK_ACCOUNT') ?: '');
        if ($expectedAccount !== '' && (string)($event['accountNumber'] ?? '') !== $expectedAccount) $this->webhookAck();
        if ($transactionId === '' || $amount <= 0) $this->respond(false, 'Thiếu thông tin giao dịch.', [], 422);
        $existing = $this->pdo->prepare('SELECT payment_id, email_status, status FROM booking_payments WHERE sepay_transaction_id = ?');
        $existing->execute([$transactionId]);
        $seen = $existing->fetch(PDO::FETCH_ASSOC);
        if ($seen) {
            if ($seen['status'] === 'paid' && $seen['email_status'] !== 'sent') $this->sendReceipt((int)$seen['payment_id']);
            $this->webhookAck();
        }
        $paymentStmt = $this->pdo->prepare('SELECT p.*, b.user_id, b.status AS booking_status, b.expires_at, b.court_id, b.start_time, b.end_time FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id WHERE UPPER(?) LIKE CONCAT("%", p.transfer_code, "%") AND p.status = "pending" LIMIT 1');
        $paymentStmt->execute([$content]);
        $payment = $paymentStmt->fetch(PDO::FETCH_ASSOC);
        if (!$payment || abs((float)$payment['amount'] - $amount) > 0.5) $this->webhookAck();
        $late = $payment['booking_status'] !== 'pending' || !$payment['expires_at'] || strtotime($payment['expires_at']) <= time();
        $this->pdo->beginTransaction();
        try {
            $status = $late ? 'needs_review' : 'paid';
            $update = $this->pdo->prepare('UPDATE booking_payments SET status = ?, sepay_transaction_id = ?, transfer_reference = ?, paid_at = NOW() WHERE payment_id = ? AND status = "pending"');
            $update->execute([$status, $transactionId, (string)($event['referenceCode'] ?? ''), (int)$payment['payment_id']]);
            if (!$update->rowCount()) { $this->pdo->rollBack(); $this->webhookAck(); }
            if (!$late) $this->pdo->prepare("UPDATE bookings SET status = 'confirmed', expires_at = NULL WHERE booking_id = ? AND status = 'pending'")->execute([(int)$payment['booking_id']]);
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            error_log('SePay booking webhook failed: ' . $e->getMessage());
            $this->respond(false, 'Không thể cập nhật giao dịch.', [], 500);
        }
        if ($late) $this->sendLatePaymentNotice((int)$payment['payment_id']);
        else $this->sendReceipt((int)$payment['payment_id']);
        $this->webhookAck();
    }

    private function sendReceipt(int $paymentId): void
    {
        try {
            $stmt = $this->pdo->prepare("SELECT p.*, b.start_time, b.end_time, c.court_name, c.address_line, u.email, u.first_name, u.last_name FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id JOIN courts c ON c.court_id = b.court_id JOIN users u ON u.user_id = b.user_id WHERE p.payment_id = ? AND p.status = 'paid'");
            $stmt->execute([$paymentId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || empty($row['email'])) return;
            $mail = require __DIR__ . '/../services/mailer.php';
            $mail->addAddress($row['email'], trim($row['first_name'] . ' ' . $row['last_name']));
            $mail->isHTML(true);
            $mail->Subject = 'Xác nhận thanh toán và đặt sân SportHub';
            $mail->Body = '<h2>Đặt sân đã được xác nhận</h2><p>Thanh toán của bạn đã được hệ thống xác nhận.</p><p><b>Sân:</b> ' . htmlspecialchars($row['court_name']) . '<br><b>Địa chỉ:</b> ' . htmlspecialchars($row['address_line']) . '<br><b>Thời gian:</b> ' . htmlspecialchars($row['start_time']) . ' – ' . htmlspecialchars($row['end_time']) . '<br><b>Số tiền:</b> ' . number_format((float)$row['amount'], 0, ',', '.') . ' ₫<br><b>Mã chuyển khoản:</b> ' . htmlspecialchars($row['transfer_code']) . '</p>';
            $mail->AltBody = 'Đặt sân ' . $row['court_name'] . ' đã được xác nhận. Thời gian: ' . $row['start_time'] . '. Số tiền: ' . number_format((float)$row['amount'], 0, ',', '.') . ' VND.';
            $mail->send();
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'sent', email_error = NULL WHERE payment_id = ?")->execute([$paymentId]);
        } catch (Throwable $e) {
            error_log('Booking receipt email failed: ' . $e->getMessage());
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'failed', email_error = ? WHERE payment_id = ?")->execute([substr($e->getMessage(), 0, 2000), $paymentId]);
        }
    }

    private function sendLatePaymentNotice(int $paymentId): void
    {
        try {
            $stmt = $this->pdo->prepare('SELECT p.*, u.email, u.first_name, u.last_name FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id JOIN users u ON u.user_id = b.user_id WHERE p.payment_id = ?');
            $stmt->execute([$paymentId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || empty($row['email'])) return;
            $mail = require __DIR__ . '/../services/mailer.php';
            $mail->addAddress($row['email'], trim($row['first_name'] . ' ' . $row['last_name']));
            $mail->Subject = 'SportHub đã nhận thanh toán – cần xác nhận lịch sân';
            $mail->Body = 'SportHub đã nhận được khoản chuyển ' . number_format((float)$row['amount'], 0, ',', '.') . ' ₫ cho mã ' . htmlspecialchars($row['transfer_code']) . '. Khung giờ đã hết hạn nên đội ngũ cần kiểm tra và liên hệ xác nhận lịch hoặc hoàn tiền.';
            $mail->send();
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'sent', email_error = NULL WHERE payment_id = ?")->execute([$paymentId]);
        } catch (Throwable $e) {
            error_log('Late booking payment email failed: ' . $e->getMessage());
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'failed', email_error = ? WHERE payment_id = ?")->execute([substr($e->getMessage(), 0, 2000), $paymentId]);
        }
    }

    public function getAdminPayments(): never
    {
        $this->requireAdmin();
        $stmt = $this->pdo->query('SELECT p.payment_id, p.booking_id, p.transfer_code, p.amount, p.status, p.sepay_transaction_id, p.transfer_reference, p.paid_at, p.email_status, p.email_error, p.created_at, b.start_time, b.end_time, c.court_name, u.email FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id JOIN courts c ON c.court_id = b.court_id JOIN users u ON u.user_id = b.user_id ORDER BY p.created_at DESC LIMIT 250');
        $this->respond(true, 'Danh sách thanh toán đặt sân.', $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function retryReceiptEmail(): never
    {
        $this->requireAdmin();
        $paymentId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $this->sendReceipt($paymentId);
        $stmt = $this->pdo->prepare('SELECT email_status FROM booking_payments WHERE payment_id = ?');
        $stmt->execute([$paymentId]);
        $status = $stmt->fetchColumn();
        $this->respond($status === 'sent', $status === 'sent' ? 'Đã gửi lại email biên nhận.' : 'Không gửi được email. Kiểm tra cấu hình SMTP.', ['email_status' => $status], $status === 'sent' ? 200 : 502);
    }
}
