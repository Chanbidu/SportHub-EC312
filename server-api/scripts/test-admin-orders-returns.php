<?php

declare(strict_types=1);

/**
 * Automated end-to-end API tests for:
 *  - Admin Orders routes (GET /csrf, GET /{id}, PATCH /{id}/status, POST /{id}/confirm-payment)
 *  - Duplicate coupon routes cleanup check
 *  - Admin Returns workflow (GET /csrf, GET /admin/returns, GET /{id}, PATCH /{id}/status)
 *  - Financial sync between return completion, orders.refund_amount, and payment_transactions
 *
 * Creates isolated temporary test records in DB and deletes them in finally().
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../controllers/AdminSalesPerformance.php';
require_once __DIR__ . '/../services/AdminCashFlow.php';

$checks = 0;
function assertTrue(bool $cond, string $msg): void
{
    global $checks;
    $checks++;
    if (!$cond) {
        throw new RuntimeException("ASSERTION FAILED: {$msg}");
    }
}
function assertSame(mixed $expected, mixed $actual, string $msg): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) {
        throw new RuntimeException(
            "ASSERTION FAILED ({$msg}): expected " . json_encode($expected, JSON_UNESCAPED_UNICODE)
            . ', got ' . json_encode($actual, JSON_UNESCAPED_UNICODE)
        );
    }
}

$baseUrl = 'http://zosan_nginx/api';
$cookieFile = tempnam(sys_get_temp_dir(), 'zosan_test_cookie_');

function httpCall(string $method, string $path, ?array $body = null, array $headers = [], ?string $cookieFile = null): array
{
    global $baseUrl;
    $ch = curl_init($baseUrl . $path);
    $hdrs = ['Accept: application/json'];
    if ($body !== null) {
        $hdrs[] = 'Content-Type: application/json';
    }
    foreach ($headers as $k => $v) {
        $hdrs[] = "{$k}: {$v}";
    }
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $hdrs,
        CURLOPT_TIMEOUT => 10,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
    }
    if ($cookieFile !== null) {
        curl_setopt($ch, CURLOPT_COOKIEJAR, $cookieFile);
        curl_setopt($ch, CURLOPT_COOKIEFILE, $cookieFile);
    }
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($raw === false) {
        throw new RuntimeException("HTTP call failed ({$method} {$path}): {$err}");
    }
    $json = json_decode($raw, true);
    return ['status' => $status, 'raw' => $raw, 'json' => is_array($json) ? $json : null];
}

// 1. Static check: api.php has no duplicate routes and has all required admin order/return routes
$apiSrc = file_get_contents(__DIR__ . '/../routes/api.php');
preg_match_all('/\$router->add\(\s*[\'"]([^\'"]+)[\'"]\s*,\s*[\'"]([^\'"]+)[\'"]/', (string)$apiSrc, $matches, PREG_SET_ORDER);
$routeCounts = [];
foreach ($matches as $m) {
    $key = strtoupper($m[1]) . ' ' . trim($m[2], '/');
    $routeCounts[$key] = ($routeCounts[$key] ?? 0) + 1;
}
foreach ($routeCounts as $key => $cnt) {
    assertSame(1, $cnt, "No duplicate route: {$key}");
}
foreach ([
    'GET admin/orders/csrf',
    'GET admin/orders',
    'GET admin/orders/{identifier}',
    'PATCH admin/orders/{identifier}/status',
    'POST admin/orders/{identifier}/confirm-payment',
    'GET admin/returns/csrf',
    'GET admin/returns',
    'GET admin/returns/{identifier}',
    'PATCH admin/returns/{identifier}/status',
] as $requiredRoute) {
    assertTrue(isset($routeCounts[$requiredRoute]), "Route registered: {$requiredRoute}");
}

// 2. Unauthenticated requests must be rejected with 401
foreach (['GET /admin/orders', 'GET /admin/orders/csrf', 'GET /admin/orders/1', 'GET /admin/returns', 'GET /admin/returns/csrf'] as $ep) {
    [$m, $p] = explode(' ', $ep, 2);
    $res = httpCall($m, $p, null, [], null);
    assertSame(401, $res['status'], "Unauthenticated {$ep} returns 401");
}

// 3. Create isolated admin session directly via PHP session handler? Better: create temp admin + member users & log in via /api/auth/login
$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$testRunId = bin2hex(random_bytes(5));
$adminEmail = "test_admin_{$testRunId}@sporthub.local";
$memberEmail = "test_member_{$testRunId}@sporthub.local";
$testPassword = 'TestPass!2026';
$passwordHash = password_hash($testPassword, PASSWORD_BCRYPT);

$adminUserId = null;
$memberUserId = null;
$codOrderId = null;
$vietqrOrderId = null;
$vnpayOrderId = null;
$extraOrderIds = [];
$memberCookie = tempnam(sys_get_temp_dir(), 'zosan_member_cookie_');

try {
    $stmtUser = $pdo->prepare(
        "INSERT INTO users (email, password_hash, first_name, last_name, role, account_activated_at, is_banned, session_version)
         VALUES (?, ?, ?, ?, ?, NOW(), 0, 1)"
    );
    $stmtUser->execute([$adminEmail, $passwordHash, 'Test', 'Admin', 'admin']);
    $adminUserId = (int)$pdo->lastInsertId();

    $stmtUser->execute([$memberEmail, $passwordHash, 'Test', 'Member', 'member']);
    $memberUserId = (int)$pdo->lastInsertId();

    // Login as member & verify 403 on admin endpoints
    $memberLogin = httpCall('POST', '/auth/login', ['email' => $memberEmail, 'password' => $testPassword], [], $memberCookie);
    assertSame(200, $memberLogin['status'], 'Member login succeeds');
    $memberBlocked = httpCall('GET', '/admin/orders', null, [], $memberCookie);
    assertSame(403, $memberBlocked['status'], 'Member blocked from /admin/orders');
    $memberBlockedRet = httpCall('GET', '/admin/returns', null, [], $memberCookie);
    assertSame(403, $memberBlockedRet['status'], 'Member blocked from /admin/returns');

    // Login as admin
    $adminLogin = httpCall('POST', '/auth/login', ['email' => $adminEmail, 'password' => $testPassword], [], $cookieFile);
    assertSame(200, $adminLogin['status'], 'Admin login succeeds');
    assertTrue(($adminLogin['json']['success'] ?? false) === true, 'Admin login JSON success');

    // Create 3 isolated orders (COD delivered unpaid, VietQR packing unpaid, VNPAY pending unpaid)
    $stmtOrder = $pdo->prepare(
        "INSERT INTO orders (
            user_id, order_number, order_type, status, payment_status, payment_method,
            fulfillment_status, currency, subtotal_amount, discount_amount, shipping_fee,
            tax_amount, total_amount, paid_amount, refund_amount,
            shipping_recipient_name, shipping_phone, shipping_address_line,
            shipping_ward, shipping_district, shipping_province
         ) VALUES (?, ?, 'product', ?, 'unpaid', ?, 'unfulfilled', 'VND', ?, 0, 0, 0, ?, 0, 0, 'Test Buyer', '0901234567', '123 Test St', 'Linh Trung', 'Thu Duc', 'TP.HCM')"
    );
    $stmtOrder->execute([$memberUserId, "TSTCOD{$testRunId}", 'delivered', 'cod', 500000, 500000]);
    $codOrderId = (int)$pdo->lastInsertId();

    $stmtOrder->execute([$memberUserId, "TSTQR{$testRunId}", 'packing', 'vietqr', 800000, 800000]);
    $vietqrOrderId = (int)$pdo->lastInsertId();

    $stmtOrder->execute([$memberUserId, "TSTVNP{$testRunId}", 'packing', 'vnpay', 900000, 900000]);
    $vnpayOrderId = (int)$pdo->lastInsertId();

    // Test GET /admin/orders/{id} (previously 404!)
    $codDetail = httpCall('GET', "/admin/orders/{$codOrderId}", null, [], $cookieFile);
    assertSame(200, $codDetail['status'], 'GET /admin/orders/{codId} returns 200');
    assertTrue(array_key_exists('next_status', $codDetail['json']['data'] ?? []), 'COD detail contains next_status key');
    assertSame(null, $codDetail['json']['data']['next_status'], 'Unpaid COD delivered order cannot complete yet');
    assertSame(true, $codDetail['json']['data']['can_confirm_payment'] ?? false, 'Unpaid COD order allows manual payment confirm');
    assertSame('completion_requires_payment', $codDetail['json']['data']['payment_block_reason'] ?? null, 'Explains completion payment block');

    $qrDetail = httpCall('GET', "/admin/orders/{$vietqrOrderId}", null, [], $cookieFile);
    assertSame(200, $qrDetail['status'], 'GET /admin/orders/{qrId} returns 200');
    assertTrue(array_key_exists('next_status', $qrDetail['json']['data'] ?? []), 'QR detail contains next_status key');
    assertSame(null, $qrDetail['json']['data']['next_status'], 'Unpaid VietQR packing order cannot ship yet');
    assertSame(true, $qrDetail['json']['data']['can_confirm_payment'] ?? false, 'Unpaid VietQR order allows manual payment confirm');
    assertSame('prepaid_shipping_requires_payment', $qrDetail['json']['data']['payment_block_reason'] ?? null, 'Explains prepaid shipping payment block');

    $vnpDetail = httpCall('GET', "/admin/orders/{$vnpayOrderId}", null, [], $cookieFile);
    assertSame(200, $vnpDetail['status'], 'GET /admin/orders/{vnpId} returns 200');
    assertSame(false, $vnpDetail['json']['data']['can_confirm_payment'] ?? true, 'VNPAY order must NOT allow manual payment confirm');

    // Test GET /admin/orders/csrf (previously 404!)
    $orderCsrfRes = httpCall('GET', '/admin/orders/csrf', null, [], $cookieFile);
    assertSame(200, $orderCsrfRes['status'], 'GET /admin/orders/csrf returns 200');
    $orderCsrf = (string)($orderCsrfRes['json']['data']['csrf_token'] ?? '');
    assertTrue(strlen($orderCsrf) === 64, 'Orders CSRF token is 64 hex chars');

    // Missing CSRF must be rejected with 403
    $noCsrfConfirm = httpCall('POST', "/admin/orders/{$codOrderId}/confirm-payment", ['transaction_code' => 'COD-1'], [], $cookieFile);
    assertSame(403, $noCsrfConfirm['status'], 'confirm-payment without CSRF returns 403');

    // Manual confirm on VNPAY must be rejected with 409
    $vnpConfirm = httpCall('POST', "/admin/orders/{$vnpayOrderId}/confirm-payment", [], ['X-CSRF-Token' => $orderCsrf], $cookieFile);
    assertSame(409, $vnpConfirm['status'], 'confirm-payment on VNPAY returns 409');

    // Confirm COD payment -> unlocks next_status = completed!
    $codConfirm = httpCall('POST', "/admin/orders/{$codOrderId}/confirm-payment", [
        'transaction_code' => "COD-REC-{$testRunId}",
        'note' => 'Shipper da nop tien mat',
    ], ['X-CSRF-Token' => $orderCsrf], $cookieFile);
    assertSame(200, $codConfirm['status'], 'COD confirm-payment returns 200');
    assertSame('paid', $codConfirm['json']['data']['payment_status'] ?? null, 'COD payment_status becomes paid');
    assertSame('completed', $codConfirm['json']['data']['next_status'] ?? null, 'COD next_status unlocks to completed');

    // Now advance COD order from delivered -> completed
    $codComplete = httpCall('PATCH', "/admin/orders/{$codOrderId}/status", [
        'expected_status' => 'delivered',
        'status' => 'completed',
    ], ['X-CSRF-Token' => $orderCsrf], $cookieFile);
    assertSame(200, $codComplete['status'], 'COD delivered -> completed succeeds after payment confirmation');
    assertSame('completed', $codComplete['json']['data']['status'] ?? null, 'COD status is now completed');

    // Confirm VietQR payment -> unlocks next_status = shipping!
    $qrConfirm = httpCall('POST', "/admin/orders/{$vietqrOrderId}/confirm-payment", [
        'transaction_code' => "VQR-{$testRunId}",
    ], ['X-CSRF-Token' => $orderCsrf], $cookieFile);
    assertSame(200, $qrConfirm['status'], 'VietQR confirm-payment returns 200');
    assertSame('shipping', $qrConfirm['json']['data']['next_status'] ?? null, 'VietQR next_status unlocks to shipping');

    // Customer submits return request on completed COD order
    $createRet = httpCall('POST', "/orders/{$codOrderId}/return-request", [
        'request_type' => 'refund',
        'reason_code' => 'defective',
        'reason_description' => 'San pham bi loi duong may can hoan tien mot phan.',
    ], [], $memberCookie);
    assertSame(201, $createRet['status'], 'Customer creates return request (201)');
    $returnId = (int)($createRet['json']['data']['return_request_id'] ?? 0);
    assertTrue($returnId > 0, 'Return request ID returned');

    // Duplicate active return request must be blocked with 409
    $dupRet = httpCall('POST', "/orders/{$codOrderId}/return-request", [
        'request_type' => 'refund',
        'reason_code' => 'defective',
        'reason_description' => 'Gui trung yeu cau lan hai de kiem tra chan trung.',
    ], [], $memberCookie);
    assertSame(409, $dupRet['status'], 'Duplicate active return request blocked with 409');

    // Admin lists & inspects return request
    $retList = httpCall('GET', "/admin/returns?q=TSTCOD{$testRunId}", null, [], $cookieFile);
    assertSame(200, $retList['status'], 'GET /admin/returns returns 200');
    assertSame(1, count($retList['json']['data']['returns'] ?? []), 'Search finds exact test return request');

    $retDetail = httpCall('GET', "/admin/returns/{$returnId}", null, [], $cookieFile);
    assertSame(200, $retDetail['status'], 'GET /admin/returns/{id} returns 200');
    assertSame(500000, (int)round((float)($retDetail['json']['data']['max_refundable'] ?? 0)), 'max_refundable equals paid order total');

    $retCsrfRes = httpCall('GET', '/admin/returns/csrf', null, [], $cookieFile);
    assertSame(200, $retCsrfRes['status'], 'GET /admin/returns/csrf returns 200');
    $retCsrf = (string)($retCsrfRes['json']['data']['csrf_token'] ?? '');
    assertTrue(strlen($retCsrf) === 64, 'Returns CSRF token is 64 hex chars');

    // Rejection without reason must fail with 422
    $badReject = httpCall('PATCH', "/admin/returns/{$returnId}/status", [
        'expected_status' => 'pending',
        'status' => 'rejected',
        'admin_note' => '',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile);
    assertSame(422, $badReject['status'], 'Rejecting return without note returns 422');

    // Refund amount exceeding order total must fail with 422
    $overRefund = httpCall('PATCH', "/admin/returns/{$returnId}/status", [
        'expected_status' => 'pending',
        'status' => 'approved',
        'refund_amount' => 999999,
        'admin_note' => 'Over refund check',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile);
    assertSame(422, $overRefund['status'], 'Refund exceeding paid amount returns 422');

    // Approve partial refund (200,000 VND)
    $approveRet = httpCall('PATCH', "/admin/returns/{$returnId}/status", [
        'expected_status' => 'pending',
        'status' => 'approved',
        'refund_amount' => 200000,
        'admin_note' => 'Da duyet hoan 200.000d do loi ky thuat',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile);
    assertSame(200, $approveRet['status'], 'Approving return returns 200');
    assertSame('approved', $approveRet['json']['data']['status'] ?? null, 'Return status becomes approved');

    // Stale expected_status must return 409
    $staleUpdate = httpCall('PATCH', "/admin/returns/{$returnId}/status", [
        'expected_status' => 'pending',
        'status' => 'completed',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile);
    assertSame(409, $staleUpdate['status'], 'Stale expected_status returns 409');

    // Complete partial refund -> updates order.refund_amount, order.payment_status = partially_refunded, inserts payment_transactions refunded
    $completeRet = httpCall('PATCH', "/admin/returns/{$returnId}/status", [
        'expected_status' => 'approved',
        'status' => 'completed',
        'refund_amount' => 200000,
        'admin_note' => 'Da chuyen khoan hoan 200.000d thanh cong',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile);
    assertSame(200, $completeRet['status'], 'Completing return returns 200');

    $orderAfter = $pdo->query("SELECT status, payment_status, refund_amount FROM orders WHERE order_id = {$codOrderId}")->fetch(PDO::FETCH_ASSOC);
    assertSame('completed', $orderAfter['status'], 'Partial refund keeps order status completed');
    assertSame('partially_refunded', $orderAfter['payment_status'], 'Partial refund sets payment_status partially_refunded');
    assertSame(200000, (int)round((float)$orderAfter['refund_amount']), 'Order refund_amount updated to 200000');

    $refundTxCount = (int)$pdo->query("SELECT COUNT(*) FROM payment_transactions WHERE order_id = {$codOrderId} AND status = 'refunded' AND amount = 200000")->fetchColumn();
    assertSame(1, $refundTxCount, 'Refund transaction recorded in payment_transactions');

    // Customer order detail now exposes admin_note & refund_amount
    $custOrderDetail = httpCall('GET', "/orders/{$codOrderId}", null, [], $memberCookie);
    assertSame(200, $custOrderDetail['status'], 'Customer GET /orders/{id} returns 200');
    $custRets = $custOrderDetail['json']['data']['return_requests'] ?? [];
    assertSame(1, count($custRets), 'Customer sees their return request');
    assertSame('completed', $custRets[0]['status'] ?? null, 'Customer sees completed return status');
    assertSame('Da chuyen khoan hoan 200.000d thanh cong', $custRets[0]['admin_note'] ?? null, 'Customer sees admin_note');

    // Admin Dashboard endpoint includes pendingReturns and returns 200
    $dashRes = httpCall('GET', '/admin/dashboard', null, [], $cookieFile);
    assertSame(200, $dashRes['status'], 'GET /admin/dashboard returns 200');
    assertTrue(array_key_exists('pendingReturns', $dashRes['json']['data']['stats'] ?? []), 'Dashboard stats includes pendingReturns');

    // === REGRESSION TESTS FOR EDGE CASES ===
    // A. payment_block_reason must be NULL (not misleadingly asking for payment) on delivered+partially_refunded and packing+failed
    $stmtOrder->execute([$memberUserId, "TSTPR{$testRunId}", 'delivered', 'cod', 500000, 500000]);
    $prOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $prOrderId;
    $pdo->exec("UPDATE orders SET payment_status = 'partially_refunded', paid_amount = 500000, refund_amount = 200000 WHERE order_id = {$prOrderId}");
    $prDetail = httpCall('GET', "/admin/orders/{$prOrderId}", null, [], $cookieFile);
    assertSame(200, $prDetail['status'], 'GET delivered+partially_refunded order returns 200');
    assertSame(null, $prDetail['json']['data']['next_status'], 'delivered+partially_refunded has null next_status');
    assertSame(false, $prDetail['json']['data']['can_confirm_payment'], 'delivered+partially_refunded cannot confirm payment');
    assertSame(null, $prDetail['json']['data']['payment_block_reason'], 'delivered+partially_refunded must not report payment_block_reason');

    $stmtOrder->execute([$memberUserId, "TSTFL{$testRunId}", 'packing', 'vnpay', 500000, 500000]);
    $flOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $flOrderId;
    $pdo->exec("UPDATE orders SET payment_status = 'failed' WHERE order_id = {$flOrderId}");
    $flDetail = httpCall('GET', "/admin/orders/{$flOrderId}", null, [], $cookieFile);
    assertSame(200, $flDetail['status'], 'GET packing+failed order returns 200');
    assertSame(null, $flDetail['json']['data']['payment_block_reason'], 'packing+failed must not report prepaid_shipping_requires_payment');

    // B. Return request guards: reject booking order (400), unpaid COD refund (400), and >100-char reason_code (400 not 500)
    $stmtOrder->execute([$memberUserId, "TSTBK{$testRunId}", 'completed', 'vnpay', 300000, 300000]);
    $bkOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $bkOrderId;
    $pdo->exec("UPDATE orders SET order_type = 'booking', payment_status = 'paid', paid_amount = 300000 WHERE order_id = {$bkOrderId}");
    $bkRet = httpCall('POST', "/orders/{$bkOrderId}/return-request", [
        'request_type' => 'refund', 'reason_code' => 'other', 'reason_description' => 'Testing booking order return rejection',
    ], [], $memberCookie);
    assertSame(400, $bkRet['status'], 'Return request on booking order rejected with 400');

    $stmtOrder->execute([$memberUserId, "TSTUP{$testRunId}", 'shipping', 'cod', 300000, 300000]);
    $upOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $upOrderId;
    $upRet = httpCall('POST', "/orders/{$upOrderId}/return-request", [
        'request_type' => 'refund', 'reason_code' => 'other', 'reason_description' => 'Requesting refund on unpaid COD shipping order',
    ], [], $memberCookie);
    assertSame(400, $upRet['status'], 'Refund request on unpaid COD order rejected with 400');

    $longCodeRet = httpCall('POST', "/orders/{$codOrderId}/return-request", [
        'request_type' => 'return', 'reason_code' => str_repeat('a', 150), 'reason_description' => 'Testing long reason_code returns 400 not 500',
    ], [], $memberCookie);
    assertSame(400, $longCodeRet['status'], 'Overlong reason_code returns 400 (not 500)');

    // C. Sequential multi-partial refund -> full refund (200k + 300k = 500k) + CashFlow + SalesPerformance + fulfillment_status=returned
    $cfBefore = AdminCashFlow::load($pdo)['totals'];
    $spMonthsBefore = AdminSalesPerformance::load($pdo)['months'];
    $spBefore = end($spMonthsBefore);

    $stmtOrder->execute([$memberUserId, "TSTSQ{$testRunId}", 'completed', 'cod', 500000, 500000]);
    $sqOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $sqOrderId;
    $pdo->exec("UPDATE orders SET payment_status = 'paid', paid_amount = 500000, fulfillment_status = 'delivered' WHERE order_id = {$sqOrderId}");
    $pdo->prepare("INSERT INTO payment_transactions (order_id, transaction_code, payment_method, amount, currency, status, paid_at) VALUES (?, ?, 'cod', 500000, 'VND', 'paid', NOW())")
        ->execute([$sqOrderId, "TXSQ-{$testRunId}"]);

    $sq1Id = (int)(httpCall('POST', "/orders/{$sqOrderId}/return-request", [
        'request_type' => 'refund', 'reason_code' => 'defective', 'reason_description' => 'First partial refund 200k on sequential test',
    ], [], $memberCookie)['json']['data']['return_request_id'] ?? 0);
    assertTrue($sq1Id > 0, 'First sequential return created');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$sq1Id}/status", [
        'expected_status' => 'pending', 'status' => 'approved', 'refund_amount' => 200000, 'admin_note' => 'Approved part 1',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Approve part 1');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$sq1Id}/status", [
        'expected_status' => 'approved', 'status' => 'completed', 'refund_amount' => 200000, 'admin_note' => 'Completed part 1',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Complete part 1');

    $sq2Id = (int)(httpCall('POST', "/orders/{$sqOrderId}/return-request", [
        'request_type' => 'return', 'reason_code' => 'defective', 'reason_description' => 'Second return for remaining 300k full refund',
    ], [], $memberCookie)['json']['data']['return_request_id'] ?? 0);
    assertTrue($sq2Id > 0, 'Second sequential return created');
    $sq2Detail = httpCall('GET', "/admin/returns/{$sq2Id}", null, [], $cookieFile);
    assertSame(300000, (int)round((float)($sq2Detail['json']['data']['max_refundable'] ?? 0)), 'max_refundable reflects remaining 300000');
    assertSame(422, httpCall('PATCH', "/admin/returns/{$sq2Id}/status", [
        'expected_status' => 'pending', 'status' => 'approved', 'refund_amount' => 300001, 'admin_note' => 'Over remaining',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Over-refund above remaining balance rejected with 422');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$sq2Id}/status", [
        'expected_status' => 'pending', 'status' => 'approved', 'refund_amount' => 300000, 'admin_note' => 'Approved part 2',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Approve part 2');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$sq2Id}/status", [
        'expected_status' => 'approved', 'status' => 'completed', 'refund_amount' => 300000, 'admin_note' => 'Completed full return',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Complete part 2');

    $sqAfter = $pdo->query("SELECT status, payment_status, fulfillment_status, refund_amount FROM orders WHERE order_id = {$sqOrderId}")->fetch(PDO::FETCH_ASSOC);
    assertSame('refunded', $sqAfter['status'], 'Full return sets order status refunded');
    assertSame('refunded', $sqAfter['payment_status'], 'Full return sets payment_status refunded');
    assertSame('returned', $sqAfter['fulfillment_status'], 'Full return sets fulfillment_status returned');
    assertSame(500000, (int)round((float)$sqAfter['refund_amount']), 'Order refund_amount equals full 500000');

    $cfAfter = AdminCashFlow::load($pdo)['totals'];
    $spMonthsAfter = AdminSalesPerformance::load($pdo)['months'];
    $spAfter = end($spMonthsAfter);
    assertSame(500000, (int)round($cfAfter['productPayments'] - $cfBefore['productPayments']), 'CashFlow productPayments delta = 500000');
    assertSame(500000, (int)round($cfAfter['refunds'] - $cfBefore['refunds']), 'CashFlow refunds delta = 500000');
    assertSame(0, (int)round($cfAfter['netCashFlow'] - $cfBefore['netCashFlow']), 'CashFlow net delta = 0 on full refund');
    assertSame(500000, (int)round($spAfter['paidRevenue'] - $spBefore['paidRevenue']), 'SalesPerf paidRevenue delta = 500000');
    assertSame(500000, (int)round($spAfter['refunds'] - $spBefore['refunds']), 'SalesPerf refunds delta = 500000');
    assertSame(0, (int)round($spAfter['netRevenue'] - $spBefore['netRevenue']), 'SalesPerf netRevenue delta = 0 on full refund');

    // D. Exchange with 0 refund preserves paid status and inserts 0 refund transactions; exchange with full refund blocks subsequent refund requests (409)
    $stmtOrder->execute([$memberUserId, "TSTEX{$testRunId}", 'completed', 'cod', 249500, 249500]);
    $exOrderId = (int)$pdo->lastInsertId();
    $extraOrderIds[] = $exOrderId;
    $pdo->exec("UPDATE orders SET payment_status = 'paid', paid_amount = 249500 WHERE order_id = {$exOrderId}");
    $ex1Id = (int)(httpCall('POST', "/orders/{$exOrderId}/return-request", [
        'request_type' => 'exchange', 'reason_code' => 'wrong_size', 'reason_description' => 'Exchange size 41 to 42 with zero refund',
    ], [], $memberCookie)['json']['data']['return_request_id'] ?? 0);
    assertSame(200, httpCall('PATCH', "/admin/returns/{$ex1Id}/status", [
        'expected_status' => 'pending', 'status' => 'approved', 'refund_amount' => 0, 'admin_note' => 'Approved size swap',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Approve 0-refund exchange');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$ex1Id}/status", [
        'expected_status' => 'approved', 'status' => 'completed', 'refund_amount' => 0, 'admin_note' => 'Completed size swap',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Complete 0-refund exchange');
    $exAfter0 = $pdo->query("SELECT status, payment_status, refund_amount FROM orders WHERE order_id = {$exOrderId}")->fetch(PDO::FETCH_ASSOC);
    assertSame('paid', $exAfter0['payment_status'], '0-refund exchange preserves payment_status=paid');
    assertSame(0, (int)$pdo->query("SELECT COUNT(*) FROM payment_transactions WHERE order_id = {$exOrderId} AND status = 'refunded'")->fetchColumn(), '0-refund exchange inserts no refund tx');

    // Exchange with full 249,500 refund keeps order status completed, sets payment_status=refunded, and blocks later refund requests with 409
    $ex2Id = (int)(httpCall('POST', "/orders/{$exOrderId}/return-request", [
        'request_type' => 'exchange', 'reason_code' => 'wrong_size', 'reason_description' => 'Exchange out of stock so refund full 249500',
    ], [], $memberCookie)['json']['data']['return_request_id'] ?? 0);
    assertSame(200, httpCall('PATCH', "/admin/returns/{$ex2Id}/status", [
        'expected_status' => 'pending', 'status' => 'approved', 'refund_amount' => 249500, 'admin_note' => 'Out of stock refund',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Approve full-refund exchange');
    assertSame(200, httpCall('PATCH', "/admin/returns/{$ex2Id}/status", [
        'expected_status' => 'approved', 'status' => 'completed', 'refund_amount' => 249500, 'admin_note' => 'Refunded 249500',
    ], ['X-CSRF-Token' => $retCsrf], $cookieFile)['status'], 'Complete full-refund exchange');
    $dupRefundAfterFull = httpCall('POST', "/orders/{$exOrderId}/return-request", [
        'request_type' => 'refund', 'reason_code' => 'other', 'reason_description' => 'Attempt refund on already fully refunded order',
    ], [], $memberCookie);
    assertSame(409, $dupRefundAfterFull['status'], 'Refund request on fully refunded order rejected with 409');

    echo "PASS {$checks} assertions (live HTTP + MySQL E2E for admin orders, payment reconciliation & return workflow).\n";
} finally {
    // Cleanup all temporary test records cleanly
    try {
        $orderIds = array_filter(array_merge([$codOrderId, $vietqrOrderId, $vnpayOrderId], $extraOrderIds));
        if ($orderIds) {
            $in = implode(',', array_map('intval', $orderIds));
            $pdo->exec("DELETE FROM return_items WHERE return_request_id IN (SELECT return_request_id FROM return_requests WHERE order_id IN ({$in}))");
            $pdo->exec("DELETE FROM return_requests WHERE order_id IN ({$in})");
            $pdo->exec("DELETE FROM payment_transactions WHERE order_id IN ({$in})");
            $pdo->exec("DELETE FROM orders WHERE order_id IN ({$in})");
        }
        $userIds = array_filter([$adminUserId, $memberUserId]);
        if ($userIds) {
            $in = implode(',', array_map('intval', $userIds));
            try {
                $pdo->exec("DELETE FROM user_sessions WHERE user_id IN ({$in})");
            } catch (Throwable) {
                // ignore if table name differs
            }
            $pdo->exec("DELETE FROM users WHERE user_id IN ({$in})");
        }
    } catch (Throwable $cleanupErr) {
        fwrite(STDERR, "Cleanup warning: " . $cleanupErr->getMessage() . "\n");
    }
    @unlink($cookieFile);
    @unlink($memberCookie);
}
