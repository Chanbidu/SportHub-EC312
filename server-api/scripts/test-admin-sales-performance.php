<?php

declare(strict_types=1);

// Run: docker exec zosan_server_api php scripts/test-admin-sales-performance.php
// Only connection-local TEMPORARY tables are written. Business tables are never
// queried, changed, truncated, or dropped by this test.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../controllers/AdminSalesPerformance.php';

$pdo = (new Database())->getConnection();
$pdo->exec("SET time_zone = '+00:00'"); // This test connection only; fixtures below use UTC.
$now = new DateTimeImmutable('2026-10-24 12:00:00');
$checks = 0;

function expectSame(mixed $expected, mixed $actual, string $message): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) {
        throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
    }
}

try {
    $pdo->exec('CREATE TEMPORARY TABLE orders (
        order_id BIGINT PRIMARY KEY, user_id BIGINT NOT NULL, status VARCHAR(30) NOT NULL,
        payment_status VARCHAR(30) NOT NULL, currency CHAR(3) NOT NULL DEFAULT \'VND\',
        paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0, total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
        refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0, created_at DATETIME NOT NULL
    )');
    $pdo->exec('CREATE TEMPORARY TABLE payment_transactions (
        transaction_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT NOT NULL,
        status VARCHAR(30) NOT NULL, paid_at DATETIME NULL, created_at DATETIME NOT NULL
    )');
    $pdo->exec('CREATE TEMPORARY TABLE return_requests (
        return_request_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT NOT NULL,
        request_type VARCHAR(30) NOT NULL, status VARCHAR(30) NOT NULL,
        refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0
    )');

    $empty = AdminSalesPerformance::load($pdo, $now);
    expectSame('all_customers', $empty['scope'], 'Report includes every customer');
    expectSame('VND', $empty['currency'], 'Report currency');
    expectSame('Asia/Ho_Chi_Minh', $empty['timezone'], 'Report uses Vietnam calendar');
    expectSame('payment_month', $empty['basis'], 'Report is a payment cohort');
    expectSame(12, count($empty['months']), 'Empty report still has 12 months');
    expectSame('2025-11', $empty['months'][0]['yearMonth'], 'Window starts 11 months before current month');
    expectSame('2026-10', $empty['months'][11]['yearMonth'], 'Window includes current month');
    expectSame(0.0, array_sum(array_column($empty['months'], 'paidRevenue')), 'Empty report has zero revenue');
    expectSame(0, $empty['legacyPaymentDateCount'], 'Empty report has no fallback dates');
    $monthBoundary = AdminSalesPerformance::load($pdo, new DateTimeImmutable('2026-09-30 18:00:00+00:00'));
    expectSame('2026-10', $monthBoundary['months'][11]['yearMonth'], 'Current month follows Vietnam time at the UTC boundary');

    $order = $pdo->prepare('INSERT INTO orders
        (order_id, user_id, status, payment_status, paid_amount, total_amount, refund_amount, created_at, currency)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $orders = [
        // Two customers, fulfillment still pending/processing: both must count.
        [1, 101, 'pending', 'paid', 1000, 1000, 200, '2026-08-01 00:00:00', 'VND'],
        [2, 102, 'processing', 'paid', 700, 900, 0, '2026-08-01 00:00:00', 'VND'],
        [3, 103, 'delivered', 'unpaid', 0, 11000, 0, '2026-10-01 00:00:00', 'VND'],
        [4, 104, 'completed', 'failed', 0, 12000, 0, '2026-10-01 00:00:00', 'VND'],
        [5, 105, 'delivered', 'pending', 0, 13000, 0, '2026-10-01 00:00:00', 'VND'],
        [6, 106, 'refunded', 'refunded', 2000, 2000, 0, '2026-09-01 00:00:00', 'VND'],
        [7, 107, 'delivered', 'partially_refunded', 3000, 3000, 500, '2026-09-01 00:00:00', 'VND'],
        [8, 108, 'shipping', 'paid', 1000, 1000, 500, '2026-09-01 00:00:00', 'VND'],
        [9, 109, 'processing', 'paid', 1000, 1000, 0, '2026-09-01 00:00:00', 'VND'],
        [10, 110, 'completed', 'paid', 0, 600, 0, '2026-08-01 00:00:00', 'VND'],
        [11, 111, 'pending', 'paid', 250, 900, 0, '2025-10-01 00:00:00', 'VND'],
        [12, 112, 'pending', 'paid', 200, 200, 0, '2025-10-01 00:00:00', 'VND'],
        [13, 113, 'pending', 'paid', 200, 200, 0, '2026-10-01 00:00:00', 'VND'],
        [14, 114, 'pending', 'paid', 140, 140, 0, '2026-10-01 00:00:00', 'VND'],
        [15, 115, 'pending', 'paid', 100, 100, 0, '2026-10-01 00:00:00', 'USD'],
        [16, 116, 'pending', 'paid', 1000, 1000, 0, '2025-11-01 00:00:00', 'VND'],
        [17, 117, 'pending', 'paid', 1000, 1000, 0, '2026-01-01 00:00:00', 'VND'],
        [18, 118, 'cancelled', 'paid', 450, 450, 0, '2025-12-01 00:00:00', 'VND'],
        [19, 119, 'processing', 'partially_refunded', 500, 500, 200, '2026-02-01 00:00:00', 'VND'],
        [20, 120, 'pending', 'paid', 800, 800, 0, '2026-03-01 00:00:00', 'VND'],
        [21, 121, 'pending', 'partially_refunded', 1000, 1000, 300, '2026-06-01 00:00:00', 'VND'],
        [22, 122, 'refunded', 'refunded', 0, 750, 400, '2026-04-01 00:00:00', 'VND'],
    ];
    foreach ($orders as $row) {
        $order->execute($row);
    }

    $payment = $pdo->prepare('INSERT INTO payment_transactions (order_id, status, paid_at, created_at) VALUES (?, ?, ?, ?)');
    $payments = [
        [1, 'failed', null, '2026-08-01 00:00:00'],
        // A known paid_at must win over an earlier legacy successful attempt
        // without paid_at, and must not inflate the legacy-date warning count.
        [1, 'paid', null, '2026-08-01 00:00:00'],
        [1, 'paid', '2026-10-02 10:00:00', '2026-09-01 00:00:00'],
        [1, 'paid', '2026-10-03 10:00:00', '2026-10-03 00:00:00'],
        [2, 'paid', '2026-09-02 10:00:00', '2026-08-01 00:00:00'],
        [3, 'paid', '2026-10-02 10:00:00', '2026-10-01 00:00:00'],
        [6, 'refunded', '2026-10-02 10:00:00', '2026-09-01 00:00:00'],
        [7, 'paid', '2026-10-02 10:00:00', '2026-09-01 00:00:00'],
        [8, 'paid', '2026-10-02 10:00:00', '2026-09-01 00:00:00'],
        [9, 'paid', '2026-10-02 10:00:00', '2026-09-01 00:00:00'],
        // Database stores UTC; the report's inclusive/exclusive bounds are Vietnam midnight.
        [11, 'success', '2025-10-31 17:00:00', '2025-10-01 00:00:00'],
        [12, 'paid', '2025-10-31 16:59:59', '2025-10-01 00:00:00'],
        [13, 'paid', '2026-10-31 17:00:00', '2026-10-01 00:00:00'],
        [14, 'paid', null, '2026-10-31 16:59:59'],
        [15, 'paid', '2026-10-02 10:00:00', '2026-10-01 00:00:00'],
        [16, 'paid', '2025-12-01 00:00:00', '2025-11-01 00:00:00'],
        [17, 'paid', '2026-02-01 00:00:00', '2026-01-01 00:00:00'],
        [18, 'paid', '2026-01-01 00:00:00', '2025-12-01 00:00:00'],
        [19, 'paid', '2026-03-01 00:00:00', '2026-02-01 00:00:00'],
        [20, 'paid', '2026-04-01 00:00:00', '2026-03-01 00:00:00'],
        [20, 'failed', null, '2026-05-01 00:00:00'],
        [20, 'pending', null, '2026-05-01 00:00:00'],
        [21, 'paid', '2026-07-01 00:00:00', '2026-06-01 00:00:00'],
        [22, 'paid', '2026-05-01 00:00:00', '2026-04-01 00:00:00'],
    ];
    foreach ($payments as $row) {
        $payment->execute($row);
    }

    $return = $pdo->prepare('INSERT INTO return_requests (order_id, request_type, status, refund_amount) VALUES (?, ?, ?, ?)');
    $returns = [
        [1, 'return', 'approved', 80], [1, 'refund', 'completed', 120],
        [2, 'return', 'pending', 500], [2, 'return', 'rejected', 500], [2, 'return', 'cancelled', 500],
        [7, 'return', 'completed', 500], [7, 'return', 'approved', 250],
        [8, 'return', 'approved', 200],
        [9, 'return', 'approved', 1600],
        [16, 'exchange', 'approved', 200], [17, 'exchange', 'approved', 0],
        [21, 'return', 'shipping_back', 100], [21, 'return', 'received', 100], [21, 'return', 'processing', 100],
    ];
    foreach ($returns as $row) {
        $return->execute($row);
    }

    $report = AdminSalesPerformance::load($pdo, $now);
    $actual = array_column($report['months'], null, 'yearMonth');
    $expected = [
        '2025-11' => [250.0, 0.0, 1],
        '2025-12' => [1000.0, 200.0, 1],
        '2026-01' => [450.0, 0.0, 1],
        '2026-02' => [1000.0, 0.0, 1],
        '2026-03' => [500.0, 200.0, 1],
        '2026-04' => [800.0, 0.0, 1],
        '2026-05' => [750.0, 750.0, 1],
        '2026-06' => [0.0, 0.0, 0],
        '2026-07' => [1000.0, 300.0, 1],
        '2026-08' => [600.0, 0.0, 1],
        '2026-09' => [700.0, 0.0, 1],
        '2026-10' => [8140.0, 4450.0, 6],
    ];
    expectSame(array_keys($expected), array_keys($actual), 'Months are chronological and zero-filled');
    foreach ($expected as $yearMonth => [$paid, $refunds, $count]) {
        expectSame($paid, $actual[$yearMonth]['paidRevenue'], "{$yearMonth}: gross received once per order");
        expectSame($refunds, $actual[$yearMonth]['refunds'], "{$yearMonth}: approved refunds without duplication");
        expectSame($paid - $refunds, $actual[$yearMonth]['netRevenue'], "{$yearMonth}: net revenue");
        expectSame($count, $actual[$yearMonth]['orders'], "{$yearMonth}: paid orders across all customers");
    }
    expectSame(2, $report['legacyPaymentDateCount'], 'Orders without paid_at use a counted legacy date fallback');
    expectSame(15190.0, array_sum(array_column($report['months'], 'paidRevenue')), 'Gross total excludes unpaid orders and foreign currency');
    expectSame(5900.0, array_sum(array_column($report['months'], 'refunds')), 'Refund total includes full, partial and approved obligations');
    expectSame(9290.0, array_sum(array_column($report['months'], 'netRevenue')), 'Net total reconciles to received less refunds');

    // Simulate the same writer/read database using a +07:00 zone. Only the
    // temporary tables are shifted; the report must detect that no extra seven
    // hours are needed. This never changes a persistent database setting.
    $pdo->exec("SET time_zone = '+07:00'");
    $pdo->exec('UPDATE orders SET created_at = TIMESTAMPADD(HOUR, 7, created_at)');
    $pdo->exec('UPDATE payment_transactions SET paid_at = TIMESTAMPADD(HOUR, 7, paid_at),
        created_at = TIMESTAMPADD(HOUR, 7, created_at)');
    expectSame($report, AdminSalesPerformance::load($pdo, $now), 'Database UTC offset is detected without double-shifting Vietnam timestamps');
    echo "PASS {$checks} sales performance assertions (MySQL temporary tables only).\n";
} finally {
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS return_requests');
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS payment_transactions');
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS orders');
}
