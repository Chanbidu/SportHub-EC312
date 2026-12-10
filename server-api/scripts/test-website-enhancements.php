<?php

declare(strict_types=1);

/**
 * Automated verification suite for SportHub website enhancements:
 * 1. NotificationService (CRUD, filters, pagination, ownership isolation, edge cases)
 * 2. BookingEmailService + VNPay/Finance post-commit email hooks (mocked dispatcher, zero real SMTP)
 * 3. ChatAdvisorService live MySQL court & product RAG
 * 4. Owner Bookings & Revenue Tracking (KPI math, per-court revenue, status/cash actions, RBAC)
 *
 * Uses connection-local TEMPORARY tables for all mutations; leaves live MySQL tables untouched.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

date_default_timezone_set('Asia/Ho_Chi_Minh');

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/NotificationService.php';
require_once __DIR__ . '/../services/BookingEmailService.php';
require_once __DIR__ . '/../services/BookingVnpay.php';
require_once __DIR__ . '/../services/BookingFinance.php';
require_once __DIR__ . '/../services/ChatAdvisorService.php';

$checks = 0;
function assertSameVal(mixed $expected, mixed $actual, string $label): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) {
        throw new RuntimeException("FAIL [{$label}]: expected " . json_encode($expected, JSON_UNESCAPED_UNICODE) . ', got ' . json_encode($actual, JSON_UNESCAPED_UNICODE));
    }
}

function assertTrueVal(bool $condition, string $label): void
{
    global $checks;
    $checks++;
    if (!$condition) {
        throw new RuntimeException("FAIL [{$label}]: expected true, got false");
    }
}

$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET time_zone = '+07:00'");

// ============================================================
// SECTION 1: NotificationService (TEMPORARY table)
// ============================================================
$pdo->exec("
    CREATE TEMPORARY TABLE notifications (
        notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id INT UNSIGNED NOT NULL,
        category ENUM('booking','order','payment','return','system') NOT NULL DEFAULT 'system',
        title VARCHAR(180) NOT NULL,
        message VARCHAR(600) NOT NULL,
        link_url VARCHAR(255) NULL,
        reference_type VARCHAR(50) NULL,
        reference_id BIGINT UNSIGNED NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        read_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
");

assertSameVal(null, NotificationService::notify($pdo, 0, 'booking', 'Bad', 'User'), 'Rejects invalid user_id=0');
assertSameVal(null, NotificationService::notify($pdo, 10, 'booking', '   ', 'Empty title'), 'Rejects empty title');
assertSameVal(null, NotificationService::notify($pdo, 10, 'booking', 'Empty msg', '   '), 'Rejects empty message');

$n1 = NotificationService::notify($pdo, 10, 'booking', 'Đặt sân #1 thành công', 'Lịch sân 18:00-19:00', '/court-bookings?booking_id=1', 'booking', 1);
$n2 = NotificationService::notify($pdo, 10, 'payment', 'Thanh toán VNPay #1', 'Đã xác nhận 200.000 ₫', '/court-bookings?booking_id=1', 'booking', 1);
$n3 = NotificationService::notify($pdo, 10, 'order', 'Đơn hàng #ZS100', 'Đang giao hàng', '/orders', 'order', 100);
$n4 = NotificationService::notify($pdo, 10, 'unknown_cat', str_repeat('A', 220), str_repeat('B', 700), '/notifications');
$nOther = NotificationService::notify($pdo, 20, 'booking', 'User 20 booking', 'Private alert', '/court-bookings');

assertTrueVal($n1 !== null && $n1 > 0, 'Inserts booking notification');
assertTrueVal($n4 !== null && $n4 > 0, 'Inserts truncated notification with unknown category fallback');
assertSameVal(4, NotificationService::unreadCount($pdo, 10), 'User 10 has 4 unread notifications');
assertSameVal(1, NotificationService::unreadCount($pdo, 20), 'User 20 has 1 unread notification');

$listAll = NotificationService::listForUser($pdo, 10, ['page' => 1, 'limit' => 2]);
assertSameVal(2, count($listAll['notifications']), 'Pagination limit=2 respected');
assertSameVal(4, $listAll['pagination']['total'], 'Total count accurate');
assertSameVal(2, $listAll['pagination']['total_pages'], 'Total pages accurate');
assertSameVal(4, $listAll['unread_count'], 'Unread count accurate');

$listCat = NotificationService::listForUser($pdo, 10, ['category' => 'system']);
assertSameVal(1, count($listCat['notifications']), 'Unknown category fell back to system');
assertSameVal(180, mb_strlen($listCat['notifications'][0]['title'], 'UTF-8'), 'Long title safely truncated to 180');
assertSameVal(600, mb_strlen($listCat['notifications'][0]['message'], 'UTF-8'), 'Long message safely truncated to 600');

// Ownership isolation
assertSameVal(false, NotificationService::markRead($pdo, 20, $n1), 'User 20 cannot mark User 10 notification read');
assertSameVal(false, NotificationService::deleteOne($pdo, 20, $n1), 'User 20 cannot delete User 10 notification');
assertSameVal(4, NotificationService::unreadCount($pdo, 10), 'User 10 unread count unchanged after cross-user attempt');

assertSameVal(true, NotificationService::markRead($pdo, 10, $n1), 'User 10 marks n1 read');
assertSameVal(3, NotificationService::unreadCount($pdo, 10), 'Unread drops to 3');

$unreadList = NotificationService::listForUser($pdo, 10, ['unread_only' => true]);
assertSameVal(3, count($unreadList['notifications']), 'unread_only returns 3 items');

assertSameVal(3, NotificationService::markAllRead($pdo, 10), 'markAllRead marks remaining 3');
assertSameVal(0, NotificationService::unreadCount($pdo, 10), 'Unread is 0 after markAllRead');
assertSameVal(1, NotificationService::unreadCount($pdo, 20), 'User 20 unaffected by User 10 markAllRead');

assertSameVal(true, NotificationService::deleteOne($pdo, 10, $n2), 'User 10 deletes n2');
assertSameVal(false, NotificationService::deleteOne($pdo, 10, $n2), 'Deleting already-deleted returns false');

$pdo->exec('DROP TEMPORARY TABLE notifications');

// ensureTable must refuse DDL inside an active transaction, then succeed idempotently outside it.
$pdo->beginTransaction();
try {
    assertSameVal(false, NotificationService::ensureTable($pdo), 'ensureTable skips DDL while inside a transaction');
} finally {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
}
assertSameVal(true, NotificationService::ensureTable($pdo), 'ensureTable succeeds outside transaction');
assertSameVal(true, NotificationService::ensureTable($pdo), 'ensureTable is idempotent on repeat calls');

// ============================================================
// SECTION 2: BookingEmailService + VNPay & Finance Hooks
// ============================================================
$sentEmails = [];
BookingEmailService::setTestDispatcher(static function (array $payload) use (&$sentEmails): bool {
    $sentEmails[] = $payload;
    return true;
});

putenv('VNPAY_TMN_CODE=TEST1234');
putenv('VNPAY_HASH_SECRET=temporary-test-secret');
putenv('VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
putenv('VNPAY_RETURN_URL=http://localhost/payment-result');
$vnpConfig = BookingVnpay::config();
$now = new DateTimeImmutable('2030-01-01 09:00:00+07:00');

$pdo->exec('CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY, email VARCHAR(255), first_name VARCHAR(80), last_name VARCHAR(80))');
$pdo->exec("INSERT INTO users VALUES (101,'player@example.com','Minh','Nguyen'),(900,'admin@example.com','Admin','User')");
$pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY, owner_user_id INT NULL, court_name VARCHAR(150), court_type VARCHAR(100), address_line VARCHAR(255), district VARCHAR(150), province VARCHAR(150))');
$pdo->exec("INSERT INTO courts VALUES (1,900,'SportHub Pickleball Demo','Pickleball','123 Le Loi','Quan 1','TP.HCM')");
$pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY, user_id INT, court_id INT, start_time DATETIME, end_time DATETIME, status VARCHAR(30), expires_at DATETIME NULL, customer_name VARCHAR(150) NULL, customer_email VARCHAR(255) NULL, customer_phone VARCHAR(30) NULL, quoted_amount DECIMAL(12,2), refund_policy_snapshot JSON, cancelled_at DATETIME NULL, cancelled_by INT NULL, cancellation_reason VARCHAR(1000) NULL)');
$pdo->exec("CREATE TEMPORARY TABLE booking_payments(payment_id BIGINT PRIMARY KEY, booking_id INT UNIQUE, transfer_code VARCHAR(40), payment_method VARCHAR(30), vnp_txn_ref VARCHAR(100) NULL UNIQUE, vnp_transaction_no VARCHAR(30) NULL UNIQUE, vnp_response_code VARCHAR(2) NULL, amount DECIMAL(12,2), status VARCHAR(30), paid_at DATETIME NULL, collected_by INT NULL, email_status VARCHAR(20) DEFAULT 'pending', email_error TEXT NULL)");
$pdo->exec('CREATE TEMPORARY TABLE booking_refunds(refund_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT UNIQUE, amount DECIMAL(12,2), payment_method VARCHAR(30), status VARCHAR(30), is_demo TINYINT, reason VARCHAR(1000), created_by INT, created_at DATETIME, completed_at DATETIME NULL)');
$pdo->exec('CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT, event_type VARCHAR(40), amount DECIMAL(12,2), payment_method VARCHAR(30), actor_user_id INT NULL, idempotency_key VARCHAR(120) UNIQUE, details JSON, created_at DATETIME)');

$policyJson = json_encode(BookingFinance::policy(), JSON_UNESCAPED_UNICODE);
// Booking 1: VNPay on-time
$pdo->prepare("INSERT INTO bookings VALUES (1,101,1,'2030-01-03 18:00:00','2030-01-03 19:00:00','pending','2030-01-01 09:15:00','Nguyen Minh','custom@example.com','0901234567',220000,?,NULL,NULL,NULL)")->execute([$policyJson]);
$pdo->exec("INSERT INTO booking_payments VALUES (1,1,'ZS300101AAAA','vnpay','BKG1" . str_repeat('a', 32) . "',NULL,NULL,220000,'pending',NULL,NULL,'pending',NULL)");
// Booking 2: VNPay late (expired hold)
$pdo->prepare("INSERT INTO bookings VALUES (2,101,1,'2030-01-04 18:00:00','2030-01-04 19:00:00','pending','2030-01-01 08:59:00',NULL,NULL,NULL,220000,?,NULL,NULL,NULL)")->execute([$policyJson]);
$pdo->exec("INSERT INTO booking_payments VALUES (2,2,'ZS300101BBBB','vnpay','BKG2" . str_repeat('a', 32) . "',NULL,NULL,220000,'pending',NULL,NULL,'pending',NULL)");

$makeVnpParams = static function (int $id) use ($vnpConfig): array {
    $params = [
        'vnp_TmnCode' => 'TEST1234',
        'vnp_TxnRef' => 'BKG' . $id . str_repeat('a', 32),
        'vnp_Amount' => '22000000',
        'vnp_ResponseCode' => '00',
        'vnp_TransactionStatus' => '00',
        'vnp_TransactionNo' => (string)(50000 + $id),
        'vnp_PayDate' => '20300101090100',
    ];
    $params['vnp_SecureHash'] = hash_hmac('sha512', BookingVnpay::query($params), $vnpConfig['VNPAY_HASH_SECRET']);
    return $params;
};

// 2a. VNPay confirmation email sent once (not duplicated on repeat IPN)
$resPaid = BookingVnpay::process($pdo, $makeVnpParams(1), 101, $now);
assertSameVal('paid', $resPaid['data']['status'], 'VNPay booking 1 paid');
assertSameVal(1, count($sentEmails), 'VNPay confirmation email dispatched once');
assertSameVal('custom@example.com', $sentEmails[0]['to_email'], 'Prefers booking customer_email');
assertTrueVal(str_contains($sentEmails[0]['subject'], 'Xác nhận thanh toán'), 'Confirmation subject accurate');
assertSameVal('sent', $pdo->query('SELECT email_status FROM booking_payments WHERE payment_id=1')->fetchColumn(), 'payment email_status updated to sent');

$resRepeat = BookingVnpay::process($pdo, $makeVnpParams(1), null, $now);
assertSameVal(true, $resRepeat['data']['already_processed'], 'Duplicate IPN recognized');
assertSameVal(1, count($sentEmails), 'Duplicate IPN does NOT re-send confirmation email');

// 2b. Late VNPay payment sends reconciliation notice to fallback users.email
$resLate = BookingVnpay::process($pdo, $makeVnpParams(2), null, $now);
assertSameVal('needs_review', $resLate['data']['status'], 'Late VNPay marked needs_review');
assertSameVal(2, count($sentEmails), 'Late payment notice dispatched');
assertSameVal('player@example.com', $sentEmails[1]['to_email'], 'Falls back to users.email when customer_email null');
assertTrueVal(str_contains($sentEmails[1]['subject'], 'đối soát'), 'Late payment subject mentions reconciliation');

// 2c. Cancellation email sent with 100% eligibility
$resCancel = BookingFinance::cancel($pdo, 1, 101, false, 'Bận việc đột xuất', $now);
assertSameVal('cancelled', $resCancel['booking_status'], 'Booking 1 cancelled');
assertSameVal(3, count($sentEmails), 'Cancellation email dispatched');
assertTrueVal(str_contains($sentEmails[2]['subject'], 'hủy lịch đặt sân'), 'Cancellation subject accurate');
assertTrueVal(str_contains($sentEmails[2]['html_body'], '100%'), 'Cancellation body mentions 100% refund eligibility');

// 2d. Demo refund email sent
$resRefund = BookingFinance::refund($pdo, 1, 900, 'demo', 'Course demo refund');
assertSameVal('demo_completed', $resRefund['status'], 'Booking 1 demo refund completed');
assertSameVal(4, count($sentEmails), 'Refund email dispatched');
assertTrueVal(str_contains($sentEmails[3]['subject'], 'hoàn tiền đặt sân'), 'Refund subject accurate');

// 2e. Cash booking confirmation email
assertSameVal(true, BookingEmailService::sendCashBookingConfirmation($pdo, 1), 'Cash booking confirmation email works');
assertSameVal(5, count($sentEmails), '5th email dispatched for cash confirmation');

// Clean up temporary tables before live RAG tests
BookingEmailService::setTestDispatcher(null);
foreach (['booking_finance_events', 'booking_refunds', 'booking_payments', 'bookings', 'courts', 'users'] as $t) {
    $pdo->exec("DROP TEMPORARY TABLE IF EXISTS {$t}");
}

// ============================================================
// SECTION 3: ChatAdvisorService Live MySQL Court & Product RAG
// ============================================================
$advisor = new ChatAdvisorService($pdo);

// 3a. Live Pickleball courts in TP.HCM tomorrow
$ctxPickle = $advisor->buildAdviceContext('Tìm sân Pickleball ở TP.HCM còn giờ trống ngày mai');
assertTrueVal(!empty($ctxPickle['analysis']['wants_court']), 'Detects court booking intent');
assertSameVal(0, count($ctxPickle['recommended_products']), 'Pure court inquiry does not return product cards');
assertTrueVal(count($ctxPickle['recommended_courts']) >= 1, 'Returns live Pickleball court(s) in TP.HCM');
assertSameVal('Pickleball', $ctxPickle['recommended_courts'][0]['court_type'], 'Matched court is Pickleball');
assertTrueVal(str_contains($ctxPickle['recommended_courts'][0]['province'], 'Hồ Chí Minh'), 'Matched court is in TP.HCM');
assertTrueVal($ctxPickle['recommended_courts'][0]['free_slots_count'] > 0, 'Tomorrow has live free slots > 0');
$replyPickle = $advisor->buildLocalFallbackReply('Tìm sân Pickleball ở TP.HCM còn giờ trống ngày mai', $ctxPickle);
assertTrueVal(str_contains($replyPickle, $ctxPickle['recommended_courts'][0]['court_name']), 'Fallback reply cites actual DB court name');

// 3b. Cheapest badminton courts sorted ascending
$ctxCheap = $advisor->buildAdviceContext('Sân cầu lông nào giá rẻ nhất?');
assertTrueVal(count($ctxCheap['recommended_courts']) >= 2, 'Returns multiple badminton courts');
assertTrueVal(
    $ctxCheap['recommended_courts'][0]['price_from'] <= $ctxCheap['recommended_courts'][1]['price_from'],
    'Cheapest court sorted first'
);
assertSameVal('Cầu lông', $ctxCheap['recommended_courts'][0]['court_type'], 'Cheapest filter respects badminton sport');

// 3c. Court cancellation policy inquiry
$ctxPolicy = $advisor->buildAdviceContext('Chính sách hủy lịch đặt sân và hoàn tiền như thế nào?');
assertTrueVal(!empty($ctxPolicy['analysis']['wants_court_policy']), 'Detects court cancellation policy intent');
$replyPolicy = $advisor->buildLocalFallbackReply('Chính sách hủy lịch đặt sân và hoàn tiền như thế nào?', $ctxPolicy);
assertTrueVal(str_contains($replyPolicy, '24 giờ') && str_contains($replyPolicy, '100%') && str_contains($replyPolicy, '50%'), 'Court policy reply matches BookingFinance::policy()');

// 3d. Existing sports gear recommendation still works cleanly
$ctxGear = $advisor->buildAdviceContext('Tư vấn vợt cầu lông 4U tầm 2 triệu cho người mới');
assertTrueVal(count($ctxGear['recommended_products']) >= 1, 'Gear query still recommends live products');
assertSameVal(0, count($ctxGear['recommended_courts']), 'Gear query does not attach courts');

// 3e. Off-topic guard still active
$ctxOff = $advisor->buildAdviceContext('Viết code python giải phương trình bậc 2');
$replyOff = $advisor->buildLocalFallbackReply('Viết code python giải phương trình bậc 2', $ctxOff);
assertTrueVal(str_contains($replyOff, 'ngoài phạm vi thể thao'), 'Off-topic guard remains active');

// 3f. Regression: "một" (1) must NOT trigger "ngày kia" (+2 days)
$todayVn = (new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
$ctxMot = $advisor->buildAdviceContext('Tìm một sân Pickleball ở TP.HCM hôm nay');
assertSameVal($todayVn, $ctxMot['analysis']['court_filters']['target_date'], '"một" does not override today to +2 days');

// 3g. Regression: "Quận 1" and "tất cả" must NOT trigger gear products (quần/tất)
$ctxQuan = $advisor->buildAdviceContext('Tìm sân Tennis ở Quận 1 TP.HCM');
assertSameVal(0, count($ctxQuan['recommended_products']), '"Quận 1" does not falsely match pants/gear');
$ctxAll = $advisor->buildAdviceContext('Xem tất cả sân cầu lông');
assertSameVal(0, count($ctxAll['recommended_products']), '"tất cả" does not falsely match socks/gear');

// 3h. Regression: Relaxed location discloses missing city instead of silently misleading
$ctxNoCity = $advisor->buildAdviceContext('Tìm sân Pickleball ở Đà Nẵng');
assertSameVal(true, (bool)($ctxNoCity['analysis']['court_match_meta']['relaxed_location'] ?? false), 'Marks relaxed_location when city has no matching court');
$replyNoCity = $advisor->buildLocalFallbackReply('Tìm sân Pickleball ở Đà Nẵng', $ctxNoCity);
assertTrueVal(str_contains($replyNoCity, 'chưa có cụm sân') && str_contains($replyNoCity, 'Đà Nẵng'), 'Fallback discloses missing city explicitly');

// 3i. Regression: Expired pending hold in +07:00 does NOT block slots even if MySQL session TZ is UTC
$pdo->exec("SET time_zone = '+00:00'");
$tomorrowVn = (new DateTimeImmutable('tomorrow', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
$expiredAtVn = (new DateTimeImmutable('-30 minutes', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d H:i:s');
$ctxBeforeUtc = $advisor->buildAdviceContext('Tìm sân Pickleball ở TP.HCM còn giờ trống ngày mai');
$slotsBeforeUtc = (int)$ctxBeforeUtc['recommended_courts'][0]['free_slots_count'];
$targetCourtIdUtc = (int)$ctxBeforeUtc['recommended_courts'][0]['court_id'];
$pdo->exec('CREATE TEMPORARY TABLE bookings (booking_id INT PRIMARY KEY, court_id INT, start_time DATETIME, end_time DATETIME, status VARCHAR(30), expires_at DATETIME NULL)');
$pdo->prepare("INSERT INTO bookings VALUES (99999, ?, ?, ?, 'pending', ?)")->execute([$targetCourtIdUtc, "$tomorrowVn 08:00:00", "$tomorrowVn 09:00:00", $expiredAtVn]);
$ctxAfterUtc = $advisor->buildAdviceContext('Tìm sân Pickleball ở TP.HCM còn giờ trống ngày mai');
$slotsAfterUtc = (int)$ctxAfterUtc['recommended_courts'][0]['free_slots_count'];
assertSameVal($slotsBeforeUtc, $slotsAfterUtc, 'Expired +07:00 pending booking does not block slots under UTC MySQL session');
$pdo->exec('DROP TEMPORARY TABLE bookings');
$pdo->exec("SET time_zone = '+07:00'");

// ============================================================
// SECTION 4: Owner Bookings & Revenue Tracking (Live HTTP / Isolated Worker)
// ============================================================
$workerCode = <<<'PHP'
<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Ho_Chi_Minh');
require_once '/var/www/html/database/config.php';
require_once '/var/www/html/controllers/BookingController.php';

final class OwnerTestInput {
    public mixed $context;
    public static string $input = '';
    private int $pos = 0;
    public function stream_open(string $p, string $m, int $o, ?string &$op): bool { return $p === 'php://input'; }
    public function stream_read(int $c): string { $s = substr(self::$input, $this->pos, $c); $this->pos += strlen($s); return $s; }
    public function stream_eof(): bool { return $this->pos >= strlen(self::$input); }
    public function stream_stat(): array { return []; }
}

$mode = $argv[1] ?? '';
$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET time_zone = '+07:00'");

$admin = $pdo->query("SELECT user_id, role, session_version FROM users WHERE is_banned = 0 ORDER BY user_id ASC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
if (!$admin) { echo json_encode(['error' => 'no_user']); exit(1); }
$ownerId = (int)$admin['user_id'];

$pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY, owner_user_id INT, court_name VARCHAR(150), court_type VARCHAR(100), status VARCHAR(20), price_per_hour DECIMAL(10,2))');
$pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY, user_id INT, court_id INT, start_time DATETIME, end_time DATETIME, status VARCHAR(30), expires_at DATETIME NULL, customer_name VARCHAR(150) NULL, customer_email VARCHAR(255) NULL, customer_phone VARCHAR(30) NULL, customer_note VARCHAR(1000) NULL, quoted_amount DECIMAL(12,2), refund_policy_snapshot JSON NULL, cancelled_at DATETIME NULL, cancelled_by INT NULL, cancellation_reason VARCHAR(1000) NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)');
$pdo->exec('CREATE TEMPORARY TABLE booking_payments(payment_id BIGINT PRIMARY KEY, booking_id INT UNIQUE, transfer_code VARCHAR(40), payment_method VARCHAR(30), status VARCHAR(30), amount DECIMAL(12,2), paid_at DATETIME NULL, collected_by INT NULL)');
$pdo->exec('CREATE TEMPORARY TABLE booking_refunds(refund_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT UNIQUE, amount DECIMAL(12,2), payment_method VARCHAR(30), status VARCHAR(30), is_demo TINYINT, reason VARCHAR(1000), created_by INT, created_at DATETIME, completed_at DATETIME NULL)');
$pdo->exec('CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT, event_type VARCHAR(40), amount DECIMAL(12,2), payment_method VARCHAR(30), actor_user_id INT NULL, idempotency_key VARCHAR(120) UNIQUE, details JSON, created_at DATETIME)');

$pdo->prepare("INSERT INTO courts VALUES (10, ?, 'Court Alpha', 'Pickleball', 'active', 200000), (11, 999999, 'Foreign Court', 'Tennis', 'active', 300000)")->execute([$ownerId]);
$tomorrow = (new DateTimeImmutable('tomorrow', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
$pdo->prepare("INSERT INTO bookings(booking_id,user_id,court_id,start_time,end_time,status,customer_name,customer_phone,quoted_amount) VALUES
    (100, ?, 10, ?, ?, 'confirmed', 'Khach Cash', '0909111222', 200000),
    (101, ?, 10, ?, ?, 'completed', 'Khach VNPay', '0909333444', 300000),
    (102, ?, 11, ?, ?, 'confirmed', 'Foreign Guest', '0909555666', 400000)")
    ->execute([$ownerId, "$tomorrow 08:00:00", "$tomorrow 09:00:00", $ownerId, "$tomorrow 10:00:00", "$tomorrow 11:00:00", $ownerId, "$tomorrow 12:00:00", "$tomorrow 13:00:00"]);
$pdo->exec("INSERT INTO booking_payments VALUES
    (100, 100, 'ZS100', 'cash', 'unpaid', 200000, NULL, NULL),
    (101, 101, 'ZS101', 'vnpay', 'paid', 300000, NOW(), NULL),
    (102, 102, 'ZS102', 'vnpay', 'paid', 400000, NOW(), NULL)");
$pdo->prepare("INSERT INTO booking_refunds(booking_id,payment_id,amount,payment_method,status,is_demo,reason,created_by,created_at,completed_at) VALUES (101,101,50000,'cash','completed',0,'Partial cash refund test',?,NOW(),NOW())")->execute([$ownerId]);

session_id('owner-bookings-test-' . bin2hex(random_bytes(8)));
session_start();
$_SESSION = [
    'user_id' => $ownerId,
    'role' => $admin['role'],
    'session_version' => (int)$admin['session_version'],
    'owner_bookings_csrf' => str_repeat('b', 64),
];
$_SERVER['HTTP_X_CSRF_TOKEN'] = str_repeat('b', 64);

$controller = (new ReflectionClass(BookingController::class))->newInstanceWithoutConstructor();
(new ReflectionProperty(BookingController::class, 'pdo'))->setValue($controller, $pdo);

ob_start();
register_shutdown_function(static function () use ($pdo): void {
    $out = ob_get_clean();
    if (in_array('php', stream_get_wrappers(), true) === false) stream_wrapper_restore('php');
    echo json_encode(['status' => http_response_code(), 'body' => json_decode((string)$out, true), 'raw' => $out], JSON_UNESCAPED_UNICODE);
    if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
});

if ($mode === 'list') {
    $controller->getOwnerBookings();
} elseif ($mode === 'forbidden_court') {
    $_GET['court_id'] = '11';
    $controller->getOwnerBookings();
} elseif ($mode === 'checkin') {
    $GLOBALS['route_params'] = ['identifier' => '100'];
    OwnerTestInput::$input = json_encode(['status' => 'checked_in']);
    stream_wrapper_unregister('php');
    stream_wrapper_register('php', OwnerTestInput::class);
    $controller->updateOwnerBookingStatus();
} elseif ($mode === 'foreign_status') {
    $GLOBALS['route_params'] = ['identifier' => '102'];
    OwnerTestInput::$input = json_encode(['status' => 'checked_in']);
    stream_wrapper_unregister('php');
    stream_wrapper_register('php', OwnerTestInput::class);
    $controller->updateOwnerBookingStatus();
} elseif ($mode === 'collect_cash') {
    $GLOBALS['route_params'] = ['identifier' => '100'];
    $controller->collectOwnerBookingCash();
} elseif ($mode === 'complete_unpaid_cash') {
    $GLOBALS['route_params'] = ['identifier' => '100'];
    OwnerTestInput::$input = json_encode(['status' => 'completed']);
    stream_wrapper_unregister('php');
    stream_wrapper_register('php', OwnerTestInput::class);
    $controller->updateOwnerBookingStatus();
} elseif ($mode === 'search_hash_id') {
    $_GET['search'] = '#100';
    $controller->getOwnerBookings();
}
PHP;

$tmpWorker = sys_get_temp_dir() . '/test_owner_bookings_worker_' . getmypid() . '.php';
file_put_contents($tmpWorker, $workerCode);
try {
    $runWorker = static function (string $mode) use ($tmpWorker): array {
        $cmd = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($tmpWorker) . ' ' . escapeshellarg($mode) . ' 2>&1';
        $raw = shell_exec($cmd);
        $decoded = json_decode((string)$raw, true);
        if (!is_array($decoded)) {
            throw new RuntimeException("Owner worker [{$mode}] returned invalid output: {$raw}");
        }
        return $decoded;
    };

    $listRes = $runWorker('list');
    assertSameVal(200, $listRes['status'], 'Owner bookings list returns 200');
    assertSameVal(true, $listRes['body']['success'], 'Owner bookings list succeeds');
    assertSameVal(2, $listRes['body']['data']['summary']['total_bookings'], 'Owner sees only own 2 bookings, not foreign court');
    assertSameVal(300000, (int)$listRes['body']['data']['summary']['paid_revenue'], 'Paid revenue accurately sums own paid bookings (300k)');
    assertSameVal(50000, (int)$listRes['body']['data']['summary']['cash_refunded'], 'Summary tracks cash_refunded (50k)');
    assertSameVal(250000, (int)$listRes['body']['data']['summary']['net_revenue'], 'Net revenue deducts cash refund (250k)');
    assertSameVal(200000, (int)$listRes['body']['data']['summary']['unpaid_cash_expected'], 'Expected cash accurately sums unpaid cash booking (200k)');
    assertSameVal(1, count($listRes['body']['data']['revenue_by_court']), 'Per-court breakdown includes only own court');
    assertSameVal(250000, (int)$listRes['body']['data']['revenue_by_court'][0]['net_revenue'], 'Per-court net_revenue matches summary net_revenue');
    assertSameVal(50000, (int)$listRes['body']['data']['revenue_by_court'][0]['cash_refunded'], 'Per-court breakdown exposes cash_refunded');

    $booking100 = null;
    foreach ($listRes['body']['data']['bookings'] as $bRow) {
        if ((int)$bRow['booking_id'] === 100) $booking100 = $bRow;
    }
    assertTrueVal($booking100 !== null, 'Booking #100 present in list');
    assertSameVal(true, $booking100['can_collect_cash'], 'Unpaid confirmed cash booking has can_collect_cash=true');
    assertSameVal(false, $booking100['can_complete'], 'Unpaid cash booking cannot complete before cash collection');

    $searchHash = $runWorker('search_hash_id');
    assertSameVal(200, $searchHash['status'], 'Search with #100 returns 200');
    assertSameVal(1, count($searchHash['body']['data']['bookings']), 'Search with #100 matches booking 100');
    assertSameVal(100, (int)$searchHash['body']['data']['bookings'][0]['booking_id'], 'Matched booking ID is 100');

    $completeUnpaid = $runWorker('complete_unpaid_cash');
    assertSameVal(409, $completeUnpaid['status'], 'Cannot mark unpaid cash booking completed before collecting cash');

    $forbCourt = $runWorker('forbidden_court');
    assertSameVal(403, $forbCourt['status'], 'Filtering by foreign court_id returns 403');

    $checkin = $runWorker('checkin');
    assertSameVal(200, $checkin['status'], 'Owner check-in succeeds');
    assertSameVal('checked_in', $checkin['body']['data']['status'], 'Status transitioned to checked_in');

    $foreignStatus = $runWorker('foreign_status');
    assertSameVal(403, $foreignStatus['status'], 'Owner cannot check-in booking on foreign court');

    $collectCash = $runWorker('collect_cash');
    assertSameVal(200, $collectCash['status'], 'Owner collect cash succeeds');
    assertSameVal('paid', $collectCash['body']['data']['payment_status'], 'Cash payment marked paid');
    assertSameVal(200000, (int)$collectCash['body']['data']['amount'], 'Collected cash amount matches booking');
} finally {
    @unlink($tmpWorker);
}

echo "PASS {$checks} website enhancement assertions (Notifications + Booking Emails + Live Court AI RAG + Owner Bookings & Revenue).\n";
