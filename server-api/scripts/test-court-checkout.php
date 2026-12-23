<?php
declare(strict_types=1);

/** CLI integration of the real controller with connection-local fixtures only. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../controllers/BookingController.php';

final class CourtCheckoutTestInput
{
    public mixed $context;
    public static string $input = '';
    private int $position = 0;
    public function stream_open(string $path, string $mode, int $options, ?string &$openedPath): bool { return $path === 'php://input'; }
    public function stream_read(int $count): string { $chunk = substr(self::$input, $this->position, $count); $this->position += strlen($chunk); return $chunk; }
    public function stream_eof(): bool { return $this->position >= strlen(self::$input); }
    public function stream_stat(): array { return []; }
}

if (($argv[1] ?? '') === '--worker') {
    $scenario = $argv[2] ?? '';
    if (!in_array($scenario, ['cash', 'vnpay', 'csrf', 'quote', 'overlap', 'anonymous', 'production', 'legacy',
        'owner_success', 'owner_conflict', 'owner_pending', 'owner_expired', 'owner_forbidden', 'owner_duplicate'], true)) exit(2);
    date_default_timezone_set('Asia/Ho_Chi_Minh');
    putenv('VNPAY_TMN_CODE=TEST1234');
    putenv('VNPAY_HASH_SECRET=temporary-test-secret');
    putenv('VNPAY_URL=' . ($scenario === 'production' ? 'https://pay.vnpay.vn/vpcpay.html' : 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'));
    putenv('VNPAY_RETURN_URL=http://localhost/payment-result');
    putenv('SEPAY_BANK_ACCOUNT='); putenv('SEPAY_BANK_CODE=');
    $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    session_id('court-checkout-test-' . bin2hex(random_bytes(12)));
    session_start();
    $_SESSION = $scenario === 'anonymous' ? [] : ['user_id' => $scenario === 'owner_forbidden' ? 303 : 101, 'court_booking_csrf' => str_repeat('a', 64)];
    $_SERVER['HTTP_X_CSRF_TOKEN'] = $scenario === 'csrf' ? 'incorrect' : str_repeat('a', 64);
    $pdo = (new Database())->getConnection();
    $pdo->exec("SET time_zone = '+07:00'");
    $pdo->exec('CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY, is_banned TINYINT, session_version INT)');
    $pdo->exec('INSERT INTO users VALUES (101,0,1),(202,0,1),(303,0,1)');
    $pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY,price_per_hour DECIMAL(10,2),status VARCHAR(20),owner_user_id INT)');
    $pdo->exec('CREATE TEMPORARY TABLE court_operating_hours(court_id INT,day_of_week INT,opens_at TIME,closes_at TIME,is_closed TINYINT,UNIQUE(court_id,day_of_week))');
    $pdo->exec('CREATE TEMPORARY TABLE court_pricing_rules(rule_id INT PRIMARY KEY,court_id INT,day_of_week INT,start_time TIME,end_time TIME,price_per_hour INT,label VARCHAR(80),is_active TINYINT,source_type VARCHAR(20),source_url VARCHAR(1000) NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY AUTO_INCREMENT,user_id INT,court_id INT,start_time DATETIME,end_time DATETIME,status VARCHAR(30),expires_at DATETIME NULL,customer_name VARCHAR(150),customer_email VARCHAR(255),customer_phone VARCHAR(30),customer_note VARCHAR(1000),quoted_amount DECIMAL(12,2),pricing_snapshot JSON,refund_policy_snapshot JSON)');
    $pdo->exec("CREATE TEMPORARY TABLE booking_payments(payment_id INT PRIMARY KEY AUTO_INCREMENT,booking_id INT UNIQUE,transfer_code VARCHAR(40) UNIQUE,amount DECIMAL(12,2),payment_method VARCHAR(30) DEFAULT 'bank_transfer',vnp_txn_ref VARCHAR(100) NULL UNIQUE,status VARCHAR(30) DEFAULT 'pending')");
    $pdo->exec("INSERT INTO courts VALUES(1,200000,'active',101)");
    $pdo->exec("INSERT INTO court_pricing_rules VALUES(1,1,-1,'06:00:00','17:00:00',100000,'Thấp điểm',1,'owner',NULL),(2,1,-1,'17:00:00','22:00:00',200000,'Cao điểm',1,'owner',NULL)");
    for ($day = 0; $day < 7; $day++) $pdo->exec("INSERT INTO court_operating_hours VALUES(1,$day,'06:00:00','22:00:00',0)");
    $date = (new DateTimeImmutable('tomorrow', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
    if ($scenario === 'overlap') {
        $stmt = $pdo->prepare("INSERT INTO bookings(user_id,court_id,start_time,end_time,status) VALUES(202,1,?,?,'confirmed')");
        $stmt->execute([$date . ' 16:00:00', $date . ' 18:00:00']);
    }
    $body = ['court_id' => 1, 'date' => $date, 'start_time' => '16:00', 'duration_hours' => 2,
        'customer_name' => 'Người đặt thử nghiệm', 'customer_email' => 'court-test@example.invalid', 'customer_phone' => '0901234567',
        'customer_note' => 'Temporary fixture', 'quoted_amount' => $scenario === 'quote' ? 1 : 300000,
        'user_id' => 202, 'price_per_hour' => 1, 'payment_method' => in_array($scenario, ['vnpay', 'production'], true) ? 'vnpay' : 'cash'];
    if ($scenario === 'legacy') unset($body['payment_method']);
    if (str_starts_with($scenario, 'owner_')) {
        $pending = in_array($scenario, ['owner_pending', 'owner_expired'], true);
        $expiry = $pending ? (new DateTimeImmutable('now'))->modify($scenario === 'owner_expired' ? '-1 minute' : '+15 minutes')->format('Y-m-d H:i:s') : null;
        $stmt = $pdo->prepare('INSERT INTO bookings(user_id,court_id,start_time,end_time,status,expires_at) VALUES(202,1,?,?,?,?)');
        $stmt->execute([$date . ' 16:00:00', $date . ' 18:00:00', $pending ? 'pending' : 'confirmed', $expiry]);
        $ownerPayment = $pdo->prepare("INSERT INTO booking_payments(booking_id,transfer_code,amount,payment_method) VALUES(1,'TESTOWNER',300000,?)");
        $ownerPayment->execute([$pending ? 'bank_transfer' : 'cash']);
        $newHours = [];
        for ($day = 0; $day < 7; $day++) $newHours[] = ['day_of_week' => $day, 'opens_at' => '07:00',
            'closes_at' => in_array($scenario, ['owner_conflict', 'owner_pending', 'owner_expired'], true) ? '17:00' : '21:00', 'is_closed' => false];
        if ($scenario === 'owner_duplicate') $newHours[1]['day_of_week'] = 0;
        $body = ['operating_hours' => $newHours];
        $GLOBALS['route_params']['identifier'] = 1;
    }
    CourtCheckoutTestInput::$input = json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    stream_wrapper_unregister('php');
    stream_wrapper_register('php', CourtCheckoutTestInput::class);
    ob_start();
    register_shutdown_function(static function () use ($pdo): void {
        $response = json_decode((string)ob_get_clean(), true);
        stream_wrapper_restore('php');
        $bookings = $pdo->query('SELECT booking_id,user_id,status,expires_at,quoted_amount,pricing_snapshot,refund_policy_snapshot FROM bookings ORDER BY booking_id')->fetchAll(PDO::FETCH_ASSOC);
        $payments = $pdo->query('SELECT booking_id,amount,payment_method,status,vnp_txn_ref FROM booking_payments')->fetchAll(PDO::FETCH_ASSOC);
        $hours = $pdo->query('SELECT day_of_week,opens_at,closes_at,is_closed FROM court_operating_hours ORDER BY day_of_week')->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['http_status' => http_response_code(), 'response' => $response, 'bookings' => $bookings, 'payments' => $payments, 'hours' => $hours], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        foreach (['booking_payments', 'bookings', 'court_pricing_rules', 'court_operating_hours', 'courts', 'users'] as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS ' . $table);
        if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
    });
    $controller = (new ReflectionClass(BookingController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(BookingController::class, 'pdo'))->setValue($controller, $pdo);
    if (str_starts_with($scenario, 'owner_')) $controller->updateOwnerHours();
    else $controller->createBooking();
    exit;
}

$checks = 0;
function expectCheckout(mixed $expected, mixed $actual, string $message): void {
    global $checks;
    $checks++;
    if ($expected !== $actual) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
}
function checkoutWorker(string $scenario): array {
    $process = proc_open([PHP_BINARY, __FILE__, '--worker', $scenario], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($process)) throw new RuntimeException('Could not launch isolated checkout worker.');
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]); $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]); fclose($pipes[2]);
    $exit = proc_close($process);
    if ($exit !== 0 || !is_string($stdout)) throw new RuntimeException('Checkout worker failed: ' . $scenario . ' (exit ' . $exit . ').');
    $result = json_decode($stdout, true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($result) || !is_array($result['response'] ?? null)) throw new RuntimeException('Worker did not produce a JSON controller response: ' . $scenario . '.');
    if ($stderr !== '') throw new RuntimeException('Checkout worker emitted PHP diagnostics: ' . $scenario . '.');
    return $result;
}

$cash = checkoutWorker('cash');
expectCheckout(201, $cash['http_status'], 'Cash creation returns 201');
expectCheckout(true, $cash['response']['success'], 'Cash reservation succeeds');
expectCheckout('confirmed', $cash['response']['data']['status'], 'Cash is booked immediately');
expectCheckout(null, $cash['response']['data']['expires_at'], 'Cash does not expire after fifteen minutes');
expectCheckout('unpaid', $cash['response']['data']['payment_status'], 'Cash has not been collected');
expectCheckout(300000, $cash['response']['data']['amount'], 'Amount includes off-peak plus peak hour');
expectCheckout(1, count($cash['bookings']), 'Exactly one reservation row is inserted');
expectCheckout(101, $cash['bookings'][0]['user_id'], 'User ID comes from the session, not request body');
expectCheckout('confirmed', $cash['bookings'][0]['status'], 'Persisted cash status is confirmed');
expectCheckout(null, $cash['bookings'][0]['expires_at'], 'Persisted cash expiry is null');
expectCheckout('300000.00', $cash['bookings'][0]['quoted_amount'], 'Persisted total is server quoted');
expectCheckout(2, count(json_decode($cash['bookings'][0]['pricing_snapshot'], true)['breakdown']), 'Price segments are snapshotted');
expectCheckout(24, json_decode($cash['bookings'][0]['refund_policy_snapshot'], true)['full_refund_hours'], 'Refund policy is snapshotted at reservation');
expectCheckout('sporthub-refund-v2', $cash['response']['data']['refund_policy']['version'], 'Checkout returns the current refund policy');
expectCheckout(false, $cash['response']['data']['refund_policy']['is_demo_policy'], 'Checkout no longer uses the demo policy');
expectCheckout('cash', $cash['payments'][0]['payment_method'], 'Cash method is stored');
expectCheckout('unpaid', $cash['payments'][0]['status'], 'Cash payment stays unpaid');

$vnpay = checkoutWorker('vnpay');
expectCheckout(201, $vnpay['http_status'], 'VNPay creation returns 201');
expectCheckout('pending', $vnpay['bookings'][0]['status'], 'VNPay holds, but does not confirm, the slot');
expectCheckout(true, $vnpay['bookings'][0]['expires_at'] !== null, 'VNPay hold has an expiry');
expectCheckout('vnpay', $vnpay['payments'][0]['payment_method'], 'Gateway method is stored');
expectCheckout('pending', $vnpay['payments'][0]['status'], 'Redirect does not mark payment paid');
expectCheckout('sandbox.vnpayment.vn', parse_url($vnpay['response']['data']['payment_url'], PHP_URL_HOST), 'Outgoing URL uses Sandbox');
parse_str((string)parse_url($vnpay['response']['data']['payment_url'], PHP_URL_QUERY), $gateway);
$hash = $gateway['vnp_SecureHash']; unset($gateway['vnp_SecureHash']);
expectCheckout('30000000', $gateway['vnp_Amount'], 'Gateway amount is the server-priced total in minor units');
expectCheckout($vnpay['payments'][0]['vnp_txn_ref'], $gateway['vnp_TxnRef'], 'Signed reference matches persisted payment');
expectCheckout(hash_hmac('sha512', BookingVnpay::query($gateway), 'temporary-test-secret'), $hash, 'Created URL has a valid signature');

foreach (['csrf' => 419, 'quote' => 409, 'anonymous' => 401, 'production' => 503] as $scenario => $status) {
    $result = checkoutWorker($scenario);
    expectCheckout($status, $result['http_status'], "$scenario is rejected with expected status");
    expectCheckout([], $result['bookings'], "$scenario does not create a reservation");
    expectCheckout([], $result['payments'], "$scenario does not create a payment");
}
$overlap = checkoutWorker('overlap');
expectCheckout(409, $overlap['http_status'], 'An existing reservation blocks another customer');
expectCheckout(1, count($overlap['bookings']), 'Existing reservation is retained');
expectCheckout(202, $overlap['bookings'][0]['user_id'], 'Existing customer is untouched');
expectCheckout([], $overlap['payments'], 'Overlap creates no payment');
$legacy = checkoutWorker('legacy');
expectCheckout(201, $legacy['http_status'], 'Legacy request without method remains compatible');
expectCheckout('bank_transfer', $legacy['payments'][0]['payment_method'], 'Legacy transfer is kept distinct');
expectCheckout('pending', $legacy['bookings'][0]['status'], 'Legacy transfer still requires payment confirmation');

$owner = checkoutWorker('owner_success');
expectCheckout(200, $owner['http_status'], 'Owner can update a schedule that preserves booked hours');
expectCheckout(7, count($owner['hours']), 'Hours are updated without duplicating weekday rows');
expectCheckout('07:00:00', $owner['hours'][0]['opens_at'], 'Opening time is normalized and stored');
expectCheckout('21:00:00', $owner['hours'][0]['closes_at'], 'Valid closing time is stored');
expectCheckout('confirmed', $owner['bookings'][0]['status'], 'Cash reservation stays confirmed');
expectCheckout('pending', $owner['payments'][0]['status'], 'Cash is still not counted as collected');
foreach (['owner_conflict' => 409, 'owner_pending' => 409, 'owner_forbidden' => 403, 'owner_duplicate' => 422] as $scenario => $status) {
    $result = checkoutWorker($scenario);
    expectCheckout($status, $result['http_status'], "$scenario rejects unsafe schedule change");
    expectCheckout('06:00:00', $result['hours'][0]['opens_at'], "$scenario preserves existing opening time");
    expectCheckout('22:00:00', $result['hours'][0]['closes_at'], "$scenario preserves existing closing time");
    expectCheckout(1, count($result['bookings']), "$scenario preserves the original reservation");
}
$expired = checkoutWorker('owner_expired');
expectCheckout(200, $expired['http_status'], 'An expired unpaid hold does not block schedule updates');
expectCheckout('17:00:00', $expired['hours'][0]['closes_at'], 'Expired hold permits the configured closing time');
echo "PASS {$checks} checkout assertions through the real controller; CLI workers and TEMPORARY tables only.\n";
