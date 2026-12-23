<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/BookingFinance.php';
require_once __DIR__ . '/../services/AdminCashFlow.php';

$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET time_zone = '+07:00'");

$checks = 0;
function expectEq(mixed $expected, mixed $actual, string $label): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) {
        throw new RuntimeException("{$label}: expected " . json_encode($expected) . ', got ' . json_encode($actual));
    }
}
function expectFail(callable $fn, int $status, string $label): BookingFinanceException
{
    global $checks;
    $checks++;
    try {
        $fn();
    } catch (BookingFinanceException $e) {
        if ($e->httpStatus !== $status) {
            throw new RuntimeException("{$label}: expected HTTP {$status}, got {$e->httpStatus} ({$e->getMessage()})");
        }
        return $e;
    }
    throw new RuntimeException("{$label}: expected BookingFinanceException {$status}");
}

$pdo->exec('CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY, first_name VARCHAR(80), last_name VARCHAR(80), role VARCHAR(20), is_banned TINYINT DEFAULT 0)');
$pdo->exec("INSERT INTO users VALUES(900,'Admin','One','admin',0),(101,'Customer','One','member',0),(102,'Other','User','member',0)");
$pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY, court_name VARCHAR(100), owner_user_id INT NULL)');
$pdo->exec("INSERT INTO courts VALUES(1,'San Bong Da Hoa Xuan',NULL)");
$pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY, court_id INT, user_id INT, start_time DATETIME, end_time DATETIME, status VARCHAR(30), expires_at DATETIME NULL, quoted_amount DECIMAL(12,2), refund_policy_snapshot JSON, cancelled_at DATETIME NULL, cancelled_by INT NULL, cancellation_reason VARCHAR(1000) NULL)');
$pdo->exec('CREATE TEMPORARY TABLE booking_payments(payment_id BIGINT PRIMARY KEY, booking_id INT UNIQUE, payment_method VARCHAR(30), status VARCHAR(30), amount DECIMAL(12,2), transfer_code VARCHAR(40) NULL, vnp_txn_ref VARCHAR(64) NULL, vnp_transaction_no VARCHAR(32) NULL, paid_at DATETIME NULL, collected_by INT NULL, created_at DATETIME, updated_at DATETIME)');
$pdo->exec('CREATE TEMPORARY TABLE booking_refunds(refund_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT UNIQUE, amount DECIMAL(12,2), payment_method VARCHAR(30), refund_channel VARCHAR(30) NULL, status VARCHAR(30), is_demo TINYINT, reason VARCHAR(1000), refund_reference VARCHAR(120) NULL, gateway_response_code VARCHAR(20) NULL, created_by INT, created_at DATETIME, completed_at DATETIME NULL)');
$pdo->exec('CREATE TEMPORARY TABLE booking_refund_requests(request_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT, user_id INT, requested_amount DECIMAL(12,2), refund_channel VARCHAR(30), bank_name VARCHAR(120) NULL, bank_account_number VARCHAR(64) NULL, bank_account_holder VARCHAR(120) NULL, reason VARCHAR(1000), status VARCHAR(30), admin_note VARCHAR(1000) NULL, processed_by INT NULL, processed_at DATETIME NULL, refund_id BIGINT NULL, refund_reference VARCHAR(120) NULL, gateway_response_code VARCHAR(20) NULL, customer_confirm_status VARCHAR(30) DEFAULT "pending", customer_confirm_note VARCHAR(1000) NULL, customer_confirmed_at DATETIME NULL, created_at DATETIME, updated_at DATETIME)');
$pdo->exec('CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT, booking_id INT, payment_id BIGINT NULL, event_type VARCHAR(40), amount DECIMAL(12,2), payment_method VARCHAR(30) NULL, actor_user_id INT NULL, idempotency_key VARCHAR(120) UNIQUE, details JSON, created_at DATETIME)');
$pdo->exec('CREATE TEMPORARY TABLE orders(order_id BIGINT PRIMARY KEY, order_type VARCHAR(20), currency CHAR(3), payment_status VARCHAR(30), paid_amount DECIMAL(12,2), total_amount DECIMAL(12,2), refund_amount DECIMAL(12,2), created_at DATETIME, updated_at DATETIME)');
$pdo->exec('CREATE TEMPORARY TABLE payment_transactions(transaction_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT, status VARCHAR(30), amount DECIMAL(12,2), currency CHAR(3) DEFAULT "VND", paid_at DATETIME NULL, created_at DATETIME, updated_at DATETIME)');
$pdo->exec('CREATE TEMPORARY TABLE return_requests(return_request_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT, status VARCHAR(30), refund_amount DECIMAL(12,2), processed_at DATETIME NULL)');

$policy = json_encode(BookingFinance::policy());
$now = new DateTimeImmutable('2026-12-23 10:00:00', new DateTimeZone('Asia/Ho_Chi_Minh'));

// Fixture 1: VNPay paid booking cancelled early -> VNPay Sandbox rejects -> Admin falls back to bank_transfer -> cash flow dips!
$pdo->prepare("INSERT INTO bookings VALUES (1,1,101,'2026-12-26 18:00:00','2026-12-26 19:00:00','confirmed',NULL,250000,?,NULL,NULL,NULL)")->execute([$policy]);
$pdo->exec("INSERT INTO booking_payments VALUES (1,1,'vnpay','paid',250000,'BKG1REF','BKG1VNPAYREF','14999999','2026-12-23 09:00:00',NULL,'2026-12-23 09:00:00','2026-12-23 09:00:00')");

// Must cancel before requesting refund
expectFail(fn() => BookingFinance::submitRefundRequest($pdo, 1, 101, [
    'refund_channel' => 'bank_transfer',
    'bank_name' => 'Vietcombank',
    'bank_account_number' => '0123456789',
    'bank_account_holder' => 'NGUYEN VAN A',
    'reason' => 'Doi ke hoach',
]), 409, 'Active booking cannot submit refund request');

BookingFinance::cancel($pdo, 1, 101, false, 'Ban viec dot xuat', $now);

// Non-owner rejected with 403
expectFail(fn() => BookingFinance::submitRefundRequest($pdo, 1, 102, [
    'refund_channel' => 'bank_transfer',
    'bank_name' => 'VCB',
    'bank_account_number' => '111',
    'bank_account_holder' => 'HACKER',
    'reason' => 'Steal refund',
]), 403, 'Non-owner cannot submit refund request');

// Customer submits refund request
$sub = BookingFinance::submitRefundRequest($pdo, 1, 101, [
    'refund_channel' => 'bank_transfer',
    'bank_name' => 'Vietcombank',
    'bank_account_number' => '0123456',
    'bank_account_holder' => 'NGUYEN VAN A',
    'reason' => 'Xin hoan tien ve STK VCB',
]);
expectEq('pending', $sub['status'], 'Refund request starts pending');
expectEq(250000.0, $sub['requested_amount'], 'Requested amount equals server 100% policy');

// Admin asks for updated bank account (needs_info)
$needs = BookingFinance::reviewRefundRequest($pdo, 1, 900, 'needs_info', 'STK thieu 3 so, vui long kiem tra lai');
expectEq('needs_info', $needs['status'], 'Admin sets needs_info');

// Customer resubmits fixed bank info
$resub = BookingFinance::submitRefundRequest($pdo, 1, 101, [
    'refund_channel' => 'bank_transfer',
    'bank_name' => 'Vietcombank',
    'bank_account_number' => '0123456789',
    'bank_account_holder' => 'NGUYEN VAN A',
    'reason' => 'Da cap nhat dung STK 10 so',
]);
expectEq(true, $resub['resubmitted'], 'Resubmit updates existing request');
expectEq('pending', $resub['status'], 'Resubmitted request returns to pending');

// Admin tries VNPay Refund API -> Sandbox rejects (94) -> 502 with fallback_recommended = true & zero DB write!
$vnpErr = expectFail(fn() => BookingFinance::refund($pdo, 1, 900, 'vnpay', 'Thu goi VNPay Refund', [], static fn(): array => [
    'http_status' => 200,
    'body' => json_encode(['vnp_ResponseCode' => '94', 'vnp_Message' => 'Sandbox refund blocked']),
]), 502, 'VNPay sandbox reject throws 502');
expectEq(true, (bool)($vnpErr->extra['fallback_recommended'] ?? false), 'VNPay reject recommends bank transfer fallback');
expectEq(0, (int)$pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn(), 'Failed VNPay call writes zero refund rows');

// Admin falls back to bank_transfer with reference code -> real completed refund!
$paidOut = BookingFinance::refund($pdo, 1, 900, 'bank_transfer', 'Da chuyen khoan hoan VCB', ['refund_reference' => 'FT26122399881']);
expectEq('completed', $paidOut['status'], 'Bank transfer fallback completes cleanly');
expectEq(false, $paidOut['is_demo'], 'Real payout sets is_demo = false');
expectEq(true, $paidOut['affects_cash_flow'], 'Real payout reduces net cash flow');
expectEq('FT26122399881', $paidOut['refund_reference'], 'Transfer reference persisted');

// Duplicate payout rejected
expectFail(fn() => BookingFinance::refund($pdo, 1, 900, 'bank_transfer', 'Duplicate attempt', ['refund_reference' => 'FTDUP']), 409, 'Duplicate payout rejected');

// Customer disputes receipt -> no double deduction!
$disp = BookingFinance::confirmRefundReceipt($pdo, 1, 101, 'disputed', 'Chua thay tien ve sau 15 phut');
expectEq('disputed', $disp['customer_confirm_status'], 'Customer can report dispute');
expectEq(1, (int)$pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn(), 'Dispute never adds second refund row');

// Admin resolves dispute with updated reference
$resDisp = BookingFinance::reviewRefundRequest($pdo, 1, 900, 'resolve_dispute', 'Da gui lai sao ke FT26122399881', 'FT26122399881-OK');
expectEq('pending', $resDisp['customer_confirm_status'], 'Resolved dispute returns receipt confirmation to pending');

// Customer confirms receipt
$conf = BookingFinance::confirmRefundReceipt($pdo, 1, 101, 'confirmed', 'Da nhan du 250k');
expectEq('confirmed', $conf['customer_confirm_status'], 'Customer confirms receipt');

// Fixture 2: VNPay paid booking refunded directly via VNPay API (00) -> is_demo = 0 -> reduces CashFlow!
$pdo->prepare("INSERT INTO bookings VALUES (2,1,101,'2026-12-27 18:00:00','2026-12-27 19:00:00','confirmed',NULL,300000,?,NULL,NULL,NULL)")->execute([$policy]);
$pdo->exec("INSERT INTO booking_payments VALUES (2,2,'vnpay','paid',300000,'BKG2REF','BKG2VNPAYREF','14888888','2026-12-23 09:30:00',NULL,'2026-12-23 09:30:00','2026-12-23 09:30:00')");
BookingFinance::cancel($pdo, 2, 101, false, 'Huy som', $now);
$vnpOk = BookingFinance::refund($pdo, 2, 900, 'vnpay', 'Hoan qua cong VNPay', [], static fn(): array => [
    'http_status' => 200,
    'body' => json_encode(['vnp_ResponseCode' => '00', 'vnp_TransactionNo' => 'VNP999000']),
]);
expectEq('completed', $vnpOk['status'], 'VNPay 00 refund is real completed');
expectEq(false, $vnpOk['is_demo'], 'VNPay 00 refund is_demo = false');
expectEq(true, $vnpOk['affects_cash_flow'], 'VNPay 00 refund affects cash flow');
expectEq('VNP999000', $vnpOk['refund_reference'], 'VNPay transaction no stored');

// Verify AdminCashFlow reflects BOTH real payouts (250k + 300k = 550k) and pulls netCashFlow down to 0!
$today = (new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
$cf = AdminCashFlow::load($pdo, [
    'from_date' => '2026-12-01',
    'to_date' => max($today, '2026-12-31'),
    'group_by' => 'month',
    'source' => 'all',
]);
expectEq(550000.0, $cf['totals']['courtVnpay'], 'VNPay receipts preserved (550k)');
expectEq(550000.0, $cf['totals']['refunds'], 'Both VNPay & bank_transfer real court refunds counted (550k)');
expectEq(0.0, $cf['totals']['netCashFlow'], 'Net cash flow drops by full refund amount (550k - 550k = 0)');

echo "test-court-refund-workflow: PASS ({$checks} checks)\n";
