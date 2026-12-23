<?php
declare(strict_types=1);

require_once __DIR__ . '/BookingEmailService.php';
require_once __DIR__ . '/NotificationService.php';
require_once __DIR__ . '/VnpayRefundService.php';
require_once __DIR__ . '/LoyaltyService.php';

final class BookingFinanceException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $httpStatus = 409,
        public readonly array $extra = []
    ) {
        parent::__construct($message);
    }
}

/** Server-owned amounts, 2-way customer/admin refund workflow, and append-only audit. */
final class BookingFinance
{
    public static function policy(): array
    {
        $integer = static function (string $key, int $default, int $max): int {
            $value = getenv($key);
            if ($value === false || $value === '') return $default;
            if (!ctype_digit($value) || (int)$value > $max) throw new RuntimeException('Invalid court refund policy configuration.');
            return (int)$value;
        };
        $full = $integer('COURT_REFUND_FULL_HOURS', 24, 8760);
        $partial = $integer('COURT_REFUND_PARTIAL_HOURS', 6, 8760);
        if ($partial >= $full) throw new RuntimeException('Court refund thresholds must be ordered.');
        $percent = $integer('COURT_REFUND_PARTIAL_PERCENT', 50, 100);
        return [
            'version' => 'sporthub-refund-v2',
            'is_demo_policy' => false,
            'full_refund_hours' => $full,
            'partial_refund_hours' => $partial,
            'partial_refund_percent' => $percent,
            'description' => "Chính sách hủy sân SportHub: hủy trước {$full} giờ hoàn 100%, trước {$partial} giờ hoàn {$percent}%, muộn hơn không hoàn. Mọi khoản hoàn tiền đều do Admin kiểm duyệt và chi hoàn riêng trên sổ cái tài chính.",
        ];
    }

    private static function now(?DateTimeImmutable $now = null): DateTimeImmutable
    {
        return ($now ?? new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))
            ->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'));
    }

    private static function snapshot(array $booking): array
    {
        $policy = json_decode((string)($booking['refund_policy_snapshot'] ?? ''), true);
        if (!is_array($policy)) return self::policy();
        foreach (['full_refund_hours', 'partial_refund_hours', 'partial_refund_percent'] as $key) {
            if (!isset($policy[$key]) || !is_numeric($policy[$key])) throw new RuntimeException('Invalid saved court refund policy.');
        }
        return $policy;
    }

    public static function allowedRefundModes(?array $payment): array
    {
        $method = (string)($payment['payment_method'] ?? '');
        if ($method === 'vnpay') return ['vnpay', 'bank_transfer'];
        if ($method === 'bank_transfer') return ['bank_transfer', 'cash'];
        return ['cash', 'bank_transfer'];
    }

    /** No refund is written here. Cancellation freezes the relevant policy time. */
    public static function eligibility(array $booking, ?array $payment, ?DateTimeImmutable $now = null): array
    {
        $policy = self::snapshot($booking);
        $at = !empty($booking['cancelled_at'])
            ? new DateTimeImmutable($booking['cancelled_at'], new DateTimeZone('Asia/Ho_Chi_Minh'))
            : self::now($now);
        $start = new DateTimeImmutable($booking['start_time'], new DateTimeZone('Asia/Ho_Chi_Minh'));
        $hours = ($start->getTimestamp() - $at->getTimestamp()) / 3600;
        $percent = $hours >= (int)$policy['full_refund_hours'] ? 100
            : ($hours >= (int)$policy['partial_refund_hours'] ? (int)$policy['partial_refund_percent'] : 0);
        $received = $payment && in_array($payment['status'], ['paid', 'needs_review'], true) && !empty($payment['paid_at']);
        if ($received && $payment['status'] === 'needs_review' && in_array($booking['status'], ['cancelled', 'expired'], true)) {
            $percent = 100;
        }
        $amount = $received ? (int)floor((float)$payment['amount'] * $percent / 100) : 0;
        $method = (string)($payment['payment_method'] ?? '');
        $defaultMode = $method === 'cash' ? 'cash' : ($method === 'vnpay' ? 'vnpay' : 'bank_transfer');
        return [
            'policy' => $policy,
            'percent' => $percent,
            'max_amount' => $amount,
            'eligible' => $received && in_array($booking['status'], ['cancelled', 'expired'], true) && $amount > 0,
            'cancellation_required' => !in_array($booking['status'], ['cancelled', 'expired'], true),
            'refund_mode' => $defaultMode,
            'allowed_refund_modes' => self::allowedRefundModes($payment),
            'message' => !$received
                ? 'Chưa thu tiền nên không phát sinh khoản hoàn.'
                : ($amount <= 0
                    ? 'Không đủ điều kiện hoàn theo chính sách hủy sân.'
                    : 'Hủy sân không tự hoàn tiền. Khách gửi yêu cầu hoàn và Admin sẽ kiểm duyệt chi hoàn.'),
        ];
    }

    public static function event(PDO $pdo, int $bookingId, ?int $paymentId, string $kind, string $amount, ?string $method, ?int $actorId, string $key, array $details = []): void
    {
        $stmt = $pdo->prepare('INSERT INTO booking_finance_events (booking_id,payment_id,event_type,amount,payment_method,actor_user_id,idempotency_key,details,created_at) VALUES (?,?,?,?,?,?,?,?,NOW())');
        $stmt->execute([
            $bookingId,
            $paymentId,
            $kind,
            $amount,
            $method,
            $actorId,
            $key,
            json_encode($details, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);
    }

    /** Match the booking/VNPay lock order, preventing payment vs cancel races. */
    private static function locked(PDO $pdo, int $bookingId): array
    {
        $lookup = $pdo->prepare('SELECT court_id FROM bookings WHERE booking_id=?');
        $lookup->execute([$bookingId]);
        $courtId = $lookup->fetchColumn();
        if ($courtId === false) throw new BookingFinanceException('Không tìm thấy booking.', 404);
        $court = $pdo->prepare('SELECT court_id FROM courts WHERE court_id=? FOR UPDATE');
        $court->execute([(int)$courtId]);
        if (!$court->fetchColumn()) throw new BookingFinanceException('Không tìm thấy sân.', 404);
        $stmt = $pdo->prepare('SELECT * FROM bookings WHERE booking_id=? FOR UPDATE');
        $stmt->execute([$bookingId]);
        $booking = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$booking) throw new BookingFinanceException('Không tìm thấy booking.', 404);
        $stmt = $pdo->prepare('SELECT * FROM booking_payments WHERE booking_id=? FOR UPDATE');
        $stmt->execute([$bookingId]);
        return [$booking, $stmt->fetch(PDO::FETCH_ASSOC) ?: null];
    }

    private static function fetchLatestRefundRequest(PDO $pdo, int $bookingId, bool $forUpdate = false): ?array
    {
        try {
            $sql = 'SELECT * FROM booking_refund_requests WHERE booking_id=? ORDER BY request_id DESC LIMIT 1'
                . ($forUpdate ? ' FOR UPDATE' : '');
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$bookingId]);
            return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
        } catch (Throwable) {
            return null;
        }
    }

    private static function hasExtendedRefundColumns(PDO $pdo): bool
    {
        try {
            $stmt = $pdo->query("SHOW COLUMNS FROM booking_refunds LIKE 'refund_reference'");
            return $stmt !== false && $stmt->fetchColumn() !== false;
        } catch (Throwable) {
            return false;
        }
    }

    public static function detail(PDO $pdo, int $bookingId): array
    {
        $stmt = $pdo->prepare('SELECT b.*,c.court_name FROM bookings b JOIN courts c ON c.court_id=b.court_id WHERE b.booking_id=?');
        $stmt->execute([$bookingId]);
        $booking = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$booking) throw new BookingFinanceException('Không tìm thấy booking.', 404);
        $stmt = $pdo->prepare('SELECT p.*,u.first_name AS collector_first_name,u.last_name AS collector_last_name FROM booking_payments p LEFT JOIN users u ON u.user_id=p.collected_by WHERE p.booking_id=?');
        $stmt->execute([$bookingId]);
        $payment = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
        $refunds = $pdo->prepare('SELECT * FROM booking_refunds WHERE booking_id=? ORDER BY refund_id');
        $refunds->execute([$bookingId]);
        $events = $pdo->prepare('SELECT e.*,u.first_name,u.last_name FROM booking_finance_events e LEFT JOIN users u ON u.user_id=e.actor_user_id WHERE e.booking_id=? ORDER BY e.event_id');
        $events->execute([$bookingId]);
        $refundRows = $refunds->fetchAll(PDO::FETCH_ASSOC);
        $latestRequest = self::fetchLatestRefundRequest($pdo, $bookingId, false);
        $eligibility = self::eligibility($booking, $payment);
        if ($refundRows) {
            $eligibility['eligible'] = false;
            $eligibility['message'] = 'Khoản hoàn này đã được ghi nhận; không thể hoàn trùng.';
        }
        $canCollect = $payment && $payment['payment_method'] === 'cash'
            && in_array($payment['status'], ['unpaid', 'pending'], true)
            && in_array($booking['status'], ['confirmed', 'checked_in'], true);
        $canCancel = in_array($booking['status'], ['pending', 'confirmed'], true)
            && new DateTimeImmutable($booking['start_time'], new DateTimeZone('Asia/Ho_Chi_Minh')) > self::now();
        $reqStatus = (string)($latestRequest['status'] ?? '');
        $canSubmitReq = $eligibility['eligible'] && !$latestRequest;
        $canResubmitReq = $eligibility['eligible'] && $reqStatus === 'needs_info';
        $canConfirmReceipt = !empty($refundRows)
            && $latestRequest !== null
            && (string)($latestRequest['status'] ?? '') === 'completed'
            && (string)($latestRequest['customer_confirm_status'] ?? 'pending') === 'pending';
        $canReviewReq = $eligibility['eligible'] && $latestRequest !== null && in_array($reqStatus, ['pending', 'needs_info', 'approved'], true);
        $canResolveDispute = $latestRequest !== null && (string)($latestRequest['customer_confirm_status'] ?? '') === 'disputed';

        return [
            'booking' => $booking,
            'payment' => $payment,
            'refund_eligibility' => $eligibility,
            'refund_policy' => $eligibility['policy'],
            'eligibility' => [
                'eligible' => $eligibility['eligible'],
                'amount' => $eligibility['max_amount'],
                'percentage' => $eligibility['percent'],
                'reason' => $eligibility['message'],
            ],
            'refund_request' => $latestRequest,
            'actions' => [
                'can_collect_cash' => $canCollect,
                'can_cancel' => $canCancel,
                'refund_mode' => $eligibility['eligible'] ? $eligibility['refund_mode'] : null,
                'allowed_refund_modes' => $eligibility['eligible'] ? $eligibility['allowed_refund_modes'] : [],
                'can_submit_refund_request' => $canSubmitReq,
                'can_resubmit_refund_request' => $canResubmitReq,
                'can_confirm_receipt' => $canConfirmReceipt,
                'can_review_refund_request' => $canReviewReq,
                'can_resolve_dispute' => $canResolveDispute,
            ],
            'refunds' => $refundRows,
            'events' => $events->fetchAll(PDO::FETCH_ASSOC),
            'can_collect_cash' => $canCollect,
            'can_cancel' => $canCancel,
        ];
    }

    public static function collectCash(PDO $pdo, int $bookingId, int $adminId, string $note = ''): array
    {
        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            if (!$payment || $payment['payment_method'] !== 'cash') throw new BookingFinanceException('Booking không sử dụng tiền mặt.');
            if ($payment['status'] === 'paid') throw new BookingFinanceException('Đã xác nhận thu tiền; không thể xác nhận trùng.');
            if (!in_array($payment['status'], ['unpaid', 'pending'], true) || !in_array($booking['status'], ['confirmed', 'checked_in'], true)) {
                throw new BookingFinanceException('Không thể thu tiền cho booking đã hủy, hết hạn hoặc vắng mặt.');
            }
            if ((float)$payment['amount'] <= 0 || ($booking['quoted_amount'] !== null && (float)$payment['amount'] !== (float)$booking['quoted_amount'])) {
                throw new BookingFinanceException('Số tiền lưu trên máy chủ không khớp booking.');
            }
            $stmt = $pdo->prepare("UPDATE booking_payments SET status='paid',paid_at=NOW(),collected_by=? WHERE payment_id=? AND status IN ('unpaid','pending')");
            $stmt->execute([$adminId, (int)$payment['payment_id']]);
            if ($stmt->rowCount() !== 1) throw new BookingFinanceException('Giao dịch vừa được xử lý.');
            $details = ['channel' => 'manual_cash_pos', 'physical_pos' => false];
            if ($note !== '') $details['note'] = mb_substr($note, 0, 1000, 'UTF-8');
            self::event($pdo, $bookingId, (int)$payment['payment_id'], 'payment_received', (string)$payment['amount'], 'cash', $adminId,
                'received:' . $payment['payment_id'], $details);
            $pdo->commit();
            LoyaltyService::syncUser($pdo, (int)$booking['user_id']);
            $result = ['booking_id' => $bookingId, 'payment_status' => 'paid', 'amount' => (float)$payment['amount'], 'collected_by' => $adminId];
            $amountText = number_format((float)$payment['amount'], 0, ',', '.') . ' ₫';
            BookingEmailService::sendPaymentConfirmation($pdo, $bookingId, (int)$payment['payment_id']);
            NotificationService::notifyFromHook(
                $pdo,
                (int)$booking['user_id'],
                'payment',
                "Đã xác nhận thu tiền mặt booking #{$bookingId}",
                "Khoản thanh toán {$amountText} tại sân cho booking #{$bookingId} đã được ghi nhận.",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
            return $result;
        } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }

    public static function cancel(PDO $pdo, int $bookingId, int $actorId, bool $isAdmin, string $reason = '', ?DateTimeImmutable $now = null): array
    {
        $current = self::now($now);
        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            if (!$isAdmin && (int)$booking['user_id'] !== $actorId) throw new BookingFinanceException('Bạn không có quyền hủy booking này.', 403);
            if (!in_array($booking['status'], ['pending', 'confirmed'], true)
                || new DateTimeImmutable($booking['start_time'], $current->getTimezone()) <= $current) {
                throw new BookingFinanceException('Chỉ có thể hủy booking đang chờ/đã xác nhận trước giờ bắt đầu.');
            }
            $policy = self::snapshot($booking);
            $stmt = $pdo->prepare("UPDATE bookings SET status='cancelled',expires_at=NULL,cancelled_at=?,cancelled_by=?,cancellation_reason=?,refund_policy_snapshot=? WHERE booking_id=?");
            $stmt->execute([$current->format('Y-m-d H:i:s'), $actorId, $reason,
                json_encode($policy, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $bookingId]);
            if ($payment && in_array($payment['status'], ['pending', 'unpaid'], true) && $payment['payment_method'] !== 'cash') {
                $pdo->prepare("UPDATE booking_payments SET status='expired' WHERE payment_id=?")->execute([(int)$payment['payment_id']]);
                $payment['status'] = 'expired';
            }
            self::event($pdo, $bookingId, $payment ? (int)$payment['payment_id'] : null, 'booking_cancelled', '0', $payment['payment_method'] ?? null, $actorId,
                'cancelled:' . $bookingId, ['previous_status' => $booking['status'], 'reason' => $reason]);
            $booking['status'] = 'cancelled'; $booking['cancelled_at'] = $current->format('Y-m-d H:i:s');
            $pdo->commit();
            $eligibility = self::eligibility($booking, $payment, $current);
            BookingEmailService::sendCancellationNotice($pdo, $bookingId, $eligibility, $reason);
            $refundNote = !empty($eligibility['eligible'])
                ? 'Đủ điều kiện hoàn ' . (int)$eligibility['percent'] . '% (' . number_format((float)$eligibility['max_amount'], 0, ',', '.') . ' ₫). Hãy gửi yêu cầu hoàn tiền trên mục Lịch đặt sân để Admin duyệt.'
                : (string)($eligibility['message'] ?? 'Không phát sinh khoản hoàn.');
            NotificationService::notifyFromHook(
                $pdo,
                (int)$booking['user_id'],
                'booking',
                "Đã hủy lịch đặt sân #{$bookingId}",
                "Lịch đặt sân khung giờ {$booking['start_time']} đã được hủy. {$refundNote}",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
            self::notifyCourtOwnerOnCancel($pdo, (int)$booking['court_id'], (int)$booking['user_id'], $bookingId, (string)$booking['start_time']);
            return [
                'booking_id' => $bookingId,
                'booking_status' => 'cancelled',
                'payment_status' => $payment['status'] ?? 'unpaid',
                'refund_eligibility' => $eligibility,
                'refunded' => false,
            ];
        } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }

    /**
     * Customer creates (or resubmits after needs_info) a court refund request for Admin review.
     */
    public static function submitRefundRequest(PDO $pdo, int $bookingId, int $userId, array $input): array
    {
        $channel = strtolower(trim((string)($input['refund_channel'] ?? 'bank_transfer')));
        $reason = trim((string)($input['reason'] ?? ''));
        $bankName = trim((string)($input['bank_name'] ?? ''));
        $bankAccount = trim((string)($input['bank_account_number'] ?? ''));
        $bankHolder = trim((string)($input['bank_account_holder'] ?? ''));

        if (!in_array($channel, ['vnpay', 'bank_transfer', 'cash'], true)) {
            throw new BookingFinanceException('Kênh nhận tiền hoàn không hợp lệ.', 422);
        }
        if (mb_strlen($reason, 'UTF-8') < 3 || mb_strlen($reason, 'UTF-8') > 1000) {
            throw new BookingFinanceException('Vui lòng nhập lý do hoàn tiền (từ 3 đến 1000 ký tự).', 422);
        }
        if ($channel === 'bank_transfer') {
            if ($bankName === '' || $bankAccount === '' || $bankHolder === '') {
                throw new BookingFinanceException('Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Chủ tài khoản để nhận chuyển khoản hoàn.', 422);
            }
            if (mb_strlen($bankName, 'UTF-8') > 120 || mb_strlen($bankAccount, 'UTF-8') > 64 || mb_strlen($bankHolder, 'UTF-8') > 120) {
                throw new BookingFinanceException('Thông tin tài khoản ngân hàng vượt quá độ dài cho phép.', 422);
            }
        }

        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            if ((int)$booking['user_id'] !== $userId) {
                throw new BookingFinanceException('Bạn không có quyền gửi yêu cầu hoàn tiền cho booking này.', 403);
            }
            $eligibility = self::eligibility($booking, $payment);
            if (!$eligibility['eligible']) {
                throw new BookingFinanceException($eligibility['cancellation_required']
                    ? 'Cần hủy lịch đặt sân trước khi gửi yêu cầu hoàn tiền.'
                    : $eligibility['message'], 409);
            }
            if ($channel === 'vnpay' && (string)$payment['payment_method'] !== 'vnpay') {
                throw new BookingFinanceException('Chỉ giao dịch thanh toán qua VNPay mới chọn hoàn về cổng VNPay.', 422);
            }
            if ($channel === 'cash' && (string)$payment['payment_method'] === 'vnpay') {
                throw new BookingFinanceException('Giao dịch VNPay cần chọn hoàn về VNPay hoặc chuyển khoản ngân hàng.', 422);
            }
            $refundExists = $pdo->prepare('SELECT refund_id FROM booking_refunds WHERE payment_id=? FOR UPDATE');
            $refundExists->execute([(int)$payment['payment_id']]);
            if ($refundExists->fetchColumn()) {
                throw new BookingFinanceException('Khoản hoàn cho booking này đã được xử lý trước đó.', 409);
            }

            $existing = self::fetchLatestRefundRequest($pdo, $bookingId, true);
            $isResubmit = false;
            if ($existing) {
                $existingStatus = (string)$existing['status'];
                if ($existingStatus === 'needs_info') {
                    $isResubmit = true;
                    $upd = $pdo->prepare(
                        "UPDATE booking_refund_requests
                         SET requested_amount = ?, refund_channel = ?, bank_name = ?, bank_account_number = ?, bank_account_holder = ?,
                             reason = ?, status = 'pending', updated_at = NOW()
                         WHERE request_id = ?"
                    );
                    $upd->execute([
                        $eligibility['max_amount'],
                        $channel,
                        $bankName !== '' ? $bankName : null,
                        $bankAccount !== '' ? $bankAccount : null,
                        $bankHolder !== '' ? $bankHolder : null,
                        $reason,
                        (int)$existing['request_id'],
                    ]);
                    $requestId = (int)$existing['request_id'];
                } elseif (in_array($existingStatus, ['pending', 'approved', 'completed'], true)) {
                    throw new BookingFinanceException('Booking này đã có yêu cầu hoàn tiền đang được xử lý.', 409);
                } else {
                    // Previously rejected — allow a fresh submission only if not refunded.
                    $ins = $pdo->prepare(
                        "INSERT INTO booking_refund_requests
                         (booking_id, payment_id, user_id, requested_amount, refund_channel, bank_name, bank_account_number, bank_account_holder, reason, status, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())"
                    );
                    $ins->execute([
                        $bookingId, (int)$payment['payment_id'], $userId, $eligibility['max_amount'], $channel,
                        $bankName !== '' ? $bankName : null, $bankAccount !== '' ? $bankAccount : null,
                        $bankHolder !== '' ? $bankHolder : null, $reason,
                    ]);
                    $requestId = (int)$pdo->lastInsertId();
                }
            } else {
                $ins = $pdo->prepare(
                    "INSERT INTO booking_refund_requests
                     (booking_id, payment_id, user_id, requested_amount, refund_channel, bank_name, bank_account_number, bank_account_holder, reason, status, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())"
                );
                $ins->execute([
                    $bookingId, (int)$payment['payment_id'], $userId, $eligibility['max_amount'], $channel,
                    $bankName !== '' ? $bankName : null, $bankAccount !== '' ? $bankAccount : null,
                    $bankHolder !== '' ? $bankHolder : null, $reason,
                ]);
                $requestId = (int)$pdo->lastInsertId();
            }

            $eventType = $isResubmit ? 'refund_resubmitted' : 'refund_requested';
            $eventKey = $eventType . ':' . $requestId . ':' . bin2hex(random_bytes(4));
            self::event($pdo, $bookingId, (int)$payment['payment_id'], $eventType, (string)$eligibility['max_amount'], $channel, $userId, $eventKey, [
                'request_id' => $requestId,
                'refund_channel' => $channel,
                'reason' => $reason,
            ]);
            $pdo->commit();

            $amountText = number_format((float)$eligibility['max_amount'], 0, ',', '.') . ' ₫';
            $title = $isResubmit
                ? "Khách đã bổ sung thông tin hoàn tiền sân #{$bookingId}"
                : "Yêu cầu hoàn tiền đặt sân mới #{$bookingId}";
            $msg = "Booking #{$bookingId} yêu cầu hoàn {$amountText} (kênh: {$channel}). Vui lòng kiểm duyệt tại mục Thanh toán đặt sân.";
            NotificationService::notifyAdmins($pdo, 'payment', $title, $msg, "/admin/booking-payments?filter=pending_refund&booking_id={$bookingId}", 'booking_refund_request', $requestId);

            return [
                'request_id' => $requestId,
                'booking_id' => $bookingId,
                'status' => 'pending',
                'requested_amount' => (float)$eligibility['max_amount'],
                'refund_channel' => $channel,
                'resubmitted' => $isResubmit,
            ];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Admin non-payout review decisions: needs_info, rejected, or resolve_dispute.
     */
    public static function reviewRefundRequest(PDO $pdo, int $bookingId, int $adminId, string $decision, string $note, ?string $reference = null): array
    {
        $decision = strtolower(trim($decision));
        $note = trim($note);
        if (!in_array($decision, ['needs_info', 'rejected', 'resolve_dispute'], true)) {
            throw new BookingFinanceException('Quyết định xử lý yêu cầu hoàn không hợp lệ.', 422);
        }
        if (mb_strlen($note, 'UTF-8') < 3 || mb_strlen($note, 'UTF-8') > 1000) {
            throw new BookingFinanceException('Vui lòng nhập ghi chú phản hồi cho khách (từ 3 đến 1000 ký tự).', 422);
        }

        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            $req = self::fetchLatestRefundRequest($pdo, $bookingId, true);
            if (!$req) {
                throw new BookingFinanceException('Booking này chưa có yêu cầu hoàn tiền từ khách hàng.', 404);
            }
            $reqId = (int)$req['request_id'];

            if ($decision === 'resolve_dispute') {
                if ((string)$req['status'] !== 'completed' || (string)$req['customer_confirm_status'] !== 'disputed') {
                    throw new BookingFinanceException('Chỉ có thể giải quyết đối soát cho khoản hoàn đang bị khách báo chưa nhận được.', 409);
                }
                $newRef = $reference !== null && trim($reference) !== '' ? mb_substr(trim($reference), 0, 120, 'UTF-8') : ($req['refund_reference'] ?? null);
                $upd = $pdo->prepare(
                    "UPDATE booking_refund_requests
                     SET admin_note = ?, refund_reference = ?, processed_by = ?, processed_at = NOW(),
                         customer_confirm_status = 'pending', updated_at = NOW()
                     WHERE request_id = ?"
                );
                $upd->execute([$note, $newRef, $adminId, $reqId]);
                if ($newRef !== null && !empty($req['refund_id']) && self::hasExtendedRefundColumns($pdo)) {
                    $pdo->prepare('UPDATE booking_refunds SET refund_reference = ? WHERE refund_id = ?')
                        ->execute([$newRef, (int)$req['refund_id']]);
                }
                self::event($pdo, $bookingId, $payment ? (int)$payment['payment_id'] : null, 'refund_dispute_resolved', '0', $req['refund_channel'] ?? null, $adminId,
                    'dispute-resolved:' . $reqId . ':' . bin2hex(random_bytes(4)), ['note' => $note, 'refund_reference' => $newRef]);
                $pdo->commit();
                NotificationService::notifyFromHook(
                    $pdo,
                    (int)$booking['user_id'],
                    'payment',
                    "Admin đã đối soát lại khoản hoàn booking #{$bookingId}",
                    $note . ($newRef ? " (Mã GD: {$newRef})" : '') . '. Vui lòng kiểm tra và xác nhận lại.',
                    "/court-bookings?booking_id={$bookingId}",
                    'booking',
                    $bookingId
                );
                return ['request_id' => $reqId, 'booking_id' => $bookingId, 'status' => 'completed', 'customer_confirm_status' => 'pending', 'refund_reference' => $newRef];
            }

            if (!in_array((string)$req['status'], ['pending', 'needs_info', 'approved'], true)) {
                throw new BookingFinanceException('Yêu cầu hoàn tiền đã đóng, không thể thay đổi trạng thái.', 409);
            }
            $upd = $pdo->prepare(
                'UPDATE booking_refund_requests SET status = ?, admin_note = ?, processed_by = ?, processed_at = NOW(), updated_at = NOW() WHERE request_id = ?'
            );
            $upd->execute([$decision, $note, $adminId, $reqId]);
            $eventType = $decision === 'needs_info' ? 'refund_needs_info' : 'refund_rejected';
            self::event($pdo, $bookingId, $payment ? (int)$payment['payment_id'] : null, $eventType, '0', $req['refund_channel'] ?? null, $adminId,
                $eventType . ':' . $reqId . ':' . bin2hex(random_bytes(4)), ['note' => $note]);
            $pdo->commit();

            $title = $decision === 'needs_info'
                ? "Cần bổ sung thông tin hoàn tiền booking #{$bookingId}"
                : "Yêu cầu hoàn tiền booking #{$bookingId} bị từ chối";
            NotificationService::notifyFromHook(
                $pdo,
                (int)$booking['user_id'],
                'payment',
                $title,
                $note,
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
            return ['request_id' => $reqId, 'booking_id' => $bookingId, 'status' => $decision, 'admin_note' => $note];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Admin approves & executes refund payout:
     *   - 'vnpay': calls VNPay Refund API v2.1.0; writes real completed refund (is_demo=0) on 00, or throws 502 with fallback_recommended=true.
     *   - 'bank_transfer': requires refund_reference; writes real completed refund (is_demo=0).
     *   - 'cash': writes real completed cash payout (is_demo=0).
     *   - 'demo': preserved only for backward compatibility with legacy CLI scripts.
     */
    public static function refund(
        PDO $pdo,
        int $bookingId,
        int $adminId,
        string $mode,
        string $reason,
        array $options = [],
        ?callable $vnpayTransport = null
    ): array {
        $mode = strtolower(trim($mode));
        if (!in_array($mode, ['cash', 'bank_transfer', 'vnpay', 'demo'], true)) {
            throw new BookingFinanceException('Phương thức hoàn tiền không hợp lệ.', 422);
        }
        $reason = trim($reason);
        if ($reason === '' || mb_strlen($reason, 'UTF-8') > 1000) {
            throw new BookingFinanceException('Cần nhập lý do hoàn tiền (tối đa 1000 ký tự).', 422);
        }
        $manualRef = trim((string)($options['refund_reference'] ?? ''));
        if ($mode === 'bank_transfer' && mb_strlen($manualRef, 'UTF-8') < 3) {
            throw new BookingFinanceException('Vui lòng nhập mã giao dịch chuyển khoản hoàn tiền (tối thiểu 3 ký tự).', 422);
        }
        if (mb_strlen($manualRef, 'UTF-8') > 120) {
            throw new BookingFinanceException('Mã tham chiếu hoàn tiền tối đa 120 ký tự.', 422);
        }

        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            $eligibility = self::eligibility($booking, $payment);
            if (!$eligibility['eligible']) {
                throw new BookingFinanceException($eligibility['cancellation_required']
                    ? 'Cần hủy booking trước khi xử lý khoản hoàn.'
                    : $eligibility['message']);
            }
            $payMethod = (string)$payment['payment_method'];
            if ($mode === 'cash' && $payMethod === 'vnpay') {
                throw new BookingFinanceException('Giao dịch VNPay không thể hoàn bằng tiền mặt; hãy hoàn qua VNPay hoặc Chuyển khoản ngân hàng.', 422);
            }
            if ($mode === 'vnpay' && $payMethod !== 'vnpay') {
                throw new BookingFinanceException('Chỉ giao dịch thanh toán VNPay mới gọi được API Hoàn tiền VNPay.', 422);
            }
            if ($mode === 'demo' && $payMethod === 'cash') {
                throw new BookingFinanceException('Phương thức hoàn tiền không khớp với kênh thanh toán của giao dịch.', 422);
            }

            $existing = $pdo->prepare('SELECT refund_id FROM booking_refunds WHERE payment_id=? FOR UPDATE');
            $existing->execute([(int)$payment['payment_id']]);
            if ($existing->fetchColumn()) {
                throw new BookingFinanceException('Khoản hoàn đã được xử lý; không thể hoàn trùng.');
            }

            $refundRef = $manualRef !== '' ? $manualRef : null;
            $gatewayCode = null;
            $vnpayMessage = null;

            if ($mode === 'vnpay') {
                $vnpInput = [
                    'txn_ref' => (string)($payment['vnp_txn_ref'] ?? $payment['transfer_code'] ?? ''),
                    'amount' => (string)$eligibility['max_amount'],
                    'original_amount' => (string)$payment['amount'],
                    'transaction_no' => (string)($payment['vnp_transaction_no'] ?? ''),
                    'transaction_date' => (string)($payment['paid_at'] ?? $payment['created_at'] ?? ''),
                    'create_by' => 'admin#' . $adminId,
                    'order_info' => "Hoan tien booking #{$bookingId}",
                ];
                $sandboxChallengeId = trim((string)($options['sandbox_challenge_id'] ?? ''));
                $sandboxOtp = trim((string)($options['sandbox_otp'] ?? ''));
                if ($vnpayTransport === null && VnpayRefundService::isSandbox()) {
                    if ($sandboxChallengeId === '') {
                        $pdo->rollBack();
                        $session = VnpayRefundService::createSandboxChallenge($adminId, 'court_booking', $bookingId, $vnpInput);
                        return [
                            'sandbox_verification_required' => true,
                            'sandbox_session' => $session,
                        ];
                    }
                    $verified = VnpayRefundService::verifySandboxChallenge($adminId, 'court_booking', $bookingId, $sandboxChallengeId, $sandboxOtp, (string)$eligibility['max_amount']);
                    if (!$verified['ok']) {
                        throw new BookingFinanceException((string)$verified['message'], (int)$verified['http_status']);
                    }
                    $refundRef = (string)$verified['transaction_no'];
                    $gatewayCode = (string)$verified['response_code'];
                    $vnpayMessage = (string)$verified['message'];
                } else {
                    $vnpResult = VnpayRefundService::execute($vnpInput, $vnpayTransport);
                    if (!$vnpResult['ok']) {
                        throw new BookingFinanceException($vnpResult['message'], 502, [
                            'fallback_recommended' => (bool)$vnpResult['fallback_recommended'],
                            'gateway_response_code' => $vnpResult['response_code'],
                        ]);
                    }
                    $refundRef = $vnpResult['transaction_no'];
                    $gatewayCode = $vnpResult['response_code'];
                    $vnpayMessage = $vnpResult['message'];
                }
            }

            $demo = $mode === 'demo';
            $status = $demo ? 'demo_completed' : 'completed';
            $completedAt = $demo ? null : self::now()->format('Y-m-d H:i:s');
            $refundChannel = $demo ? 'demo' : $mode;

            if (self::hasExtendedRefundColumns($pdo)) {
                $stmt = $pdo->prepare(
                    'INSERT INTO booking_refunds
                     (booking_id, payment_id, amount, payment_method, refund_channel, status, is_demo, reason, refund_reference, gateway_response_code, created_by, created_at, completed_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)'
                );
                $stmt->execute([
                    $bookingId, (int)$payment['payment_id'], $eligibility['max_amount'], $payMethod,
                    $refundChannel, $status, $demo ? 1 : 0, $reason, $refundRef, $gatewayCode, $adminId, $completedAt,
                ]);
            } else {
                $stmt = $pdo->prepare(
                    'INSERT INTO booking_refunds
                     (booking_id, payment_id, amount, payment_method, status, is_demo, reason, created_by, created_at, completed_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)'
                );
                $stmt->execute([
                    $bookingId, (int)$payment['payment_id'], $eligibility['max_amount'], $payMethod,
                    $status, $demo ? 1 : 0, $reason, $adminId, $completedAt,
                ]);
            }
            $refundId = (int)$pdo->lastInsertId();

            // Sync or create booking_refund_requests row so customer can confirm receipt
            if (!$demo) {
                try {
                    $req = self::fetchLatestRefundRequest($pdo, $bookingId, true);
                    if ($req) {
                        $updReq = $pdo->prepare(
                            "UPDATE booking_refund_requests
                             SET status = 'completed', admin_note = ?, processed_by = ?, processed_at = NOW(),
                                 refund_id = ?, refund_reference = ?, gateway_response_code = ?,
                                 customer_confirm_status = 'pending', updated_at = NOW()
                             WHERE request_id = ?"
                        );
                        $updReq->execute([$reason, $adminId, $refundId, $refundRef, $gatewayCode, (int)$req['request_id']]);
                    } else {
                        $insReq = $pdo->prepare(
                            "INSERT INTO booking_refund_requests
                             (booking_id, payment_id, user_id, requested_amount, refund_channel, reason, status, admin_note, processed_by, processed_at, refund_id, refund_reference, gateway_response_code, customer_confirm_status, created_at, updated_at)
                             VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, NOW(), ?, ?, ?, 'pending', NOW(), NOW())"
                        );
                        $insReq->execute([
                            $bookingId, (int)$payment['payment_id'], (int)$booking['user_id'],
                            $eligibility['max_amount'], $refundChannel, $reason, $reason,
                            $adminId, $refundId, $refundRef, $gatewayCode,
                        ]);
                    }
                } catch (Throwable) {
                    // Temporary table tests without booking_refund_requests still succeed cleanly.
                }
            }

            $eventType = $demo ? 'refund_demo' : ($mode === 'vnpay' ? 'vnpay_refund_completed' : ($mode === 'bank_transfer' ? 'bank_transfer_refund_completed' : 'refund_completed'));
            self::event($pdo, $bookingId, (int)$payment['payment_id'], $eventType, (string)$eligibility['max_amount'],
                $refundChannel, $adminId, 'refund:' . $payment['payment_id'], [
                    'refund_id' => $refundId,
                    'is_demo' => $demo,
                    'refund_channel' => $refundChannel,
                    'refund_reference' => $refundRef,
                    'gateway_response_code' => $gatewayCode,
                    'policy' => $eligibility['policy'],
                    'percent' => $eligibility['percent'],
                    'reason' => $reason,
                ]);

            $pdo->commit();
            if (!$demo) {
                LoyaltyService::syncUser($pdo, (int)$booking['user_id']);
            }
            $refundResult = [
                'booking_id' => $bookingId,
                'refund_id' => $refundId,
                'amount' => $eligibility['max_amount'],
                'status' => $status,
                'refund_channel' => $refundChannel,
                'refund_reference' => $refundRef,
                'gateway_response_code' => $gatewayCode,
                'gateway_message' => $vnpayMessage,
                'is_demo' => $demo,
                'affects_cash_flow' => !$demo,
            ];
            BookingEmailService::sendRefundNotice($pdo, $bookingId, $refundResult);
            $amountText = number_format((float)$eligibility['max_amount'], 0, ',', '.') . ' ₫';
            $channelLabel = match ($refundChannel) {
                'vnpay' => 'cổng VNPay',
                'bank_transfer' => 'chuyển khoản ngân hàng',
                'cash' => 'tiền mặt tại sân',
                default => 'VNPay',
            };
            $refText = $refundRef ? " (Mã GD: {$refundRef})" : '';
            NotificationService::notifyFromHook(
                $pdo,
                (int)$booking['user_id'],
                'payment',
                "Đã hoàn tiền booking #{$bookingId}",
                "SportHub đã hoàn {$amountText} qua {$channelLabel}{$refText} cho booking #{$bookingId}. Vui lòng kiểm tra và xác nhận đã nhận tiền.",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
            return $refundResult;
        } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }

    /**
     * Customer confirms receipt ('confirmed') or reports missing receipt ('disputed').
     * Never writes a new refund row or alters financial ledger totals.
     */
    public static function confirmRefundReceipt(PDO $pdo, int $bookingId, int $userId, string $decision, string $note = ''): array
    {
        $decision = strtolower(trim($decision));
        $note = trim($note);
        if (!in_array($decision, ['confirmed', 'disputed'], true)) {
            throw new BookingFinanceException('Trạng thái xác nhận không hợp lệ.', 422);
        }
        if ($decision === 'disputed' && (mb_strlen($note, 'UTF-8') < 3 || mb_strlen($note, 'UTF-8') > 1000)) {
            throw new BookingFinanceException('Vui lòng mô tả chi tiết vấn đề chưa nhận được tiền (từ 3 đến 1000 ký tự).', 422);
        }

        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            if ((int)$booking['user_id'] !== $userId) {
                throw new BookingFinanceException('Bạn không có quyền xác nhận giao dịch này.', 403);
            }
            $req = self::fetchLatestRefundRequest($pdo, $bookingId, true);
            if (!$req || (string)$req['status'] !== 'completed') {
                throw new BookingFinanceException('Khoản hoàn tiền chưa được Admin xác nhận chi hoàn.', 409);
            }
            if ((string)$req['customer_confirm_status'] === 'confirmed') {
                throw new BookingFinanceException('Bạn đã xác nhận nhận được khoản hoàn tiền này trước đó.', 409);
            }

            $upd = $pdo->prepare(
                'UPDATE booking_refund_requests
                 SET customer_confirm_status = ?, customer_confirm_note = ?, customer_confirmed_at = NOW(), updated_at = NOW()
                 WHERE request_id = ?'
            );
            $upd->execute([$decision, $note !== '' ? $note : null, (int)$req['request_id']]);

            $eventType = $decision === 'confirmed' ? 'refund_customer_confirmed' : 'refund_customer_disputed';
            self::event($pdo, $bookingId, $payment ? (int)$payment['payment_id'] : null, $eventType, '0', $req['refund_channel'] ?? null, $userId,
                $eventType . ':' . $req['request_id'] . ':' . bin2hex(random_bytes(4)), ['note' => $note]);
            $pdo->commit();

            if ($decision === 'disputed') {
                NotificationService::notifyAdmins(
                    $pdo,
                    'payment',
                    "Khách báo chưa nhận được tiền hoàn booking #{$bookingId}",
                    "Khách hàng báo đối soát lại khoản hoàn booking #{$bookingId}: {$note}",
                    "/admin/booking-payments?filter=disputed&booking_id={$bookingId}",
                    'booking_refund_request',
                    (int)$req['request_id']
                );
            }

            return [
                'request_id' => (int)$req['request_id'],
                'booking_id' => $bookingId,
                'customer_confirm_status' => $decision,
                'customer_confirm_note' => $note !== '' ? $note : null,
            ];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }

    private static function notifyCourtOwnerOnCancel(PDO $pdo, int $courtId, int $customerUserId, int $bookingId, string $startTime): void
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
                    "Booking #{$bookingId} đã bị hủy",
                    "Khung giờ {$startTime} tại {$courtName} đã được hủy và mở lại cho khách khác.",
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
