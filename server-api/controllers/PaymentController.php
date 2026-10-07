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
require_once __DIR__ . '/../vendor/autoload.php';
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

/** Helper: get client IP address */
function getClientIp(): string
{
    $keys = ['HTTP_CLIENT_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR'];
    foreach ($keys as $key) {
        if (!empty($_SERVER[$key])) {
            $ip = $_SERVER[$key];
            // In case of multiple IPs (comma‑separated), take the first one
            return explode(',', $ip)[0];
        }
    }
    return '0.0.0.0';
}

/**
 * POST /checkout
 * Expected JSON body:
 *   { "order_id": int, "return_url": string (optional) }
 */
function checkout(): void
{
    // 1. Parse input
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true) ?? [];
    $orderId = (int)($input['order_id'] ?? 0);
    $customReturnUrl = $input['return_url'] ?? null;

    if ($orderId <= 0) {
        sendResponse(false, 'order_id is required', [], 400);
    }

    // 2. Load order from DB
    $db = new Database();
    $pdo = $db->getConnection();
    $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = :order_id LIMIT 1');
    $stmt->execute(['order_id' => $orderId]);
    $order = $stmt->fetch();
    if (!$order) {
        sendResponse(false, 'Order not found', [], 404);
    }

    // 3. Prepare VNPAY parameters (có fallback sandbox mặc định nếu chưa cấu hình .env)
    $vnp_TmnCode      = getenv('VNPAY_TMN_CODE') ?: ($_ENV['VNPAY_TMN_CODE'] ?? 'BS4D5MFW');
    $vnp_HashSecret   = getenv('VNPAY_HASH_SECRET') ?: ($_ENV['VNPAY_HASH_SECRET'] ?? 'MBNEEAELMBEXMHJUSNKYULUFJATMDUCI');
    $vnp_Url          = getenv('VNPAY_URL') ?: ($_ENV['VNPAY_URL'] ?? 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
    $vnp_ReturnUrl    = $customReturnUrl ?: (getenv('VNPAY_RETURN_URL') ?: ($_ENV['VNPAY_RETURN_URL'] ?? 'http://localhost:5173/payment-result'));

    if (!$vnp_TmnCode || !$vnp_HashSecret || !$vnp_Url) {
        sendResponse(false, 'VNPAY configuration missing in .env', [], 500);
    }

    // Amount must be multiplied by 100 (VNPAY expects amount in *cents*)
    $vnp_Amount = (int)($order['total_amount'] * 100);
    $vnp_TxnRef = 'ORD' . $orderId . '_' . time(); // unique reference
    $vnp_OrderInfo = 'Thanh toan don hang #' . $orderId;
    $vnp_IpAddr = getClientIp();
    $vnp_CreateDate = gmdate('YmdHis');

    $inputData = [
        'vnp_Version'        => '2.1.0',
        'vnp_Command'        => 'pay',
        'vnp_TmnCode'        => $vnp_TmnCode,
        'vnp_Amount'         => $vnp_Amount,
        'vnp_CurrCode'       => 'VND',
        'vnp_TxnRef'         => $vnp_TxnRef,
        'vnp_OrderInfo'      => $vnp_OrderInfo,
        'vnp_Locale'         => 'vn',
        'vnp_ReturnUrl'      => $vnp_ReturnUrl,
        'vnp_IpAddr'         => $vnp_IpAddr,
        'vnp_CreateDate'     => $vnp_CreateDate,
    ];

    // 4. Build hash & query string
    ksort($inputData);
    $hashData = http_build_query($inputData, '', '&'); // no url‑encoding of values for hash
    $secureHash = strtoupper(hash_hmac('sha512', $hashData, $vnp_HashSecret));
    $inputData['vnp_SecureHashType'] = 'SHA512';
    $inputData['vnp_SecureHash'] = $secureHash;
    $queryString = http_build_query($inputData);
    $paymentUrl = $vnp_Url . '?' . $queryString;

    // 5. Record transaction in DB
    $insert = $pdo->prepare(
        'INSERT INTO payment_transactions (order_id, amount, currency, payment_method, status, vnp_txn_ref, vnp_secure_hash) '
        . 'VALUES (:order_id, :amount, :currency, :method, :status, :txn_ref, :hash)'
    );
    $insert->execute([
        'order_id'   => $orderId,
        'amount'     => $order['total_amount'],
        'currency'   => 'VND',
        'method'     => 'VNPAY',
        'status'     => 'pending',
        'txn_ref'    => $vnp_TxnRef,
        'hash'       => $secureHash,
    ]);
    $transactionId = (int)$pdo->lastInsertId();

    // 6. Respond
    sendResponse(true, 'Checkout URL generated', [
        'payment_url'     => $paymentUrl,
        'transaction_id' => $transactionId,
        'vnp_TxnRef'      => $vnp_TxnRef,
    ]);
}

/**
 * GET /vnpay/ipn
 * VNPAY will call this URL (returnUrl) with all original parameters plus
 * vnp_SecureHash and vnp_SecureHashType.
 */
function ipn(): void
{
    // Grab all GET parameters
    $params = $_GET;
    $receivedHash = $params['vnp_SecureHash'] ?? '';
    $hashType = $params['vnp_SecureHashType'] ?? '';
    if (empty($receivedHash) || strtoupper($hashType) !== 'SHA512') {
        sendResponse(false, 'Invalid hash parameters', [], 400);
    }

    // Remove hash fields before recomputing
    unset($params['vnp_SecureHash'], $params['vnp_SecureHashType']);
    ksort($params);
    $hashData = http_build_query($params, '', '&');
    $vnp_HashSecret = getenv('VNPAY_HASH_SECRET') ?: ($_ENV['VNPAY_HASH_SECRET'] ?? 'MBNEEAELMBEXMHJUSNKYULUFJATMDUCI');
    $calculatedHash = strtoupper(hash_hmac('sha512', $hashData, $vnp_HashSecret));

    if ($calculatedHash !== $receivedHash) {
        sendResponse(false, 'Invalid signature', [], 400);
    }

    // Identify transaction – we stored vnp_txn_ref in the table
    $txnRef = $params['vnp_TxnRef'] ?? '';
    if (empty($txnRef)) {
        sendResponse(false, 'Missing vnp_TxnRef', [], 400);
    }

    $db = new Database();
    $pdo = $db->getConnection();

    // Find the transaction record
    $stmt = $pdo->prepare('SELECT * FROM payment_transactions WHERE vnp_txn_ref = :ref LIMIT 1');
    $stmt->execute(['ref' => $txnRef]);
    $transaction = $stmt->fetch();
    if (!$transaction) {
        sendResponse(false, 'Transaction not found', [], 404);
    }

    // Determine payment result – VNPAY uses vnp_ResponseCode == "00" for success
    $responseCode = $params['vnp_ResponseCode'] ?? '';
    $newStatus = ($responseCode === '00') ? 'paid' : 'failed';

    // Update payment_transactions status
    $update = $pdo->prepare(
        'UPDATE payment_transactions SET status = :status, updated_at = CURRENT_TIMESTAMP WHERE transaction_id = :id'
    );
    $update->execute(['status' => $newStatus, 'id' => $transaction['transaction_id']]);

    // Also update the related order's payment_status and status to completed for Admin revenue
    if ($newStatus === 'paid') {
        $orderUpdate = $pdo->prepare(
            'UPDATE orders SET payment_status = "paid", status = "completed", paid_amount = total_amount, completed_at = NOW(), updated_at = CURRENT_TIMESTAMP WHERE order_id = :order_id'
        );
        $orderUpdate->execute(['order_id' => $transaction['order_id']]);
    } else {
        $orderUpdate = $pdo->prepare(
            'UPDATE orders SET payment_status = "failed", updated_at = CURRENT_TIMESTAMP WHERE order_id = :order_id'
        );
        $orderUpdate->execute(['order_id' => $transaction['order_id']]);
    }

    // Respond – VNPAY expects a plain HTML page, but we return JSON for consistency
    sendResponse(true, 'IPN processed', [
        'transaction_id' => $transaction['transaction_id'],
        'order_id'       => $transaction['order_id'],
        'status'         => $newStatus,
    ]);
}

// ------------------------------------------------------------
// Router registration is performed in `routes/api.php`.
// ------------------------------------------------------------
?>
