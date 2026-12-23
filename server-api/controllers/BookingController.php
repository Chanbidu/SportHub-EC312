<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/CourtPricing.php';
require_once __DIR__ . '/../services/BookingVnpay.php';
require_once __DIR__ . '/../services/BookingFinance.php';
require_once __DIR__ . '/../services/BookingEmailService.php';
require_once __DIR__ . '/../services/NotificationService.php';
require_once __DIR__ . '/../services/LoyaltyService.php';
require_once __DIR__ . '/../services/MailDelivery.php';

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
        $stmt = $this->pdo->prepare('SELECT is_banned, session_version FROM users WHERE user_id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            $this->respond(false, 'Tài khoản không tồn tại. Vui lòng đăng nhập lại.', [], 401);
        }
        if ((int)($row['is_banned'] ?? 0) === 1) {
            $this->respond(false, 'Tài khoản của bạn đã bị khóa.', [], 403);
        }
        if (isset($_SESSION['session_version']) && (string)$_SESSION['session_version'] !== ''
            && (string)$row['session_version'] !== (string)$_SESSION['session_version']) {
            $this->respond(false, 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.', [], 401);
        }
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

    public function csrf(): never
    {
        $this->requireUser();
        if (!isset($_SESSION['court_booking_csrf'])) $_SESSION['court_booking_csrf'] = bin2hex(random_bytes(32));
        header('Cache-Control: no-store');
        $methods = BookingVnpay::availability();
        $this->respond(true, 'Thông tin xác nhận đặt sân.', ['csrf_token' => $_SESSION['court_booking_csrf'],
            'refund_policy' => BookingFinance::policy(),
            'payment_methods' => $methods, 'vnpay_unavailable_reason' => $methods['vnpay'] ? null : 'Cổng thanh toán VNPay tạm thời chưa sẵn sàng. Bạn có thể chọn tiền mặt tại sân.']);
    }

    private function verifyBookingCsrf(): void
    {
        $token = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($token === '' || !isset($_SESSION['court_booking_csrf']) || !hash_equals($_SESSION['court_booking_csrf'], $token)) {
            $this->respond(false, 'Phiên xác nhận đã hết hạn. Vui lòng tải lại thông tin đặt sân.', [], 419);
        }
    }

    /** Schedule and overlap checks are repeated under the court lock at booking. */
    private function slotAvailable(int $courtId, DateTimeImmutable $start, DateTimeImmutable $end): bool
    {
        if ($start <= new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'))) return false;
        $schedule = $this->pdo->prepare('SELECT opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id = ? AND day_of_week = ?');
        $schedule->execute([$courtId, (int)$start->format('w')]);
        $hours = $schedule->fetch(PDO::FETCH_ASSOC);
        if (!$hours || (int)$hours['is_closed'] || !$hours['opens_at'] || !$hours['closes_at']) return false;
        $opens = new DateTimeImmutable($start->format('Y-m-d') . ' ' . $hours['opens_at'], $start->getTimezone());
        $closes = new DateTimeImmutable($start->format('Y-m-d') . ' ' . $hours['closes_at'], $start->getTimezone());
        if ($start < $opens || $end > $closes) return false;
        $busy = $this->pdo->prepare("SELECT booking_id FROM bookings WHERE court_id = ? AND status IN ('confirmed','checked_in','pending') AND (status <> 'pending' OR expires_at > NOW()) AND start_time < ? AND end_time > ? LIMIT 1" . ($this->pdo->inTransaction() ? ' FOR UPDATE' : ''));
        $busy->execute([$courtId, $end->format('Y-m-d H:i:s'), $start->format('Y-m-d H:i:s')]);
        return $busy->fetchColumn() === false;
    }

    public function getCourtQuote(): never
    {
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $date = is_string($_GET['date'] ?? null) ? $_GET['date'] : '';
        $time = is_string($_GET['start_time'] ?? null) ? $_GET['start_time'] : '';
        $duration = filter_var($_GET['duration_hours'] ?? 1, FILTER_VALIDATE_INT);
        $start = DateTimeImmutable::createFromFormat('!Y-m-d H:i', "$date $time", new DateTimeZone('Asia/Ho_Chi_Minh'));
        if ($courtId < 1 || !$start || $start->format('Y-m-d H:i') !== "$date $time" || $duration === false || $duration < 1 || $duration > 12) {
            $this->respond(false, 'Sân, ngày hoặc thời lượng không hợp lệ.', [], 422);
        }
        try {
            $quote = CourtPricing::quote($this->pdo, $courtId, $start, $duration);
            $quote['refund_policy'] = BookingFinance::policy();
            $quote['available'] = $this->slotAvailable($courtId, $start, $start->modify("+$duration hours"));
            $quote['payment_methods'] = BookingVnpay::availability();
            $quote['vnpay_unavailable_reason'] = $quote['payment_methods']['vnpay'] ? null : 'Cổng thanh toán VNPay tạm thời chưa sẵn sàng. Bạn có thể chọn tiền mặt tại sân.';
            header('Cache-Control: no-store');
            $this->respond(true, 'Báo giá đặt sân theo khung giờ.', $quote);
        } catch (InvalidArgumentException $e) {
            $this->respond(false, $e->getMessage(), [], 422);
        } catch (OutOfBoundsException $e) {
            $this->respond(false, $e->getMessage(), [], 404);
        } catch (Throwable $e) {
            error_log('Court quote failed: ' . get_class($e));
            $this->respond(false, 'Không thể tải báo giá lúc này.', [], 500);
        }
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
        if ($hasLocation && (!is_finite($lat) || !is_finite($lng) || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180)) {
            $this->respond(false, 'Tọa độ vị trí không hợp lệ.', [], 422);
        }
        $rawRadius = (float)($_GET['radius_km'] ?? 20);
        $radius = is_finite($rawRadius) ? max(1, min(100, $rawRadius)) : 20.0;
        $distanceSql = $hasLocation ? '(6371 * ACOS(LEAST(1, GREATEST(-1, COS(RADIANS(:lat_a_sel)) * COS(RADIANS(c.latitude)) * COS(RADIANS(c.longitude) - RADIANS(:lng_sel)) + SIN(RADIANS(:lat_b_sel)) * SIN(RADIANS(c.latitude))))))' : 'NULL';
        if ($hasLocation) {
            $params += ['lat_a_sel' => $lat, 'lng_sel' => $lng, 'lat_b_sel' => $lat];
            $where[] = 'c.latitude IS NOT NULL AND c.longitude IS NOT NULL';
            $where[] = '(6371 * ACOS(LEAST(1, GREATEST(-1, COS(RADIANS(:lat_a_filter)) * COS(RADIANS(c.latitude)) * COS(RADIANS(c.longitude) - RADIANS(:lng_filter)) + SIN(RADIANS(:lat_b_filter)) * SIN(RADIANS(c.latitude)))))) <= :radius';
            $params += ['lat_a_filter' => $lat, 'lng_filter' => $lng, 'lat_b_filter' => $lat];
            $params['radius'] = $radius;
        }
        $sql = "SELECT c.court_id, c.court_name, c.court_type, c.price_per_hour, c.address_line, c.district, c.province, c.latitude, c.longitude, c.image_url, c.description,
            LEAST(c.price_per_hour, COALESCE(pr.min_price, c.price_per_hour)) AS price_from,
            GREATEST(c.price_per_hour, COALESCE(pr.max_price, c.price_per_hour)) AS price_to,
            CASE WHEN pr.has_reference = 1 THEN 'reference' WHEN pr.min_price IS NOT NULL THEN 'configured' ELSE 'base' END AS pricing_basis,
            $distanceSql AS distance_km FROM courts c LEFT JOIN
            (SELECT court_id, MIN(price_per_hour) min_price, MAX(price_per_hour) max_price, MAX(source_type = 'reference') has_reference FROM court_pricing_rules WHERE is_active = 1 GROUP BY court_id) pr
            ON pr.court_id = c.court_id WHERE " . implode(' AND ', $where) . ' ORDER BY ' . ($hasLocation ? 'distance_km, ' : '') . 'c.court_name';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        $courts = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($courts as &$court) {
            $court['court_id'] = (int)$court['court_id'];
            $court['price_per_hour'] = (float)$court['price_per_hour'];
            $court['price_from'] = (float)$court['price_from'];
            $court['price_to'] = (float)$court['price_to'];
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
        $court['pricing_rules'] = CourtPricing::loadRules($this->pdo, $courtId);
        $rates = array_merge([$court['price_per_hour']], array_column($court['pricing_rules'], 'price_per_hour'));
        $court['price_from'] = (float)min($rates);
        $court['price_to'] = (float)max($rates);
        $court['pricing_basis'] = in_array('reference', array_column($court['pricing_rules'], 'source_type'), true) ? 'reference'
            : ($court['pricing_rules'] ? 'configured' : 'base');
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
        $priceStmt = $this->pdo->prepare('SELECT price_per_hour FROM courts WHERE court_id = ?');
        $priceStmt->execute([$courtId]);
        $basePrice = $priceStmt->fetchColumn();
        $priceRules = CourtPricing::loadRules($this->pdo, $courtId);
        $slots = [];
        while ($start->modify("+$durationHours hour") <= $close) {
            $end = $start->modify("+$durationHours hour");
            $available = $start > new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'));
            foreach ($busy as $booking) {
                if ($booking['start_time'] < $end->format('Y-m-d H:i:s') && $booking['end_time'] > $start->format('Y-m-d H:i:s')) { $available = false; break; }
            }
            $quote = CourtPricing::quoteWithRules($basePrice, $start, $durationHours, $priceRules);
            $slots[] = ['start_time' => $start->format('Y-m-d H:i:s'), 'end_time' => $end->format('Y-m-d H:i:s'), 'duration_hours' => $durationHours,
                'available' => $available, 'amount' => $quote['amount'], 'price_breakdown' => $quote['breakdown'], 'pricing_basis' => $quote['pricing_basis']];
            $start = $start->modify('+1 hour');
        }
        $this->respond(true, 'Khung giờ của sân.', $slots);
    }

    public function createBooking(): never
    {
        $userId = $this->requireUser();
        $body = $this->body();
        $method = $body['payment_method'] ?? 'bank_transfer';
        if (!is_string($method) || !in_array($method, ['cash', 'vnpay', 'bank_transfer'], true)) {
            $this->respond(false, 'Phương thức thanh toán không được hỗ trợ.', [], 422);
        }
        if ($method !== 'bank_transfer') $this->verifyBookingCsrf();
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
        $gatewayConfig = null;
        if ($method === 'vnpay') {
            try { $gatewayConfig = BookingVnpay::config(); }
            catch (Throwable) { $this->respond(false, 'VNPay Sandbox chưa sẵn sàng. Vui lòng chọn tiền mặt tại sân hoặc thử lại sau.', [], 503); }
        }
        try {
            // Expiration is independent of the court row lock. A confirmed cash
            // reservation never receives an expiry or a paid payment status.
            $this->expirePending();
            $this->pdo->beginTransaction();
            $courtStmt = $this->pdo->prepare("SELECT court_id, price_per_hour FROM courts WHERE court_id = ? AND status = 'active' FOR UPDATE");
            $courtStmt->execute([$courtId]);
            $court = $courtStmt->fetch(PDO::FETCH_ASSOC);
            if (!$court) { $this->pdo->rollBack(); $this->respond(false, 'Sân không còn hoạt động.', [], 404); }
            if (!$this->slotAvailable($courtId, $slot, $end)) {
                $this->pdo->rollBack();
                $this->respond(false, 'Khung giờ không còn trống hoặc nằm ngoài giờ hoạt động. Vui lòng chọn giờ khác.', [], 409);
            }
            $quote = CourtPricing::quote($this->pdo, $courtId, $slot, $durationHours);
            $amount = $quote['amount'];
            if (array_key_exists('quoted_amount', $body)
                && (!is_numeric($body['quoted_amount']) || (float)$body['quoted_amount'] !== (float)$amount)) {
                $this->pdo->rollBack();
                $this->respond(false, 'Giá khung giờ đã thay đổi. Vui lòng kiểm tra báo giá mới trước khi xác nhận.', ['quote' => $quote], 409);
            }
            $status = $method === 'cash' ? 'confirmed' : 'pending';
            $expiresAt = $method === 'cash' ? null : (new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->modify('+15 minutes');
            $policy = BookingFinance::policy();
            $insert = $this->pdo->prepare('INSERT INTO bookings (user_id, court_id, start_time, end_time, status, expires_at, customer_name, customer_email, customer_phone, customer_note, quoted_amount, pricing_snapshot, refund_policy_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $insert->execute([$userId, $courtId, $slot->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s'), $status, $expiresAt?->format('Y-m-d H:i:s'),
                $customerName ?: null, $customerEmail ?: null, $customerPhone ?: null, $customerNote ?: null, $amount, json_encode($quote, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), json_encode($policy, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
            $bookingId = (int)$this->pdo->lastInsertId();
            $code = 'ZS' . date('ymd') . strtoupper(bin2hex(random_bytes(4)));
            $request = $method === 'vnpay' ? BookingVnpay::createRequest($gatewayConfig, $bookingId, (string)$amount, $expiresAt) : null;
            $paymentStatus = $method === 'cash' ? 'unpaid' : 'pending';
            $payment = $this->pdo->prepare('INSERT INTO booking_payments (booking_id, transfer_code, amount, payment_method, vnp_txn_ref, status) VALUES (?, ?, ?, ?, ?, ?)');
            $payment->execute([$bookingId, $code, $amount, $method, $request['reference'] ?? null, $paymentStatus]);
            $this->pdo->commit();
            $this->afterBookingCreated($bookingId, $userId, $courtId, $method, $slot->format('Y-m-d H:i'), (float)$amount);
            $response = ['booking_id' => $bookingId, 'status' => $status, 'payment_status' => $paymentStatus, 'payment_method' => $method, 'refund_policy' => $policy,
                'duration_hours' => $durationHours, 'amount' => $amount, 'transfer_code' => $code, 'expires_at' => $expiresAt?->format('Y-m-d H:i:s'),
                'price_breakdown' => $quote['breakdown'], 'pricing_basis' => $quote['pricing_basis']];
            if ($method === 'cash') $this->respond(true, 'Đặt sân thành công. Bạn thanh toán tiền mặt tại sân theo lịch đã xác nhận.', $response, 201);
            if ($method === 'vnpay') $this->respond(true, 'Đã giữ khung giờ. Tiếp tục thanh toán qua VNPay Sandbox.', $response + ['payment_url' => $request['payment_url']], 201);
            $bankAccount = getenv('SEPAY_BANK_ACCOUNT') ?: '';
            $bankCode = getenv('SEPAY_BANK_CODE') ?: '';
            $qr = $bankAccount !== '' && $bankCode !== '' ? 'https://vietqr.app/img?acc=' . rawurlencode($bankAccount) . '&bank=' . rawurlencode($bankCode) . '&amount=' . rawurlencode((string)(int)round($amount)) . '&des=' . rawurlencode($code) : null;
            $this->respond(true, 'Đã giữ khung giờ trong 15 phút. Hoàn tất chuyển khoản để xác nhận.', $response + ['bank_account' => $bankAccount, 'bank_code' => $bankCode, 'bank_name' => getenv('SEPAY_BANK_NAME') ?: '', 'account_holder' => getenv('SEPAY_ACCOUNT_HOLDER') ?: '', 'qr_url' => $qr], 201);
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
        $stmt = $this->pdo->prepare(
            "SELECT b.booking_id, b.court_id, c.court_name, c.court_type, c.address_line, c.image_url,
                    b.start_time, b.end_time, b.status, b.expires_at, b.quoted_amount, b.created_at,
                    p.amount, p.transfer_code, p.payment_method, p.status AS payment_status, p.paid_at, p.email_status,
                    COALESCE(rf.refunded_amount, 0) AS refunded_amount,
                    COALESCE(rf.refund_count, 0) AS refund_count,
                    rf.direct_refund_reference AS direct_refund_reference,
                    rr.request_id AS refund_request_id,
                    rr.status AS refund_request_status,
                    rr.requested_amount AS refund_requested_amount,
                    rr.customer_confirm_status AS refund_confirm_status,
                    rr.refund_reference AS refund_reference,
                    rr.admin_note AS refund_admin_note
             FROM bookings b
             JOIN courts c ON c.court_id = b.court_id
             LEFT JOIN booking_payments p ON p.booking_id = b.booking_id
             LEFT JOIN (
                 SELECT booking_id,
                        COALESCE(SUM(amount), 0) AS refunded_amount,
                        COUNT(*) AS refund_count,
                        MAX(refund_reference) AS direct_refund_reference
                 FROM booking_refunds
                 WHERE status IN ('completed', 'demo_completed')
                 GROUP BY booking_id
             ) rf ON rf.booking_id = b.booking_id
             LEFT JOIN (
                 SELECT r1.*
                 FROM booking_refund_requests r1
                 INNER JOIN (
                     SELECT booking_id, MAX(request_id) AS max_id
                     FROM booking_refund_requests
                     GROUP BY booking_id
                 ) r2 ON r2.max_id = r1.request_id
             ) rr ON rr.booking_id = b.booking_id AND rr.user_id = b.user_id
             WHERE b.user_id = ?
             ORDER BY b.start_time DESC, b.booking_id DESC"
        );
        $stmt->execute([$userId]);
        $this->respond(true, 'Lịch đặt sân của bạn.', $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function cancelBooking(): never
    {
        $userId = $this->requireUser();
        $this->verifyBookingCsrf();
        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $body = $this->body();
        $reason = $body['reason'] ?? '';
        if (!is_string($reason) || mb_strlen($reason) > 1000) $this->respond(false, 'Lý do hủy không hợp lệ.', [], 422);
        try { $result = BookingFinance::cancel($this->pdo, $bookingId, $userId, false, trim($reason)); }
        catch (BookingFinanceException $e) { $this->respond(false, $e->getMessage(), [], $e->httpStatus); }
        catch (Throwable $e) { error_log('Booking cancel: ' . get_class($e)); $this->respond(false, 'Không thể hủy booking.', [], 500); }
        $this->respond(true, 'Đã hủy booking. Hệ thống chưa thực hiện hoàn tiền; khoản hoàn phải được xử lý riêng theo chính sách.', $result);
    }

    public function getBookingPaymentStatus(): never
    {
        $userId = $this->requireUser();
        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $this->expirePending();
        $stmt = $this->pdo->prepare('SELECT b.booking_id, b.status AS booking_status, b.expires_at, p.amount, p.payment_method, p.status AS payment_status, p.email_status FROM bookings b JOIN booking_payments p ON p.booking_id = b.booking_id WHERE b.booking_id = ? AND b.user_id = ?');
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
        if (isset($data['latitude']) && $data['latitude'] !== null && (!is_numeric($data['latitude']) || !is_finite((float)$data['latitude']) || (float)$data['latitude'] < -90 || (float)$data['latitude'] > 90)) $this->respond(false, 'Vĩ độ không hợp lệ.', [], 422);
        if (isset($data['longitude']) && $data['longitude'] !== null && (!is_numeric($data['longitude']) || !is_finite((float)$data['longitude']) || (float)$data['longitude'] < -180 || (float)$data['longitude'] > 180)) $this->respond(false, 'Kinh độ không hợp lệ.', [], 422);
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
        if ($courtId <= 0) $this->respond(false, 'Mã sân không hợp lệ.', [], 422);
        $data = $this->body();
        $fields = ['court_name', 'court_type', 'address_line', 'district', 'province', 'latitude', 'longitude', 'image_url', 'description', 'price_per_hour'];
        $requiredStrings = ['court_name', 'court_type', 'address_line'];
        $updates = [];
        $values = [];
        foreach ($fields as $field) {
            if (!array_key_exists($field, $data)) continue;
            $val = $data[$field];
            if (in_array($field, $requiredStrings, true)) {
                if (!is_string($val) || trim($val) === '') {
                    $this->respond(false, 'Tên sân, loại sân và địa chỉ không được để trống.', [], 422);
                }
                $val = trim($val);
            } elseif ($field === 'image_url') {
                if ($val === '' || $val === null) {
                    $val = null;
                } else {
                    if (!is_string($val)) $this->respond(false, 'URL hình ảnh không hợp lệ.', [], 422);
                    $val = trim($val);
                    $validRelative = preg_match('#^/(?:courts|uploads)/[A-Za-z0-9._/-]+$#D', $val) === 1 && !str_contains($val, '..');
                    $validAbsolute = filter_var($val, FILTER_VALIDATE_URL) !== false
                        && in_array(strtolower((string)parse_url($val, PHP_URL_SCHEME)), ['http', 'https'], true);
                    if (strlen($val) > 500 || (!$validRelative && !$validAbsolute)) {
                        $this->respond(false, 'URL hình ảnh phải bắt đầu bằng http://, https:// hoặc đường dẫn /courts/, /uploads/.', [], 422);
                    }
                }
            } elseif ($field === 'latitude') {
                if ($val === '' || $val === null) {
                    $val = null;
                } elseif (!is_numeric($val) || !is_finite((float)$val) || (float)$val < -90 || (float)$val > 90) {
                    $this->respond(false, 'Vĩ độ không hợp lệ.', [], 422);
                } else {
                    $val = (float)$val;
                }
            } elseif ($field === 'longitude') {
                if ($val === '' || $val === null) {
                    $val = null;
                } elseif (!is_numeric($val) || !is_finite((float)$val) || (float)$val < -180 || (float)$val > 180) {
                    $this->respond(false, 'Kinh độ không hợp lệ.', [], 422);
                } else {
                    $val = (float)$val;
                }
            } elseif ($field === 'price_per_hour') {
                if (!is_numeric($val) || !is_finite((float)$val) || round((float)$val, 2) < 1 || (float)$val > 99999999.99) {
                    $this->respond(false, 'Giá thuê phải lớn hơn 0 và không vượt quá 99.999.999,99 đồng/giờ.', [], 422);
                }
                $val = round((float)$val, 2);
            } elseif (is_string($val)) {
                $val = trim($val);
                if ($val === '') $val = null;
            }
            $updates[] = "$field = ?";
            $values[] = $val;
        }
        if (!$updates) $this->respond(false, 'Không có trường thông tin để cập nhật.', [], 422);
        $existsStmt = $this->pdo->prepare('SELECT court_id FROM courts WHERE court_id = ? AND owner_user_id = ? LIMIT 1');
        $existsStmt->execute([$courtId, $userId]);
        if (!$existsStmt->fetchColumn()) {
            $this->respond(false, 'Không tìm thấy sân của bạn.', [], 404);
        }
        $values[] = $courtId; $values[] = $userId;
        $stmt = $this->pdo->prepare('UPDATE courts SET ' . implode(', ', $updates) . ' WHERE court_id = ? AND owner_user_id = ?');
        $stmt->execute($values);
        $this->respond(true, 'Đã cập nhật thông tin sân.', ['court_id' => $courtId]);
    }

    public function updateOwnerHours(): never
    {
        $userId = $this->requireUser();
        $courtId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        $data = $this->body();
        $days = $data['operating_hours'] ?? null;
        if (!is_array($days) || count($days) !== 7) $this->respond(false, 'Cần gửi lịch cho đủ 7 ngày trong tuần.', [], 422);
        $normalized = [];
        foreach ($days as $day) {
            if (!is_array($day)) $this->respond(false, 'Lịch hoạt động không hợp lệ.', [], 422);
            $weekday = filter_var($day['day_of_week'] ?? null, FILTER_VALIDATE_INT);
            $closed = in_array($day['is_closed'] ?? false, [true, 1, '1'], true);
            $open = is_string($day['opens_at'] ?? null) ? $day['opens_at'] : '';
            $close = is_string($day['closes_at'] ?? null) ? $day['closes_at'] : '';
            if ($weekday === false || $weekday === null || $weekday < 0 || $weekday > 6 || isset($normalized[$weekday])
                || (!$closed && (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/D', $open)
                    || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/D', $close)
                    || substr($close, 0, 5) <= substr($open, 0, 5)))) {
                $this->respond(false, 'Lịch hoạt động có ngày trùng hoặc giờ không hợp lệ.', [], 422);
            }
            $normalized[$weekday] = ['is_closed' => $closed, 'opens_at' => $closed ? null : substr($open, 0, 5) . ':00',
                'closes_at' => $closed ? null : substr($close, 0, 5) . ':00'];
        }
        $this->pdo->beginTransaction();
        try {
            $owner = $this->pdo->prepare('SELECT court_id FROM courts WHERE court_id = ? AND owner_user_id = ? FOR UPDATE');
            $owner->execute([$courtId, $userId]);
            if (!$owner->fetchColumn()) { $this->pdo->rollBack(); $this->respond(false, 'Bạn không có quyền quản lý sân này.', [], 403); }
            $future = $this->pdo->prepare("SELECT booking_id,start_time,end_time FROM bookings WHERE court_id = ? AND end_time > NOW()
                AND status IN ('confirmed','checked_in','pending') AND (status <> 'pending' OR (expires_at IS NOT NULL AND expires_at > NOW())) FOR UPDATE");
            $future->execute([$courtId]);
            foreach ($future->fetchAll(PDO::FETCH_ASSOC) as $booking) {
                $start = strtotime($booking['start_time']); $end = strtotime($booking['end_time']);
                $schedule = $normalized[(int)date('w', $start)];
                if ($schedule['is_closed'] || date('H:i:s', $start) < $schedule['opens_at'] || date('H:i:s', $end) > $schedule['closes_at']
                    || date('Y-m-d', $start) !== date('Y-m-d', $end)) {
                    $this->pdo->rollBack();
                    $this->respond(false, 'Lịch mới xung đột với lượt đặt sân #' . (int)$booking['booking_id'] . '. Vui lòng giữ giờ đã đặt hoặc xử lý lượt đặt trước.', [], 409);
                }
            }
            $upsert = $this->pdo->prepare('INSERT INTO court_operating_hours (court_id, day_of_week, opens_at, closes_at, is_closed) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE opens_at = VALUES(opens_at), closes_at = VALUES(closes_at), is_closed = VALUES(is_closed)');
            foreach ($normalized as $weekday => $day) $upsert->execute([$courtId, $weekday, $day['opens_at'], $day['closes_at'], $day['is_closed'] ? 1 : 0]);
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
        $existing = $this->pdo->prepare("SELECT payment_id, email_status, status FROM booking_payments WHERE sepay_transaction_id = ? AND payment_method = 'bank_transfer'");
        $existing->execute([$transactionId]);
        $seen = $existing->fetch(PDO::FETCH_ASSOC);
        if ($seen) {
            if ($seen['status'] === 'paid' && $seen['email_status'] !== 'sent') $this->sendReceipt((int)$seen['payment_id']);
            $this->webhookAck();
        }
        $this->pdo->beginTransaction();
        $paymentId = 0;
        $needsReview = false;
        try {
            $paymentStmt = $this->pdo->prepare(
                'SELECT p.*, b.user_id, b.status AS booking_status, b.expires_at, b.court_id, b.start_time, b.end_time
                 FROM booking_payments p
                 JOIN bookings b ON b.booking_id = p.booking_id
                 WHERE UPPER(?) LIKE CONCAT("%", p.transfer_code, "%")
                   AND p.status IN ("pending", "expired")
                   AND p.payment_method = "bank_transfer"
                 ORDER BY p.payment_id DESC
                 LIMIT 1
                 FOR UPDATE'
            );
            $paymentStmt->execute([$content]);
            $payment = $paymentStmt->fetch(PDO::FETCH_ASSOC);
            if (!$payment) {
                $this->pdo->rollBack();
                $this->webhookAck();
            }
            $paymentId = (int)$payment['payment_id'];
            $bookingId = (int)$payment['booking_id'];
            $amountMismatch = abs((float)$payment['amount'] - $amount) > 0.5;
            $late = $payment['status'] !== 'pending'
                || $payment['booking_status'] !== 'pending'
                || !$payment['expires_at']
                || strtotime((string)$payment['expires_at']) <= time();

            $overlap = false;
            if (!$late && !$amountMismatch) {
                $this->pdo->prepare('SELECT court_id FROM courts WHERE court_id = ? FOR UPDATE')->execute([(int)$payment['court_id']]);
                $overlapStmt = $this->pdo->prepare(
                    "SELECT COUNT(*) FROM bookings
                     WHERE court_id = ? AND booking_id <> ?
                       AND start_time < ? AND end_time > ?
                       AND status IN ('confirmed', 'checked_in')"
                );
                $overlapStmt->execute([(int)$payment['court_id'], $bookingId, $payment['end_time'], $payment['start_time']]);
                $overlap = (int)$overlapStmt->fetchColumn() > 0;
            }

            $needsReview = $late || $amountMismatch || $overlap;
            $status = $needsReview ? 'needs_review' : 'paid';
            $update = $this->pdo->prepare(
                'UPDATE booking_payments
                 SET status = ?, sepay_transaction_id = ?, transfer_reference = ?, paid_at = NOW()
                 WHERE payment_id = ? AND status IN ("pending", "expired")'
            );
            $update->execute([$status, $transactionId, (string)($event['referenceCode'] ?? ''), $paymentId]);
            if (!$update->rowCount()) {
                $this->pdo->rollBack();
                $this->webhookAck();
            }
            BookingFinance::event(
                $this->pdo,
                $bookingId,
                $paymentId,
                'payment_received',
                number_format($amount, 2, '.', ''),
                'bank_transfer',
                null,
                'received:' . $paymentId,
                [
                    'verified' => true,
                    'gateway' => 'sepay',
                    'transaction_id' => $transactionId,
                    'needs_review' => $needsReview,
                    'late' => $late,
                    'amount_mismatch' => $amountMismatch,
                    'overlap' => $overlap,
                ]
            );
            if (!$needsReview) {
                $confirmStmt = $this->pdo->prepare("UPDATE bookings SET status = 'confirmed', expires_at = NULL WHERE booking_id = ? AND status = 'pending'");
                $confirmStmt->execute([$bookingId]);
                if (!$confirmStmt->rowCount()) {
                    $needsReview = true;
                    $this->pdo->prepare("UPDATE booking_payments SET status = 'needs_review' WHERE payment_id = ?")->execute([$paymentId]);
                }
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            error_log('SePay booking webhook failed: ' . $e->getMessage());
            $this->respond(false, 'Không thể cập nhật giao dịch.', [], 500);
        }
        if ($needsReview) {
            $this->sendLatePaymentNotice($paymentId);
            NotificationService::notifyFromHook(
                $this->pdo,
                (int)$payment['user_id'],
                'payment',
                "Thanh toán chuyển khoản booking #{$bookingId} cần đối soát",
                $late
                    ? 'SportHub đã nhận tiền chuyển khoản nhưng khung giờ giữ chỗ đã hết hạn. CSKH sẽ liên hệ hỗ trợ bạn.'
                    : 'SportHub đã nhận tiền chuyển khoản và cần đối soát trước khi xác nhận lịch sân. CSKH sẽ liên hệ hỗ trợ bạn.',
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
        } else {
            LoyaltyService::syncUser($this->pdo, (int)$payment['user_id']);
            $this->sendReceipt($paymentId);
            NotificationService::notifyFromHook(
                $this->pdo,
                (int)$payment['user_id'],
                'payment',
                "Đặt sân #{$bookingId} đã xác nhận thanh toán",
                'Chuyển khoản của bạn đã được xác nhận thành công. Lịch đặt sân đã sẵn sàng!',
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
        }
        $this->webhookAck();
    }

    private function sendReceipt(int $paymentId): void
    {
        try {
            $stmt = $this->pdo->prepare("SELECT p.*, b.start_time, b.end_time, c.court_name, c.address_line, u.email, u.first_name, u.last_name FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id JOIN courts c ON c.court_id = b.court_id JOIN users u ON u.user_id = b.user_id WHERE p.payment_id = ? AND p.status = 'paid'");
            $stmt->execute([$paymentId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || empty($row['email'])) return;
            $subject = 'Xác nhận thanh toán và đặt sân SportHub';
            $body = '<h2>Đặt sân đã được xác nhận</h2><p>Thanh toán của bạn đã được hệ thống xác nhận.</p><p><b>Sân:</b> ' . htmlspecialchars($row['court_name']) . '<br><b>Địa chỉ:</b> ' . htmlspecialchars($row['address_line']) . '<br><b>Thời gian:</b> ' . htmlspecialchars($row['start_time']) . ' – ' . htmlspecialchars($row['end_time']) . '<br><b>Số tiền:</b> ' . number_format((float)$row['amount'], 0, ',', '.') . ' ₫<br><b>Mã chuyển khoản:</b> ' . htmlspecialchars($row['transfer_code']) . '</p>';
            $altBody = 'Đặt sân ' . $row['court_name'] . ' đã được xác nhận. Thời gian: ' . $row['start_time'] . '. Số tiền: ' . number_format((float)$row['amount'], 0, ',', '.') . ' VND.';
            $result = MailDelivery::send($row['email'], $subject, $body, trim($row['first_name'] . ' ' . $row['last_name']), $altBody);
            if (!$result['sent']) {
                throw new RuntimeException($result['fallback_error'] ?? $result['primary_error'] ?? 'Unable to send booking receipt email.');
            }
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
            $subject = 'SportHub đã nhận thanh toán – cần xác nhận lịch sân';
            $body = 'SportHub đã nhận được khoản chuyển ' . number_format((float)$row['amount'], 0, ',', '.') . ' ₫ cho mã ' . htmlspecialchars($row['transfer_code']) . '. Khung giờ đã hết hạn nên đội ngũ cần kiểm tra và liên hệ xác nhận lịch hoặc hoàn tiền.';
            $result = MailDelivery::send($row['email'], $subject, $body, trim($row['first_name'] . ' ' . $row['last_name']));
            if (!$result['sent']) {
                throw new RuntimeException($result['fallback_error'] ?? $result['primary_error'] ?? 'Unable to send late payment notice email.');
            }
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'sent', email_error = NULL WHERE payment_id = ?")->execute([$paymentId]);
        } catch (Throwable $e) {
            error_log('Late booking payment email failed: ' . $e->getMessage());
            $this->pdo->prepare("UPDATE booking_payments SET email_status = 'failed', email_error = ? WHERE payment_id = ?")->execute([substr($e->getMessage(), 0, 2000), $paymentId]);
        }
    }

    private function afterBookingCreated(int $bookingId, int $userId, int $courtId, string $method, string $startLabel, float $amount): void
    {
        try {
            $phoneStmt = $this->pdo->prepare('SELECT customer_phone FROM bookings WHERE booking_id = ? LIMIT 1');
            $phoneStmt->execute([$bookingId]);
            $customerPhone = trim((string)($phoneStmt->fetchColumn() ?: ''));
            if ($customerPhone !== '') {
                $this->pdo->prepare("UPDATE users SET phone_number = ? WHERE user_id = ? AND (phone_number IS NULL OR phone_number = '')")
                    ->execute([$customerPhone, $userId]);
            }
        } catch (Throwable) {
            // Non-blocking phone backfill.
        }
        $amountText = number_format($amount, 0, ',', '.') . ' ₫';
        if ($method === 'cash') {
            BookingEmailService::sendCashBookingConfirmation($this->pdo, $bookingId);
            NotificationService::notifyFromHook(
                $this->pdo,
                $userId,
                'booking',
                "Đặt sân #{$bookingId} thành công",
                "Lịch sân khung giờ {$startLabel} đã được xác nhận. Bạn thanh toán {$amountText} bằng tiền mặt tại sân.",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
        } else {
            NotificationService::notifyFromHook(
                $this->pdo,
                $userId,
                'booking',
                "Đã giữ chỗ booking #{$bookingId} trong 15 phút",
                "Vui lòng hoàn tất thanh toán {$amountText} cho khung giờ {$startLabel} để xác nhận lịch sân.",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
        }

        if (PHP_SAPI === 'cli' && getenv('ALLOW_CLI_NOTIFICATIONS') !== '1') {
            return;
        }
        try {
            $stmt = $this->pdo->prepare('SELECT owner_user_id, court_name FROM courts WHERE court_id = ? LIMIT 1');
            $stmt->execute([$courtId]);
            $courtRow = $stmt->fetch(PDO::FETCH_ASSOC);
            $ownerId = (int)($courtRow['owner_user_id'] ?? 0);
            if ($ownerId > 0 && $ownerId !== $userId) {
                $courtName = (string)($courtRow['court_name'] ?? ('Sân #' . $courtId));
                NotificationService::notifyFromHook(
                    $this->pdo,
                    $ownerId,
                    'booking',
                    "Có lượt đặt sân mới #{$bookingId}",
                    "{$courtName} có lượt đặt khung giờ {$startLabel} ({$amountText}).",
                    '/owner/courts',
                    'booking',
                    $bookingId
                );
            }
        } catch (Throwable) {
            // Non-blocking notification.
        }
    }

    private function ensureOwnerCsrf(): string
    {
        if (empty($_SESSION['owner_bookings_csrf'])) {
            $_SESSION['owner_bookings_csrf'] = bin2hex(random_bytes(32));
        }
        return (string)$_SESSION['owner_bookings_csrf'];
    }

    private function verifyOwnerCsrf(): void
    {
        $expected = (string)($_SESSION['owner_bookings_csrf'] ?? '');
        $provided = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            $this->respond(false, 'Phiên xác thực đã hết hạn. Vui lòng tải lại trang quản lý sân.', [], 419);
        }
    }

    /**
     * GET /api/owner/bookings
     * Returns booking list, KPI summary, and per-court revenue for the authenticated court owner.
     */
    public function getOwnerBookings(): never
    {
        require_once __DIR__ . '/../middleware/auth.php';
        $actor = requireAuth();
        $ownerId = (int)$actor['user_id'];
        $this->expirePending();

        $courtStmt = $this->pdo->prepare('SELECT court_id, court_name, court_type FROM courts WHERE owner_user_id = ? ORDER BY court_name');
        $courtStmt->execute([$ownerId]);
        $ownedCourts = $courtStmt->fetchAll(PDO::FETCH_ASSOC);
        $ownedIds = array_map(static fn($r) => (int)$r['court_id'], $ownedCourts);

        header('Cache-Control: no-store');
        $csrf = $this->ensureOwnerCsrf();

        if (empty($ownedIds)) {
            $this->respond(true, 'Chưa có sân nào được gán cho tài khoản của bạn.', [
                'csrf_token' => $csrf,
                'summary' => [
                    'total_bookings' => 0,
                    'today_bookings' => 0,
                    'upcoming_bookings' => 0,
                    'completed_bookings' => 0,
                    'cancelled_bookings' => 0,
                    'paid_revenue' => 0.0,
                    'cash_refunded' => 0.0,
                    'net_revenue' => 0.0,
                    'unpaid_cash_expected' => 0.0,
                ],
                'revenue_by_court' => [],
                'bookings' => [],
                'pagination' => ['page' => 1, 'limit' => 15, 'total' => 0, 'total_pages' => 1],
            ]);
        }

        $filterCourtId = filter_var($_GET['court_id'] ?? null, FILTER_VALIDATE_INT) ?: 0;
        if ($filterCourtId > 0 && !in_array($filterCourtId, $ownedIds, true)) {
            $this->respond(false, 'Sân được chọn không thuộc quyền quản lý của bạn.', [], 403);
        }

        $validStatuses = ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show', 'expired'];
        $status = trim((string)($_GET['status'] ?? ''));
        if ($status !== '' && !in_array($status, $validStatuses, true)) {
            $this->respond(false, 'Trạng thái lọc không hợp lệ.', [], 422);
        }

        $dateFrom = trim((string)($_GET['date_from'] ?? ''));
        $dateTo = trim((string)($_GET['date_to'] ?? ''));
        if ($dateFrom !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
            $this->respond(false, 'Ngày bắt đầu không hợp lệ (YYYY-MM-DD).', [], 422);
        }
        if ($dateTo !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
            $this->respond(false, 'Ngày kết thúc không hợp lệ (YYYY-MM-DD).', [], 422);
        }
        $search = trim((string)($_GET['search'] ?? ''));
        if (mb_strlen($search, 'UTF-8') > 120) {
            $this->respond(false, 'Từ khóa tìm kiếm quá dài.', [], 422);
        }

        $page = max(1, (int)(filter_var($_GET['page'] ?? 1, FILTER_VALIDATE_INT) ?: 1));
        $limit = max(1, min(50, (int)(filter_var($_GET['limit'] ?? 15, FILTER_VALIDATE_INT) ?: 15)));

        $targetCourtIds = $filterCourtId > 0 ? [$filterCourtId] : $ownedIds;
        $inPlaceholders = implode(',', array_fill(0, count($targetCourtIds), '?'));

        $where = ["b.court_id IN ({$inPlaceholders})"];
        $params = $targetCourtIds;

        if ($status !== '') {
            $where[] = 'b.status = ?';
            $params[] = $status;
        }
        if ($dateFrom !== '') {
            $where[] = 'b.start_time >= ?';
            $params[] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo !== '') {
            $where[] = 'b.start_time <= ?';
            $params[] = $dateTo . ' 23:59:59';
        }
        if ($search !== '') {
            $like = '%' . $search . '%';
            $searchId = ltrim($search, "# \t");
            $where[] = '(COALESCE(b.customer_name, "") LIKE ? OR COALESCE(b.customer_phone, "") LIKE ? OR COALESCE(b.customer_email, "") LIKE ? OR COALESCE(u.email, "") LIKE ? OR COALESCE(p.transfer_code, "") LIKE ? OR CAST(b.booking_id AS CHAR) = ?)';
            array_push($params, $like, $like, $like, $like, $like, $searchId !== '' ? $searchId : $search);
        }
        $whereSql = implode(' AND ', $where);

        $baseFrom = ' FROM bookings b
                      JOIN courts c ON c.court_id = b.court_id
                      LEFT JOIN booking_payments p ON p.booking_id = b.booking_id
                      LEFT JOIN users u ON u.user_id = b.user_id';

        // Paginated bookings
        $countStmt = $this->pdo->prepare("SELECT COUNT(*){$baseFrom} WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();
        $totalPages = max(1, (int)ceil($total / $limit));
        $page = min($page, $totalPages);
        $offset = ($page - 1) * $limit;

        $listSql = "SELECT b.booking_id, b.court_id, c.court_name, c.court_type,
                           b.start_time, b.end_time, b.status, b.expires_at,
                           b.customer_name, b.customer_email, b.customer_phone, b.customer_note,
                           b.quoted_amount, b.created_at, b.cancelled_at, b.cancellation_reason,
                           u.email AS user_email, u.first_name, u.last_name,
                           p.payment_id, p.amount AS payment_amount, p.payment_method,
                           p.status AS payment_status, p.paid_at, p.transfer_code,
                           COALESCE(rf.cash_refunded_amount, 0) AS cash_refunded_amount,
                           COALESCE(rf.demo_refunded_amount, 0) AS demo_refunded_amount
                    {$baseFrom}
                    LEFT JOIN (
                        SELECT booking_id,
                               SUM(CASE WHEN is_demo = 0 AND status = 'completed' THEN amount ELSE 0 END) AS cash_refunded_amount,
                               SUM(CASE WHEN is_demo = 1 THEN amount ELSE 0 END) AS demo_refunded_amount
                        FROM booking_refunds
                        GROUP BY booking_id
                    ) rf ON rf.booking_id = b.booking_id
                    WHERE {$whereSql}
                    ORDER BY b.start_time DESC, b.booking_id DESC
                    LIMIT ? OFFSET ?";
        $listStmt = $this->pdo->prepare($listSql);
        $pos = 1;
        foreach ($params as $p) {
            $listStmt->bindValue($pos++, $p, is_int($p) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $listStmt->bindValue($pos++, $limit, PDO::PARAM_INT);
        $listStmt->bindValue($pos, $offset, PDO::PARAM_INT);
        $listStmt->execute();
        $rows = $listStmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$r) {
            $r['booking_id'] = (int)$r['booking_id'];
            $r['court_id'] = (int)$r['court_id'];
            $r['amount'] = (float)($r['payment_amount'] ?? $r['quoted_amount'] ?? 0);
            $r['cash_refunded_amount'] = (float)$r['cash_refunded_amount'];
            $r['demo_refunded_amount'] = (float)$r['demo_refunded_amount'];
            $fallbackName = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? ''));
            $r['display_customer_name'] = trim((string)($r['customer_name'] ?: ($fallbackName ?: ($r['user_email'] ?? 'Khách hàng'))));
            $r['display_customer_email'] = trim((string)($r['customer_email'] ?: ($r['user_email'] ?? '')));
            $r['can_check_in'] = $r['status'] === 'confirmed';
            $r['can_collect_cash'] = ($r['payment_method'] === 'cash')
                && in_array($r['payment_status'], ['unpaid', 'pending'], true)
                && in_array($r['status'], ['confirmed', 'checked_in'], true);
            $r['can_complete'] = in_array($r['status'], ['confirmed', 'checked_in'], true) && !$r['can_collect_cash'];
        }
        unset($r);

        // Overall KPI summary across selected court(s) and optional date range
        $allPlaceholders = implode(',', array_fill(0, count($targetCourtIds), '?'));
        $sumWhere = ["b.court_id IN ({$allPlaceholders})"];
        $sumParams = $targetCourtIds;
        if ($dateFrom !== '') {
            $sumWhere[] = 'b.start_time >= ?';
            $sumParams[] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo !== '') {
            $sumWhere[] = 'b.start_time <= ?';
            $sumParams[] = $dateTo . ' 23:59:59';
        }
        $sumWhereSql = implode(' AND ', $sumWhere);

        $sumStmt = $this->pdo->prepare(
            "SELECT
                COUNT(*) AS total_bookings,
                SUM(DATE(b.start_time) = CURDATE() AND b.status IN ('confirmed', 'checked_in', 'pending')) AS today_bookings,
                SUM(b.start_time >= NOW() AND b.status IN ('confirmed', 'checked_in')) AS upcoming_bookings,
                SUM(b.status = 'completed') AS completed_bookings,
                SUM(b.status = 'cancelled') AS cancelled_bookings,
                COALESCE(SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END), 0) AS paid_revenue,
                COALESCE(SUM(CASE WHEN p.payment_method = 'cash' AND p.status IN ('unpaid', 'pending') AND b.status IN ('confirmed', 'checked_in') THEN p.amount ELSE 0 END), 0) AS unpaid_cash_expected
             FROM bookings b
             LEFT JOIN booking_payments p ON p.booking_id = b.booking_id
             WHERE {$sumWhereSql}"
        );
        $sumStmt->execute($sumParams);
        $sumRow = $sumStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $refundSumStmt = $this->pdo->prepare(
            "SELECT COALESCE(SUM(r.amount), 0)
             FROM booking_refunds r
             JOIN bookings b ON b.booking_id = r.booking_id
             WHERE {$sumWhereSql} AND r.is_demo = 0 AND r.status = 'completed'"
        );
        $refundSumStmt->execute($sumParams);
        $totalCashRefunded = (float)$refundSumStmt->fetchColumn();

        $paidRevenue = (float)($sumRow['paid_revenue'] ?? 0);
        $netRevenue = $paidRevenue - $totalCashRefunded;

        // Per-court breakdown across all owned courts (respects optional date range)
        $ownedPlaceholders = implode(',', array_fill(0, count($ownedIds), '?'));
        $courtJoinDateCond = '';
        $courtJoinParams = [];
        if ($dateFrom !== '') {
            $courtJoinDateCond .= ' AND b.start_time >= ?';
            $courtJoinParams[] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo !== '') {
            $courtJoinDateCond .= ' AND b.start_time <= ?';
            $courtJoinParams[] = $dateTo . ' 23:59:59';
        }

        $byCourtStmt = $this->pdo->prepare(
            "SELECT c.court_id, c.court_name, c.court_type,
                    COUNT(b.booking_id) AS booking_count,
                    SUM(CASE WHEN b.status IN ('confirmed', 'checked_in') AND b.start_time >= NOW() THEN 1 ELSE 0 END) AS upcoming_count,
                    COALESCE(SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END), 0) AS paid_revenue,
                    COALESCE(SUM(CASE WHEN p.payment_method = 'cash' AND p.status IN ('unpaid', 'pending') AND b.status IN ('confirmed', 'checked_in') THEN p.amount ELSE 0 END), 0) AS unpaid_cash_expected
             FROM courts c
             LEFT JOIN bookings b ON b.court_id = c.court_id{$courtJoinDateCond}
             LEFT JOIN booking_payments p ON p.booking_id = b.booking_id
             WHERE c.court_id IN ({$ownedPlaceholders})
             GROUP BY c.court_id, c.court_name, c.court_type
             ORDER BY paid_revenue DESC, c.court_name ASC"
        );
        $byCourtStmt->execute(array_merge($courtJoinParams, $ownedIds));
        $byCourt = $byCourtStmt->fetchAll(PDO::FETCH_ASSOC);

        $refundByCourtWhere = ["b.court_id IN ({$ownedPlaceholders})", "r.is_demo = 0", "r.status = 'completed'"];
        $refundByCourtParams = $ownedIds;
        if ($dateFrom !== '') {
            $refundByCourtWhere[] = 'b.start_time >= ?';
            $refundByCourtParams[] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo !== '') {
            $refundByCourtWhere[] = 'b.start_time <= ?';
            $refundByCourtParams[] = $dateTo . ' 23:59:59';
        }
        $refundByCourtStmt = $this->pdo->prepare(
            'SELECT b.court_id, COALESCE(SUM(r.amount), 0) AS cash_refunded
             FROM booking_refunds r
             JOIN bookings b ON b.booking_id = r.booking_id
             WHERE ' . implode(' AND ', $refundByCourtWhere) . '
             GROUP BY b.court_id'
        );
        $refundByCourtStmt->execute($refundByCourtParams);
        $refundMap = [];
        foreach ($refundByCourtStmt->fetchAll(PDO::FETCH_ASSOC) as $rfRow) {
            $refundMap[(int)$rfRow['court_id']] = (float)$rfRow['cash_refunded'];
        }

        foreach ($byCourt as &$bc) {
            $cid = (int)$bc['court_id'];
            $bc['court_id'] = $cid;
            $bc['booking_count'] = (int)$bc['booking_count'];
            $bc['upcoming_count'] = (int)$bc['upcoming_count'];
            $bc['paid_revenue'] = (float)$bc['paid_revenue'];
            $bc['cash_refunded'] = (float)($refundMap[$cid] ?? 0.0);
            $bc['net_revenue'] = $bc['paid_revenue'] - $bc['cash_refunded'];
            $bc['unpaid_cash_expected'] = (float)$bc['unpaid_cash_expected'];
        }
        unset($bc);
        usort($byCourt, static fn($a, $b) => ($b['net_revenue'] <=> $a['net_revenue']) ?: strcmp($a['court_name'], $b['court_name']));

        $this->respond(true, 'Lịch đặt sân và doanh thu của chủ sân.', [
            'csrf_token' => $csrf,
            'summary' => [
                'total_bookings' => (int)($sumRow['total_bookings'] ?? 0),
                'today_bookings' => (int)($sumRow['today_bookings'] ?? 0),
                'upcoming_bookings' => (int)($sumRow['upcoming_bookings'] ?? 0),
                'completed_bookings' => (int)($sumRow['completed_bookings'] ?? 0),
                'cancelled_bookings' => (int)($sumRow['cancelled_bookings'] ?? 0),
                'paid_revenue' => $paidRevenue,
                'cash_refunded' => $totalCashRefunded,
                'net_revenue' => $netRevenue,
                'unpaid_cash_expected' => (float)($sumRow['unpaid_cash_expected'] ?? 0),
            ],
            'revenue_by_court' => $byCourt,
            'bookings' => $rows,
            'pagination' => [
                'page' => $page,
                'limit' => $limit,
                'total' => $total,
                'total_pages' => $totalPages,
            ],
        ]);
    }

    /**
     * PATCH /api/owner/bookings/{identifier}/status
     * Allows court owner to transition a booking on their own court:
     * confirmed -> checked_in | completed | no_show
     * checked_in -> completed
     */
    public function updateOwnerBookingStatus(): never
    {
        require_once __DIR__ . '/../middleware/auth.php';
        $actor = requireAuth();
        $ownerId = (int)$actor['user_id'];
        $this->verifyOwnerCsrf();

        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($bookingId < 1) {
            $this->respond(false, 'Mã booking không hợp lệ.', [], 422);
        }
        $body = $this->body();
        $target = trim((string)($body['status'] ?? ''));
        if (!in_array($target, ['checked_in', 'completed', 'no_show'], true)) {
            $this->respond(false, 'Trạng thái cập nhật không hợp lệ.', [], 422);
        }

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare(
                'SELECT b.booking_id, b.user_id, b.court_id, b.status, b.start_time, c.owner_user_id, c.court_name,
                        p.payment_method, p.status AS payment_status
                 FROM bookings b
                 JOIN courts c ON c.court_id = b.court_id
                 LEFT JOIN booking_payments p ON p.booking_id = b.booking_id
                 WHERE b.booking_id = ?
                 FOR UPDATE'
            );
            $stmt->execute([$bookingId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || (int)$row['owner_user_id'] !== $ownerId) {
                $this->pdo->rollBack();
                $this->respond(false, 'Bạn không có quyền thao tác trên booking này.', [], 403);
            }

            $allowed = [
                'confirmed' => ['checked_in', 'completed', 'no_show'],
                'checked_in' => ['completed'],
            ];
            $current = (string)$row['status'];
            if (!isset($allowed[$current]) || !in_array($target, $allowed[$current], true)) {
                $this->pdo->rollBack();
                $this->respond(false, "Không thể chuyển booking từ trạng thái '{$current}' sang '{$target}'.", [], 409);
            }

            if (
                $target === 'completed'
                && (string)($row['payment_method'] ?? '') === 'cash'
                && in_array((string)($row['payment_status'] ?? ''), ['unpaid', 'pending'], true)
            ) {
                $this->pdo->rollBack();
                $this->respond(false, 'Vui lòng xác nhận thu tiền mặt tại sân trước khi đánh dấu hoàn tất buổi chơi.', [], 409);
            }

            $upd = $this->pdo->prepare('UPDATE bookings SET status = ?, updated_at = NOW() WHERE booking_id = ?');
            $upd->execute([$target, $bookingId]);
            $this->pdo->commit();

            $labels = [
                'checked_in' => ['Đã check-in tại sân', "Bạn đã check-in thành công tại {$row['court_name']} (booking #{$bookingId}). Chúc bạn có trận đấu vui vẻ!"],
                'completed' => ['Hoàn tất buổi chơi', "Buổi đặt sân #{$bookingId} tại {$row['court_name']} đã hoàn tất. Hẹn gặp lại bạn trên SportHub!"],
                'no_show' => ['Ghi nhận vắng mặt', "Chủ sân đã ghi nhận trạng thái vắng mặt cho booking #{$bookingId} tại {$row['court_name']}."],
            ];
            NotificationService::notifyFromHook(
                $this->pdo,
                (int)$row['user_id'],
                'booking',
                $labels[$target][0] . " (#{$bookingId})",
                $labels[$target][1],
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );

            $this->respond(true, 'Đã cập nhật trạng thái booking.', [
                'booking_id' => $bookingId,
                'from_status' => $current,
                'status' => $target,
            ]);
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            error_log('BookingController::updateOwnerBookingStatus ' . $e->getMessage());
            $this->respond(false, 'Không thể cập nhật trạng thái booking.', [], 500);
        }
    }

    /**
     * POST /api/owner/bookings/{identifier}/collect-cash
     * Allows court owner to confirm manual cash payment on their own court's booking.
     */
    public function collectOwnerBookingCash(): never
    {
        require_once __DIR__ . '/../middleware/auth.php';
        $actor = requireAuth();
        $ownerId = (int)$actor['user_id'];
        $this->verifyOwnerCsrf();

        $bookingId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($bookingId < 1) {
            $this->respond(false, 'Mã booking không hợp lệ.', [], 422);
        }
        $check = $this->pdo->prepare('SELECT c.owner_user_id FROM bookings b JOIN courts c ON c.court_id = b.court_id WHERE b.booking_id = ? LIMIT 1');
        $check->execute([$bookingId]);
        if ((int)$check->fetchColumn() !== $ownerId) {
            $this->respond(false, 'Bạn không có quyền xác nhận thu tiền cho booking này.', [], 403);
        }
        try {
            $result = BookingFinance::collectCash($this->pdo, $bookingId, $ownerId);
            $this->respond(true, 'Đã xác nhận thu tiền mặt tại sân.', $result);
        } catch (BookingFinanceException $e) {
            $this->respond(false, $e->getMessage(), [], $e->httpStatus);
        } catch (Throwable $e) {
            error_log('BookingController::collectOwnerBookingCash ' . $e->getMessage());
            $this->respond(false, 'Không thể xác nhận thu tiền mặt lúc này.', [], 500);
        }
    }

    public function getAdminPayments(): never
    {
        $this->requireAdmin();
        $this->expirePending();
        $stmt = $this->pdo->query(<<<'SQL'
            SELECT p.payment_id, p.booking_id, p.transfer_code, p.amount, p.payment_method, p.status,
                   p.sepay_transaction_id, p.transfer_reference, p.vnp_txn_ref, p.vnp_transaction_no, p.vnp_response_code,
                   p.paid_at, p.collected_by, p.email_status, p.email_error, p.created_at,
                   b.status AS booking_status, b.start_time, b.end_time, c.court_name, u.email,
                   rr.request_id AS refund_request_id, rr.status AS refund_request_status,
                   rr.refund_channel AS refund_request_channel, rr.requested_amount AS refund_requested_amount,
                   rr.customer_confirm_status, rr.refund_reference AS refund_request_reference,
                   rf.refund_id, rf.refunded_amount, rf.refund_status
            FROM booking_payments p
            JOIN bookings b ON b.booking_id = p.booking_id
            JOIN courts c ON c.court_id = b.court_id
            JOIN users u ON u.user_id = b.user_id
            LEFT JOIN (
                SELECT r1.*
                FROM booking_refund_requests r1
                INNER JOIN (
                    SELECT booking_id, MAX(request_id) AS max_id
                    FROM booking_refund_requests
                    GROUP BY booking_id
                ) r2 ON r2.max_id = r1.request_id
            ) rr ON rr.booking_id = p.booking_id
            LEFT JOIN (
                SELECT payment_id,
                       MAX(refund_id) AS refund_id,
                       SUM(amount) AS refunded_amount,
                       MAX(status) AS refund_status
                FROM booking_refunds
                WHERE status IN ('completed', 'demo_completed')
                GROUP BY payment_id
            ) rf ON rf.payment_id = p.payment_id
            ORDER BY FIELD(COALESCE(rr.customer_confirm_status, ''), 'disputed') DESC,
                     FIELD(COALESCE(rr.status, ''), 'approved', 'needs_info', 'pending') DESC,
                     p.created_at DESC
            LIMIT 250
SQL);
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
