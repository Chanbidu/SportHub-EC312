<?php

declare(strict_types=1);

/**
 * SportHub - Quản lý sân (Admin)
 * Tương thích courts / court_operating_hours / bookings trong schema ZoSan.
 * Route admin/* cũng được bảo vệ bởi routes/api.php; kiểm tra lại tại controller.
 */
final class AdminCourtController
{
    private PDO $db;

    public function __construct()
    {
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin();
        date_default_timezone_set('Asia/Ho_Chi_Minh');
        $this->db = (new Database())->getConnection();
        $this->db->exec("SET time_zone = '+07:00'");
        header('Cache-Control: no-store');
    }

    private function reply(int $code, bool $success, string $message, array $data = []): never
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function fail(string $message, int $code = 422): never
    {
        $this->reply($code, false, $message);
    }

    private function routeId(): int
    {
        $id = filter_var($GLOBALS['route_params']['identifier'] ?? null, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($id === false || $id === null) $this->fail('ID sân không hợp lệ.');
        return (int)$id;
    }

    private function input(): array
    {
        $type = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        if ($type !== 'application/json') $this->fail('Yêu cầu phải gửi JSON.', 415);
        try {
            $value = json_decode((string)file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            $this->fail('JSON không hợp lệ.', 400);
        }
        if (!is_array($value) || array_is_list($value)) $this->fail('Dữ liệu phải là đối tượng JSON.');
        return $value;
    }

    private function checkCsrf(): void
    {
        $expected = $_SESSION['admin_courts_csrf'] ?? '';
        $received = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($expected) || !is_string($received) || $expected === ''
            || $received === '' || !hash_equals($expected, $received)) {
            $this->fail('Phiên bảo mật không hợp lệ. Hãy tải lại trang.', 403);
        }
    }

    private function safeError(Throwable $e): never
    {
        if ($this->db->inTransaction()) $this->db->rollBack();
        error_log('AdminCourtController: ' . $e->getMessage());
        $this->reply(500, false, 'Không thể xử lý sân lúc này. Vui lòng thử lại.');
    }

    private function boundedInt(string $name, int $default, int $min, int $max): int
    {
        $input = $_GET[$name] ?? null;
        if ($input === null || $input === '') return $default;
        $number = filter_var($input, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => $min, 'max_range' => $max],
        ]);
        if ($number === false) $this->fail("Tham số $name không hợp lệ.");
        return (int)$number;
    }

    private function strField(array $raw, string $key, int $max, bool $required = false): ?string
    {
        $value = $raw[$key] ?? null;
        if ($value !== null && !is_string($value)) $this->fail("Trường $key phải là chuỗi.");
        $value = trim($value ?? '');
        if ($required && $value === '') $this->fail("Vui lòng nhập $key.");
        $characters = preg_match_all('/./us', $value);
        if ($characters === false || $characters > $max) $this->fail("Trường $key quá dài hoặc không đúng UTF-8.");
        return $value === '' ? null : $value;
    }

    private function courtPayload(array $raw): array
    {
        $name = $this->strField($raw, 'court_name', 150, true);
        $type = $this->strField($raw, 'court_type', 100, true);
        $address = $this->strField($raw, 'address_line', 255, true);
        $price = $raw['price_per_hour'] ?? null;
        if ((!is_int($price) && !is_float($price) && !is_string($price)) || !is_numeric($price)
            || !is_finite((float)$price) || round((float)$price, 2) < 1 || (float)$price > 99999999.99) {
            $this->fail('Giá thuê phải lớn hơn 0 và không vượt quá 99.999.999,99 đồng/giờ.');
        }
        $lat = $raw['latitude'] ?? null;
        $lng = $raw['longitude'] ?? null;
        if ($lat === '' || $lat === null) $lat = null;
        if ($lng === '' || $lng === null) $lng = null;
        if (($lat === null) !== ($lng === null)) $this->fail('Vĩ độ và kinh độ phải được nhập cùng nhau.');
        if ($lat !== null && (!is_numeric($lat) || !is_finite((float)$lat) || (float)$lat < -90 || (float)$lat > 90)) $this->fail('Vĩ độ không hợp lệ.');
        if ($lng !== null && (!is_numeric($lng) || !is_finite((float)$lng) || (float)$lng < -180 || (float)$lng > 180)) $this->fail('Kinh độ không hợp lệ.');
        $image = $this->strField($raw, 'image_url', 500);
        if ($image !== null) {
            $validRelative = preg_match('#^/(?:courts|uploads)/[A-Za-z0-9._/-]+$#D', $image) === 1 && !str_contains($image, '..');
            $validAbsolute = filter_var($image, FILTER_VALIDATE_URL) !== false
                && in_array(strtolower((string)parse_url($image, PHP_URL_SCHEME)), ['http', 'https'], true);
            if (!$validRelative && !$validAbsolute) {
                $this->fail('URL hình ảnh phải bắt đầu bằng http://, https:// hoặc đường dẫn /courts/, /uploads/.');
            }
        }
        $description = $this->strField($raw, 'description', 5000);
        return [
            'court_name' => $name,
            'court_type' => $type,
            'address_line' => $address,
            'district' => $this->strField($raw, 'district', 150),
            'province' => $this->strField($raw, 'province', 150),
            'latitude' => $lat === null ? null : (float)$lat,
            'longitude' => $lng === null ? null : (float)$lng,
            'image_url' => $image,
            'description' => $description,
            'price_per_hour' => round((float)$price, 2),
        ];
    }

    private function ownerId(mixed $raw): ?int
    {
        if ($raw === null || $raw === '') return null;
        $id = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($id === false) $this->fail('ID chủ sân không hợp lệ.');
        $stmt = $this->db->prepare("SELECT user_id FROM users WHERE user_id = ? AND is_banned = 0 AND role IN ('member','staff','coach') LIMIT 1");
        $stmt->execute([(int)$id]);
        if (!$stmt->fetchColumn()) $this->fail('Không tìm thấy tài khoản chủ sân hợp lệ.', 404);
        return (int)$id;
    }

    private function exists(int $id, bool $lock = false): array
    {
        $stmt = $this->db->prepare('SELECT court_id, status, owner_user_id FROM courts WHERE court_id = ?' . ($lock ? ' FOR UPDATE' : ''));
        $stmt->execute([$id]);
        $court = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$court) $this->fail('Không tìm thấy sân thể thao.', 404);
        return $court;
    }

    private function futureBookings(int $courtId): int
    {
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM bookings WHERE court_id = ?
            AND end_time > NOW() AND status IN ('confirmed','checked_in','pending')
            AND (status <> 'pending' OR (expires_at IS NOT NULL AND expires_at > NOW()))");
        $stmt->execute([$courtId]);
        return (int)$stmt->fetchColumn();
    }

    // GET /api/admin/courts/csrf
    public function csrf(): void
    {
        if (!is_string($_SESSION['admin_courts_csrf'] ?? null) || $_SESSION['admin_courts_csrf'] === '') {
            $_SESSION['admin_courts_csrf'] = bin2hex(random_bytes(32));
        }
        $this->reply(200, true, 'Phiên bảo mật sân.', ['csrf_token' => $_SESSION['admin_courts_csrf']]);
    }

    // GET /api/admin/courts?page=1&limit=10&search=&status=&court_type=&province=
    public function index(): void
    {
        $page = $this->boundedInt('page', 1, 1, 1000000);
        $limit = $this->boundedInt('limit', 10, 1, 50);
        $status = trim((string)($_GET['status'] ?? ''));
        $type = trim((string)($_GET['court_type'] ?? ''));
        $province = trim((string)($_GET['province'] ?? ''));
        $search = trim((string)($_GET['search'] ?? ''));
        if (!in_array($status, ['', 'active', 'inactive'], true)) $this->fail('Trạng thái sân không hợp lệ.');
        if (strlen($search) > 200 || strlen($type) > 200 || strlen($province) > 300) $this->fail('Bộ lọc quá dài.');
        $where = ['1=1'];
        $params = [];
        if ($status !== '') { $where[] = 'c.status = :status'; $params[':status'] = $status; }
        if ($type !== '') { $where[] = 'c.court_type = :type'; $params[':type'] = $type; }
        if ($province !== '') { $where[] = 'c.province = :province'; $params[':province'] = $province; }
        if ($search !== '') {
            $where[] = '(c.court_name LIKE :name OR c.address_line LIKE :address OR c.district LIKE :district OR u.email LIKE :email)';
            $term = '%' . $search . '%';
            foreach (['name','address','district','email'] as $key) $params[':' . $key] = $term;
        }
        $whereSql = implode(' AND ', $where);
        try {
            $count = $this->db->prepare("SELECT COUNT(*) FROM courts c LEFT JOIN users u ON u.user_id = c.owner_user_id WHERE $whereSql");
            $count->execute($params);
            $total = (int)$count->fetchColumn();
            $stmt = $this->db->prepare("SELECT c.court_id, c.court_name, c.court_type, c.address_line,
                c.district, c.province, c.latitude, c.longitude, c.image_url, c.description,
                c.price_per_hour, c.status, c.owner_user_id, c.created_at, c.updated_at,
                u.email AS owner_email, TRIM(CONCAT_WS(' ',u.first_name,u.last_name)) AS owner_name,
                (SELECT COUNT(*) FROM bookings b WHERE b.court_id=c.court_id AND b.end_time > NOW()
                   AND b.status IN ('confirmed','checked_in','pending')
                   AND (b.status <> 'pending' OR (b.expires_at IS NOT NULL AND b.expires_at > NOW()))) AS upcoming_bookings
                FROM courts c LEFT JOIN users u ON u.user_id=c.owner_user_id
                WHERE $whereSql ORDER BY c.created_at DESC, c.court_id DESC LIMIT :limit OFFSET :offset");
            foreach ($params as $key => $value) $stmt->bindValue($key, $value, PDO::PARAM_STR);
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $stat = $this->db->query("SELECT COUNT(*) total,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) active,
                SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) inactive,
                COUNT(DISTINCT CASE WHEN owner_user_id IS NOT NULL THEN owner_user_id ELSE NULL END) owners
                FROM courts")->fetch(PDO::FETCH_ASSOC) ?: [];
            $types = $this->db->query('SELECT DISTINCT court_type FROM courts ORDER BY court_type LIMIT 100')->fetchAll(PDO::FETCH_COLUMN);
            $provinces = $this->db->query("SELECT DISTINCT province FROM courts WHERE province IS NOT NULL AND province <> '' ORDER BY province LIMIT 100")->fetchAll(PDO::FETCH_COLUMN);
            $this->reply(200, true, 'Danh sách sân.', [
                'courts' => $rows,
                'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total,
                    'total_pages' => max(1, (int)ceil($total / $limit))],
                'stats' => ['total' => (int)($stat['total'] ?? 0), 'active' => (int)($stat['active'] ?? 0),
                    'inactive' => (int)($stat['inactive'] ?? 0), 'owners' => (int)($stat['owners'] ?? 0)],
                'filters' => ['types' => $types, 'provinces' => $provinces],
            ]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // GET /api/admin/courts/owners?search=... (tìm người nhận quản lý sân)
    public function owners(): void
    {
        $search = trim((string)($_GET['search'] ?? ''));
        if (strlen($search) > 200) $this->fail('Từ khóa quá dài.');
        try {
            $sql = "SELECT user_id, first_name, last_name, email, role FROM users
                WHERE is_banned=0 AND role IN ('member','staff','coach')";
            $params = [];
            if ($search !== '') {
                $sql .= ' AND (email LIKE :email OR first_name LIKE :first_name OR last_name LIKE :last_name)';
                $term = '%' . $search . '%';
                $params = ['email' => $term, 'first_name' => $term, 'last_name' => $term];
            }
            $sql .= ' ORDER BY user_id DESC LIMIT 40';
            $stmt = $this->db->prepare($sql);
            $stmt->execute($params);
            $this->reply(200, true, 'Danh sách tài khoản có thể quản lý sân.', ['owners' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // GET /api/admin/courts/{identifier}
    public function show(): void
    {
        $id = $this->routeId();
        try {
            $stmt = $this->db->prepare("SELECT c.*, u.email AS owner_email,
                TRIM(CONCAT_WS(' ',u.first_name,u.last_name)) AS owner_name
                FROM courts c LEFT JOIN users u ON u.user_id=c.owner_user_id WHERE c.court_id=? LIMIT 1");
            $stmt->execute([$id]);
            $court = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$court) $this->fail('Không tìm thấy sân.', 404);
            $hours = $this->db->prepare('SELECT day_of_week, opens_at, closes_at, is_closed FROM court_operating_hours WHERE court_id=? ORDER BY day_of_week');
            $hours->execute([$id]);
            $bookings = $this->db->prepare("SELECT b.booking_id, b.start_time, b.end_time, b.status,
                u.email AS customer_email FROM bookings b JOIN users u ON u.user_id=b.user_id
                WHERE b.court_id=? AND b.end_time > NOW() AND b.status IN ('pending','confirmed','checked_in')
                AND (b.status <> 'pending' OR (b.expires_at IS NOT NULL AND b.expires_at > NOW()))
                ORDER BY b.start_time ASC LIMIT 20");
            $bookings->execute([$id]);
            $this->reply(200, true, 'Chi tiết sân.', [
                'court' => $court,
                'operating_hours' => $hours->fetchAll(PDO::FETCH_ASSOC),
                'upcoming_bookings' => $bookings->fetchAll(PDO::FETCH_ASSOC),
            ]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // POST /api/admin/courts
    public function store(): void
    {
        $this->checkCsrf();
        $data = $this->input();
        $court = $this->courtPayload($data);
        try {
            $this->db->beginTransaction();
            $owner = $this->ownerId($data['owner_user_id'] ?? null);
            $stmt = $this->db->prepare('INSERT INTO courts (owner_user_id, court_name, court_type, address_line,
                district, province, latitude, longitude, image_url, description, price_per_hour, status)
                VALUES (:owner_user_id, :court_name, :court_type, :address_line, :district, :province,
                :latitude, :longitude, :image_url, :description, :price_per_hour, :status)');
            $stmt->execute(array_merge($court, [
                'owner_user_id' => $owner,
                'status' => 'active',
            ]));
            $id = (int)$this->db->lastInsertId();
            // Không có lịch mở cửa sẽ không hiện slot cho khách, nên tạo lịch mặc định 7 ngày.
            $hours = $this->db->prepare("INSERT INTO court_operating_hours
                (court_id, day_of_week, opens_at, closes_at, is_closed) VALUES (?, ?, '06:00:00', '22:00:00', 0)");
            for ($day = 0; $day <= 6; $day++) $hours->execute([$id, $day]);
            $this->db->commit();
            $this->reply(201, true, 'Tạo sân thành công. Lịch mặc định 06:00–22:00 cả tuần.', ['court_id' => $id]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // PUT /api/admin/courts/{identifier}
    public function update(): void
    {
        $this->checkCsrf();
        $id = $this->routeId();
        $court = $this->courtPayload($this->input());
        try {
            $this->exists($id);
            $stmt = $this->db->prepare('UPDATE courts SET court_name=:court_name,
                court_type=:court_type, address_line=:address_line, district=:district,
                province=:province, latitude=:latitude, longitude=:longitude, image_url=:image_url,
                description=:description, price_per_hour=:price_per_hour WHERE court_id=:id');
            $stmt->execute(array_merge($court, ['id' => $id]));
            $this->reply(200, true, 'Đã cập nhật thông tin sân. Đơn đặt cũ giữ nguyên giá thanh toán.', ['court_id' => $id]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // PUT /api/admin/courts/{identifier}/owner - giữ URL API cũ, tăng kiểm tra an toàn.
    public function assignOwner(): void
    {
        $this->checkCsrf();
        $id = $this->routeId();
        $data = $this->input();
        if (!array_key_exists('owner_user_id', $data)) $this->fail('Thiếu owner_user_id.');
        try {
            $owner = $this->ownerId($data['owner_user_id']);
            $this->exists($id);
            $stmt = $this->db->prepare('UPDATE courts SET owner_user_id=? WHERE court_id=?');
            $stmt->execute([$owner, $id]);
            $this->reply(200, true, $owner === null ? 'Đã bỏ phân công chủ sân.' : 'Đã phân công chủ sân.', [
                'court_id' => $id, 'owner_user_id' => $owner,
            ]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // PATCH /api/admin/courts/{identifier}/status
    public function updateStatus(): void
    {
        $this->checkCsrf();
        $id = $this->routeId();
        $data = $this->input();
        $status = $data['status'] ?? null;
        if (!in_array($status, ['active','inactive'], true)) $this->fail('Trạng thái sân không hợp lệ.');
        try {
            $this->db->beginTransaction();
            $court = $this->exists($id, true);
            $future = $this->futureBookings($id);
            if ($status === 'inactive' && $court['status'] !== 'inactive' && $future > 0
                && ($data['acknowledge_existing_bookings'] ?? false) !== true) {
                $this->db->rollBack();
                $this->reply(409, false,
                    "Sân còn $future lượt đặt đang hiệu lực. Các lượt này KHÔNG bị hủy khi ngừng sân. Hãy xác nhận tiếp tục.",
                    ['upcoming_bookings' => $future, 'requires_confirmation' => true]);
            }
            $stmt = $this->db->prepare('UPDATE courts SET status=? WHERE court_id=?');
            $stmt->execute([$status, $id]);
            $this->db->commit();
            $this->reply(200, true, $status === 'active' ? 'Đã mở bán sân.' : 'Đã tạm ngừng nhận đặt sân mới.', [
                'court_id' => $id, 'status' => $status, 'existing_bookings' => $future,
            ]);
        } catch (Throwable $e) { $this->safeError($e); }
    }

    // PUT /api/admin/courts/{identifier}/hours - từ chối lịch làm lệch các booking còn hiệu lực.
    public function updateHours(): void
    {
        $this->checkCsrf();
        $id = $this->routeId();
        $data = $this->input();
        $input = $data['operating_hours'] ?? null;
        if (!is_array($input) || count($input) !== 7) $this->fail('Cần nhập đủ 7 ngày hoạt động.');
        $hours = [];
        foreach ($input as $entry) {
            if (!is_array($entry)) $this->fail('Lịch hoạt động không hợp lệ.');
            $day = filter_var($entry['day_of_week'] ?? null, FILTER_VALIDATE_INT,
                ['options' => ['min_range' => 0, 'max_range' => 6]]);
            if ($day === false || isset($hours[$day])) $this->fail('Ngày trong tuần bị trùng hoặc không hợp lệ.');
            $closed = in_array($entry['is_closed'] ?? false, [true, 1, '1'], true);
            $open = (string)($entry['opens_at'] ?? '');
            $close = (string)($entry['closes_at'] ?? '');
            if (!$closed && (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/D', $open)
                || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/D', $close)
                || substr($close, 0, 5) <= substr($open, 0, 5))) {
                $this->fail('Giờ mở/đóng phải có dạng HH:MM và giờ đóng lớn hơn giờ mở.');
            }
            $hours[$day] = ['day_of_week' => $day, 'is_closed' => $closed,
                'opens_at' => $closed ? null : substr($open, 0, 5) . ':00', 'closes_at' => $closed ? null : substr($close, 0, 5) . ':00'];
        }
        if (count($hours) !== 7) $this->fail('Lịch cần đủ Chủ nhật đến Thứ bảy.');
        try {
            $this->db->beginTransaction();
            $this->exists($id, true); // Bảo vệ đồng thời với luồng createBooking đang khóa court.
            $stmt = $this->db->prepare("SELECT booking_id, start_time, end_time FROM bookings
                WHERE court_id=? AND end_time > NOW() AND status IN ('pending','confirmed','checked_in')
                AND (status <> 'pending' OR (expires_at IS NOT NULL AND expires_at > NOW()))
                FOR UPDATE");
            $stmt->execute([$id]);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $booking) {
                $timestamp = strtotime($booking['start_time']);
                $day = (int)date('w', $timestamp);
                $schedule = $hours[$day];
                $startClock = date('H:i:s', $timestamp);
                $endClock = date('H:i:s', strtotime($booking['end_time']));
                if ($schedule['is_closed'] || $startClock < $schedule['opens_at']
                    || $endClock > $schedule['closes_at']
                    || date('Y-m-d', $timestamp) !== date('Y-m-d', strtotime($booking['end_time']))) {
                    $this->db->rollBack();
                    $this->reply(409, false,
                        'Lịch mới xung đột với lượt đặt sân #' . (int)$booking['booking_id'] . '. Hãy giữ khung giờ đã đặt hoặc xử lý booking trước.');
                }
            }
            $upsert = $this->db->prepare('INSERT INTO court_operating_hours
                (court_id, day_of_week, opens_at, closes_at, is_closed) VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE opens_at=VALUES(opens_at), closes_at=VALUES(closes_at), is_closed=VALUES(is_closed)');
            for ($day = 0; $day <= 6; $day++) {
                $row = $hours[$day];
                $upsert->execute([$id, $day, $row['opens_at'], $row['closes_at'], $row['is_closed'] ? 1 : 0]);
            }
            $this->db->commit();
            $this->reply(200, true, 'Đã cập nhật lịch hoạt động của sân.', ['court_id' => $id]);
        } catch (Throwable $e) { $this->safeError($e); }
    }
}
