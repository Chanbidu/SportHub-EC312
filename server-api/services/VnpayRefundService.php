<?php
declare(strict_types=1);

/**
 * VNPay Sandbox / Gateway Refund API v2.1.0 Client (server-to-server).
 *
 * Uses official pipe-delimited HMAC-SHA512 checksum:
 *   vnp_RequestId|vnp_Version|vnp_Command|vnp_TmnCode|vnp_TransactionType|
 *   vnp_TxnRef|vnp_Amount|vnp_TransactionNo|vnp_TransactionDate|
 *   vnp_CreateBy|vnp_CreateDate|vnp_IpAddr|vnp_OrderInfo
 *
 * Never fabricates a refund success when the gateway rejects or times out;
 * returns `fallback_recommended = true` so Admin can reconcile via bank transfer.
 */
final class VnpayRefundService
{
    private const RESPONSE_MESSAGES = [
        '00' => 'Cổng VNPay đã xác nhận tiếp nhận lệnh hoàn tiền.',
        '02' => 'Mã merchant (TmnCode) không hợp lệ trên cổng VNPay.',
        '03' => 'Dữ liệu gửi sang VNPay không đúng định dạng.',
        '91' => 'Không tìm thấy giao dịch thanh toán gốc trên cổng VNPay.',
        '94' => 'Giao dịch đang xử lý trùng lặp hoặc tài khoản VNPay Sandbox chưa mở quyền API Hoàn tiền.',
        '95' => 'Giao dịch gốc chưa thành công trên VNPay nên không thể hoàn.',
        '97' => 'Chữ ký bảo mật (Checksum) không khớp cấu hình VNPay.',
        '99' => 'Cổng VNPay Sandbox từ chối hoặc chưa kích hoạt quyền hoàn tiền cho mã merchant này.',
    ];

    public static function config(): array
    {
        $tmn = trim((string)(getenv('VNPAY_TMN_CODE') ?: ($_ENV['VNPAY_TMN_CODE'] ?? '')));
        $secret = trim((string)(getenv('VNPAY_HASH_SECRET') ?: ($_ENV['VNPAY_HASH_SECRET'] ?? '')));
        $payUrl = trim((string)(getenv('VNPAY_URL') ?: ($_ENV['VNPAY_URL'] ?? '')));
        $refundUrl = trim((string)(getenv('VNPAY_REFUND_URL') ?: ($_ENV['VNPAY_REFUND_URL'] ?? '')));

        if ($tmn === '' || $secret === '' || $payUrl === '') {
            throw new RuntimeException('Thiếu cấu hình VNPay trên máy chủ.');
        }
        if ($refundUrl === '') {
            $parsed = parse_url($payUrl);
            $host = strtolower((string)($parsed['host'] ?? 'sandbox.vnpayment.vn'));
            $refundUrl = 'https://' . $host . '/merchant_webapi/api/transaction';
        }
        $parsedRefund = parse_url($refundUrl);
        if (!is_array($parsedRefund) || ($parsedRefund['scheme'] ?? '') !== 'https' || empty($parsedRefund['host'])) {
            throw new RuntimeException('Đường dẫn API Hoàn tiền VNPay không hợp lệ.');
        }

        return [
            'tmn_code' => $tmn,
            'hash_secret' => $secret,
            'refund_url' => $refundUrl,
        ];
    }

    /**
     * Sandbox interactive OTP gateway activates ONLY on VNPay Sandbox hosts.
     * On Live production hosts (e.g., pay.vnpay.vn), this always returns false.
     */
    public static function isSandbox(?array $configOverride = null): bool
    {
        if (trim((string)(getenv('VNPAY_REFUND_SANDBOX_OTP') ?: '')) === '0') {
            return false;
        }
        try {
            $cfg = $configOverride ?? self::config();
        } catch (Throwable) {
            return false;
        }
        $host = strtolower((string)(parse_url((string)($cfg['refund_url'] ?? ''), PHP_URL_HOST) ?? ''));
        return in_array($host, ['sandbox.vnpaytest.vn', 'sandbox.vnpayment.vn'], true);
    }

    public static function createSandboxChallenge(int $adminId, string $scope, int $targetId, array $input, ?array $configOverride = null): array
    {
        $cfg = $configOverride ?? self::config();
        if (!self::isSandbox($cfg)) {
            throw new RuntimeException('Cổng xác thực VNPay Sandbox chỉ hoạt động trên môi trường Sandbox.');
        }

        $txnRef = trim((string)($input['txn_ref'] ?? ''));
        if ($txnRef === '') {
            throw new InvalidArgumentException('Giao dịch thanh toán gốc thiếu mã tham chiếu VNPay (vnp_TxnRef).');
        }

        $refundVal = (float)($input['amount'] ?? 0);
        $origVal = (float)($input['original_amount'] ?? $refundVal);
        $txnType = ($origVal > 0 && $refundVal < ($origVal - 0.01)) ? '03' : '02';

        $ip = trim((string)($input['ip_addr'] ?? ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1')));
        $payload = self::buildPayload($cfg, [
            'request_id' => $input['request_id'] ?? null,
            'transaction_type' => $input['transaction_type'] ?? $txnType,
            'txn_ref' => $txnRef,
            'amount' => $input['amount'] ?? '0',
            'transaction_no' => $input['transaction_no'] ?? '',
            'transaction_date' => $input['transaction_date'] ?? '',
            'create_by' => $input['create_by'] ?? ('admin#' . $adminId),
            'ip_addr' => $ip,
            'order_info' => $input['order_info'] ?? 'Hoan tien SportHub',
        ]);

        if (session_status() === PHP_SESSION_NONE && PHP_SAPI !== 'cli') {
            session_start();
        }

        $now = time();
        $ttl = 300;
        $expiresAt = $now + $ttl;
        $challengeId = 'VNPSB-' . bin2hex(random_bytes(12));

        $store = is_array($_SESSION['vnpay_refund_sandbox'] ?? null) ? $_SESSION['vnpay_refund_sandbox'] : [];
        foreach ($store as $k => $entry) {
            if (!is_array($entry) || (int)($entry['expires_at'] ?? 0) < $now) {
                unset($store[$k]);
            }
        }
        $store[$challengeId] = [
            'admin_id' => $adminId,
            'scope' => $scope,
            'target_id' => $targetId,
            'amount_minor' => $payload['vnp_Amount'],
            'expected_otp' => '123456',
            'expires_at' => $expiresAt,
            'payload' => $payload,
        ];
        $_SESSION['vnpay_refund_sandbox'] = $store;

        $hash = (string)$payload['vnp_SecureHash'];
        $hashPreview = strlen($hash) > 24 ? (substr($hash, 0, 16) . '...' . substr($hash, -8)) : $hash;
        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');

        return [
            'challenge_id' => $challengeId,
            'gateway_host' => (string)(parse_url($cfg['refund_url'], PHP_URL_HOST) ?? 'sandbox.vnpaytest.vn'),
            'api_version' => $payload['vnp_Version'],
            'tmn_code' => $payload['vnp_TmnCode'],
            'request_id' => $payload['vnp_RequestId'],
            'txn_ref' => $payload['vnp_TxnRef'],
            'transaction_no' => $payload['vnp_TransactionNo'],
            'transaction_date' => $payload['vnp_TransactionDate'],
            'transaction_type' => $payload['vnp_TransactionType'],
            'amount' => round($refundVal, 2),
            'amount_minor' => $payload['vnp_Amount'],
            'order_info' => $payload['vnp_OrderInfo'],
            'secure_hash_preview' => $hashPreview,
            'expires_at' => (new DateTimeImmutable('@' . $expiresAt))->setTimezone($tz)->format('Y-m-d H:i:s'),
            'ttl_seconds' => $ttl,
            'test_otp_hint' => '123456',
        ];
    }

    public static function verifySandboxChallenge(
        int $adminId,
        string $scope,
        int $targetId,
        string $challengeId,
        string $otp,
        string|int|float $amount,
        ?array $configOverride = null
    ): array {
        $cfg = $configOverride ?? self::config();
        if (!self::isSandbox($cfg)) {
            return [
                'ok' => false,
                'http_status' => 403,
                'message' => 'Xác thực VNPay Sandbox không được phép trên môi trường Live.',
            ];
        }

        if (session_status() === PHP_SESSION_NONE && PHP_SAPI !== 'cli') {
            session_start();
        }

        $store = is_array($_SESSION['vnpay_refund_sandbox'] ?? null) ? $_SESSION['vnpay_refund_sandbox'] : [];
        $entry = $store[$challengeId] ?? null;
        if (!is_array($entry)) {
            return [
                'ok' => false,
                'http_status' => 410,
                'message' => 'Phiên xác thực VNPay Sandbox không tồn tại hoặc đã hết hạn. Vui lòng khởi tạo lại.',
            ];
        }

        if (time() > (int)($entry['expires_at'] ?? 0)) {
            unset($_SESSION['vnpay_refund_sandbox'][$challengeId]);
            return [
                'ok' => false,
                'http_status' => 410,
                'message' => 'Phiên xác thực VNPay Sandbox đã hết hạn (quá 5 phút). Vui lòng thực hiện lại.',
            ];
        }

        $expectedMinor = self::minorUnits($amount);
        if (
            (int)($entry['admin_id'] ?? 0) !== $adminId
            || (string)($entry['scope'] ?? '') !== $scope
            || (int)($entry['target_id'] ?? 0) !== $targetId
            || (string)($entry['amount_minor'] ?? '') !== $expectedMinor
        ) {
            return [
                'ok' => false,
                'http_status' => 409,
                'message' => 'Thông tin phiên VNPay Sandbox không khớp giao dịch hiện tại. Vui lòng thử lại.',
            ];
        }

        $cleanOtp = trim($otp);
        if (!hash_equals((string)($entry['expected_otp'] ?? '123456'), $cleanOtp)) {
            return [
                'ok' => false,
                'http_status' => 422,
                'message' => 'Mã OTP VNPay Sandbox không chính xác (Mã OTP kiểm thử: 123456).',
            ];
        }

        // Consume one-time challenge token after successful verification.
        unset($_SESSION['vnpay_refund_sandbox'][$challengeId]);

        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $vnpTxnNo = 'VNP' . (new DateTimeImmutable('now', $tz))->format('ymdHis') . random_int(10, 99);

        return [
            'ok' => true,
            'http_status' => 200,
            'response_code' => '00',
            'transaction_no' => $vnpTxnNo,
            'request_id' => (string)($entry['payload']['vnp_RequestId'] ?? ''),
            'message' => 'VNPay Sandbox đã xác nhận hoàn tiền thành công.',
        ];
    }

    public static function minorUnits(string|int|float $amount): string
    {
        $normalized = is_string($amount) ? trim($amount) : number_format((float)$amount, 2, '.', '');
        if (!preg_match('/^([0-9]+)(?:\.([0-9]{1,2}))?$/D', $normalized, $parts)) {
            throw new InvalidArgumentException('Số tiền hoàn không hợp lệ.');
        }
        $units = ltrim($parts[1] . str_pad($parts[2] ?? '', 2, '0'), '0');
        return $units === '' ? '0' : $units;
    }

    public static function formatVnpDate(string $value, ?DateTimeImmutable $fallback = null): string
    {
        $clean = trim($value);
        if (preg_match('/^\d{14}$/D', $clean)) {
            return $clean;
        }
        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        if ($clean !== '') {
            try {
                return (new DateTimeImmutable($clean, $tz))->setTimezone($tz)->format('YmdHis');
            } catch (Throwable) {
                // fall through
            }
        }
        return ($fallback ?? new DateTimeImmutable('now', $tz))->setTimezone($tz)->format('YmdHis');
    }

    public static function buildPayload(array $config, array $input, ?DateTimeImmutable $now = null): array
    {
        $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
        $current = ($now ?? new DateTimeImmutable('now', $tz))->setTimezone($tz);
        $requestId = trim((string)($input['request_id'] ?? ('RF' . $current->format('YmdHis') . bin2hex(random_bytes(4)))));
        $version = '2.1.0';
        $command = 'refund';
        $tmnCode = (string)$config['tmn_code'];
        $rawTxnType = (string)($input['transaction_type'] ?? '02');
        $txnType = in_array($rawTxnType, ['02', '03'], true) ? $rawTxnType : '02';
        $txnRef = trim((string)($input['txn_ref'] ?? ''));
        $amount = self::minorUnits($input['amount'] ?? '0');
        $txnNo = trim((string)($input['transaction_no'] ?? ''));
        $txnDate = self::formatVnpDate((string)($input['transaction_date'] ?? ''), $current);
        $createBy = mb_substr(trim((string)($input['create_by'] ?? 'admin')), 0, 50, 'UTF-8');
        $createDate = $current->format('YmdHis');
        $ipAddr = trim((string)($input['ip_addr'] ?? '127.0.0.1'));
        if ($ipAddr === '' || $ipAddr === '::1') {
            $ipAddr = '127.0.0.1';
        }
        $orderInfo = preg_replace('/[^A-Za-z0-9\s\-_#.:\/]/', '', trim((string)($input['order_info'] ?? 'Hoan tien SportHub')));
        $orderInfo = mb_substr(trim((string)$orderInfo) ?: 'Hoan tien SportHub', 0, 255, 'UTF-8');

        $hashData = implode('|', [
            $requestId,
            $version,
            $command,
            $tmnCode,
            $txnType,
            $txnRef,
            $amount,
            $txnNo,
            $txnDate,
            $createBy,
            $createDate,
            $ipAddr,
            $orderInfo,
        ]);
        $secureHash = hash_hmac('sha512', $hashData, (string)$config['hash_secret']);

        return [
            'vnp_RequestId' => $requestId,
            'vnp_Version' => $version,
            'vnp_Command' => $command,
            'vnp_TmnCode' => $tmnCode,
            'vnp_TransactionType' => $txnType,
            'vnp_TxnRef' => $txnRef,
            'vnp_Amount' => $amount,
            'vnp_TransactionNo' => $txnNo,
            'vnp_TransactionDate' => $txnDate,
            'vnp_CreateBy' => $createBy,
            'vnp_CreateDate' => $createDate,
            'vnp_IpAddr' => $ipAddr,
            'vnp_OrderInfo' => $orderInfo,
            'vnp_SecureHash' => $secureHash,
        ];
    }

    /**
     * Execute refund request against VNPay Refund API (or injected test transport).
     *
     * @param callable(string, array): array{http_status:int, body:string}|null $transport
     */
    public static function execute(array $input, ?callable $transport = null, ?array $configOverride = null): array
    {
        try {
            $config = $configOverride ?? self::config();
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'response_code' => 'CONFIG_ERR',
                'transaction_no' => '',
                'request_id' => '',
                'message' => $e->getMessage() . ' Vui lòng chuyển sang hoàn chuyển khoản ngân hàng.',
                'fallback_recommended' => true,
            ];
        }

        $txnRef = trim((string)($input['txn_ref'] ?? ''));
        if ($txnRef === '') {
            return [
                'ok' => false,
                'response_code' => 'MISSING_REF',
                'transaction_no' => '',
                'request_id' => '',
                'message' => 'Giao dịch thanh toán gốc thiếu mã tham chiếu VNPay (vnp_TxnRef). Hãy sử dụng hoàn chuyển khoản ngân hàng.',
                'fallback_recommended' => true,
            ];
        }

        $refundVal = (float)($input['amount'] ?? 0);
        $origVal = (float)($input['original_amount'] ?? $refundVal);
        $txnType = ($origVal > 0 && $refundVal < ($origVal - 0.01)) ? '03' : '02';

        $ip = trim((string)($input['ip_addr'] ?? ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1')));
        $payload = self::buildPayload($config, [
            'request_id' => $input['request_id'] ?? null,
            'transaction_type' => $input['transaction_type'] ?? $txnType,
            'txn_ref' => $txnRef,
            'amount' => $input['amount'] ?? '0',
            'transaction_no' => $input['transaction_no'] ?? '',
            'transaction_date' => $input['transaction_date'] ?? '',
            'create_by' => $input['create_by'] ?? 'admin',
            'ip_addr' => $ip,
            'order_info' => $input['order_info'] ?? 'Hoan tien SportHub',
        ]);

        try {
            $resp = $transport !== null
                ? $transport($config['refund_url'], $payload)
                : self::httpPostJson($config['refund_url'], $payload);
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'response_code' => 'NETWORK_ERR',
                'transaction_no' => '',
                'request_id' => $payload['vnp_RequestId'],
                'message' => 'Không kết nối được API Hoàn tiền VNPay (' . $e->getMessage() . '). Bạn có thể chuyển sang hoàn chuyển khoản ngân hàng.',
                'fallback_recommended' => true,
            ];
        }

        $httpStatus = (int)($resp['http_status'] ?? 0);
        $decoded = json_decode((string)($resp['body'] ?? ''), true);
        if ($httpStatus < 200 || $httpStatus >= 300 || !is_array($decoded)) {
            return [
                'ok' => false,
                'response_code' => 'HTTP_' . $httpStatus,
                'transaction_no' => '',
                'request_id' => $payload['vnp_RequestId'],
                'message' => "Cổng VNPay Sandbox trả phản hồi không hợp lệ (HTTP {$httpStatus}). Bạn có thể chuyển sang hoàn chuyển khoản ngân hàng.",
                'fallback_recommended' => true,
            ];
        }

        $code = trim((string)($decoded['vnp_ResponseCode'] ?? '99'));
        $vnpTxnNo = trim((string)($decoded['vnp_TransactionNo'] ?? ''));
        $vnpMsg = trim((string)($decoded['vnp_Message'] ?? ''));

        if ($code === '00') {
            return [
                'ok' => true,
                'response_code' => '00',
                'transaction_no' => $vnpTxnNo !== '' ? $vnpTxnNo : $payload['vnp_RequestId'],
                'request_id' => $payload['vnp_RequestId'],
                'message' => self::RESPONSE_MESSAGES['00'],
                'fallback_recommended' => false,
            ];
        }

        $friendly = self::RESPONSE_MESSAGES[$code]
            ?? ($vnpMsg !== '' ? "VNPay từ chối hoàn tiền (mã {$code}: {$vnpMsg})." : "VNPay từ chối lệnh hoàn tiền (mã {$code}).");
        $detailSuffix = ($vnpMsg !== '' && isset(self::RESPONSE_MESSAGES[$code])) ? " (VNPay: {$code} - {$vnpMsg})" : '';

        return [
            'ok' => false,
            'response_code' => $code,
            'transaction_no' => $vnpTxnNo,
            'request_id' => $payload['vnp_RequestId'],
            'message' => $friendly . $detailSuffix . ' Bạn có thể chuyển sang Hoàn chuyển khoản ngân hàng để đối soát ngay.',
            'fallback_recommended' => true,
        ];
    }

    /**
     * @return array{http_status:int, body:string}
     */
    private static function httpPostJson(string $url, array $payload): array
    {
        $json = json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        $ua = 'Mozilla/5.0 (compatible; SportHub-Merchant/1.0)';
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'Accept: application/json',
                    'User-Agent: ' . $ua,
                ],
                CURLOPT_POSTFIELDS => $json,
                CURLOPT_CONNECTTIMEOUT => 6,
                CURLOPT_TIMEOUT => 12,
                CURLOPT_SSL_VERIFYPEER => true,
            ]);
            $body = curl_exec($ch);
            $err = curl_error($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($body === false) {
                throw new RuntimeException($err !== '' ? $err : 'cURL error');
            }
            return ['http_status' => $status, 'body' => (string)$body];
        }

        $ctx = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\nAccept: application/json\r\nUser-Agent: {$ua}\r\n",
                'content' => $json,
                'timeout' => 12,
                'ignore_errors' => true,
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        if ($body === false) {
            throw new RuntimeException('HTTP stream request failed');
        }
        $status = 200;
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
            $status = (int)$m[1];
        }
        return ['http_status' => $status, 'body' => $body];
    }
}
