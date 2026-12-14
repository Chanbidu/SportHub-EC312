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

    private function csrf(): void
    {
        $expected = $_SESSION['admin_bookings_csrf'] ?? null;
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
        catch (BookingFinanceException $e) { $this->respond($e->httpStatus, false, $e->getMessage()); }
        catch (Throwable $e) { error_log('Booking finance operation: ' . get_class($e)); $this->respond(500, false, 'Không thể xử lý nghiệp vụ thanh toán sân.'); }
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
            foreach ($data['events'] as &$event) { unset($event['actor_user_id'], $event['first_name'], $event['last_name'], $event['details'], $event['idempotency_key']); }
            unset($event);
            foreach ($data['refunds'] as &$refund) unset($refund['created_by']);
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
        $this->run(fn() => BookingFinance::refund($this->pdo, $id, (int)$this->actor['user_id'], $data['mode'], trim($data['reason'] ?? '')),
            $data['mode'] === 'demo' ? 'Đã ghi nhận hoàn tiền Demo; không có tiền thật được hoàn và không trừ dòng tiền thực thu.' : 'Đã ghi nhận trả lại tiền mặt; khoản hoàn được trừ khỏi dòng tiền thuần.');
    }
}
