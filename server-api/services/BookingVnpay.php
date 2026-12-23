<?php
declare(strict_types=1);
require_once __DIR__ . '/BookingFinance.php';
require_once __DIR__ . '/BookingEmailService.php';
require_once __DIR__ . '/NotificationService.php';
require_once __DIR__ . '/LoyaltyService.php';

final class BookingVnpayException extends RuntimeException
{
    public function __construct(string $message, public readonly string $responseCode = '99')
    {
        parent::__construct($message);
    }
}

/** VNPay Sandbox for court reservations; independent of product transactions. */
final class BookingVnpay
{
    public static function config(): array
    {
        $config = [];
        foreach (['VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET', 'VNPAY_URL', 'VNPAY_RETURN_URL'] as $name) {
            $config[$name] = trim((string)(getenv($name) ?: ($_ENV[$name] ?? '')));
            if ($config[$name] === '') throw new RuntimeException('VNPay Sandbox chưa được cấu hình đầy đủ.');
        }
        $gateway = parse_url($config['VNPAY_URL']);
        $return = parse_url($config['VNPAY_RETURN_URL']);
        if (!preg_match('/^[A-Za-z0-9]{8}$/D', $config['VNPAY_TMN_CODE'])
            || !is_array($gateway) || !is_array($return)
            || ($gateway['scheme'] ?? '') !== 'https'
            || !in_array(strtolower((string)($gateway['host'] ?? '')), ['sandbox.vnpayment.vn', 'sandbox.vnpaytest.vn'], true)
            || ($gateway['path'] ?? '') !== '/paymentv2/vpcpay.html'
            || (isset($gateway['port']) && $gateway['port'] !== 443)
            || isset($gateway['user']) || isset($gateway['pass']) || isset($gateway['query']) || isset($gateway['fragment'])
            || !in_array($return['scheme'] ?? '', ['https', 'http'], true)
            || empty($return['host']) || isset($return['user']) || isset($return['pass']) || isset($return['fragment'])) {
            throw new RuntimeException('Đặt sân hiện chỉ hỗ trợ cổng VNPay Sandbox được cấu hình trên máy chủ.');
        }
        $origin = $return['scheme'] . '://' . $return['host'] . (isset($return['port']) ? ':' . $return['port'] : '');
        $config['BOOKING_RETURN_URL'] = $origin . '/court-booking/payment-result';
        return $config;
    }

    public static function availability(): array
    {
        try {
            self::config();
            return ['cash' => true, 'vnpay' => true];
        } catch (Throwable) {
            return ['cash' => true, 'vnpay' => false];
        }
    }

    public static function minorUnits(string $amount): string
    {
        if (!preg_match('/^([0-9]+)(?:\.([0-9]{1,2}))?$/D', $amount, $parts)) {
            throw new InvalidArgumentException('Số tiền thanh toán không hợp lệ.');
        }
        $units = ltrim($parts[1] . str_pad($parts[2] ?? '', 2, '0'), '0');
        return $units === '' ? '0' : $units;
    }

    public static function query(array $params): string
    {
        ksort($params, SORT_STRING);
        return http_build_query($params, '', '&', PHP_QUERY_RFC1738);
    }

    public static function createRequest(array $config, int $bookingId, string $amount, DateTimeImmutable $expiresAt): array
    {
        $minor = self::minorUnits($amount);
        if ($minor === '0' || strlen($minor) > 12) throw new InvalidArgumentException('Số tiền vượt giới hạn VNPay.');
        $ip = trim((string)($_SERVER['REMOTE_ADDR'] ?? ''));
        if (filter_var($ip, FILTER_VALIDATE_IP) === false) throw new RuntimeException('Không xác định được địa chỉ kết nối thanh toán.');
        if ($ip === '::1') $ip = '127.0.0.1';
        elseif (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) $ip = implode(':', str_split(bin2hex(inet_pton($ip)), 4));
        $timezone = new DateTimeZone('Asia/Ho_Chi_Minh');
        $reference = 'BKG' . $bookingId . bin2hex(random_bytes(16));
        $params = [
            'vnp_Version' => '2.1.0', 'vnp_Command' => 'pay', 'vnp_TmnCode' => $config['VNPAY_TMN_CODE'],
            'vnp_Amount' => $minor, 'vnp_CurrCode' => 'VND', 'vnp_TxnRef' => $reference,
            'vnp_OrderInfo' => 'Thanh toan dat san ' . $bookingId, 'vnp_OrderType' => 'other',
            'vnp_Locale' => 'vn', 'vnp_ReturnUrl' => $config['BOOKING_RETURN_URL'], 'vnp_IpAddr' => $ip,
            'vnp_CreateDate' => (new DateTimeImmutable('now', $timezone))->format('YmdHis'),
            'vnp_ExpireDate' => $expiresAt->setTimezone($timezone)->format('YmdHis'),
        ];
        $query = self::query($params);
        return ['reference' => $reference, 'payment_url' => $config['VNPAY_URL'] . '?' . $query
            . '&vnp_SecureHash=' . hash_hmac('sha512', $query, $config['VNPAY_HASH_SECRET'])];
    }

    /** Validate signed provider fields before any transaction or lookup. */
    public static function verify(array $input, array $config): array
    {
        $params = array_filter($input, static fn($key) => str_starts_with((string)$key, 'vnp_'), ARRAY_FILTER_USE_KEY);
        foreach ($params as $value) if (!is_string($value)) throw new BookingVnpayException('Tham số giao dịch không hợp lệ.');
        $hash = $params['vnp_SecureHash'] ?? '';
        $hashType = $params['vnp_SecureHashType'] ?? '';
        if (!preg_match('/^[a-fA-F0-9]{128}$/D', $hash) || ($hashType !== '' && strtoupper($hashType) !== 'SHA512')) {
            throw new BookingVnpayException('Chữ ký giao dịch không hợp lệ.', '97');
        }
        unset($params['vnp_SecureHash'], $params['vnp_SecureHashType']);
        if (!hash_equals(strtolower(hash_hmac('sha512', self::query($params), $config['VNPAY_HASH_SECRET'])), strtolower($hash))) {
            throw new BookingVnpayException('Chữ ký giao dịch không hợp lệ.', '97');
        }
        if (($params['vnp_TmnCode'] ?? '') !== $config['VNPAY_TMN_CODE']
            || (isset($params['vnp_CurrCode']) && $params['vnp_CurrCode'] !== 'VND')
            || !preg_match('/^BKG[1-9][0-9]*[a-f0-9]{32}$/D', $params['vnp_TxnRef'] ?? '')
            || !preg_match('/^[0-9]{1,12}$/D', $params['vnp_Amount'] ?? '')
            || !preg_match('/^[0-9]{2}$/D', $params['vnp_ResponseCode'] ?? '')
            || !preg_match('/^[0-9]{2}$/D', $params['vnp_TransactionStatus'] ?? '')
            || !preg_match('/^[0-9]{1,15}$/D', $params['vnp_TransactionNo'] ?? '')) {
            throw new BookingVnpayException('Thông tin giao dịch hoặc đơn vị thanh toán không hợp lệ.');
        }
        $paid = $params['vnp_ResponseCode'] === '00' && $params['vnp_TransactionStatus'] === '00';
        if ($paid && ltrim($params['vnp_TransactionNo'], '0') === '') throw new BookingVnpayException('Thiếu mã giao dịch thành công.');
        if (!$paid && $params['vnp_TransactionStatus'] !== '02') {
            throw new BookingVnpayException('Giao dịch đang xử lý hoặc cần đối soát.');
        }
        return $params;
    }

    private static function reply(bool $success, string $message, string $code, array $data = []): array
    {
        return ['RspCode' => $code, 'Message' => $message, 'success' => $success, 'message' => $message, 'data' => $data];
    }

    /** Shared by signed server IPN and owner-authenticated browser verification. */
    public static function process(PDO $pdo, array $input, ?int $actorId = null, ?DateTimeImmutable $now = null): array
    {
        try {
            $params = self::verify($input, self::config());
            $lookup = $pdo->prepare("SELECT p.booking_id, b.court_id FROM booking_payments p JOIN bookings b ON b.booking_id = p.booking_id WHERE p.vnp_txn_ref = ? AND p.payment_method = 'vnpay'");
            $lookup->execute([$params['vnp_TxnRef']]);
            $matches = $lookup->fetchAll(PDO::FETCH_ASSOC);
            if (count($matches) !== 1) return self::reply(false, 'Không tìm thấy giao dịch đặt sân.', '01');
            $pdo->beginTransaction();
            // Same lock order as reservation creation: court -> booking -> payment.
            $court = $pdo->prepare('SELECT court_id FROM courts WHERE court_id = ? FOR UPDATE');
            $court->execute([(int)$matches[0]['court_id']]);
            if (!$court->fetchColumn()) throw new BookingVnpayException('Không tìm thấy sân.', '01');
            $bookingStmt = $pdo->prepare('SELECT * FROM bookings WHERE booking_id = ? FOR UPDATE');
            $bookingStmt->execute([(int)$matches[0]['booking_id']]);
            $booking = $bookingStmt->fetch(PDO::FETCH_ASSOC);
            $paymentStmt = $pdo->prepare("SELECT * FROM booking_payments WHERE booking_id = ? AND vnp_txn_ref = ? AND payment_method = 'vnpay' FOR UPDATE");
            $paymentStmt->execute([(int)$matches[0]['booking_id'], $params['vnp_TxnRef']]);
            $payment = $paymentStmt->fetch(PDO::FETCH_ASSOC);
            if (!$booking || !$payment) throw new BookingVnpayException('Không tìm thấy đặt sân hoặc giao dịch.', '01');
            if ($actorId !== null && (int)$booking['user_id'] !== $actorId) throw new BookingVnpayException('Bạn không có quyền xem kết quả đặt sân này.');
            $expected = self::minorUnits((string)$payment['amount']);
            if (ltrim($params['vnp_Amount'], '0') !== ltrim($expected, '0')
                || ($booking['quoted_amount'] !== null && self::minorUnits((string)$booking['quoted_amount']) !== $expected)) {
                throw new BookingVnpayException('Số tiền thanh toán không khớp đặt sân.', '04');
            }
            $paid = $params['vnp_ResponseCode'] === '00' && $params['vnp_TransactionStatus'] === '00';
            $already = in_array($payment['status'], ['paid', 'needs_review'], true);
            if ($already) {
                if (!$paid || (string)$payment['vnp_transaction_no'] !== $params['vnp_TransactionNo']) {
                    throw new BookingVnpayException('Kết quả giao dịch mâu thuẫn, cần đối soát.');
                }
            } else {
                if (!in_array($payment['status'], ['pending', 'expired'], true)) throw new BookingVnpayException('Giao dịch không còn chờ thanh toán.');
                $timezone = new DateTimeZone('Asia/Ho_Chi_Minh');
                $current = ($now ?? new DateTimeImmutable('now', $timezone))->setTimezone($timezone);
                if ($paid) {
                    $transactionCheck = $pdo->prepare('SELECT payment_id FROM booking_payments WHERE vnp_transaction_no = ? AND payment_id <> ? LIMIT 1');
                    $transactionCheck->execute([$params['vnp_TransactionNo'], (int)$payment['payment_id']]);
                    if ($transactionCheck->fetchColumn()) throw new BookingVnpayException('Mã giao dịch đã được ghi nhận cho đặt sân khác.');
                    $expires = $booking['expires_at'] ? new DateTimeImmutable($booking['expires_at'], $timezone) : null;
                    $late = $booking['status'] !== 'pending' || !$expires || $expires <= $current
                        || new DateTimeImmutable($booking['start_time'], $timezone) <= $current;
                    $busy = $pdo->prepare("SELECT booking_id FROM bookings WHERE court_id = ? AND booking_id <> ? AND status IN ('confirmed','checked_in','pending') AND (status <> 'pending' OR expires_at > NOW()) AND start_time < ? AND end_time > ? LIMIT 1 FOR UPDATE");
                    $busy->execute([(int)$booking['court_id'], (int)$booking['booking_id'], $booking['end_time'], $booking['start_time']]);
                    $late = $late || $busy->fetchColumn() !== false;
                    $paymentStatus = $late ? 'needs_review' : 'paid';
                    $update = $pdo->prepare('UPDATE booking_payments SET status = ?, vnp_transaction_no = ?, vnp_response_code = ?, paid_at = NOW() WHERE payment_id = ?');
                    $update->execute([$paymentStatus, $params['vnp_TransactionNo'], $params['vnp_ResponseCode'], (int)$payment['payment_id']]);
                    BookingFinance::event($pdo, (int)$booking['booking_id'], (int)$payment['payment_id'],
                        'payment_received', (string)$payment['amount'], 'vnpay', null, 'received:' . $payment['payment_id'],
                        ['verified' => true, 'gateway' => 'vnpay_sandbox', 'transaction_no' => $params['vnp_TransactionNo'], 'needs_review' => $late]);
                    if ($booking['status'] === 'pending') {
                        $newBookingStatus = $late ? 'expired' : 'confirmed';
                        $updateBooking = $pdo->prepare('UPDATE bookings SET status = ?, expires_at = NULL WHERE booking_id = ?');
                        $updateBooking->execute([$newBookingStatus, (int)$booking['booking_id']]);
                        $booking['status'] = $newBookingStatus;
                    }
                } else {
                    $paymentStatus = 'expired';
                    $update = $pdo->prepare("UPDATE booking_payments SET status = 'expired', vnp_response_code = ? WHERE payment_id = ?");
                    $update->execute([$params['vnp_ResponseCode'], (int)$payment['payment_id']]);
                    $failed = $pdo->prepare('SELECT event_id FROM booking_finance_events WHERE idempotency_key=?');
                    $failed->execute(['vnpay-failed:' . $payment['payment_id']]);
                    if (!$failed->fetchColumn()) BookingFinance::event($pdo, (int)$booking['booking_id'], (int)$payment['payment_id'],
                        'payment_failed', '0', 'vnpay', null, 'vnpay-failed:' . $payment['payment_id'], ['response_code' => $params['vnp_ResponseCode']]);
                    if ($booking['status'] === 'pending') {
                        $pdo->prepare("UPDATE bookings SET status = 'cancelled', expires_at = NULL WHERE booking_id = ?")->execute([(int)$booking['booking_id']]);
                        $booking['status'] = 'cancelled';
                    }
                }
                $payment['status'] = $paymentStatus;
            }
            $pdo->commit();
            $status = $payment['status'] === 'expired' ? 'failed' : $payment['status'];
            if (!$already) {
                $bookingIdInt = (int)$booking['booking_id'];
                $paymentIdInt = (int)$payment['payment_id'];
                $customerUserId = (int)$booking['user_id'];
                $amountFormatted = number_format((float)$payment['amount'], 0, ',', '.') . ' ₫';
                if ($status === 'paid') {
                    LoyaltyService::syncUser($pdo, $customerUserId);
                    BookingEmailService::sendPaymentConfirmation($pdo, $bookingIdInt, $paymentIdInt);
                    NotificationService::notifyFromHook(
                        $pdo,
                        $customerUserId,
                        'payment',
                        "Thanh toán đặt sân #{$bookingIdInt} thành công",
                        "Giao dịch VNPay {$amountFormatted} đã được xác nhận. Lịch sân của bạn đã sẵn sàng.",
                        "/court-bookings?booking_id={$bookingIdInt}",
                        'booking',
                        $bookingIdInt
                    );
                    self::notifyCourtOwnerOnPaid($pdo, (int)$booking['court_id'], $customerUserId, $bookingIdInt, (string)$booking['start_time'], $amountFormatted);
                } elseif ($status === 'needs_review') {
                    BookingEmailService::sendLatePaymentNotice($pdo, $bookingIdInt, $paymentIdInt);
                    NotificationService::notifyFromHook(
                        $pdo,
                        $customerUserId,
                        'payment',
                        "Thanh toán đặt sân #{$bookingIdInt} cần đối soát",
                        "SportHub đã nhận {$amountFormatted} sau thời gian giữ chỗ. Đội ngũ CSKH sẽ liên hệ hỗ trợ đổi lịch hoặc hoàn tiền.",
                        "/court-bookings?booking_id={$bookingIdInt}",
                        'booking',
                        $bookingIdInt
                    );
                } elseif ($status === 'failed') {
                    NotificationService::notifyFromHook(
                        $pdo,
                        $customerUserId,
                        'payment',
                        "Thanh toán VNPay cho booking #{$bookingIdInt} chưa thành công",
                        "Giao dịch đã bị hủy hoặc thất bại nên khung giờ đã được mở lại. Bạn có thể đặt lại khung giờ khác.",
                        "/courts",
                        'booking',
                        $bookingIdInt
                    );
                }
            }
            return self::reply(true, $status === 'paid' ? 'Thanh toán và đặt sân đã được xác nhận.'
                : ($status === 'needs_review' ? 'Đã nhận thanh toán sau thời gian giữ chỗ; cần liên hệ sân để đối soát.' : 'Thanh toán không thành công hoặc đã bị hủy.'),
                $already ? '02' : '00', ['booking_id' => (int)$booking['booking_id'], 'status' => $status,
                    'booking_status' => $booking['status'], 'payment_status' => $payment['status'],
                    'payment_method' => 'vnpay', 'amount' => (float)$payment['amount'], 'already_processed' => $already]);
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (!$error instanceof BookingVnpayException) error_log('Court VNPay verification failed: ' . get_class($error));
            return self::reply(false, $error instanceof BookingVnpayException ? $error->getMessage() : 'Chưa thể xác minh thanh toán đặt sân.',
                $error instanceof BookingVnpayException ? $error->responseCode : '99');
        }
    }

    private static function notifyCourtOwnerOnPaid(PDO $pdo, int $courtId, int $customerUserId, int $bookingId, string $startTime, string $amountFormatted): void
    {
        if (PHP_SAPI === 'cli' && getenv('ALLOW_CLI_NOTIFICATIONS') !== '1') {
            return;
        }
        try {
            $stmt = $pdo->prepare('SELECT owner_user_id, court_name FROM courts WHERE court_id = ? LIMIT 1');
            $stmt->execute([$courtId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            $ownerId = (int)($row['owner_user_id'] ?? 0);
            if ($ownerId > 0 && $ownerId !== $customerUserId) {
                $courtName = (string)($row['court_name'] ?? ('Sân #' . $courtId));
                NotificationService::notifyFromHook(
                    $pdo,
                    $ownerId,
                    'booking',
                    "Booking #{$bookingId} đã thanh toán VNPay",
                    "{$courtName} vừa nhận thanh toán {$amountFormatted} cho khung giờ {$startTime}.",
                    '/owner/courts',
                    'booking',
                    $bookingId
                );
            }
        } catch (Throwable) {
            // Non-blocking post-commit hook.
        }
    }
}
