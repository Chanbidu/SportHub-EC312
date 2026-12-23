<?php
declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Payment Controller (VNPAY Sandbox Integration)
 * ============================================================
 *
 * Provides two endpoints:
 *   POST   /api/checkout      – Create a VNPAY payment URL for an order.
 *   GET    /api/vnpay/ipn     – IPN (Instant Payment Notification) callback
 *                              from VNPAY sandbox.
 *
 * The controller relies on the existing Database class for PDO
 * connections and on the environment variables defined in `.env`:
 *   VNPAY_TMN_CODE, VNPAY_HASH_SECRET, VNPAY_URL, VNPAY_RETURN_URL
 *
 * All responses are JSON with the standard structure used across the
 * project:
 *   { "success": bool, "message": string, "data": array }
 *
 * ------------------------------------------------------------
 */

// Autoload and DB config – same pattern as other controllers
require_once __DIR__ . '/../database/config.php';

/** Helper: send JSON response and exit */
function sendResponse(bool $success, string $message, array $data = [], int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data' => $data,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Configuration must be injected by Docker env_file / server environment. */
function zosanPaymentConfig(): array
{
    $config = [];
    foreach (['VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET', 'VNPAY_URL', 'VNPAY_RETURN_URL'] as $name) {
        $value = getenv($name);
        $value = trim((string)($value !== false ? $value : ($_ENV[$name] ?? '')));
        if ($value === '') {
            throw new RuntimeException('Missing payment configuration: ' . $name);
        }
        $config[$name] = $value;
    }
    if (filter_var($config['VNPAY_URL'], FILTER_VALIDATE_URL) === false
        || parse_url($config['VNPAY_URL'], PHP_URL_SCHEME) !== 'https'
        || filter_var($config['VNPAY_RETURN_URL'], FILTER_VALIDATE_URL) === false
        || !in_array(parse_url($config['VNPAY_RETURN_URL'], PHP_URL_SCHEME), ['http', 'https'], true)) {
        throw new RuntimeException('Invalid VNPAY endpoint/return URL configuration.');
    }
    if (!preg_match('/^[A-Za-z0-9]{8}$/D', $config['VNPAY_TMN_CODE'])) {
        throw new RuntimeException('VNPAY_TMN_CODE must contain exactly 8 letters/digits.');
    }
    foreach (['VNPAY_URL', 'VNPAY_RETURN_URL'] as $key) {
        $parts = parse_url($config[$key]);
        if (isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])
            || ($key === 'VNPAY_URL' && isset($parts['query']))) {
            throw new RuntimeException('Invalid URL components in ' . $key);
        }
    }
    if (strlen($config['VNPAY_RETURN_URL']) < 10 || strlen($config['VNPAY_RETURN_URL']) > 255) {
        throw new RuntimeException('VNPAY_RETURN_URL must be 10 to 255 bytes.');
    }
    return $config;
}

/** Convert DECIMAL money to the gateway minor-unit string without float rounding. */
function zosanPaymentMinorUnits(string $amount): string
{
    if (!preg_match('/^([0-9]+)(?:\.([0-9]{1,2}))?$/D', $amount, $parts)) {
        throw new RuntimeException('Invalid payment amount.');
    }
    $units = ltrim($parts[1] . str_pad($parts[2] ?? '', 2, '0'), '0');
    return $units === '' ? '0' : $units;
}

/** Canonical encoding shared by outgoing requests and incoming signatures. */
function zosanVnpayQuery(array $params): string
{
    ksort($params, SORT_STRING);
    return http_build_query($params, '', '&', PHP_QUERY_RFC1738);
}

/** Use the server-validated address, never arbitrary client proxy headers.
 * Behind nginx, configure real_ip with explicitly trusted proxy addresses.
 */
function getClientIp(): string
{
    $ip = trim((string)($_SERVER['REMOTE_ADDR'] ?? ''));
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        throw new RuntimeException('Missing or invalid client IP address.');
    }
    if ($ip === '::1') {
        return '127.0.0.1';
    }
    // Expand IPv6 to satisfy the documented 7-45 character field length.
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
        return implode(':', str_split(bin2hex(inet_pton($ip)), 4));
    }
    return $ip;
}

/** VNPAY acknowledgement plus the existing frontend response envelope.
 * RspCode 00 means notification accepted, not necessarily payment successful.
 */
function zosanVnpayReply(bool $success, string $message, array $data = [], string $code = '99'): void
{
    http_response_code(200);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode([
        'RspCode' => $code,
        'Message' => $message,
        'success' => $success,
        'message' => $message,
        'data' => $data,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * POST /checkout
 * Expected JSON body:
 *   { "order_id": int, "payment_method": "vnpay" (optional) }
 * Return URL is always read from VNPAY_RETURN_URL.
 */
function checkout(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $userId = filter_var($_SESSION['user_id'] ?? $_SESSION['auth_user_id']
        ?? $_SESSION['user']['user_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$userId || $userId <= 0) {
        sendResponse(false, 'Vui lòng đăng nhập để thanh toán.', [], 401);
    }
    // Release the PHP session lock; database row locks protect payment writes.
    session_write_close();

    // 1. Parse input
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true);
    if (!is_array($input)) {
        sendResponse(false, 'Invalid JSON body', [], 400);
    }
    $orderId = filter_var($input['order_id'] ?? null, FILTER_VALIDATE_INT);
    // return_url from the client is intentionally not trusted.
    if (isset($input['payment_method']) && $input['payment_method'] !== 'vnpay') {
        sendResponse(false, 'Endpoint này chỉ hỗ trợ VNPAY.', [], 400);
    }

    if (!$orderId || $orderId <= 0) {
        sendResponse(false, 'order_id is required', [], 400);
    }

    $pdo = null;
    try {
        // 2. Load order from DB
        $db = new Database();
        $pdo = $db->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $actorStmt = $pdo->prepare('SELECT role, is_banned FROM users WHERE user_id = :id');
        $actorStmt->execute(['id' => $userId]);
        $actor = $actorStmt->fetch(PDO::FETCH_ASSOC);
        if (!$actor || (int)$actor['is_banned'] === 1) {
            sendResponse(false, 'Tài khoản không tồn tại hoặc đã bị khóa.', [], 403);
        }
        try {
            $config = zosanPaymentConfig();
        } catch (Throwable $configError) {
            error_log('[ZoSan payment config] ' . $configError->getMessage());
            sendResponse(false, 'Thiếu hoặc sai cấu hình VNPAY trên máy chủ.', [], 500);
        }
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = :order_id LIMIT 1 FOR UPDATE');
        $stmt->execute(['order_id' => $orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            sendResponse(false, 'Order not found', [], 404);
        }
    
        if ((int)$order['user_id'] !== $userId && $actor['role'] !== 'admin') {
            $pdo->rollBack();
            sendResponse(false, 'Bạn không có quyền thanh toán đơn hàng này.', [], 403);
        }
        if (($order['payment_method'] ?? null) !== 'vnpay') {
            $pdo->rollBack();
            sendResponse(false, 'Đơn hàng không chọn VNPAY hoặc chưa có phương thức thanh toán.', [], 409);
        }
        if (($order['currency'] ?? '') !== 'VND') {
            $pdo->rollBack();
            sendResponse(false, 'VNPAY chỉ được cấu hình cho đơn hàng VND.', [], 409);
        }
        if (!in_array($order['status'], ['pending', 'confirmed'], true)
            || in_array($order['payment_status'], ['paid', 'refunded', 'partially_refunded'], true)) {
            $pdo->rollBack();
            sendResponse(false, 'Order is not payable', [], 409);
        }
    
        $vnp_TmnCode = $config['VNPAY_TMN_CODE'];
        $vnp_HashSecret = $config['VNPAY_HASH_SECRET'];
        $vnp_Url = $config['VNPAY_URL'];
        $vnp_ReturnUrl = $config['VNPAY_RETURN_URL'];
        $vnp_Amount = zosanPaymentMinorUnits((string)$order['total_amount']);
        if ($vnp_Amount === '0') {
            $zeroTxnCode = 'ZERO-' . $orderId . '-' . bin2hex(random_bytes(8));
            $pdo->prepare(
                "INSERT INTO payment_transactions (order_id, amount, currency, payment_method, status, transaction_code, paid_at)
                 VALUES (:order_id, 0, 'VND', 'vnpay', 'paid', :code, NOW())"
            )->execute(['order_id' => $orderId, 'code' => $zeroTxnCode]);
            $transactionId = (int)$pdo->lastInsertId();
            $pdo->prepare(
                "UPDATE orders SET payment_status = 'paid', paid_amount = 0, updated_at = CURRENT_TIMESTAMP WHERE order_id = :id"
            )->execute(['id' => $orderId]);
            $pdo->commit();
            require_once __DIR__ . '/../services/LoyaltyService.php';
            LoyaltyService::syncUser($pdo, (int)$order['user_id']);
            sendResponse(true, 'Đơn hàng 0đ đã được xác nhận thanh toán.', [
                'payment_url' => null,
                'already_paid' => true,
                'transaction_id' => $transactionId,
                'vnp_TxnRef' => $zeroTxnCode,
            ]);
        }
        if (strlen($vnp_Amount) > 12) {
            $pdo->rollBack();
            sendResponse(false, 'Số tiền phải lớn hơn 0 và số tiền nhân 100 không được vượt quá 12 chữ số.', [], 400);
        }
        // Cancel stale pending attempts for this order before creating a new attempt
        $pdo->prepare(
            "UPDATE payment_transactions
             SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
             WHERE order_id = :order_id AND payment_method = 'vnpay' AND status = 'pending'"
        )->execute(['order_id' => $orderId]);
        $vnp_TxnRef = 'ORD' . $orderId . bin2hex(random_bytes(16)); // unique reference
        $vnp_OrderInfo = 'Thanh toan don hang ' . $orderId;
        $vnp_IpAddr = getClientIp();
        $createdAt = new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'));
        $vnp_CreateDate = $createdAt->format('YmdHis');
        $vnp_ExpireDate = $createdAt->modify('+15 minutes')->format('YmdHis');
    
        $inputData = [
            'vnp_Version'        => '2.1.0',
            'vnp_Command'        => 'pay',
            'vnp_TmnCode'        => $vnp_TmnCode,
            'vnp_Amount'         => $vnp_Amount,
            'vnp_CurrCode'       => 'VND',
            'vnp_TxnRef'         => $vnp_TxnRef,
            'vnp_OrderInfo'      => $vnp_OrderInfo,
            'vnp_OrderType'      => 'other',
            'vnp_ExpireDate'     => $vnp_ExpireDate,
            'vnp_Locale'         => 'vn',
            'vnp_ReturnUrl'      => $vnp_ReturnUrl,
            'vnp_IpAddr'         => $vnp_IpAddr,
            'vnp_CreateDate'     => $vnp_CreateDate,
        ];
    
        // 4. Build hash & query string
        $hashData = zosanVnpayQuery($inputData);
        $secureHash = hash_hmac('sha512', $hashData, $vnp_HashSecret);
        // 2.1.0 does NOT send vnp_SecureHashType. Sign exactly what we send.
        $paymentUrl = $vnp_Url . '?' . $hashData . '&vnp_SecureHash=' . $secureHash;
    
        // 5. Record transaction in DB
        $insert = $pdo->prepare(
            'INSERT INTO payment_transactions (order_id, amount, currency, payment_method, status, transaction_code, vnp_txn_ref, vnp_secure_hash) '
            . 'VALUES (:order_id, :amount, :currency, :method, :status, :transaction_code, :txn_ref, :hash)'
        );
        $insert->execute([
            'order_id'   => $orderId,
            'amount'     => $order['total_amount'],
            'currency'   => 'VND',
            'method'     => 'vnpay',
            'status'     => 'pending',
            'transaction_code' => $vnp_TxnRef,
            'txn_ref'    => $vnp_TxnRef,
            'hash'       => $secureHash,
        ]);
        $transactionId = (int)$pdo->lastInsertId();
    
        $updateOrder = $pdo->prepare("UPDATE orders SET payment_status = 'pending', updated_at = CURRENT_TIMESTAMP WHERE order_id = :id");
        $updateOrder->execute(['id' => $orderId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[ZoSan checkout] ' . $e->getMessage());
        sendResponse(false, 'Không thể tạo giao dịch thanh toán. Dữ liệu chưa được ghi nhận.', [], 500);
    }

    // 6. Respond
    sendResponse(true, 'Checkout URL generated', [
        'payment_url'     => $paymentUrl,
        'transaction_id' => $transactionId,
        'vnp_TxnRef'      => $vnp_TxnRef,
    ]);
}

/**
 * GET /vnpay/ipn
 * Verify the callback parameters and persist payment/order changes atomically.
 * Keeps the existing application JSON response contract.
 */
function ipn(): void
{
    // Only gateway fields participate in signature verification.
    $params = array_filter(
        $_GET,
        static fn($key) => str_starts_with((string)$key, 'vnp_'),
        ARRAY_FILTER_USE_KEY
    );
    foreach ($params as $value) {
        if (!is_string($value)) {
            zosanVnpayReply(false, 'Invalid callback parameters', [], '99');
        }
    }
    $receivedHash = $params['vnp_SecureHash'] ?? '';
    $hashType = $params['vnp_SecureHashType'] ?? '';
    if (!preg_match('/^[a-fA-F0-9]{128}$/D', $receivedHash) || ($hashType !== '' && strtoupper($hashType) !== 'SHA512')) {
        zosanVnpayReply(false, 'Invalid hash parameters', [], '97');
    }

    // Remove hash fields before recomputing
    unset($params['vnp_SecureHash'], $params['vnp_SecureHashType']);
    $hashData = zosanVnpayQuery($params);
    try {
        $config = zosanPaymentConfig();
    } catch (Throwable $e) {
        error_log('[ZoSan payment config] ' . $e->getMessage());
        zosanVnpayReply(false, 'Thiếu hoặc sai cấu hình VNPAY trên máy chủ.', [], '99');
    }
    if (($params['vnp_TmnCode'] ?? '') !== $config['VNPAY_TMN_CODE']) {
        zosanVnpayReply(false, 'Invalid merchant', [], '99');
    }
    $vnp_HashSecret = $config['VNPAY_HASH_SECRET'];
    $calculatedHash = strtoupper(hash_hmac('sha512', $hashData, $vnp_HashSecret));

    if (!hash_equals(strtolower($calculatedHash), strtolower($receivedHash))) {
        zosanVnpayReply(false, 'Invalid signature', [], '97');
    }

    // Identify transaction – we stored vnp_txn_ref in the table
    $txnRef = $params['vnp_TxnRef'] ?? '';
    if (!preg_match('/^[A-Za-z0-9]{1,100}$/D', $txnRef)) {
        zosanVnpayReply(false, 'Missing vnp_TxnRef', [], '99');
    }

    foreach (['vnp_ResponseCode', 'vnp_TransactionStatus'] as $field) {
        if (!preg_match('/^[0-9]{2}$/D', $params[$field] ?? '')) {
            zosanVnpayReply(false, 'Missing or invalid callback status', [], '99');
        }
    }
    if (!preg_match('/^[0-9]{1,12}$/D', $params['vnp_Amount'] ?? '')
        || !preg_match('/^[0-9]{1,15}$/D', $params['vnp_TransactionNo'] ?? '')) {
        zosanVnpayReply(false, 'Missing or invalid callback amount/transaction number', [], '99');
    }
    $callbackPaid = $params['vnp_ResponseCode'] === '00' && $params['vnp_TransactionStatus'] === '00';
    if ($callbackPaid && ltrim((string)($params['vnp_TransactionNo'] ?? ''), '0') === '') {
        zosanVnpayReply(false, 'Invalid VNPAY transaction number for successful payment', [], '99');
    }
    // Unfinished, reversed, refund or fraud states must not become a failed payment.
    if (!$callbackPaid && $params['vnp_TransactionStatus'] !== '02') {
        zosanVnpayReply(false, 'Payment pending or requires reconciliation', [], '99');
    }

    $pdo = null;
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->beginTransaction();

        // Resolve the order, then lock order -> transaction consistently.
        $lookup = $pdo->prepare("SELECT order_id FROM payment_transactions WHERE vnp_txn_ref = :ref AND payment_method = 'vnpay'");
        $lookup->execute(['ref' => $txnRef]);
        $matches = $lookup->fetchAll(PDO::FETCH_ASSOC);
        if (count($matches) !== 1) {
            $pdo->rollBack();
            zosanVnpayReply(false, 'Transaction missing or ambiguous', [], '01');
        }
        $orderId = (int)$matches[0]['order_id'];
        $orderStmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = :id FOR UPDATE');
        $orderStmt->execute(['id' => $orderId]);
        $order = $orderStmt->fetch(PDO::FETCH_ASSOC);
        $stmt = $pdo->prepare("SELECT * FROM payment_transactions WHERE vnp_txn_ref = :ref AND order_id = :order_id AND payment_method = 'vnpay' FOR UPDATE");
        $stmt->execute(['ref' => $txnRef, 'order_id' => $orderId]);
        $transactions = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if (!$order || count($transactions) !== 1) {
            $pdo->rollBack();
            zosanVnpayReply(false, 'Order or transaction not found', [], '01');
        }
        $transaction = $transactions[0];
        $amount = $params['vnp_Amount'] ?? '';
        $expectedAmount = zosanPaymentMinorUnits((string)$transaction['amount']);
        if (!ctype_digit($amount) || ltrim($amount, '0') !== ltrim($expectedAmount, '0')
            || $expectedAmount !== zosanPaymentMinorUnits((string)$order['total_amount'])
            || $transaction['currency'] !== 'VND' || $order['currency'] !== 'VND') {
            $pdo->rollBack();
            zosanVnpayReply(false, 'Payment amount mismatch', [], '04');
        }

        if (($order['payment_method'] ?? null) !== 'vnpay') {
            $pdo->rollBack();
            zosanVnpayReply(false, 'Order payment method requires reconciliation', [], '99');
        }

        // Read legacy success records, but all new writes use paid.
        $alreadyProcessed = in_array($transaction['status'], ['paid', 'success'], true);
        if ($alreadyProcessed && (!$callbackPaid
            || (!empty($transaction['provider_transaction_id'])
                && (string)$transaction['provider_transaction_id'] !== $params['vnp_TransactionNo']))) {
            $pdo->rollBack();
            zosanVnpayReply(false, 'Conflicting callback; reconciliation required', [], '99');
        }
        if ($transaction['status'] === 'failed') {
            $pdo->rollBack();
            if ($callbackPaid) {
                zosanVnpayReply(false, 'Conflicting final status; reconciliation required', [], '99');
            }
            zosanVnpayReply(true, 'Already confirmed', [
                'transaction_id' => (int)$transaction['transaction_id'],
                'order_id' => $orderId,
                'status' => 'failed',
                'already_processed' => true,
            ], '02');
        }
        if ($alreadyProcessed) {
            if (!in_array($order['payment_status'], ['paid', 'refunded', 'partially_refunded'], true)) {
                $pdo->rollBack();
                zosanVnpayReply(false, 'Order and transaction require reconciliation', [], '99');
            }
            $newStatus = 'paid';
        } else {
            if (!in_array($transaction['status'], ['pending', 'processing'], true)
                || in_array($order['status'], ['cancelled', 'refunded', 'failed'], true)
                || in_array($order['payment_status'], ['refunded', 'partially_refunded'], true)) {
                $pdo->rollBack();
                zosanVnpayReply(false, 'Payment requires manual reconciliation', [], '99');
            }
            $newStatus = $callbackPaid ? 'paid' : 'failed';

            // Do not silently count a second successful attempt as one payment.
            if ($newStatus === 'paid' && $order['payment_status'] === 'paid') {
                $pdo->rollBack();
                zosanVnpayReply(false, 'Order already paid by another transaction; reconciliation required', [], '99');
            }
            // Reject duplicate gateway transaction number across different orders.
            if ($newStatus === 'paid') {
                $dupStmt = $pdo->prepare(
                    "SELECT transaction_id FROM payment_transactions
                     WHERE payment_method = 'vnpay'
                       AND provider_transaction_id = :pid
                       AND order_id <> :oid
                       AND status IN ('paid', 'success')
                     LIMIT 1 FOR UPDATE"
                );
                $dupStmt->execute([
                    'pid' => $params['vnp_TransactionNo'],
                    'oid' => $orderId,
                ]);
                if ($dupStmt->fetchColumn()) {
                    $pdo->rollBack();
                    zosanVnpayReply(false, 'Duplicate gateway transaction number; reconciliation required', [], '99');
                }
            }
            $update = $pdo->prepare(
                "UPDATE payment_transactions SET status = :status,
                 provider_transaction_id = :provider_id, gateway_response = :response,
                 paid_at = CASE WHEN :paid = 1 THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
                 updated_at = CURRENT_TIMESTAMP WHERE transaction_id = :id"
            );
            $update->execute([
                'status' => $newStatus,
                'provider_id' => $params['vnp_TransactionNo'] ?? null,
                'response' => json_encode($params, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'paid' => $newStatus === 'paid' ? 1 : 0,
                'id' => $transaction['transaction_id'],
            ]);
            if ($newStatus === 'paid') {
                // Payment and fulfillment are separate: do not auto-complete delivery.
                $orderUpdate = $pdo->prepare(
                    "UPDATE orders SET payment_status = 'paid', paid_amount = total_amount,
                     updated_at = CURRENT_TIMESTAMP WHERE order_id = :id"
                );
                $orderUpdate->execute(['id' => $orderId]);
            } elseif ($order['payment_status'] !== 'paid') {
                // A failed old attempt must not overwrite a paid order or pending retry.
                $pending = $pdo->prepare("SELECT transaction_id FROM payment_transactions WHERE order_id = :id AND status IN ('pending', 'processing') LIMIT 1 FOR UPDATE");
                $pending->execute(['id' => $orderId]);
                $orderUpdate = $pdo->prepare('UPDATE orders SET payment_status = :status, updated_at = CURRENT_TIMESTAMP WHERE order_id = :id');
                $orderUpdate->execute(['status' => $pending->fetchColumn() !== false ? 'pending' : 'failed', 'id' => $orderId]);
            }
        }
        $pdo->commit();
        if (!$alreadyProcessed && $newStatus === 'paid' && !empty($order['user_id'])) {
            require_once __DIR__ . '/../services/LoyaltyService.php';
            LoyaltyService::syncUser($pdo, (int)$order['user_id']);
        }
    } catch (Throwable $e) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[ZoSan ipn] ' . $e->getMessage());
        zosanVnpayReply(false, 'Không thể ghi nhận thanh toán. Các thay đổi đã được rollback.', [], '99');
    }

    zosanVnpayReply(true, 'IPN processed', [
        'transaction_id' => (int)$transaction['transaction_id'],
        'order_id' => $orderId,
        'status' => $newStatus,
        'already_processed' => $alreadyProcessed,
    ], $alreadyProcessed ? '02' : '00');
}

// ------------------------------------------------------------
// Router registration is performed in `routes/api.php`.
// ------------------------------------------------------------

