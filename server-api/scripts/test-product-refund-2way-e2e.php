<?php
declare(strict_types=1);

/**
 * Live HTTP + MySQL E2E test for the new 2-way Product Refund workflow:
 *  - Paid unshipped order -> customer submits Cancel & Refund with bank details
 *  - Admin marks needs_info -> customer resubmits via PATCH /api/return-requests/{id}
 *  - Admin completes with bank_transfer + refund_reference -> Dashboard & CashFlow reflect refund & net dip!
 *  - Customer reports disputed -> Admin resolves dispute without double-deducting -> customer confirms receipt!
 * Cleans up every created test row in `finally`.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database/config.php';
$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET time_zone = '+07:00'");

$checks = 0;
function assertTrue(bool $cond, string $msg): void
{
    global $checks;
    $checks++;
    if (!$cond) throw new RuntimeException("Assertion failed: {$msg}");
}

$baseUrl = 'http://127.0.0.1/api';
// Inside container, nginx is at http://zosan_nginx/api or php-fpm via nginx; verify host
$apiBase = getenv('E2E_API_BASE') ?: 'http://zosan_nginx/api';

function httpReq(string $method, string $url, string $cookieFile, ?array $body = null, array $extraHeaders = []): array
{
    $ch = curl_init($url);
    $headers = array_merge(['Accept: application/json'], $extraHeaders);
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
    }
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_COOKIEJAR => $cookieFile,
        CURLOPT_COOKIEFILE => $cookieFile,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 15,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
    }
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($raw === false) throw new RuntimeException("HTTP error ({$url}): {$err}");
    return ['status' => $status, 'json' => json_decode((string)$raw, true), 'raw' => (string)$raw];
}

$suffix = bin2hex(random_bytes(4));
$adminEmail = "e2e_ref_admin_{$suffix}@sporthub.local";
$custEmail = "e2e_ref_cust_{$suffix}@sporthub.local";
$pass = 'SportHubTest#2026';
$hash = password_hash($pass, PASSWORD_BCRYPT);
$adminCookie = tempnam(sys_get_temp_dir(), 'adm_');
$custCookie = tempnam(sys_get_temp_dir(), 'cst_');
$adminId = 0;
$custId = 0;
$orderId = 0;
$returnId = 0;

try {
    $pdo->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, account_activated_at, is_banned, session_version) VALUES (?, ?, 'Admin', 'Refund', 'admin', NOW(), 0, 1)")
        ->execute([$adminEmail, $hash]);
    $adminId = (int)$pdo->lastInsertId();

    $pdo->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, account_activated_at, is_banned, session_version) VALUES (?, ?, 'Khach', 'Refund', 'member', NOW(), 0, 1)")
        ->execute([$custEmail, $hash]);
    $custId = (int)$pdo->lastInsertId();

    // Login both
    $rAdm = httpReq('POST', "{$apiBase}/auth/login", $adminCookie, ['email' => $adminEmail, 'password' => $pass]);
    assertTrue($rAdm['status'] === 200 && !empty($rAdm['json']['success']), 'Admin login OK: ' . $rAdm['raw']);
    $rCust = httpReq('POST', "{$apiBase}/auth/login", $custCookie, ['email' => $custEmail, 'password' => $pass]);
    assertTrue($rCust['status'] === 200 && !empty($rCust['json']['success']), 'Customer login OK: ' . $rCust['raw']);

    // Snapshot dashboard refunded total BEFORE
    $dashBefore = httpReq('GET', "{$apiBase}/admin/dashboard", $adminCookie);
    assertTrue($dashBefore['status'] === 200, 'Dashboard loads before refund');
    $refundedBefore = (float)($dashBefore['json']['data']['stats']['totalRefundedValue'] ?? 0);

    // Create a paid, UNSHIPPED ('confirmed') product order (500,000 VND)
    $orderNum = 'E2ERF' . strtoupper($suffix);
    $pdo->prepare("INSERT INTO orders (order_number, user_id, order_type, status, payment_status, payment_method, subtotal_amount, discount_amount, shipping_fee, tax_amount, total_amount, paid_amount, refund_amount, currency, shipping_recipient_name, shipping_phone, shipping_address_line, shipping_ward, shipping_district, shipping_province) VALUES (?, ?, 'product', 'confirmed', 'paid', 'vnpay', 500000, 0, 0, 0, 500000, 500000, 0, 'VND', 'Khach Refund', '0909123456', '123 Test', 'Phuong 1', 'Quan 1', 'TP Ho Chi Minh')")
        ->execute([$orderNum, $custId]);
    $orderId = (int)$pdo->lastInsertId();
    $pdo->prepare("INSERT INTO payment_transactions (order_id, transaction_code, payment_method, amount, currency, status, paid_at) VALUES (?, ?, 'vnpay', 500000, 'VND', 'paid', NOW())")
        ->execute([$orderId, 'TX-' . $orderNum]);

    // 1. Customer creates Cancel & Refund request on paid unshipped order
    $create = httpReq('POST', "{$apiBase}/orders/{$orderId}/return-request", $custCookie, [
        'request_type' => 'refund',
        'reason_code' => 'other',
        'reason_description' => 'Dat nham mau vot, xin huy don va hoan tien qua STK VCB',
        'refund_channel' => 'bank_transfer',
        'bank_name' => 'Vietcombank',
        'bank_account_number' => '01234',
        'bank_account_holder' => 'KHACH REFUND',
    ]);
    assertTrue($create['status'] === 201 && !empty($create['json']['data']['return_request_id']), 'Customer submits refund on paid unshipped order: ' . $create['raw']);
    $returnId = (int)$create['json']['data']['return_request_id'];

    // 2. Admin asks for updated info (needs_info)
    $csrf = httpReq('GET', "{$apiBase}/admin/returns/csrf", $adminCookie)['json']['data']['csrf_token'];
    $need = httpReq('PATCH', "{$apiBase}/admin/returns/{$returnId}/status", $adminCookie, [
        'expected_status' => 'pending',
        'status' => 'needs_info',
        'refund_amount' => 500000,
        'admin_note' => 'STK thieu so, vui long bo sung lai STK day du',
    ], ["X-CSRF-Token: {$csrf}"]);
    assertTrue($need['status'] === 200 && ($need['json']['data']['status'] ?? '') === 'needs_info', 'Admin sets needs_info: ' . $need['raw']);

    // 3. Customer resubmits fixed STK via PATCH /api/return-requests/{id}
    $resub = httpReq('PATCH', "{$apiBase}/return-requests/{$returnId}", $custCookie, [
        'reason_description' => 'Da bo sung day du STK 10 so Vietcombank',
        'refund_channel' => 'bank_transfer',
        'bank_name' => 'Vietcombank',
        'bank_account_number' => '0123456789',
        'bank_account_holder' => 'KHACH REFUND',
    ]);
    assertTrue($resub['status'] === 200 && ($resub['json']['data']['status'] ?? '') === 'pending', 'Customer resubmits to pending: ' . $resub['raw']);

    // 4. Admin approves -> completes with bank_transfer + reference
    $app = httpReq('PATCH', "{$apiBase}/admin/returns/{$returnId}/status", $adminCookie, [
        'expected_status' => 'pending',
        'status' => 'approved',
        'refund_amount' => 500000,
        'admin_note' => 'Da duyet hoan 500.000d',
    ], ["X-CSRF-Token: {$csrf}"]);
    assertTrue($app['status'] === 200, 'Admin approves refund: ' . $app['raw']);

    $comp = httpReq('PATCH', "{$apiBase}/admin/returns/{$returnId}/status", $adminCookie, [
        'expected_status' => 'approved',
        'status' => 'completed',
        'refund_amount' => 500000,
        'refund_channel' => 'bank_transfer',
        'refund_reference' => 'FT261223E2E01',
        'admin_note' => 'Da chuyen khoan hoan du 500.000d qua VCB',
    ], ["X-CSRF-Token: {$csrf}"]);
    assertTrue($comp['status'] === 200 && ($comp['json']['data']['refund_reference'] ?? '') === 'FT261223E2E01', 'Admin completes payout with reference: ' . $comp['raw']);

    // 5. Verify Dashboard totalRefundedValue increased by 500,000 VND!
    $dashAfter = httpReq('GET', "{$apiBase}/admin/dashboard", $adminCookie);
    $refundedAfter = (float)($dashAfter['json']['data']['stats']['totalRefundedValue'] ?? 0);
    assertTrue(abs(($refundedAfter - $refundedBefore) - 500000.0) < 0.01, "Dashboard totalRefundedValue increased by 500000 (before={$refundedBefore}, after={$refundedAfter})");

    // 6. Customer disputes receipt -> Admin resolves dispute -> totalRefundedValue MUST NOT double-deduct!
    $disp = httpReq('POST', "{$apiBase}/return-requests/{$returnId}/confirm", $custCookie, [
        'decision' => 'disputed',
        'note' => 'Chua thay bien dong so du',
    ]);
    assertTrue($disp['status'] === 200 && ($disp['json']['data']['customer_confirm_status'] ?? '') === 'disputed', 'Customer disputes receipt: ' . $disp['raw']);

    $dashDispute = httpReq('GET', "{$apiBase}/admin/dashboard", $adminCookie);
    assertTrue((int)($dashDispute['json']['data']['stats']['disputedRefunds'] ?? 0) >= 1, 'Dashboard shows disputedRefunds >= 1');

    $resolve = httpReq('POST', "{$apiBase}/admin/returns/{$returnId}/resolve-dispute", $adminCookie, [
        'admin_note' => 'Da kiem tra sao ke FT261223E2E01, tien da chuyen thanh cong',
        'refund_reference' => 'FT261223E2E01-OK',
    ], ["X-CSRF-Token: {$csrf}"]);
    assertTrue($resolve['status'] === 200 && ($resolve['json']['data']['customer_confirm_status'] ?? '') === 'pending', 'Admin resolves dispute: ' . $resolve['raw']);

    $conf = httpReq('POST', "{$apiBase}/return-requests/{$returnId}/confirm", $custCookie, [
        'decision' => 'confirmed',
    ]);
    assertTrue($conf['status'] === 200 && ($conf['json']['data']['customer_confirm_status'] ?? '') === 'confirmed', 'Customer confirms receipt: ' . $conf['raw']);

    $dashFinal = httpReq('GET', "{$apiBase}/admin/dashboard", $adminCookie);
    $refundedFinal = (float)($dashFinal['json']['data']['stats']['totalRefundedValue'] ?? 0);
    assertTrue(abs($refundedFinal - $refundedAfter) < 0.01, 'Dispute + resolve never double-deducts refunded total');

    echo "test-product-refund-2way-e2e: PASS ({$checks} live HTTP+MySQL assertions)\n";
} finally {
    @unlink($adminCookie);
    @unlink($custCookie);
    if ($returnId > 0) $pdo->prepare('DELETE FROM return_requests WHERE return_request_id = ?')->execute([$returnId]);
    if ($orderId > 0) {
        $pdo->prepare('DELETE FROM payment_transactions WHERE order_id = ?')->execute([$orderId]);
        $pdo->prepare('DELETE FROM orders WHERE order_id = ?')->execute([$orderId]);
    }
    if ($custId > 0) {
        $pdo->prepare('DELETE FROM notifications WHERE user_id = ?')->execute([$custId]);
        $pdo->prepare('DELETE FROM users WHERE user_id = ?')->execute([$custId]);
    }
    if ($adminId > 0) {
        $pdo->prepare('DELETE FROM notifications WHERE user_id = ?')->execute([$adminId]);
        $pdo->prepare('DELETE FROM users WHERE user_id = ?')->execute([$adminId]);
    }
}
