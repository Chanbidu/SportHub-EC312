<?php

declare(strict_types=1);

// Only connection-local TEMPORARY tables. No business row, migration or payment callback is written.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/AdminCashFlow.php';
$checks = 0;
function cashFlowExpect(mixed $expected, mixed $actual, string $message): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
}
function cashFlowReject(array $filters, string $message): void
{
    global $checks;
    $checks++;
    try { AdminCashFlow::filters($filters); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException($message . ': invalid filters accepted');
}
function cashFlowPeriod(array $report, string $start): array
{
    foreach ($report['buckets'] as $row) if ($row['periodStart'] === $start) return $row;
    throw new RuntimeException('Missing bucket ' . $start);
}
$now = new DateTimeImmutable('2026-10-25 18:30:00+00:00');
$defaults = AdminCashFlow::filters([], $now);
cashFlowExpect('2025-11-01', $defaults['from_date'], 'Default twelve calendar months');
cashFlowExpect('2026-10-26', $defaults['to_date'], 'Default end follows Vietnam date');
foreach ([
    [['from_date' => '2026-02-30'], 'Impossible date'],
    [['to_date' => ['2026-10-01']], 'Array-shaped date'],
    [['group_by' => 'hour'], 'Unbounded grouping'],
    [['source' => "cash' OR 1=1"], 'SQL-shaped source'],
    [['from_date' => '2026-10-02', 'to_date' => '2026-10-01'], 'Reverse date range'],
    [['from_date' => '2025-01-01', 'to_date' => '2026-10-01'], 'Oversized report'],
] as [$filters, $label]) cashFlowReject($filters, $label);
$pdo = (new Database())->getConnection();
$pdo->exec("SET time_zone = '+00:00'");
try {
    $pdo->exec("CREATE TEMPORARY TABLE orders (
        order_id BIGINT PRIMARY KEY, order_type VARCHAR(20), currency CHAR(3), payment_status VARCHAR(30),
        paid_amount DECIMAL(12,2), total_amount DECIMAL(12,2), refund_amount DECIMAL(12,2),
        created_at DATETIME, updated_at DATETIME
    )");
    $pdo->exec("CREATE TEMPORARY TABLE payment_transactions (
        transaction_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT, status VARCHAR(30),
        amount DECIMAL(12,2), currency CHAR(3) DEFAULT 'VND', paid_at DATETIME NULL,
        created_at DATETIME, updated_at DATETIME
    )");
    $pdo->exec("CREATE TEMPORARY TABLE return_requests (
        return_request_id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id BIGINT, status VARCHAR(30),
        refund_amount DECIMAL(12,2), processed_at DATETIME NULL
    )");
    $pdo->exec("CREATE TEMPORARY TABLE booking_payments (
        payment_id BIGINT PRIMARY KEY, booking_id BIGINT, amount DECIMAL(12,2), payment_method VARCHAR(30),
        status VARCHAR(30), paid_at DATETIME NULL, created_at DATETIME, updated_at DATETIME
    )");
    $pdo->exec("CREATE TEMPORARY TABLE booking_refunds (
        refund_id BIGINT PRIMARY KEY, payment_id BIGINT, amount DECIMAL(12,2), payment_method VARCHAR(30),
        status VARCHAR(30), is_demo TINYINT, created_at DATETIME, completed_at DATETIME NULL
    )");
    $filters = ['from_date' => '2026-10-01', 'to_date' => '2026-10-31', 'group_by' => 'day', 'source' => 'all'];
    $empty = AdminCashFlow::load($pdo, $filters, $now);
    cashFlowExpect(31, count($empty['buckets']), 'Every day appears with zero activity');
    cashFlowExpect(0.0, $empty['totals']['netCashFlow'], 'Empty net is zero');
    cashFlowExpect('cash_event_date', $empty['basis'], 'Cash event dates, not payment cohorts');
    cashFlowExpect('Asia/Ho_Chi_Minh', $empty['timezone'], 'Report timezone');
    cashFlowExpect(false, $pdo->inTransaction(), 'Read transaction is closed');
    $insert = $pdo->prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    foreach ([
        [1,'product','VND','paid',1000,1000,200,'2026-09-28 00:00:00','2026-10-02 18:00:00'],
        [2,'product','VND','refunded',500,500,500,'2026-10-01 00:00:00','2026-10-06 00:00:00'],
        [3,'product','VND','unpaid',0,900,0,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [4,'product','VND','paid',700,700,0,'2026-10-06 00:00:00','2026-10-06 00:00:00'],
        [5,'product','VND','paid',300,300,0,'2026-10-04 00:00:00','2026-10-04 00:00:00'],
        [6,'booking','VND','paid',900,900,0,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [7,'mixed','VND','paid',900,900,0,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [8,'product','USD','paid',500,500,0,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [9,'product','VND','paid',120,120,0,'2026-10-07 00:00:00','2026-10-07 00:00:00'],
        [10,'product','VND','partially_refunded',1000,1000,100,'2026-09-01 00:00:00','2026-10-08 00:00:00'],
        [11,'product','VND','partially_refunded',400,400,30,'2026-10-09 00:00:00','2026-10-11 00:00:00'],
        [12,'product','VND','failed',0,500,0,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [13,'product','VND','paid',600,600,0,'2026-11-01 00:00:00','2026-11-01 00:00:00'],
    ] as $row) $insert->execute($row);
    $transaction = $pdo->prepare('INSERT INTO payment_transactions (order_id,status,amount,paid_at,created_at,updated_at) VALUES (?,?,?,?,?,?)');
    foreach ([
        [1,'paid',1000,'2026-09-30 18:00:00','2026-09-30 18:00:00','2026-09-30 18:00:00'],
        [1,'failed',1000,null,'2026-09-30 18:00:00','2026-09-30 18:00:00'],
        [2,'refunded',500,'2026-10-02 06:00:00','2026-10-02 06:00:00','2026-10-05 06:00:00'],
        [3,'pending',900,null,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [5,'paid',300,'2026-10-04 00:00:00','2026-10-04 00:00:00','2026-10-04 00:00:00'],
        [9,'paid',120,'2026-10-07 00:00:00','2026-10-07 00:00:00','2026-10-07 00:00:00'],
        [9,'paid',120,'2026-10-07 01:00:00','2026-10-07 01:00:00','2026-10-07 01:00:00'],
        [10,'paid',1000,'2026-09-01 00:00:00','2026-09-01 00:00:00','2026-09-01 00:00:00'],
        [11,'paid',400,'2026-10-09 00:00:00','2026-10-09 00:00:00','2026-10-09 00:00:00'],
    ] as $row) $transaction->execute($row);
    $request = $pdo->prepare('INSERT INTO return_requests(order_id,status,refund_amount,processed_at) VALUES (?,?,?,?)');
    foreach ([
        [1,'approved',800,'2026-10-03 00:00:00'],
        [1,'pending',800,null],
        [2,'completed',500,'2026-10-04 00:00:00'],
        [5,'completed',200,'2026-10-04 00:00:00'], // No recorded payout: not cash paid out.
        [11,'completed',30,'2026-10-10 00:00:00'],
        [11,'approved',200,'2026-10-10 00:00:00'],
    ] as $row) $request->execute($row);
    $payment = $pdo->prepare('INSERT INTO booking_payments VALUES (?,?,?,?,?,?,?,?)');
    foreach ([
        [1,1,100,'cash','unpaid',null,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [2,2,200,'cash','paid','2026-10-01 18:00:00','2026-10-01 00:00:00','2026-10-01 11:00:00'],
        [3,3,300,'vnpay','paid','2026-10-02 06:00:00','2026-10-02 00:00:00','2026-10-02 00:00:00'],
        [4,4,400,'vnpay','needs_review','2026-10-03 06:00:00','2026-10-03 00:00:00','2026-10-03 00:00:00'],
        [5,5,500,'vnpay','expired',null,'2026-10-01 00:00:00','2026-10-01 00:00:00'],
        [6,6,100,'cash','paid','2026-10-04 06:00:00','2026-10-04 00:00:00','2026-10-04 00:00:00'],
        [7,7,150,'bank_transfer','paid','2026-10-05 06:00:00','2026-10-05 00:00:00','2026-10-05 00:00:00'],
        [8,8,50,'cash','paid',null,'2026-10-05 00:00:00','2026-10-05 18:00:00'],
        [9,9,60,'cash','paid','2026-09-01 06:00:00','2026-09-01 00:00:00','2026-09-01 00:00:00'],
    ] as $row) $payment->execute($row);
    $refund = $pdo->prepare('INSERT INTO booking_refunds VALUES (?,?,?,?,?,?,?,?)');
    foreach ([
        [1,2,100,'cash','completed',0,'2026-10-02 01:00:00','2026-10-02 01:00:00'],
        [2,3,300,'vnpay','demo_completed',1,'2026-10-05 06:00:00',null],
        [3,9,60,'cash','completed',0,'2026-10-08 06:00:00','2026-10-08 06:00:00'],
        [4,99,900,'vnpay','completed',1,'2026-10-05 06:00:00','2026-10-05 06:00:00'], // Malformed demo still excluded.
        [5,100,900,'cash','completed',0,'2026-10-05 06:00:00',null], // Missing settlement time excluded.
    ] as $row) $refund->execute($row);
    $report = AdminCashFlow::load($pdo, $filters, $now);
    cashFlowExpect(3020.0, $report['totals']['productPayments'], 'Product receipts: paid orders only, no joined duplicates or booking orders');
    cashFlowExpect(350.0, $report['totals']['courtCash'], 'Only cash actually collected');
    cashFlowExpect(700.0, $report['totals']['courtVnpay'], 'Verified gateway receipt includes conflict requiring review');
    cashFlowExpect(150.0, $report['totals']['courtTransfer'], 'Legacy transfers still count');
    cashFlowExpect(4220.0, $report['totals']['totalPayments'], 'Combined receipts');
    cashFlowExpect(990.0, $report['totals']['refunds'], 'Recorded refunds only, not approvals or demos; product refund not doubled');
    cashFlowExpect(3230.0, $report['totals']['netCashFlow'], 'Net cash flow reconciles');
    cashFlowExpect(300.0, $report['demoRefunds']['amount'], 'Demo shown separately');
    cashFlowExpect(1, $report['demoRefunds']['count'], 'Only demo-completed simulation included in demo metadata');
    cashFlowExpect(true, $report['demoRefunds']['excluded'], 'Demo explicitly excluded from actual cash');
    cashFlowExpect(400.0, $report['reviewPayments']['amount'], 'Review amount is transparent');
    cashFlowExpect(1, $report['reviewPayments']['count'], 'Review count');
    cashFlowExpect(1000.0, cashFlowPeriod($report,'2026-10-01')['productPayments'], 'UTC product payment shifts into Vietnam day');
    cashFlowExpect(200.0, cashFlowPeriod($report,'2026-10-01')['courtCash'], 'Court paid_at is already Vietnam local time');
    cashFlowExpect(200.0, cashFlowPeriod($report,'2026-10-03')['refunds'], 'Legacy refund uses estimated payout date instead of payment month');
    cashFlowExpect(-160.0, cashFlowPeriod($report,'2026-10-08')['netCashFlow'], 'Refund of prior-month receipt can produce a negative cash day');
    cashFlowExpect(50.0, cashFlowPeriod($report,'2026-10-06')['courtCash'], 'Legacy timestamp fallback shifts correctly');
    cashFlowExpect(30.0, cashFlowPeriod($report,'2026-10-10')['refunds'], 'Completed return helps date the already-recorded refund');
    cashFlowExpect(0.0, cashFlowPeriod($report,'2026-10-11')['refunds'], 'Same refund not counted again on order update');
    cashFlowExpect(5, count($report['limitations']), 'All five legacy / mixed-data limitations are exposed');
    foreach (['all','products','courts','court_cash','court_vnpay','court_transfer'] as $source) {
        $filtered = AdminCashFlow::load($pdo, [...$filters, 'source' => $source], $now);
        cashFlowExpect($source, $filtered['filters']['source'], 'Source filter echoed');
        $expected = ['all'=>3230.0,'products'=>2190.0,'courts'=>1040.0,'court_cash'=>190.0,'court_vnpay'=>700.0,'court_transfer'=>150.0][$source];
        cashFlowExpect($expected, $filtered['totals']['netCashFlow'], 'Source-specific net, including its own payouts only');
    }
    $week = AdminCashFlow::load($pdo, [...$filters, 'group_by'=>'week'], $now);
    cashFlowExpect(5, count($week['buckets']), 'Calendar week zero-filling');
    cashFlowExpect('2026-10-01', $week['buckets'][0]['periodStart'], 'First partial week clipped to requested start');
    cashFlowExpect('2026-10-04', $week['buckets'][0]['periodEnd'], 'Week ends Sunday, inclusive');
    cashFlowExpect('2026-10-05', $week['buckets'][1]['periodStart'], 'Next week starts Monday');
    cashFlowExpect('2026-10-31', $week['buckets'][4]['periodEnd'], 'Last partial week clipped, inclusive');
    cashFlowExpect($report['totals'], $week['totals'], 'Changing grouping preserves totals');
    $month = AdminCashFlow::load($pdo, [...$filters, 'group_by'=>'month'], $now);
    cashFlowExpect(1, count($month['buckets']), 'Calendar month bucket');
    cashFlowExpect($report['totals'], $month['totals'], 'Month totals agree with daily totals');
    $pdo->beginTransaction();
    AdminCashFlow::load($pdo, $filters, $now);
    cashFlowExpect(true, $pdo->inTransaction(), 'Caller-owned transaction remains open');
    $pdo->rollBack();
    echo "PASS {$checks} cash-flow assertions; MySQL TEMPORARY tables only.\n";
} finally {
    if ($pdo->inTransaction()) $pdo->rollBack();
    foreach (['booking_refunds','booking_payments','return_requests','payment_transactions','orders'] as $table) {
        $pdo->exec("DROP TEMPORARY TABLE IF EXISTS {$table}");
    }
}
