<?php

declare(strict_types=1);

require_once __DIR__ . '/MailDelivery.php';

/**
 * SportHub Court Booking Email Service
 *
 * Sends branded confirmation, late-payment reconciliation, cancellation,
 * and refund emails for court bookings across VNPay, Cash, and Bank Transfer flows.
 *
 * Safe by default:
 * - Never sends live SMTP emails during CLI tests unless ALLOW_CLI_EMAIL=1 or an
 *   explicit test dispatcher callback is registered via setTestDispatcher().
 * - Never throws out of post-commit hooks so booking transactions stay rock-solid.
 */
final class BookingEmailService
{
    /** @var callable|null */
    private static $testDispatcher = null;

    /**
     * Register a mock dispatcher for unit tests (receives array payload, returns bool).
     */
    public static function setTestDispatcher(?callable $dispatcher): void
    {
        self::$testDispatcher = $dispatcher;
    }

    private static function canSend(): bool
    {
        if (self::$testDispatcher !== null) {
            return true;
        }
        if (PHP_SAPI === 'cli' && getenv('ALLOW_CLI_EMAIL') !== '1') {
            return false;
        }
        return MailDelivery::hasPrimarySmtpConfig() || MailDelivery::isLocalEnvironment();
    }

    /**
     * Fetch full booking + court + payment + customer contact details safely.
     */
    private static function loadBookingContext(PDO $pdo, int $bookingId, ?int $paymentId = null): ?array
    {
        try {
            $paymentJoin = $paymentId !== null && $paymentId > 0
                ? 'LEFT JOIN booking_payments p ON p.booking_id = b.booking_id AND p.payment_id = ?'
                : 'LEFT JOIN booking_payments p ON p.booking_id = b.booking_id';
            $stmt = $pdo->prepare(
                "SELECT b.booking_id, b.user_id, b.court_id, b.start_time, b.end_time, b.status,
                        b.quoted_amount, b.customer_name, b.customer_email, b.customer_phone,
                        b.cancelled_at, b.cancellation_reason,
                        c.court_name, c.court_type, c.address_line, c.district, c.province,
                        p.payment_id, p.amount, p.payment_method, p.status AS payment_status,
                        p.transfer_code, p.vnp_txn_ref, p.vnp_transaction_no, p.paid_at,
                        u.email AS user_email, u.first_name, u.last_name
                 FROM bookings b
                 JOIN courts c ON c.court_id = b.court_id
                 {$paymentJoin}
                 LEFT JOIN users u ON u.user_id = b.user_id
                 WHERE b.booking_id = ?
                 ORDER BY p.payment_id DESC
                 LIMIT 1"
            );
            $params = ($paymentId !== null && $paymentId > 0) ? [$paymentId, $bookingId] : [$bookingId];
            $stmt->execute($params);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                return null;
            }
            $email = trim((string)($row['customer_email'] ?: ($row['user_email'] ?? '')));
            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                return null;
            }
            $name = trim((string)($row['customer_name'] ?: trim(($row['first_name'] ?? '') . ' ' . ($row['last_name'] ?? ''))));
            $row['recipient_email'] = $email;
            $row['recipient_name'] = $name !== '' ? $name : 'Quý khách';
            return $row;
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::loadBookingContext] ' . $e->getMessage());
            return null;
        }
    }

    private static function updatePaymentEmailStatus(PDO $pdo, ?int $paymentId, string $status, ?string $error = null): void
    {
        if (!$paymentId || $paymentId < 1) {
            return;
        }
        try {
            $stmt = $pdo->prepare('UPDATE booking_payments SET email_status = ?, email_error = ? WHERE payment_id = ?');
            $stmt->execute([$status, $error !== null ? substr($error, 0, 2000) : null, $paymentId]);
        } catch (Throwable) {
            // Minimal temporary schemas in CLI unit tests may not include email_status.
        }
    }

    private static function formatVnd(mixed $amount): string
    {
        return number_format((float)$amount, 0, ',', '.') . ' ₫';
    }

    private static function formatMethod(?string $method): string
    {
        return match (strtolower((string)$method)) {
            'vnpay' => 'VNPay Sandbox',
            'cash' => 'Tiền mặt tại sân',
            'bank_transfer' => 'Chuyển khoản ngân hàng',
            default => (string)$method,
        };
    }

    private static function renderLayout(string $badge, string $badgeColor, string $heading, string $intro, array $rows, string $footerNote): string
    {
        $rowsHtml = '';
        foreach ($rows as $label => $value) {
            $rowsHtml .= '<tr>'
                . '<td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#64748b;font-size:13px;width:40%;">'
                . htmlspecialchars((string)$label, ENT_QUOTES, 'UTF-8') . '</td>'
                . '<td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#0f172a;font-size:13px;font-weight:600;">'
                . htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8') . '</td>'
                . '</tr>';
        }

        return '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">'
            . '<div style="background:linear-gradient(120deg,#071c38,#075743);padding:22px 26px;color:#ffffff;">'
            . '<div style="font-size:12px;letter-spacing:0.14em;font-weight:700;color:#96efc9;">SPORTHUB O2O</div>'
            . '<h2 style="margin:8px 0 0;font-size:20px;line-height:1.3;">' . htmlspecialchars($heading, ENT_QUOTES, 'UTF-8') . '</h2>'
            . '</div>'
            . '<div style="padding:24px 26px;color:#1e293b;font-size:14px;line-height:1.6;">'
            . '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:' . $badgeColor . ';color:#ffffff;margin-bottom:12px;">'
            . htmlspecialchars($badge, ENT_QUOTES, 'UTF-8') . '</span>'
            . '<p style="margin:0 0 16px;">' . htmlspecialchars($intro, ENT_QUOTES, 'UTF-8') . '</p>'
            . '<table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:10px;overflow:hidden;margin-bottom:16px;">'
            . $rowsHtml
            . '</table>'
            . '<p style="margin:0;font-size:12px;color:#64748b;line-height:1.55;">' . htmlspecialchars($footerNote, ENT_QUOTES, 'UTF-8') . '</p>'
            . '</div>'
            . '<div style="padding:14px 26px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">'
            . 'SportHub — Hệ sinh thái Thể thao O2O · Hotline: 0945 669 525 · Email tự động, vui lòng không trả lời.'
            . '</div>'
            . '</div>';
    }

    private static function dispatch(string $toEmail, string $toName, string $subject, string $htmlBody, string $altBody): bool
    {
        if (self::$testDispatcher !== null) {
            return (bool)(self::$testDispatcher)([
                'to_email' => $toEmail,
                'to_name' => $toName,
                'subject' => $subject,
                'html_body' => $htmlBody,
                'alt_body' => $altBody,
            ]);
        }

        $result = MailDelivery::send($toEmail, $subject, $htmlBody, $toName, $altBody);
        if (!$result['sent']) {
            throw new RuntimeException(
                $result['fallback_error'] ?? $result['primary_error'] ?? 'Unable to send booking email.'
            );
        }
        return true;
    }

    /**
     * Send payment confirmation email after VNPay / Cash / Bank Transfer payment is verified.
     */
    public static function sendPaymentConfirmation(PDO $pdo, int $bookingId, ?int $paymentId = null): bool
    {
        if (!self::canSend()) {
            return false;
        }
        $ctx = self::loadBookingContext($pdo, $bookingId, $paymentId);
        if (!$ctx) {
            return false;
        }
        $resolvedPaymentId = $paymentId ?? (isset($ctx['payment_id']) ? (int)$ctx['payment_id'] : null);
        $amount = self::formatVnd($ctx['amount'] ?? $ctx['quoted_amount'] ?? 0);
        $methodLabel = self::formatMethod($ctx['payment_method'] ?? '');
        $ref = (string)($ctx['vnp_transaction_no'] ?: $ctx['vnp_txn_ref'] ?: $ctx['transfer_code'] ?: ('#' . $bookingId));

        $subject = "[SportHub] Xác nhận thanh toán & đặt sân #{$bookingId}";
        $rows = [
            'Mã đặt sân' => '#' . $bookingId,
            'Sân thể thao' => $ctx['court_name'] . ' (' . $ctx['court_type'] . ')',
            'Địa chỉ' => $ctx['address_line'],
            'Thời gian chơi' => $ctx['start_time'] . ' – ' . $ctx['end_time'],
            'Phương thức' => $methodLabel,
            'Số tiền đã thanh toán' => $amount,
            'Mã giao dịch' => $ref,
        ];
        $html = self::renderLayout(
            'ĐÃ XÁC NHẬN THANH TOÁN',
            '#087b56',
            'Đặt sân của bạn đã được xác nhận',
            "Xin chào {$ctx['recipient_name']}, thanh toán cho lịch đặt sân #{$bookingId} của bạn đã được SportHub xác nhận thành công.",
            $rows,
            'Chính sách hủy sân: Hủy trước 24 giờ hoàn 100%, trước 6 giờ hoàn 50%, muộn hơn không hoàn tiền. Vui lòng có mặt trước giờ chơi 10 phút.'
        );
        $alt = "SportHub xác nhận thanh toán đặt sân #{$bookingId}: {$ctx['court_name']} ({$ctx['start_time']} - {$ctx['end_time']}), số tiền {$amount}, mã giao dịch {$ref}.";

        try {
            $ok = self::dispatch($ctx['recipient_email'], $ctx['recipient_name'], $subject, $html, $alt);
            self::updatePaymentEmailStatus($pdo, $resolvedPaymentId, $ok ? 'sent' : 'failed', $ok ? null : 'Dispatcher returned false');
            return $ok;
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::sendPaymentConfirmation] ' . $e->getMessage());
            self::updatePaymentEmailStatus($pdo, $resolvedPaymentId, 'failed', $e->getMessage());
            return false;
        }
    }

    /**
     * Send notice when a late VNPay payment is received after hold expiration.
     */
    public static function sendLatePaymentNotice(PDO $pdo, int $bookingId, ?int $paymentId = null): bool
    {
        if (!self::canSend()) {
            return false;
        }
        $ctx = self::loadBookingContext($pdo, $bookingId, $paymentId);
        if (!$ctx) {
            return false;
        }
        $resolvedPaymentId = $paymentId ?? (isset($ctx['payment_id']) ? (int)$ctx['payment_id'] : null);
        $amount = self::formatVnd($ctx['amount'] ?? $ctx['quoted_amount'] ?? 0);
        $ref = (string)($ctx['vnp_transaction_no'] ?: $ctx['vnp_txn_ref'] ?: $ctx['transfer_code'] ?: ('#' . $bookingId));

        $subject = "[SportHub] Đã nhận thanh toán đặt sân #{$bookingId} – Cần đối soát lịch";
        $rows = [
            'Mã đặt sân' => '#' . $bookingId,
            'Sân thể thao' => $ctx['court_name'],
            'Khung giờ ban đầu' => $ctx['start_time'] . ' – ' . $ctx['end_time'],
            'Số tiền đã nhận' => $amount,
            'Mã giao dịch' => $ref,
        ];
        $html = self::renderLayout(
            'CẦN ĐỐI SOÁT LỊCH SÂN',
            '#d97706',
            'SportHub đã nhận thanh toán sau thời gian giữ chỗ',
            "Xin chào {$ctx['recipient_name']}, SportHub đã nhận được khoản thanh toán {$amount} nhưng khung giờ giữ chỗ cho booking #{$bookingId} đã hết hạn hoặc có lịch khác.",
            $rows,
            'Đội ngũ CSKH SportHub sẽ kiểm tra và hỗ trợ đổi khung giờ hoặc xử lý hoàn tiền 100% cho bạn. Hotline hỗ trợ: 0945 669 525.'
        );
        $alt = "SportHub đã nhận thanh toán {$amount} (mã {$ref}) cho booking #{$bookingId} sau thời gian giữ chỗ. Đội ngũ sẽ liên hệ hỗ trợ đối soát hoặc hoàn tiền.";

        try {
            $ok = self::dispatch($ctx['recipient_email'], $ctx['recipient_name'], $subject, $html, $alt);
            self::updatePaymentEmailStatus($pdo, $resolvedPaymentId, $ok ? 'sent' : 'failed', $ok ? null : 'Dispatcher returned false');
            return $ok;
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::sendLatePaymentNotice] ' . $e->getMessage());
            self::updatePaymentEmailStatus($pdo, $resolvedPaymentId, 'failed', $e->getMessage());
            return false;
        }
    }

    /**
     * Send confirmation email when a pay-at-court (cash) booking is created.
     */
    public static function sendCashBookingConfirmation(PDO $pdo, int $bookingId): bool
    {
        if (!self::canSend()) {
            return false;
        }
        $ctx = self::loadBookingContext($pdo, $bookingId);
        if (!$ctx) {
            return false;
        }
        $amount = self::formatVnd($ctx['amount'] ?? $ctx['quoted_amount'] ?? 0);
        $subject = "[SportHub] Xác nhận giữ lịch đặt sân #{$bookingId} (Thanh toán tại sân)";
        $rows = [
            'Mã đặt sân' => '#' . $bookingId,
            'Sân thể thao' => $ctx['court_name'] . ' (' . $ctx['court_type'] . ')',
            'Địa chỉ' => $ctx['address_line'],
            'Thời gian chơi' => $ctx['start_time'] . ' – ' . $ctx['end_time'],
            'Phương thức' => 'Tiền mặt tại sân (Chưa thu tiền)',
            'Số tiền dự kiến' => $amount,
        ];
        $html = self::renderLayout(
            'ĐÃ XÁC NHẬN LỊCH SÂN',
            '#0284c7',
            'Lịch đặt sân của bạn đã được giữ chỗ',
            "Xin chào {$ctx['recipient_name']}, lịch đặt sân #{$bookingId} của bạn đã được xác nhận. Bạn sẽ thanh toán tiền mặt trực tiếp tại quầy sân khi đến chơi.",
            $rows,
            'Nếu có thay đổi kế hoạch, vui lòng hủy lịch sớm tại mục Lịch đặt sân trên SportHub để giải phóng khung giờ cho người chơi khác.'
        );
        $alt = "SportHub xác nhận giữ lịch đặt sân #{$bookingId}: {$ctx['court_name']} ({$ctx['start_time']} - {$ctx['end_time']}), thanh toán tại sân {$amount}.";

        try {
            return self::dispatch($ctx['recipient_email'], $ctx['recipient_name'], $subject, $html, $alt);
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::sendCashBookingConfirmation] ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Send cancellation notice email with refund eligibility details.
     */
    public static function sendCancellationNotice(PDO $pdo, int $bookingId, array $eligibility, string $reason = ''): bool
    {
        if (!self::canSend()) {
            return false;
        }
        $ctx = self::loadBookingContext($pdo, $bookingId);
        if (!$ctx) {
            return false;
        }
        $eligible = !empty($eligibility['eligible']);
        $maxRefund = (float)($eligibility['max_amount'] ?? 0);
        $percent = (int)($eligibility['percent'] ?? 0);
        $refundSummary = $eligible
            ? "Đủ điều kiện hoàn {$percent}% (tối đa " . self::formatVnd($maxRefund) . ') – xử lý riêng theo chính sách'
            : (string)($eligibility['message'] ?? 'Không phát sinh khoản hoàn');

        $subject = "[SportHub] Xác nhận hủy lịch đặt sân #{$bookingId}";
        $rows = [
            'Mã đặt sân' => '#' . $bookingId,
            'Sân thể thao' => $ctx['court_name'],
            'Khung giờ đã hủy' => $ctx['start_time'] . ' – ' . $ctx['end_time'],
            'Lý do hủy' => $reason !== '' ? $reason : 'Theo yêu cầu hủy lịch',
            'Tình trạng hoàn tiền' => $refundSummary,
        ];
        $html = self::renderLayout(
            'ĐÃ HỦY LỊCH ĐẶT SÂN',
            '#dc2626',
            'Thông báo hủy lịch đặt sân',
            "Xin chào {$ctx['recipient_name']}, lịch đặt sân #{$bookingId} của bạn tại {$ctx['court_name']} đã được hủy thành công trên hệ thống SportHub.",
            $rows,
            'Lưu ý: Hủy sân không tự động hoàn tiền. Nếu booking đủ điều kiện hoàn, quản trị viên sẽ xử lý khoản hoàn riêng và gửi thông báo ngay khi hoàn tất.'
        );
        $alt = "SportHub xác nhận hủy đặt sân #{$bookingId} tại {$ctx['court_name']} ({$ctx['start_time']} - {$ctx['end_time']}). Tình trạng hoàn tiền: {$refundSummary}.";

        try {
            return self::dispatch($ctx['recipient_email'], $ctx['recipient_name'], $subject, $html, $alt);
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::sendCancellationNotice] ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Send refund recorded email (cash or demo).
     */
    public static function sendRefundNotice(PDO $pdo, int $bookingId, array $refundResult): bool
    {
        if (!self::canSend()) {
            return false;
        }
        $ctx = self::loadBookingContext($pdo, $bookingId);
        if (!$ctx) {
            return false;
        }
        $amount = self::formatVnd($refundResult['amount'] ?? 0);
        $isDemo = !empty($refundResult['is_demo']);
        $modeLabel = $isDemo ? 'Hoàn tiền Demo (VNPay Sandbox)' : 'Hoàn tiền mặt tại sân';

        $subject = "[SportHub] Xác nhận ghi nhận hoàn tiền đặt sân #{$bookingId}";
        $rows = [
            'Mã đặt sân' => '#' . $bookingId,
            'Sân thể thao' => $ctx['court_name'],
            'Số tiền hoàn' => $amount,
            'Hình thức hoàn' => $modeLabel,
        ];
        $html = self::renderLayout(
            'ĐÃ GHI NHẬN HOÀN TIỀN',
            '#0f766e',
            'Khoản hoàn tiền đặt sân đã được ghi nhận',
            "Xin chào {$ctx['recipient_name']}, SportHub đã ghi nhận khoản hoàn {$amount} cho booking #{$bookingId} của bạn.",
            $rows,
            $isDemo
                ? 'Đây là bản ghi hoàn tiền mô phỏng (Demo) dành cho giao dịch VNPay Sandbox trong môi trường học phần.'
                : 'Khoản hoàn tiền mặt đã được xác nhận hoàn trả và cập nhật vào lịch sử giao dịch của bạn.'
        );
        $alt = "SportHub đã ghi nhận hoàn tiền {$amount} ({$modeLabel}) cho booking #{$bookingId}.";

        try {
            return self::dispatch($ctx['recipient_email'], $ctx['recipient_name'], $subject, $html, $alt);
        } catch (Throwable $e) {
            error_log('[SportHub BookingEmailService::sendRefundNotice] ' . $e->getMessage());
            return false;
        }
    }
}
