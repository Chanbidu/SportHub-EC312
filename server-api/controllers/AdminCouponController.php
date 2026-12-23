<?php
declare(strict_types=1);

/**
 * SportHub - Admin coupon management (existing ZoSan schema).
 * The global admin router already calls requireAdmin(); repeat at controller level.
 * No destructive schema changes and no direct changes to checkout/order transactions.
 */
final class AdminCouponController
{
    private PDO $pdo;
    private const MAX_MONEY = 9999999999.99;
    private const STATUS_SQL = "CASE
        WHEN is_active = 0 THEN 'inactive'
        WHEN expires_at IS NOT NULL AND expires_at < NOW() THEN 'expired'
        WHEN starts_at IS NOT NULL AND starts_at > NOW() THEN 'scheduled'
        WHEN usage_limit IS NOT NULL AND used_count >= usage_limit THEN 'exhausted'
        ELSE 'active' END";

    public function __construct()
    {
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin();
        $this->pdo = (new Database())->getConnection();
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->exec("SET time_zone = '+07:00'");
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }

    private function response(int $code, bool $success, string $message, array $data = []): never
    {
        http_response_code($code);
        echo json_encode(
            ['success' => $success, 'message' => $message, 'data' => $data],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        );
        exit;
    }

    private function fail(string $message, int $code = 422): never
    {
        $this->response($code, false, $message);
    }

    private function serverError(Throwable $error): never
    {
        if ($this->pdo->inTransaction()) {
            $this->pdo->rollBack();
        }
        error_log('AdminCouponController: ' . $error->getMessage());
        $this->fail('Không thể xử lý mã giảm giá lúc này. Vui lòng thử lại.', 500);
    }

    private function id(): int
    {
        $value = $GLOBALS['route_params']['identifier'] ?? null;
        $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($id === false || $id === null) {
            $this->fail('ID mã giảm giá không hợp lệ.');
        }
        return (int) $id;
    }

    private function positiveIntQuery(string $key, int $default, int $max): int
    {
        $raw = $_GET[$key] ?? null;
        if ($raw === null) {
            return $default;
        }
        $number = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => $max]]);
        if ($number === false) {
            $this->fail("Tham số {$key} không hợp lệ.");
        }
        return (int) $number;
    }

    private function json(): array
    {
        $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($contentType !== 'application/json') {
            $this->fail('Yêu cầu phải có Content-Type: application/json.', 415);
        }
        try {
            $body = json_decode((string) file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            $this->fail('Dữ liệu JSON không hợp lệ.', 400);
        }
        if (!is_array($body) || array_is_list($body)) {
            $this->fail('Dữ liệu gửi lên phải là JSON object.');
        }
        return $body;
    }

    private function checkCsrf(): void
    {
        $expected = $_SESSION['admin_coupon_csrf'] ?? '';
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($expected) || !is_string($provided)
            || $expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            $this->fail('Phiên xác thực thao tác không hợp lệ. Hãy tải lại trang.', 403);
        }
    }

    public function csrf(): void
    {
        if (!isset($_SESSION['admin_coupon_csrf'])) {
            $_SESSION['admin_coupon_csrf'] = bin2hex(random_bytes(32));
        }
        $this->response(200, true, 'OK', ['csrf_token' => $_SESSION['admin_coupon_csrf']]);
    }

    /** GET /api/admin/coupons?q=&status=all&page=1&limit=10 */
    public function index(): void
    {
        $page = $this->positiveIntQuery('page', 1, 1000000);
        $limit = $this->positiveIntQuery('limit', 10, 50);
        $status = $_GET['status'] ?? 'all';
        if (!is_string($status) || !in_array($status, ['all', 'active', 'scheduled', 'expired', 'exhausted', 'inactive'], true)) {
            $this->fail('Bộ lọc trạng thái không hợp lệ.');
        }
        $q = $_GET['q'] ?? '';
        if (!is_string($q) || strlen($q) > 300) {
            $this->fail('Từ khóa tìm kiếm không hợp lệ.');
        }
        $q = trim($q);
        $offset = ($page - 1) * $limit;
        $where = [];
        $params = [];
        if ($q !== '') {
            $where[] = '(code LIKE :q OR coupon_name LIKE :q2)';
            $params[':q'] = '%' . $q . '%';
            $params[':q2'] = '%' . $q . '%';
        }
        if ($status !== 'all') {
            $where[] = '(' . self::STATUS_SQL . ') = :status';
            $params[':status'] = $status;
        }
        $predicate = $where ? ' WHERE ' . implode(' AND ', $where) : '';
        try {
            $count = $this->pdo->prepare('SELECT COUNT(*) FROM coupons' . $predicate);
            $count->execute($params);
            $total = (int) $count->fetchColumn();

            $stmt = $this->pdo->prepare('SELECT coupon_id, code, coupon_name, description,
                discount_type, discount_value, maximum_discount, minimum_order_amount,
                usage_limit, usage_limit_per_user, used_count, starts_at, expires_at,
                is_active, created_at, updated_at, ' . self::STATUS_SQL . ' AS effective_status
                FROM coupons' . $predicate . ' ORDER BY created_at DESC, coupon_id DESC
                LIMIT :limit OFFSET :offset');
            foreach ($params as $key => $value) {
                $stmt->bindValue($key, $value, PDO::PARAM_STR);
            }
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();
            $coupons = array_map([$this, 'formatCoupon'], $stmt->fetchAll(PDO::FETCH_ASSOC));

            $counts = ['total' => 0, 'active' => 0, 'scheduled' => 0, 'expired' => 0, 'exhausted' => 0, 'inactive' => 0];
            $summary = $this->pdo->query('SELECT ' . self::STATUS_SQL . ' AS effective_status, COUNT(*) AS n FROM coupons GROUP BY effective_status');
            foreach ($summary->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $key = (string) $row['effective_status'];
                if (array_key_exists($key, $counts)) {
                    $counts[$key] = (int) $row['n'];
                    $counts['total'] += (int) $row['n'];
                }
            }
            $this->response(200, true, 'Lấy danh sách mã giảm giá thành công.', [
                'coupons' => $coupons,
                'summary' => $counts,
                'pagination' => [
                    'page' => $page, 'limit' => $limit, 'total' => $total,
                    'total_pages' => max(1, (int) ceil($total / $limit)),
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    private function formatCoupon(array $row): array
    {
        foreach (['coupon_id', 'used_count', 'is_active', 'usage_limit', 'usage_limit_per_user'] as $key) {
            if (array_key_exists($key, $row) && $row[$key] !== null) {
                $row[$key] = (int) $row[$key];
            }
        }
        foreach (['discount_value', 'maximum_discount', 'minimum_order_amount'] as $key) {
            if (array_key_exists($key, $row) && $row[$key] !== null) {
                $row[$key] = (float) $row[$key];
            }
        }
        return $row;
    }

    /** GET /api/admin/coupons/{identifier} */
    public function show(): void
    {
        $id = $this->id();
        try {
            $stmt = $this->pdo->prepare('SELECT c.*, ' . self::STATUS_SQL . ' AS effective_status FROM coupons c WHERE coupon_id = :id');
            $stmt->execute(['id' => $id]);
            $coupon = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$coupon) {
                $this->fail('Không tìm thấy mã giảm giá.', 404);
            }
            $history = $this->pdo->prepare(
                'SELECT ocu.order_id, o.order_number, ocu.discount_amount, ocu.used_at
                 FROM order_coupon_usages ocu
                 JOIN orders o ON o.order_id = ocu.order_id
                 WHERE ocu.coupon_id = :id ORDER BY ocu.used_at DESC LIMIT 10'
            );
            $history->execute(['id' => $id]);
            $this->response(200, true, 'OK', [
                'coupon' => $this->formatCoupon($coupon),
                'recent_usages' => $history->fetchAll(PDO::FETCH_ASSOC),
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    private function moneyValue(array $data, string $field, bool $nullable = false, bool $strictPositive = false): ?float
    {
        $raw = $data[$field] ?? null;
        if ($nullable && ($raw === null || $raw === '')) {
            return null;
        }
        if (!(is_int($raw) || is_float($raw) || (is_string($raw) && trim($raw) !== ''))
            || !is_numeric($raw)) {
            $this->fail("Trường {$field} phải là số hợp lệ.");
        }
        $value = (float) $raw;
        if (!is_finite($value) || $value > self::MAX_MONEY || $value < 0 || ($strictPositive && $value <= 0)) {
            $this->fail("Giá trị {$field} không hợp lệ.");
        }
        if (round($value, 2) !== $value) {
            $this->fail("Trường {$field} chỉ hỗ trợ tối đa 2 chữ số thập phân.");
        }
        return $value;
    }

    private function optionalCount(array $data, string $field): ?int
    {
        $raw = $data[$field] ?? null;
        if ($raw === null || $raw === '') {
            return null;
        }
        $value = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000000000]]);
        if ($value === false) {
            $this->fail("Trường {$field} phải là số nguyên dương.");
        }
        return (int) $value;
    }

    private function localDate(array $data, string $field): ?string
    {
        $raw = $data[$field] ?? null;
        if ($raw === null || $raw === '') {
            return null;
        }
        if (!is_string($raw)) {
            $this->fail("Ngày {$field} không hợp lệ.");
        }
        $normalized = str_replace('T', ' ', trim($raw));
        if (preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/', $normalized)) {
            $normalized .= ':00';
        }
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $normalized);
        if (!$parsed || $parsed->format('Y-m-d H:i:s') !== $normalized) {
            $this->fail("Ngày {$field} phải có định dạng YYYY-MM-DD HH:MM.");
        }
        return $normalized;
    }

    private function validatedCoupon(array $data): array
    {
        $code = $data['code'] ?? null;
        $name = $data['coupon_name'] ?? null;
        $description = $data['description'] ?? null;
        $type = $data['discount_type'] ?? null;
        if (!is_string($code) || !preg_match('/^[A-Z0-9][A-Z0-9_-]{2,49}$/', strtoupper(trim($code)))) {
            $this->fail('Mã giảm giá cần 3–50 ký tự A-Z, 0-9, gạch dưới hoặc gạch ngang.');
        }
        if (!is_string($name) || preg_match_all("/./us", trim($name)) < 2 || preg_match_all("/./us", trim($name)) > 150) {
            $this->fail('Tên mã giảm giá phải có 2–150 ký tự.');
        }
        if ($description !== null && (!is_string($description) || preg_match_all("/./us", $description) > 500)) {
            $this->fail('Mô tả tối đa 500 ký tự.');
        }
        if (!in_array($type, ['percentage', 'fixed'], true)) {
            $this->fail('Loại giảm giá không hợp lệ.');
        }
        $value = $this->moneyValue($data, 'discount_value', false, true);
        $max = $this->moneyValue($data, 'maximum_discount', true, true);
        $minimum = $this->moneyValue($data, 'minimum_order_amount', true);
        if ($type === 'percentage' && $value > 100) {
            $this->fail('Phần trăm giảm không được lớn hơn 100%.');
        }
        if ($type === 'fixed' && $max !== null) {
            $this->fail('Giảm theo số tiền cố định không sử dụng mức giảm tối đa.');
        }
        $limit = $this->optionalCount($data, 'usage_limit');
        $userLimit = $this->optionalCount($data, 'usage_limit_per_user');
        $start = $this->localDate($data, 'starts_at');
        $end = $this->localDate($data, 'expires_at');
        if ($start !== null && $end !== null && $end <= $start) {
            $this->fail('Ngày kết thúc phải sau ngày bắt đầu.');
        }
        $active = $data['is_active'] ?? true;
        if (!is_bool($active) && $active !== 0 && $active !== 1) {
            $this->fail('Trạng thái kích hoạt không hợp lệ.');
        }
        return [
            'code' => strtoupper(trim($code)),
            'coupon_name' => trim($name),
            'description' => is_string($description) && trim($description) !== '' ? trim($description) : null,
            'discount_type' => $type,
            'discount_value' => $value,
            'maximum_discount' => $max,
            'minimum_order_amount' => $minimum,
            'usage_limit' => $limit,
            'usage_limit_per_user' => $userLimit,
            'starts_at' => $start,
            'expires_at' => $end,
            'is_active' => (int) (bool) $active,
        ];
    }

    private function writeRow(string $operation, array $values, ?int $id = null): void
    {
        $columns = array_keys($values);
        if ($operation === 'insert') {
            $sql = 'INSERT INTO coupons (' . implode(', ', $columns) . ') VALUES (:' . implode(', :', $columns) . ')';
        } else {
            $pairs = array_map(static fn(string $col): string => $col . ' = :' . $col, $columns);
            $sql = 'UPDATE coupons SET ' . implode(', ', $pairs) . ' WHERE coupon_id = :coupon_id';
            $values['coupon_id'] = $id;
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($values);
    }

    /** POST /api/admin/coupons */
    public function store(): void
    {
        $this->checkCsrf();
        $fields = $this->validatedCoupon($this->json());
        try {
            $this->writeRow('insert', $fields);
            $this->response(201, true, 'Đã tạo mã giảm giá.', ['coupon_id' => (int) $this->pdo->lastInsertId()]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                $this->fail('Mã giảm giá đã tồn tại.', 409);
            }
            $this->serverError($error);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    /** PUT /api/admin/coupons/{identifier} */
    public function update(): void
    {
        $this->checkCsrf();
        $id = $this->id();
        $fields = $this->validatedCoupon($this->json());
        try {
            $this->pdo->beginTransaction();
            $stmt = $this->pdo->prepare('SELECT * FROM coupons WHERE coupon_id = :id FOR UPDATE');
            $stmt->execute(['id' => $id]);
            $existing = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$existing) {
                $this->pdo->rollBack();
                $this->fail('Không tìm thấy mã giảm giá.', 404);
            }
            // A past usage may have been cancelled (used_count decreased): also inspect history.
            $used = $this->pdo->prepare('SELECT COUNT(*) FROM order_coupon_usages WHERE coupon_id = ?');
            $used->execute([$id]);
            $historyCount = (int) $used->fetchColumn();
            // An order may retain coupon_code even after its usage record was released.
            $orderRefs = $this->pdo->prepare('SELECT COUNT(*) FROM orders WHERE coupon_code = ?');
            $orderRefs->execute([$existing['code']]);
            $existingUsage = max((int) $existing['used_count'], $historyCount, (int) $orderRefs->fetchColumn());
            if ($existingUsage > 0) {
                foreach (['code', 'discount_type', 'discount_value', 'maximum_discount', 'minimum_order_amount'] as $key) {
                    if ($key === 'maximum_discount' && $fields['discount_type'] === 'fixed' && $fields['maximum_discount'] === null) {
                        continue;
                    }
                    $old = $existing[$key];
                    $new = $fields[$key];
                    if (($old === null) !== ($new === null) || ($old !== null && ($key === 'code' || $key === 'discount_type' ? (string)$old !== (string)$new : (float)$old !== (float)$new))) {
                        $this->pdo->rollBack();
                        $this->fail('Mã đã được sử dụng: không thể đổi mã hoặc giá trị/điều kiện giảm giá. Bạn vẫn có thể tắt mã hay đổi thời hạn.', 409);
                    }
                }
            }
            if ($fields['usage_limit'] !== null && $fields['usage_limit'] < (int) $existing['used_count']) {
                $this->pdo->rollBack();
                $this->fail('Giới hạn lượt dùng không được nhỏ hơn số lượt đã sử dụng.', 409);
            }
            $this->writeRow('update', $fields, $id);
            $this->pdo->commit();
            $this->response(200, true, 'Đã cập nhật mã giảm giá.', ['coupon_id' => $id]);
        } catch (PDOException $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            if ($error->getCode() === '23000') $this->fail('Mã giảm giá đã tồn tại.', 409);
            $this->serverError($error);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    /** PATCH /api/admin/coupons/{identifier}/status */
    public function updateStatus(): void
    {
        $this->checkCsrf();
        $id = $this->id();
        $data = $this->json();
        if (!array_key_exists('is_active', $data) || !is_bool($data['is_active'])) {
            $this->fail('Trường is_active phải là true hoặc false.');
        }
        try {
            $stmt = $this->pdo->prepare('UPDATE coupons SET is_active = :active WHERE coupon_id = :id');
            $stmt->execute(['active' => (int) $data['is_active'], 'id' => $id]);
            $check = $this->pdo->prepare('SELECT coupon_id FROM coupons WHERE coupon_id = ?');
            $check->execute([$id]);
            if (!$check->fetchColumn()) {
                $this->fail('Không tìm thấy mã giảm giá.', 404);
            }
            $this->response(200, true, $data['is_active'] ? 'Đã bật mã giảm giá.' : 'Đã tắt mã giảm giá.', [
                'coupon_id' => $id, 'is_active' => $data['is_active'],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    /** DELETE /api/admin/coupons/{identifier} - only coupons never used in an order */
    public function delete(): void
    {
        $this->checkCsrf();
        $id = $this->id();
        try {
            $this->pdo->beginTransaction();
            $stmt = $this->pdo->prepare('SELECT coupon_id, code, used_count FROM coupons WHERE coupon_id = :id FOR UPDATE');
            $stmt->execute(['id' => $id]);
            $coupon = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$coupon) {
                $this->pdo->rollBack();
                $this->fail('Không tìm thấy mã giảm giá.', 404);
            }
            $refs = $this->pdo->prepare('SELECT COUNT(*) FROM order_coupon_usages WHERE coupon_id = ?');
            $refs->execute([$id]);
            $refCount = (int) $refs->fetchColumn();
            $orderRefs = $this->pdo->prepare('SELECT COUNT(*) FROM orders WHERE coupon_code = ?');
            $orderRefs->execute([$coupon['code']]);
            if ((int) $coupon['used_count'] > 0 || $refCount > 0 || (int) $orderRefs->fetchColumn() > 0) {
                $this->pdo->rollBack();
                $this->fail('Mã đã có lịch sử sử dụng/đơn hàng. Hãy tắt mã thay vì xóa để bảo toàn lịch sử.', 409);
            }
            $delete = $this->pdo->prepare('DELETE FROM coupons WHERE coupon_id = :id');
            $delete->execute(['id' => $id]);
            $this->pdo->commit();
            $this->response(200, true, 'Đã xóa mã chưa sử dụng.', ['coupon_id' => $id]);
        } catch (PDOException $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            if ($error->getCode() === '23000') {
                $this->fail('Mã đang có tham chiếu dữ liệu, không thể xóa. Hãy tắt mã.', 409);
            }
            $this->serverError($error);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}
