<?php
declare(strict_types=1);

require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/BookingFinance.php';

/** Finance operations verify current account permissions again at the boundary. */
final class AdminBookingFinanceController
{
    private PDO $pdo;
    private array $actor;

    public function __construct()
    {
        $this->actor = requireAuth();
        $this->pdo = (new Database())->getConnection();
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->exec("SET time_zone = '+07:00'");
        header('Cache-Control: no-store');
    }

    private function respond(int $status, bool $success, string $message, array $data = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['success' => $success, 'message' => $message, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    private function id(): int
    {
        $id = filter_var($GLOBALS['route_params']['identifier'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$id) $this->respond(422, false, 'Mã booking không hợp lệ.');
        return (int)$id;
    }

    private function admin(): void
    {
        if (($this->actor['role'] ?? '') !== 'admin') $this->respond(403, false, 'Bạn không có quyền quản lý thanh toán sân.');
    }

    private function csrf(string $sessionKey = 'admin_bookings_csrf'): void
    {
        $expected = $_SESSION[$sessionKey] ?? null;
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!is_string($expected) || !is_string($provided) || $expected === '' || !hash_equals($expected, $provided)) {
            $this->respond(403, false, 'Phiên xác thực thao tác không hợp lệ. Vui lòng tải lại trang.');
        }
    }

    private function body(): array
    {
        if (strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0])) !== 'application/json') {
            $this->respond(415, false, 'Yêu cầu phải gửi application/json.');
        }
        try { $data = json_decode((string)file_get_contents('php://input'), true, 32, JSON_THROW_ON_ERROR); }
        catch (JsonException) { $this->respond(400, false, 'Dữ liệu JSON không hợp lệ.'); }
        if (!is_array($data)) $this->respond(422, false, 'Dữ liệu gửi lên không hợp lệ.');
        foreach (['amount', 'status', 'payment_status', 'paid_at', 'collected_by', 'created_by', 'is_demo'] as $field) {
            if (array_key_exists($field, $data)) $this->respond(422, false, 'Số tiền, trạng thái và người thực hiện do máy chủ xác định.');
        }
        if (isset($data['reason']) && (!is_string($data['reason']) || mb_strlen($data['reason']) > 1000)) {
            $this->respond(422, false, 'Lý do cần là chuỗi tối đa 1000 ký tự.');
        }
        if (isset($data['note']) && (!is_string($data['note']) || mb_strlen($data['note']) > 1000)) {
            $this->respond(422, false, 'Ghi chú cần là chuỗi tối đa 1000 ký tự.');
        }
        return $data;
    }

    private function run(callable $operation, string $message): never
    {
        try { $data = $operation(); }
        catch (BookingFinanceException $e) { $this->respond($e->httpStatus, false, $e->getMessage(), $e->extra); }
        catch (Throwable $e) { error_log('Booking finance operation: ' . $e->getMessage()); $this->respond(500, false, 'Không thể xử lý nghiệp vụ thanh toán sân.'); }
        $this->respond(200, true, $message, $data);
    }

    public function show(): never
    {
        $this->admin();
        $id = $this->id();
        $this->run(fn() => BookingFinance::detail($this->pdo, $id), 'Chi tiết thanh toán và lịch sử đặt sân.');
    }

    public function showOwn(): never
    {
        $id = $this->id();
        $this->run(function () use ($id): array {
            $owner = $this->pdo->prepare('SELECT user_id FROM bookings WHERE booking_id=?');
            $owner->execute([$id]);
            if ((int)$owner->fetchColumn() !== (int)$this->actor['user_id']) throw new BookingFinanceException('Không tìm thấy booking của bạn.', 404);
            $data = BookingFinance::detail($this->pdo, $id);
            if ($data['payment']) $data['payment'] = array_intersect_key($data['payment'], array_flip(['payment_id','booking_id','amount','payment_method','status','paid_at']));
            $data['can_collect_cash'] = false;
            $data['actions']['can_collect_cash'] = false;
            $data['actions']['refund_mode'] = null;
            $data['actions']['can_review_refund_request'] = false;
            $data['actions']['can_resolve_dispute'] = false;
            foreach ($data['events'] as &$event) { unset($event['actor_user_id'], $event['first_name'], $event['last_name'], $event['details'], $event['idempotency_key']); }
            unset($event);
            foreach ($data['refunds'] as &$refund) unset($refund['created_by']);
            unset($refund);
            if (is_array($data['refund_request'])) {
                unset($data['refund_request']['processed_by']);
            }
            return $data;
        }, 'Thanh toán, chính sách hoàn tiền và lịch sử đặt sân của bạn.');
    }

    public function collectCash(): never
    {
        $this->admin(); $this->csrf(); $data = $this->body();
        $id = $this->id();
        $note = trim((string)($data['note'] ?? ''));
        $this->run(fn() => BookingFinance::collectCash($this->pdo, $id, (int)$this->actor['user_id'], $note), 'Đã ghi nhận thu tiền mặt tại sân.');
    }

    public function cancel(): never
    {
        $this->admin(); $this->csrf(); $data = $this->body();
        $id = $this->id();
        $this->run(fn() => BookingFinance::cancel($this->pdo, $id, (int)$this->actor['user_id'], true, trim($data['reason'] ?? '')), 'Đã hủy booking. Chưa thực hiện hoàn tiền.');
    }

    public function refund(): never
    {
        $this->admin(); $this->csrf(); $data = $this->body();
        $id = $this->id();
        if (!is_string($data['mode'] ?? null)) $this->respond(422, false, 'Cần chọn phương thức hoàn tiền.');
        $mode = strtolower(trim($data['mode']));
        $ref = isset($data['refund_reference']) && is_string($data['refund_reference']) ? trim($data['refund_reference']) : '';
        $sandboxChallengeId = isset($data['sandbox_challenge_id']) && is_string($data['sandbox_challenge_id']) ? trim($data['sandbox_challenge_id']) : '';
        $sandboxOtp = isset($data['sandbox_otp']) && (is_string($data['sandbox_otp']) || is_int($data['sandbox_otp'])) ? trim((string)$data['sandbox_otp']) : '';
        $successMsg = match ($mode) {
            'vnpay' => 'VNPay Sandbox đã xác nhận hoàn tiền; khoản hoàn đã được ghi nhận và cập nhật vào dòng tiền.',
            'bank_transfer' => 'Đã ghi nhận hoàn chuyển khoản ngân hàng; khoản hoàn đã được cập nhật vào dòng tiền.',
            'cash' => 'Đã ghi nhận trả lại tiền mặt; khoản hoàn đã được trừ khỏi dòng tiền thuần.',
            default => 'Đã ghi nhận đối soát hoàn tiền thành công.',
        };
        try {
            $result = BookingFinance::refund($this->pdo, $id, (int)$this->actor['user_id'], $mode, trim($data['reason'] ?? ''), [
                'refund_reference' => $ref,
                'sandbox_challenge_id' => $sandboxChallengeId,
                'sandbox_otp' => $sandboxOtp,
            ]);
            if (!empty($result['sandbox_verification_required'])) {
                $this->respond(200, true, 'Vui lòng xác thực OTP trên cổng VNPay Sandbox để hoàn tất hoàn tiền.', $result);
            }
            $this->respond(200, true, $successMsg, $result);
        } catch (BookingFinanceException $e) {
            $this->respond($e->httpStatus, false, $e->getMessage(), $e->extra);
        } catch (Throwable $e) {
            error_log('Booking finance refund: ' . $e->getMessage());
            $this->respond(500, false, 'Không thể xử lý nghiệp vụ thanh toán sân.');
        }
    }

    public function reviewRefundRequest(): never
    {
        $this->admin(); $this->csrf(); $data = $this->body();
        $id = $this->id();
        $decision = is_string($data['decision'] ?? null) ? trim($data['decision']) : '';
        $note = is_string($data['note'] ?? null) ? trim($data['note']) : trim((string)($data['reason'] ?? ''));
        $ref = isset($data['refund_reference']) && is_string($data['refund_reference']) ? trim($data['refund_reference']) : null;
        $msg = match ($decision) {
            'needs_info' => 'Đã gửi yêu cầu bổ sung thông tin cho khách hàng.',
            'rejected' => 'Đã từ chối yêu cầu hoàn tiền và thông báo cho khách hàng.',
            'resolve_dispute' => 'Đã cập nhật thông tin đối soát và thông báo lại cho khách hàng.',
            default => 'Đã cập nhật yêu cầu hoàn tiền.',
        };
        $this->run(
            fn() => BookingFinance::reviewRefundRequest($this->pdo, $id, (int)$this->actor['user_id'], $decision, $note, $ref),
            $msg
        );
    }

    public function submitOwnRefundRequest(): never
    {
        $this->csrf('court_booking_csrf');
        $data = $this->body();
        $id = $this->id();
        $this->run(
            fn() => BookingFinance::submitRefundRequest($this->pdo, $id, (int)$this->actor['user_id'], $data),
            'Đã gửi yêu cầu hoàn tiền. Admin SportHub sẽ kiểm duyệt và phản hồi sớm nhất.'
        );
    }

    public function confirmOwnRefundReceipt(): never
    {
        $this->csrf('court_booking_csrf');
        $data = $this->body();
        $id = $this->id();
        $decision = is_string($data['decision'] ?? null) ? trim($data['decision']) : '';
        $note = is_string($data['note'] ?? null) ? trim($data['note']) : '';
        $msg = $decision === 'confirmed'
            ? 'Cảm ơn bạn đã xác nhận đã nhận được tiền hoàn!'
            : 'Đã gửi báo cáo chưa nhận được tiền đến Admin để đối soát lại ngay.';
        $this->run(
            fn() => BookingFinance::confirmRefundReceipt($this->pdo, $id, (int)$this->actor['user_id'], $decision, $note),
            $msg
        );
    }
}
