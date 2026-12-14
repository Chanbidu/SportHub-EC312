<?php
declare(strict_types=1);

require_once __DIR__ . '/BookingEmailService.php';
require_once __DIR__ . '/NotificationService.php';

final class BookingFinanceException extends RuntimeException
{
    public function __construct(string $message, public readonly int $httpStatus = 409) { parent::__construct($message); }
}

/** Server-owned amounts and append-only audit. Call mutations only after auth/CSRF. */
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
        return ['version' => 'course-demo-v1', 'is_demo_policy' => true, 'full_refund_hours' => $full,
            'partial_refund_hours' => $partial, 'partial_refund_percent' => $percent,
            'description' => "Chính sách môn học: hủy trước {$full} giờ hoàn 100%, trước {$partial} giờ hoàn {$percent}%, muộn hơn không hoàn. Hoàn tiền luôn là thao tác riêng; VNPay chỉ mô phỏng Demo."];
    }

    private static function now(?DateTimeImmutable $now = null): DateTimeImmutable
    {
        return ($now ?? new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->setTimezone(new DateTimeZone('Asia/Ho_Chi_Minh'));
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

    /** No refund is written here. Cancellation freezes the relevant policy time. */
    public static function eligibility(array $booking, ?array $payment, ?DateTimeImmutable $now = null): array
    {
        $policy = self::snapshot($booking);
        $at = !empty($booking['cancelled_at']) ? new DateTimeImmutable($booking['cancelled_at'], new DateTimeZone('Asia/Ho_Chi_Minh')) : self::now($now);
        $start = new DateTimeImmutable($booking['start_time'], new DateTimeZone('Asia/Ho_Chi_Minh'));
        $hours = ($start->getTimestamp() - $at->getTimestamp()) / 3600;
        $percent = $hours >= (int)$policy['full_refund_hours'] ? 100
            : ($hours >= (int)$policy['partial_refund_hours'] ? (int)$policy['partial_refund_percent'] : 0);
        $received = $payment && in_array($payment['status'], ['paid', 'needs_review'], true) && !empty($payment['paid_at']);
        // A verified late payment without a usable reservation is fully refundable.
        if ($received && $payment['status'] === 'needs_review' && in_array($booking['status'], ['cancelled', 'expired'], true)) $percent = 100;
        $amount = $received ? (int)floor((float)$payment['amount'] * $percent / 100) : 0;
        return ['policy' => $policy, 'percent' => $percent, 'max_amount' => $amount,
            'eligible' => $received && in_array($booking['status'], ['cancelled', 'expired'], true) && $amount > 0,
            'cancellation_required' => !in_array($booking['status'], ['cancelled', 'expired'], true),
            'refund_mode' => ($payment['payment_method'] ?? '') === 'cash' ? 'cash' : 'demo',
            'message' => !$received ? 'Chưa thu tiền nên không phát sinh khoản hoàn.'
                : ($amount <= 0 ? 'Không đủ điều kiện hoàn theo chính sách hủy sân.' : 'Hủy sân không tự hoàn tiền. Cần xử lý khoản hoàn riêng.')];
    }

    public static function event(PDO $pdo, int $bookingId, ?int $paymentId, string $kind, string $amount, ?string $method, ?int $actorId, string $key, array $details = []): void
    {
        $stmt = $pdo->prepare('INSERT INTO booking_finance_events (booking_id,payment_id,event_type,amount,payment_method,actor_user_id,idempotency_key,details,created_at) VALUES (?,?,?,?,?,?,?,?,NOW())');
        $stmt->execute([$bookingId, $paymentId, $kind, $amount, $method, $actorId, $key,
            json_encode($details, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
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
        $eligibility = self::eligibility($booking, $payment);
        if ($refundRows) { $eligibility['eligible'] = false; $eligibility['message'] = 'Khoản hoàn này đã được ghi nhận; không thể hoàn trùng.'; }
        $canCollect = $payment && $payment['payment_method'] === 'cash'
                && in_array($payment['status'], ['unpaid', 'pending'], true) && in_array($booking['status'], ['confirmed', 'checked_in'], true);
        $canCancel = in_array($booking['status'], ['pending', 'confirmed'], true)
                && new DateTimeImmutable($booking['start_time'], new DateTimeZone('Asia/Ho_Chi_Minh')) > self::now();
        return ['booking' => $booking, 'payment' => $payment, 'refund_eligibility' => $eligibility,
            'refund_policy' => $eligibility['policy'],
            'eligibility' => ['eligible' => $eligibility['eligible'], 'amount' => $eligibility['max_amount'], 'percentage' => $eligibility['percent'], 'reason' => $eligibility['message']],
            'actions' => ['can_collect_cash' => $canCollect, 'can_cancel' => $canCancel, 'refund_mode' => $eligibility['eligible'] ? $eligibility['refund_mode'] : null],
            'refunds' => $refundRows, 'events' => $events->fetchAll(PDO::FETCH_ASSOC),
            'can_collect_cash' => $canCollect, 'can_cancel' => $canCancel];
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
            // Unpaid cancellation has no cash-flow event and no refund.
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
                ? 'Đủ điều kiện hoàn ' . (int)$eligibility['percent'] . '% (' . number_format((float)$eligibility['max_amount'], 0, ',', '.') . ' ₫), sẽ được xử lý riêng.'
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
            return ['booking_id' => $bookingId, 'booking_status' => 'cancelled', 'payment_status' => $payment['status'] ?? 'unpaid',
                'refund_eligibility' => $eligibility, 'refunded' => false];
        } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }

    public static function refund(PDO $pdo, int $bookingId, int $adminId, string $mode, string $reason): array
    {
        if (!in_array($mode, ['cash', 'demo'], true)) throw new BookingFinanceException('Phương thức hoàn tiền không hợp lệ.', 422);
        if (trim($reason) === '' || mb_strlen($reason) > 1000) throw new BookingFinanceException('Cần nhập lý do hoàn tiền (tối đa 1000 ký tự).', 422);
        $pdo->beginTransaction();
        try {
            [$booking, $payment] = self::locked($pdo, $bookingId);
            $eligibility = self::eligibility($booking, $payment);
            if (!$eligibility['eligible']) throw new BookingFinanceException($eligibility['cancellation_required'] ? 'Cần hủy booking trước khi xử lý khoản hoàn.' : $eligibility['message']);
            if ($mode !== $eligibility['refund_mode']) throw new BookingFinanceException('VNPay/chuyển khoản chỉ hỗ trợ hoàn Demo; tiền mặt phải xác nhận đã trả tiền mặt.', 422);
            $existing = $pdo->prepare('SELECT refund_id FROM booking_refunds WHERE payment_id=? FOR UPDATE');
            $existing->execute([(int)$payment['payment_id']]);
            if ($existing->fetchColumn()) throw new BookingFinanceException('Khoản hoàn đã được xử lý; không thể hoàn trùng.');
            $demo = $mode === 'demo';
            $status = $demo ? 'demo_completed' : 'completed';
            $stmt = $pdo->prepare('INSERT INTO booking_refunds (booking_id,payment_id,amount,payment_method,status,is_demo,reason,created_by,created_at,completed_at) VALUES (?,?,?,?,?,?,?,?,NOW(),?)');
            $stmt->execute([$bookingId, (int)$payment['payment_id'], $eligibility['max_amount'], $payment['payment_method'], $status, $demo ? 1 : 0,
                $reason, $adminId, $demo ? null : self::now()->format('Y-m-d H:i:s')]);
            $refundId = (int)$pdo->lastInsertId();
            self::event($pdo, $bookingId, (int)$payment['payment_id'], $demo ? 'refund_demo' : 'refund_completed', (string)$eligibility['max_amount'],
                $payment['payment_method'], $adminId, 'refund:' . $payment['payment_id'], ['refund_id' => $refundId, 'is_demo' => $demo, 'policy' => $eligibility['policy'], 'percent' => $eligibility['percent'], 'reason' => $reason]);
            // Original paid status is immutable: refunds are a separate ledger.
            $pdo->commit();
            $refundResult = ['booking_id' => $bookingId, 'refund_id' => $refundId, 'amount' => $eligibility['max_amount'], 'status' => $status,
                'is_demo' => $demo, 'affects_cash_flow' => !$demo];
            BookingEmailService::sendRefundNotice($pdo, $bookingId, $refundResult);
            $amountText = number_format((float)$eligibility['max_amount'], 0, ',', '.') . ' ₫';
            NotificationService::notifyFromHook(
                $pdo,
                (int)$booking['user_id'],
                'payment',
                "Đã ghi nhận hoàn tiền booking #{$bookingId}",
                "SportHub đã ghi nhận hoàn {$amountText} (" . ($demo ? 'mô phỏng Demo VNPay' : 'tiền mặt') . ") cho booking #{$bookingId}.",
                "/court-bookings?booking_id={$bookingId}",
                'booking',
                $bookingId
            );
            return $refundResult;
        } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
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
