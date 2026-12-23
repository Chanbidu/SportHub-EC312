<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/CourtPricing.php';

/** Pricing configuration belongs to the court owner or an administrator. */
final class CourtPricingController
{
    private PDO $pdo;
    private array $user;

    public function __construct()
    {
        $this->user = requireAuth();
        $this->pdo = (new Database())->getConnection();
        $this->pdo->exec("SET time_zone = '+07:00'");
        header('Cache-Control: no-store');
    }

    private function respond(bool $success, string $message, array $data = [], int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => $success, 'message' => $message, 'data' => $data],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function courtId(): int
    {
        $value = filter_var($GLOBALS['route_params']['identifier'] ?? null, FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]);
        if ($value === false || $value === null) $this->respond(false, 'ID sân không hợp lệ.', [], 422);
        return (int)$value;
    }

    private function court(int $courtId, bool $lock = false): array
    {
        $stmt = $this->pdo->prepare('SELECT court_id, owner_user_id, price_per_hour FROM courts WHERE court_id = ?'
            . ($lock ? ' FOR UPDATE' : ''));
        $stmt->execute([$courtId]);
        $court = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$court) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            $this->respond(false, 'Không tìm thấy sân.', [], 404);
        }
        if (($this->user['role'] ?? '') !== 'admin'
            && (int)($court['owner_user_id'] ?? 0) !== (int)$this->user['user_id']) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            $this->respond(false, 'Bạn không có quyền quản lý bảng giá sân này.', [], 403);
        }
        return $court;
    }

    private function csrf(): string
    {
        if (!is_string($_SESSION['court_pricing_csrf'] ?? null) || $_SESSION['court_pricing_csrf'] === '') {
            $_SESSION['court_pricing_csrf'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['court_pricing_csrf'];
    }

    private function payload(array $court): array
    {
        return [
            'court_id' => (int)$court['court_id'],
            'currency' => 'VND',
            'timezone' => CourtPricing::TIMEZONE,
            'base_price_per_hour' => (int)round((float)$court['price_per_hour']),
            'rules' => CourtPricing::loadRules($this->pdo, (int)$court['court_id'], false),
            'csrf_token' => $this->csrf(),
        ];
    }

    public function show(): never
    {
        try {
            $court = $this->court($this->courtId());
            $this->respond(true, 'Bảng giá theo khung giờ.', $this->payload($court));
        } catch (Throwable $error) {
            error_log('CourtPricingController read failed: ' . get_class($error));
            $this->respond(false, 'Không thể tải bảng giá sân lúc này.', [], 500);
        }
    }

    public function update(): never
    {
        $expected = $_SESSION['court_pricing_csrf'] ?? '';
        $received = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($expected) || !is_string($received) || $expected === ''
            || $received === '' || !hash_equals($expected, $received)) {
            $this->respond(false, 'Phiên bảo mật không hợp lệ. Hãy tải lại bảng giá.', [], 403);
        }
        $contentType = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        if ($contentType !== 'application/json') $this->respond(false, 'Yêu cầu phải gửi JSON.', [], 415);
        try {
            $raw = json_decode((string)file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            $this->respond(false, 'JSON không hợp lệ.', [], 400);
        }
        if (!is_array($raw) || array_is_list($raw) || !is_array($raw['rules'] ?? null)) {
            $this->respond(false, 'Vui lòng gửi danh sách các mức giá.', [], 422);
        }
        try {
            $rules = CourtPricing::validateRules($raw['rules']);
            $courtId = $this->courtId();
            $this->pdo->beginTransaction();
            // Booking creation locks this same court before quoting. A price
            // update therefore cannot change half of a booking's calculation.
            $court = $this->court($courtId, true);
            $this->pdo->prepare('DELETE FROM court_pricing_rules WHERE court_id = ?')->execute([$courtId]);
            $insert = $this->pdo->prepare('INSERT INTO court_pricing_rules
                (court_id, day_of_week, start_time, end_time, price_per_hour, label, is_active, source_type, source_url)
                VALUES (?, ?, ?, ?, ?, ?, ?, \'owner\', NULL)');
            foreach ($rules as $rule) {
                $insert->execute([$courtId, $rule['day_of_week'], $rule['start_time'], $rule['end_time'],
                    $rule['price_per_hour'], $rule['label'], $rule['is_active'] ? 1 : 0]);
            }
            $data = $this->payload($court);
            $this->pdo->commit();
            $this->respond(true, 'Đã lưu bảng giá. Các booking đã tạo giữ nguyên giá lúc đặt.', $data);
        } catch (InvalidArgumentException $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            $this->respond(false, $error->getMessage(), [], 422);
        } catch (Throwable $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            error_log('CourtPricingController update failed: ' . get_class($error));
            $this->respond(false, 'Không thể lưu bảng giá sân lúc này.', [], 500);
        }
    }
}
