<?php
declare(strict_types=1);

// Only connection-local TEMPORARY tables are written. No gateway requests,
// real reservations, emails, or payment webhooks are created by this script.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/BookingVnpay.php';

putenv('VNPAY_TMN_CODE=TEST1234');
putenv('VNPAY_HASH_SECRET=temporary-test-secret');
putenv('VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
putenv('VNPAY_RETURN_URL=http://localhost/payment-result');
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$config = BookingVnpay::config();
$pdo = (new Database())->getConnection();
$pdo->exec("SET time_zone = '+07:00'");
$now = new DateTimeImmutable('2030-01-01 09:00:00+07:00');
$checks = 0;
function same(mixed $expected, mixed $actual, string $message): void {
    global $checks;
    $checks++;
    if ($expected !== $actual) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
}
function callback(int $id, array $overrides = []): array {
    global $config;
    $params = array_replace(['vnp_TmnCode' => 'TEST1234', 'vnp_TxnRef' => 'BKG' . $id . str_repeat('a', 32),
        'vnp_Amount' => '20000000', 'vnp_ResponseCode' => '00', 'vnp_TransactionStatus' => '00',
        'vnp_TransactionNo' => (string)(10000 + $id), 'vnp_PayDate' => '20300101090100'], $overrides);
    $params['vnp_SecureHash'] = hash_hmac('sha512', BookingVnpay::query($params), $config['VNPAY_HASH_SECRET']);
    return $params;
}
function state(int $id): array {
    global $pdo;
    $stmt = $pdo->prepare('SELECT b.status booking_status,b.expires_at,p.status payment_status,p.vnp_transaction_no,p.paid_at FROM bookings b JOIN booking_payments p ON p.booking_id=b.booking_id WHERE b.booking_id=?');
    $stmt->execute([$id]);
    return $stmt->fetch(PDO::FETCH_ASSOC);
}
try {
    $pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY)');
    $pdo->exec("CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT,booking_id INT,payment_id BIGINT,event_type VARCHAR(40),amount DECIMAL(12,2),payment_method VARCHAR(30),actor_user_id INT NULL,idempotency_key VARCHAR(120) UNIQUE,details JSON,created_at DATETIME)");
    $pdo->exec("CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY,user_id INT NOT NULL,court_id INT NOT NULL,status VARCHAR(30),start_time DATETIME,end_time DATETIME,expires_at DATETIME NULL,quoted_amount DECIMAL(12,2) NULL)");
    $pdo->exec("CREATE TEMPORARY TABLE booking_payments(payment_id INT PRIMARY KEY,booking_id INT NOT NULL UNIQUE,payment_method VARCHAR(30),vnp_txn_ref VARCHAR(100) UNIQUE,vnp_transaction_no VARCHAR(30) NULL UNIQUE,vnp_response_code VARCHAR(2) NULL,amount DECIMAL(12,2),status VARCHAR(30),paid_at DATETIME NULL)");
    $court = $pdo->prepare('INSERT INTO courts VALUES (?)');
    $booking = $pdo->prepare('INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?)');
    $payment = $pdo->prepare('INSERT INTO booking_payments VALUES (?,?,?,?,NULL,NULL,?,?,NULL)');
    for ($id = 1; $id <= 12; $id++) {
        $court->execute([$id]);
        $booking->execute([$id, 101, $id === 9 ? 8 : $id,
            $id === 5 || $id === 9 ? 'confirmed' : ($id === 11 ? 'expired' : 'pending'),
            '2030-01-02 10:00:00', '2030-01-02 11:00:00',
            $id === 5 || $id === 9 ? null : ($id === 3 ? '2030-01-01 08:59:59' : '2030-01-01 09:15:00'),
            $id === 7 ? '210000.00' : '200000.00']);
        $payment->execute([$id, $id, $id === 5 ? 'cash' : 'vnpay', 'BKG' . $id . str_repeat('a', 32), '200000.00', $id === 11 ? 'expired' : 'pending']);
    }

    same('20000000', BookingVnpay::minorUnits('200000.00'), 'Amount uses exact provider units');
    same('123', BookingVnpay::minorUnits('1.23'), 'Fractional money encoding is exact');
    $request = BookingVnpay::createRequest($config, 42, '200000', $now->modify('+15 minutes'));
    parse_str((string)parse_url($request['payment_url'], PHP_URL_QUERY), $outgoing);
    $outgoingHash = $outgoing['vnp_SecureHash']; unset($outgoing['vnp_SecureHash']);
    same('sandbox.vnpayment.vn', parse_url($request['payment_url'], PHP_URL_HOST), 'Only Sandbox URL is built');
    same('http://localhost/court-booking/payment-result', $outgoing['vnp_ReturnUrl'], 'Booking has its own return page');
    same(hash_hmac('sha512', BookingVnpay::query($outgoing), $config['VNPAY_HASH_SECRET']), $outgoingHash, 'Outgoing signature matches exact parameters');

    $forged = callback(1); $forged['vnp_Amount'] = '1';
    same('97', BookingVnpay::process($pdo, $forged, null, $now)['RspCode'], 'Forged amount fails signature');
    same('pending', state(1)['payment_status'], 'Invalid signature does not update payment');
    same('99', BookingVnpay::process($pdo, callback(1, ['vnp_TmnCode' => 'WRONG123']), null, $now)['RspCode'], 'Signed wrong merchant is rejected');
    same('04', BookingVnpay::process($pdo, callback(2, ['vnp_Amount' => '19999900']), null, $now)['RspCode'], 'Signed incorrect amount is rejected');
    same('pending', state(2)['payment_status'], 'Amount mismatch leaves payment untouched');
    same(false, BookingVnpay::process($pdo, callback(6), 999, $now)['success'], 'Another customer cannot verify this reservation');
    same('pending', state(6)['booking_status'], 'Ownership failure leaves reservation untouched');
    same('04', BookingVnpay::process($pdo, callback(7), null, $now)['RspCode'], 'Payment must agree with immutable booking quote');

    $paid = BookingVnpay::process($pdo, callback(1), 101, $now);
    same(true, $paid['success'], 'Valid signed success is accepted');
    same('paid', $paid['data']['status'], 'Success reports paid');
    same('confirmed', state(1)['booking_status'], 'Paid reservation is confirmed');
    same('paid', state(1)['payment_status'], 'Payment is marked paid only after verification');
    same(null, state(1)['expires_at'], 'Paid reservation no longer expires');
    same(true, state(1)['paid_at'] !== null, 'Verified payment gets a timestamp');
    same(1, (int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE idempotency_key='received:1'")->fetchColumn(), 'Verified success creates one cash receipt event');
    $afterPaid = state(1);
    $repeated = BookingVnpay::process($pdo, callback(1), null, $now);
    same('02', $repeated['RspCode'], 'Repeated paid callback is acknowledged as processed');
    same(true, $repeated['data']['already_processed'], 'Repeat is identified');
    same($afterPaid, state(1), 'Repeated callback does not rewrite payment');
    same(1, (int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE idempotency_key='received:1'")->fetchColumn(), 'Repeated callback does not multiply receipt events');
    same(false, BookingVnpay::process($pdo, callback(1, ['vnp_ResponseCode' => '24', 'vnp_TransactionStatus' => '02', 'vnp_TransactionNo' => '0']), null, $now)['success'], 'Conflicting failure cannot undo paid payment');
    same($afterPaid, state(1), 'Conflicting failure keeps confirmed payment intact');

    same('needs_review', BookingVnpay::process($pdo, callback(3), null, $now)['data']['status'], 'Payment after hold expiry is reconciled');
    same('expired', state(3)['booking_status'], 'Late payment does not confirm an expired slot');
    same('needs_review', state(3)['payment_status'], 'Late receipt is retained for reconciliation');
    same('200000.00', $pdo->query("SELECT amount FROM booking_finance_events WHERE idempotency_key='received:3'")->fetchColumn(), 'Late verified receipt remains actual money received');
    same('needs_review', BookingVnpay::process($pdo, callback(8), null, $now)['data']['status'], 'Occupied slot cannot be double-confirmed');
    same('confirmed', state(9)['booking_status'], 'Other reservation remains confirmed');
    same('needs_review', BookingVnpay::process($pdo, callback(11), null, $now)['data']['status'], 'Already-expired payment still records a genuine late receipt');

    $failed = BookingVnpay::process($pdo, callback(4, ['vnp_ResponseCode' => '24', 'vnp_TransactionStatus' => '02', 'vnp_TransactionNo' => '0']), null, $now);
    same(true, $failed['success'], 'A signed provider cancellation is a verified result');
    same('failed', $failed['data']['status'], 'Cancellation reports failure to frontend');
    same('cancelled', state(4)['booking_status'], 'Cancelled payment releases hold');
    same('expired', state(4)['payment_status'], 'Failure is not counted as paid');
    same(null, state(4)['paid_at'], 'Failure has no payment timestamp');
    same(0, (int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE booking_id=4 AND event_type='payment_received'")->fetchColumn(), 'Failure has no actual receipt event');
    same(1, (int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE booking_id=4 AND event_type='payment_failed'")->fetchColumn(), 'Verified failure is audited separately');
    same(false, BookingVnpay::process($pdo, callback(10, ['vnp_TransactionNo' => '10001']), null, $now)['success'], 'Provider transaction cannot fund two reservations');
    same('pending', state(10)['payment_status'], 'Duplicate transaction leaves second payment unpaid');
    same('99', BookingVnpay::process($pdo, callback(12, ['vnp_ResponseCode' => '01', 'vnp_TransactionStatus' => '01']), null, $now)['RspCode'], 'Unfinished state is not final failure');
    same('pending', state(12)['payment_status'], 'Unfinished callback leaves payment pending');
    $cash = state(5);
    same('01', BookingVnpay::process($pdo, callback(5), null, $now)['RspCode'], 'Cash reservation cannot be paid through a forged gateway association');
    same($cash, state(5), 'Cash reservation is still confirmed and unpaid');

    putenv('VNPAY_URL=https://pay.vnpay.vn/vpcpay.html');
    same(false, BookingVnpay::availability()['vnpay'], 'Production gateway is unavailable for requested Sandbox flow');
    putenv('VNPAY_URL=https://user@sandbox.vnpayment.vn/paymentv2/vpcpay.html');
    same(false, BookingVnpay::availability()['vnpay'], 'Gateway credentials in URL are rejected');
    putenv('VNPAY_URL=https://sandbox.vnpayment.vn/other-path');
    same(false, BookingVnpay::availability()['vnpay'], 'Incorrect Sandbox path is rejected before booking');
    putenv('VNPAY_URL=https://sandbox.vnpayment.vn:8443/paymentv2/vpcpay.html');
    same(false, BookingVnpay::availability()['vnpay'], 'Nonstandard Sandbox port is rejected before booking');
    echo "PASS {$checks} VNPay booking assertions; MySQL TEMPORARY tables only.\n";
} finally {
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS booking_finance_events');
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS booking_payments');
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS bookings');
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS courts');
}
