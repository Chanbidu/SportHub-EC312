<?php

declare(strict_types=1);

/**
 * ZoSan - E-Commerce Reference Features Controller
 *
 * Cung cấp các API bổ trợ bán hàng O2O (tham chiếu 1:1 từ ShopVNB,
 * BongBan.vn, Decathlon, FPT Shop, Tmall/JD, Dewu/Poizon):
 *  - GET  /api/products/filters               (Danh mục & thương hiệu động + điểm O2O)
 *  - GET  /api/products/{identifier}/reviews  (Danh sách & thống kê đánh giá SP)
 *  - POST /api/products/{identifier}/reviews  (Gửi đánh giá sản phẩm)
 *  - GET  /api/shipping-methods               (Gói vận chuyển & điểm Click & Collect O2O)
 *  - GET  /api/coupons/available              (Kho Voucher đang hoạt động)
 *  - GET  /api/addresses                      (Sổ địa chỉ giao hàng của user)
 *  - POST /api/addresses                      (Thêm địa chỉ giao hàng)
 *  - DELETE /api/addresses/{identifier}       (Xóa địa chỉ giao hàng)
 *  - GET  /api/orders/track                   (Tra cứu đơn hàng nhanh bằng Mã đơn + SĐT)
 *  - GET  /api/orders/{identifier}/return-requests (Danh sách yêu cầu đổi trả/bảo hành)
 *  - POST /api/orders/{identifier}/return-request  (Tạo yêu cầu đổi trả/bảo hành)
 */

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';

class EcommerceFeatureController
{
    public const FREE_SHIPPING_THRESHOLD = 1000000.0;

    private PDO $pdo;

    public function __construct()
    {
        try {
            if (class_exists('Database')) {
                $db = new Database();
                $this->pdo = $db->getConnection();
                return;
            }
            global $pdo;
            if ($pdo instanceof PDO) {
                $this->pdo = $pdo;
                return;
            }
        } catch (Throwable $e) {
            error_log('[ZoSan EcommerceFeatureController::__construct] ' . $e->getMessage());
        }
        $this->send(500, false, 'Không thể kết nối cơ sở dữ liệu.');
    }

    private function send(int $statusCode, bool $success, string $message, mixed $data = null): void
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data'    => $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    private function requireUserId(): int
    {
        $user = requireAuth();
        return (int)$user['user_id'];
    }

    private function readJson(): array
    {
        $raw = file_get_contents('php://input');
        $decoded = json_decode($raw ?: '', true);
        return is_array($decoded) ? $decoded : [];
    }

    private function resolveProductId(string $identifier): ?int
    {
        $identifier = trim($identifier);
        if ($identifier === '') {
            return null;
        }
        if (ctype_digit($identifier)) {
            $stmt = $this->pdo->prepare('SELECT product_id FROM products WHERE product_id = ? LIMIT 1');
            $stmt->execute([(int)$identifier]);
            $id = $stmt->fetchColumn();
            if ($id) return (int)$id;
        }
        $stmt = $this->pdo->prepare('SELECT product_id FROM products WHERE product_slug = ? LIMIT 1');
        $stmt->execute([$identifier]);
        $id = $stmt->fetchColumn();
        return $id ? (int)$id : null;
    }

    /* ============================================================
       1. DYNAMIC PRODUCT FILTERS (CATEGORIES, BRANDS, PICKUP LOCATIONS)
       ============================================================ */

    public function productFilters(): void
    {
        try {
            $catStmt = $this->pdo->query("
                SELECT
                    c.category_id,
                    c.parent_category_id,
                    c.category_name,
                    c.category_slug,
                    c.sort_order,
                    COUNT(CASE WHEN p.status = 'active' THEN p.product_id END) AS product_count
                FROM categories c
                LEFT JOIN products p ON p.category_id = c.category_id
                WHERE c.is_active = 1
                GROUP BY c.category_id
                ORDER BY c.sort_order ASC, c.category_name ASC
            ");
            $categories = $catStmt->fetchAll(PDO::FETCH_ASSOC);

            $brandStmt = $this->pdo->query("
                SELECT
                    b.brand_id,
                    b.brand_name,
                    b.brand_slug,
                    b.logo_url,
                    COUNT(CASE WHEN p.status = 'active' THEN p.product_id END) AS product_count
                FROM brands b
                LEFT JOIN products p ON p.brand_id = b.brand_id
                WHERE b.is_active = 1
                GROUP BY b.brand_id
                ORDER BY product_count DESC, b.brand_name ASC
            ");
            $brands = $brandStmt->fetchAll(PDO::FETCH_ASSOC);

            $locStmt = $this->pdo->query("
                SELECT location_id, location_code, location_name, address
                FROM inventory_locations
                WHERE is_active = 1
                ORDER BY location_id ASC
            ");
            $locations = $locStmt->fetchAll(PDO::FETCH_ASSOC);

            $this->send(200, true, 'Tải bộ lọc thành công.', [
                'categories'       => $categories,
                'brands'           => $brands,
                'pickup_locations' => $locations,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan productFilters] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh mục bộ lọc.');
        }
    }

    /* ============================================================
       2. PRODUCT REVIEWS (GET / POST)
       ============================================================ */

    public function listProductReviews(): void
    {
        $identifier = (string)($GLOBALS['route_params']['identifier'] ?? '');
        $productId = $this->resolveProductId($identifier);
        if (!$productId) {
            $this->send(404, false, 'Không tìm thấy sản phẩm.');
        }

        try {
            $stmt = $this->pdo->prepare("
                SELECT
                    r.review_id,
                    r.product_id,
                    r.rating,
                    r.review_title,
                    r.review_content,
                    r.is_verified_purchase,
                    r.created_at,
                    COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                        SUBSTRING_INDEX(u.email, '@', 1),
                        'Khách hàng ZoSan'
                    ) AS author_name,
                    u.avatar_url AS author_avatar
                FROM product_reviews r
                LEFT JOIN users u ON u.user_id = r.user_id
                WHERE r.product_id = ?
                  AND r.review_status = 'approved'
                ORDER BY r.created_at DESC
                LIMIT 50
            ");
            $stmt->execute([$productId]);
            $reviews = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $aggStmt = $this->pdo->prepare("
                SELECT
                    COUNT(*) AS total_reviews,
                    COALESCE(ROUND(AVG(rating), 2), 0) AS average_rating,
                    SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS star5,
                    SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) AS star4,
                    SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) AS star3,
                    SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) AS star2,
                    SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS star1
                FROM product_reviews
                WHERE product_id = ?
                  AND review_status = 'approved'
            ");
            $aggStmt->execute([$productId]);
            $agg = $aggStmt->fetch(PDO::FETCH_ASSOC) ?: [];
            $count = (int)($agg['total_reviews'] ?? 0);
            $avg = $count > 0 ? (float)($agg['average_rating'] ?? 0) : 0.0;
            $dist = [
                5 => (int)($agg['star5'] ?? 0),
                4 => (int)($agg['star4'] ?? 0),
                3 => (int)($agg['star3'] ?? 0),
                2 => (int)($agg['star2'] ?? 0),
                1 => (int)($agg['star1'] ?? 0),
            ];

            $this->send(200, true, 'Tải đánh giá thành công.', [
                'summary' => [
                    'average_rating' => $avg,
                    'total_reviews'  => $count,
                    'distribution'   => $dist,
                ],
                'reviews' => $reviews,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan listProductReviews] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải đánh giá sản phẩm.');
        }
    }

    public function createProductReview(): void
    {
        $userId = $this->requireUserId();
        $identifier = (string)($GLOBALS['route_params']['identifier'] ?? '');
        $productId = $this->resolveProductId($identifier);
        if (!$productId) {
            $this->send(404, false, 'Không tìm thấy sản phẩm.');
        }

        $body = $this->readJson();
        $rating = (int)($body['rating'] ?? 0);
        $title = trim((string)($body['review_title'] ?? ''));
        $content = trim((string)($body['review_content'] ?? ''));

        if ($rating < 1 || $rating > 5) {
            $this->send(400, false, 'Vui lòng chọn số sao từ 1 đến 5.');
        }
        if (mb_strlen($content) < 5) {
            $this->send(400, false, 'Nội dung đánh giá cần tối thiểu 5 ký tự.');
        }
        if (mb_strlen($title) > 255) {
            $title = mb_substr($title, 0, 255);
        }

        try {
            if (mb_strlen($content) > 2000) {
                $this->send(400, false, 'Nội dung đánh giá tối đa 2000 ký tự.');
            }

            // Tìm đơn hàng đã mua sản phẩm này nhưng chưa được đánh giá
            $verifiedStmt = $this->pdo->prepare("
                SELECT oi.order_item_id
                FROM order_items oi
                INNER JOIN orders o ON o.order_id = oi.order_id
                LEFT JOIN product_reviews pr ON pr.order_item_id = oi.order_item_id
                WHERE o.user_id = ?
                  AND oi.product_id = ?
                  AND o.status IN ('delivered', 'completed')
                  AND pr.review_id IS NULL
                ORDER BY oi.order_item_id DESC
                LIMIT 1
            ");
            $verifiedStmt->execute([$userId, $productId]);
            $orderItemId = $verifiedStmt->fetchColumn();
            $isVerified = $orderItemId ? 1 : 0;

            if (!$orderItemId) {
                $dupStmt = $this->pdo->prepare("
                    SELECT review_id FROM product_reviews
                    WHERE product_id = ? AND user_id = ?
                    LIMIT 1
                ");
                $dupStmt->execute([$productId, $userId]);
                if ($dupStmt->fetchColumn()) {
                    $this->send(409, false, 'Bạn đã gửi đánh giá cho sản phẩm này rồi.');
                }
            }

            $this->pdo->beginTransaction();
            $insertStmt = $this->pdo->prepare("
                INSERT INTO product_reviews (
                    product_id, user_id, order_item_id, rating,
                    review_title, review_content, review_status, is_verified_purchase
                ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?)
            ");
            $insertStmt->execute([
                $productId,
                $userId,
                $orderItemId ? (int)$orderItemId : null,
                $rating,
                $title !== '' ? $title : null,
                $content,
                $isVerified,
            ]);
            $reviewId = (int)$this->pdo->lastInsertId();

            // Cập nhật lại rating_average & review_count trên bảng products
            $aggStmt = $this->pdo->prepare("
                UPDATE products p
                SET
                    p.rating_average = (
                        SELECT COALESCE(ROUND(AVG(r.rating), 2), 0)
                        FROM product_reviews r
                        WHERE r.product_id = p.product_id AND r.review_status = 'approved'
                    ),
                    p.review_count = (
                        SELECT COUNT(*)
                        FROM product_reviews r
                        WHERE r.product_id = p.product_id AND r.review_status = 'approved'
                    )
                WHERE p.product_id = ?
            ");
            $aggStmt->execute([$productId]);
            $this->pdo->commit();

            $this->send(201, true, 'Cảm ơn bạn đã gửi đánh giá!', [
                'review_id'            => $reviewId,
                'is_verified_purchase' => (bool)$isVerified,
            ]);
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            error_log('[ZoSan createProductReview] ' . $e->getMessage());
            $this->send(500, false, 'Không thể gửi đánh giá lúc này.');
        }
    }

    /* ============================================================
       3. SHIPPING METHODS & O2O PICKUP LOCATIONS
       ============================================================ */

    public function shippingMethods(): void
    {
        try {
            $stmt = $this->pdo->query("
                SELECT
                    shipping_method_id,
                    method_code,
                    method_name,
                    description,
                    provider_name,
                    base_fee,
                    estimated_days_min,
                    estimated_days_max
                FROM shipping_methods
                WHERE is_active = 1
                ORDER BY shipping_method_id ASC
            ");
            $methods = $stmt->fetchAll(PDO::FETCH_ASSOC);

            if (empty($methods)) {
                $methods = [
                    [
                        'shipping_method_id' => 1,
                        'method_code'        => 'standard',
                        'method_name'        => 'Giao hàng tiêu chuẩn',
                        'description'        => 'Giao toàn quốc 2–4 ngày. Miễn phí cho đơn từ 1.000.000đ.',
                        'provider_name'      => 'GHN / GHTK',
                        'base_fee'           => '30000.00',
                        'estimated_days_min' => 2,
                        'estimated_days_max' => 4,
                    ],
                    [
                        'shipping_method_id' => 2,
                        'method_code'        => 'express_24h',
                        'method_name'        => 'Giao hàng nhanh 24H',
                        'description'        => 'Ưu tiên giao trong 24 giờ tại khu vực nội thành.',
                        'provider_name'      => 'ZoSan Express',
                        'base_fee'           => '45000.00',
                        'estimated_days_min' => 1,
                        'estimated_days_max' => 1,
                    ],
                    [
                        'shipping_method_id' => 3,
                        'method_code'        => 'instant_2h',
                        'method_name'        => 'Giao hỏa tốc 2H nội thành',
                        'description'        => 'Nhận hàng siêu tốc trong 2 giờ (hỗ trợ đan vợt trước khi giao).',
                        'provider_name'      => 'GrabExpress / Ahamove',
                        'base_fee'           => '65000.00',
                        'estimated_days_min' => 0,
                        'estimated_days_max' => 1,
                    ],
                    [
                        'shipping_method_id' => 4,
                        'method_code'        => 'store_pickup',
                        'method_name'        => 'Nhận tại Cửa hàng / Cụm sân ZoSan (O2O)',
                        'description'        => 'Miễn phí 0đ — Giữ hàng sẵn sau 30 phút – 2 giờ.',
                        'provider_name'      => 'ZoSan O2O Store',
                        'base_fee'           => '0.00',
                        'estimated_days_min' => 0,
                        'estimated_days_max' => 1,
                    ],
                ];
            }

            $locStmt = $this->pdo->query("
                SELECT location_id, location_code, location_name, address
                FROM inventory_locations
                WHERE is_active = 1
                ORDER BY location_id ASC
            ");
            $pickupLocations = $locStmt->fetchAll(PDO::FETCH_ASSOC);

            $this->send(200, true, 'Tải phương thức giao nhận thành công.', [
                'free_shipping_threshold' => self::FREE_SHIPPING_THRESHOLD,
                'shipping_methods'        => $methods,
                'pickup_locations'        => $pickupLocations,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan shippingMethods] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh sách vận chuyển.');
        }
    }

    /* ============================================================
       4. AVAILABLE COUPONS (VOUCHER CENTER)
       ============================================================ */

    public function availableCoupons(): void
    {
        try {
            $now = date('Y-m-d H:i:s');
            $stmt = $this->pdo->prepare("
                SELECT
                    coupon_id,
                    code,
                    coupon_name,
                    description,
                    discount_type,
                    discount_value,
                    maximum_discount,
                    minimum_order_amount,
                    usage_limit,
                    used_count,
                    expires_at
                FROM coupons
                WHERE is_active = 1
                  AND (starts_at IS NULL OR starts_at <= ?)
                  AND (expires_at IS NULL OR expires_at >= ?)
                  AND (usage_limit IS NULL OR used_count < usage_limit)
                ORDER BY minimum_order_amount ASC, coupon_id DESC
                LIMIT 20
            ");
            $stmt->execute([$now, $now]);
            $coupons = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $this->send(200, true, 'Tải kho voucher thành công.', [
                'coupons' => $coupons,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan availableCoupons] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh sách mã giảm giá.');
        }
    }

    /* ============================================================
       5. USER ADDRESSES BOOK
       ============================================================ */

    public function listAddresses(): void
    {
        $userId = $this->requireUserId();
        try {
            $stmt = $this->pdo->prepare("
                SELECT
                    address_id, recipient_name, phone_number,
                    address_line, ward, district, province,
                    address_label, is_default
                FROM user_addresses
                WHERE user_id = ?
                ORDER BY is_default DESC, address_id DESC
            ");
            $stmt->execute([$userId]);
            $this->send(200, true, 'Tải sổ địa chỉ thành công.', [
                'addresses' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan listAddresses] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải sổ địa chỉ.');
        }
    }

    public function createAddress(): void
    {
        $userId = $this->requireUserId();
        $body = $this->readJson();

        $recipient = trim((string)($body['recipient_name'] ?? ''));
        $phone = trim((string)($body['phone_number'] ?? $body['phone'] ?? ''));
        $line = trim((string)($body['address_line'] ?? ''));
        $ward = trim((string)($body['ward'] ?? ''));
        $district = trim((string)($body['district'] ?? ''));
        $province = trim((string)($body['province'] ?? ''));
        $label = trim((string)($body['address_label'] ?? 'Nhà riêng'));
        $isDefault = !empty($body['is_default']) ? 1 : 0;

        if ($recipient === '' || $phone === '' || $line === '' || $province === '') {
            $this->send(400, false, 'Vui lòng điền đầy đủ họ tên, số điện thoại, địa chỉ và tỉnh/thành phố.');
        }
        if (mb_strlen($recipient) > 150 || strlen($phone) > 20 || mb_strlen($line) > 255 || mb_strlen($province) > 100) {
            $this->send(400, false, 'Thông tin địa chỉ vượt quá độ dài cho phép.');
        }

        try {
            $this->pdo->beginTransaction();
            if ($isDefault) {
                $reset = $this->pdo->prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?');
                $reset->execute([$userId]);
            }

            $stmt = $this->pdo->prepare("
                INSERT INTO user_addresses (
                    user_id, recipient_name, phone_number,
                    address_line, ward, district, province,
                    address_label, is_default
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $userId, $recipient, $phone, $line,
                $ward !== '' ? mb_substr($ward, 0, 100) : null,
                $district !== '' ? mb_substr($district, 0, 100) : null,
                $province,
                $label !== '' ? mb_substr($label, 0, 50) : 'Nhà riêng',
                $isDefault,
            ]);
            $newId = (int)$this->pdo->lastInsertId();
            $this->pdo->commit();

            $this->send(201, true, 'Đã lưu địa chỉ giao hàng.', [
                'address_id' => $newId,
            ]);
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            error_log('[ZoSan createAddress] ' . $e->getMessage());
            $this->send(500, false, 'Không thể lưu địa chỉ.');
        }
    }

    public function deleteAddress(): void
    {
        $userId = $this->requireUserId();
        $addressId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($addressId <= 0) {
            $this->send(400, false, 'Mã địa chỉ không hợp lệ.');
        }

        try {
            $stmt = $this->pdo->prepare('DELETE FROM user_addresses WHERE address_id = ? AND user_id = ?');
            $stmt->execute([$addressId, $userId]);
            if ($stmt->rowCount() === 0) {
                $this->send(404, false, 'Không tìm thấy địa chỉ cần xóa.');
            }
            $this->send(200, true, 'Đã xóa địa chỉ.');
        } catch (Throwable $e) {
            error_log('[ZoSan deleteAddress] ' . $e->getMessage());
            $this->send(500, false, 'Không thể xóa địa chỉ.');
        }
    }

    /* ============================================================
       6. PUBLIC ORDER TRACKING (FPT SHOP / SHOPVNB STYLE)
       ============================================================ */

    public function trackOrder(): void
    {
        $orderNumber = ltrim(trim((string)($_GET['order_number'] ?? '')), '#');
        $phone = preg_replace('/\D+/', '', (string)($_GET['phone'] ?? ''));

        if ($orderNumber === '' || strlen($phone) < 8) {
            $this->send(400, false, 'Vui lòng nhập đầy đủ Mã đơn hàng (hoặc Mã vận đơn) và Số điện thoại đặt hàng.');
        }

        try {
            $stmt = $this->pdo->prepare("
                SELECT
                    o.order_id, o.order_number, o.status, o.payment_status, o.payment_method,
                    o.subtotal_amount, o.discount_amount, o.shipping_fee, o.total_amount,
                    o.shipping_recipient_name, o.shipping_phone, o.shipping_province,
                    o.notes, o.created_at, o.updated_at
                FROM orders o
                LEFT JOIN shipments s ON s.order_id = o.order_id
                WHERE o.order_number = ? OR s.tracking_number = ?
                LIMIT 1
            ");
            $stmt->execute([$orderNumber, $orderNumber]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);

            $storedPhone = preg_replace('/\D+/', '', (string)($order['shipping_phone'] ?? ''));
            $cmpLen = min(8, strlen($storedPhone), strlen($phone));
            if (!$order || $storedPhone === '' || $cmpLen < 6 || substr($storedPhone, -$cmpLen) !== substr($phone, -$cmpLen)) {
                $this->send(404, false, 'Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại đã nhập.');
            }

            // Lấy danh sách sản phẩm rút gọn
            $itemStmt = $this->pdo->prepare("
                SELECT order_item_id, product_name, variant_name, quantity, unit_price, total_amount
                FROM order_items
                WHERE order_id = ?
            ");
            $itemStmt->execute([(int)$order['order_id']]);
            $items = $itemStmt->fetchAll(PDO::FETCH_ASSOC);

            // Lấy thông tin vận đơn & timeline
            $shipment = null;
            $events = [];
            $shipStmt = $this->pdo->prepare("
                SELECT
                    s.shipment_id, s.tracking_number, s.carrier_name,
                    s.shipping_fee, s.status, s.shipped_at, s.delivered_at,
                    sm.method_code, sm.method_name, sm.estimated_days_min, sm.estimated_days_max
                FROM shipments s
                LEFT JOIN shipping_methods sm ON sm.shipping_method_id = s.shipping_method_id
                WHERE s.order_id = ?
                ORDER BY s.shipment_id DESC
                LIMIT 1
            ");
            $shipStmt->execute([(int)$order['order_id']]);
            $shipment = $shipStmt->fetch(PDO::FETCH_ASSOC) ?: null;

            if ($shipment) {
                $evStmt = $this->pdo->prepare("
                    SELECT tracking_event_id, status, description, location, event_time
                    FROM shipment_tracking_events
                    WHERE shipment_id = ?
                    ORDER BY event_time DESC, tracking_event_id DESC
                ");
                $evStmt->execute([(int)$shipment['shipment_id']]);
                $events = $evStmt->fetchAll(PDO::FETCH_ASSOC);
            }

            // Ẩn bớt số điện thoại để bảo vệ quyền riêng tư khi tra cứu công khai
            $maskedPhone = strlen($storedPhone) >= 6
                ? substr($storedPhone, 0, 3) . '****' . substr($storedPhone, -3)
                : '****';

            $this->send(200, true, 'Tra cứu đơn hàng thành công.', [
                'order' => [
                    'order_id'                => (int)$order['order_id'],
                    'order_number'            => $order['order_number'],
                    'status'                  => $order['status'],
                    'payment_status'          => $order['payment_status'],
                    'payment_method'          => $order['payment_method'],
                    'subtotal_amount'         => (float)$order['subtotal_amount'],
                    'discount_amount'         => (float)$order['discount_amount'],
                    'shipping_fee'            => (float)$order['shipping_fee'],
                    'total_amount'            => (float)$order['total_amount'],
                    'shipping_recipient_name' => $order['shipping_recipient_name'],
                    'shipping_phone_masked'   => $maskedPhone,
                    'shipping_province'       => $order['shipping_province'],
                    'created_at'              => $order['created_at'],
                    'items'                   => $items,
                    'shipment'                => $shipment,
                    'tracking_events'         => $events,
                ],
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan trackOrder] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tra cứu đơn hàng lúc này.');
        }
    }

    /* ============================================================
       7. RETURN / EXCHANGE / WARRANTY REQUESTS
       ============================================================ */

    public function listReturnRequests(): void
    {
        $userId = $this->requireUserId();
        $orderId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($orderId <= 0) {
            $this->send(400, false, 'Mã đơn hàng không hợp lệ.');
        }

        try {
            $stmt = $this->pdo->prepare("
                SELECT return_request_id, order_id, request_type, reason_code, reason_description,
                       status, refund_amount, refund_channel, bank_name, bank_account_number, bank_account_holder,
                       refund_reference, gateway_response_code, customer_confirm_status, customer_confirm_note, customer_confirmed_at,
                       admin_note, processed_at, requested_at, requested_at AS created_at
                FROM return_requests
                WHERE order_id = ? AND user_id = ?
                ORDER BY requested_at DESC
            ");
            $stmt->execute([$orderId, $userId]);
            $this->send(200, true, 'Tải yêu cầu đổi trả thành công.', [
                'return_requests' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan listReturnRequests] ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh sách đổi trả.');
        }
    }

    public function createReturnRequest(): void
    {
        $userId = $this->requireUserId();
        $orderId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($orderId <= 0) {
            $this->send(400, false, 'Mã đơn hàng không hợp lệ.');
        }

        $body = $this->readJson();
        $requestType = strtolower(trim((string)($body['request_type'] ?? 'exchange')));
        $reasonCode = trim((string)($body['reason_code'] ?? 'other'));
        $reasonDesc = trim((string)($body['reason_description'] ?? ''));
        $refundChannel = strtolower(trim((string)($body['refund_channel'] ?? '')));
        $bankName = trim((string)($body['bank_name'] ?? ''));
        $bankAccount = trim((string)($body['bank_account_number'] ?? ''));
        $bankHolder = trim((string)($body['bank_account_holder'] ?? ''));

        if (!in_array($requestType, ['return', 'exchange', 'refund'], true)) {
            $this->send(400, false, 'Loại yêu cầu không hợp lệ (return, exchange, refund).');
        }
        if ($reasonCode === '' || mb_strlen($reasonCode) > 100) {
            $this->send(400, false, 'Mã lý do đổi trả không hợp lệ (tối đa 100 ký tự).');
        }
        if (mb_strlen($reasonDesc) < 10 || mb_strlen($reasonDesc) > 2000) {
            $this->send(400, false, 'Vui lòng mô tả lý do đổi trả/hoàn tiền từ 10 đến 2000 ký tự.');
        }
        if ($refundChannel !== '' && !in_array($refundChannel, ['vnpay', 'bank_transfer', 'cash'], true)) {
            $this->send(422, false, 'Kênh nhận tiền hoàn không hợp lệ.');
        }
        if ($refundChannel === 'bank_transfer') {
            if ($bankName === '' || $bankAccount === '' || $bankHolder === '') {
                $this->send(422, false, 'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Tên chủ tài khoản.');
            }
            if (mb_strlen($bankName) > 120 || mb_strlen($bankAccount) > 64 || mb_strlen($bankHolder) > 120) {
                $this->send(422, false, 'Thông tin tài khoản ngân hàng quá dài.');
            }
        }

        try {
            $check = $this->pdo->prepare('SELECT order_id, order_number, order_type, status, payment_status, payment_method FROM orders WHERE order_id = ? AND user_id = ? LIMIT 1');
            $check->execute([$orderId, $userId]);
            $order = $check->fetch(PDO::FETCH_ASSOC);

            if (!$order) {
                $this->send(404, false, 'Không tìm thấy đơn hàng của bạn.');
            }
            if ((string)($order['order_type'] ?? 'product') !== 'product') {
                $this->send(400, false, 'Chỉ hỗ trợ yêu cầu đổi trả/hoàn tiền cho đơn mua sản phẩm.');
            }

            $orderStatus = (string)$order['status'];
            $payStatus = (string)($order['payment_status'] ?? '');
            $isPaid = in_array($payStatus, ['paid', 'partially_refunded'], true);
            $unshippedStatuses = ['pending', 'confirmed', 'processing', 'packing'];
            $postShipStatuses = ['shipping', 'delivered', 'completed'];

            if (in_array($orderStatus, $unshippedStatuses, true)) {
                if ($requestType !== 'refund' || !$isPaid) {
                    $this->send(400, false, 'Đơn hàng chưa giao chỉ hỗ trợ gửi yêu cầu hủy & hoàn tiền khi đã thanh toán.');
                }
            } elseif (!in_array($orderStatus, $postShipStatuses, true)) {
                $this->send(400, false, 'Trạng thái đơn hàng hiện tại không hỗ trợ gửi yêu cầu đổi trả/hoàn tiền.');
            }

            if ($requestType === 'refund') {
                if ($payStatus === 'refunded') {
                    $this->send(409, false, 'Đơn hàng này đã được hoàn tiền toàn bộ.');
                }
                if (!$isPaid) {
                    $this->send(400, false, 'Chỉ hỗ trợ yêu cầu hoàn tiền cho đơn hàng đã thanh toán.');
                }
            }
            if ($refundChannel === 'vnpay' && (string)($order['payment_method'] ?? '') !== 'vnpay') {
                $this->send(422, false, 'Chỉ đơn thanh toán qua VNPay mới chọn hoàn về cổng VNPay.');
            }

            $dupCheck = $this->pdo->prepare("
                SELECT return_request_id
                FROM return_requests
                WHERE order_id = ? AND user_id = ?
                  AND status IN ('pending', 'needs_info', 'approved', 'shipping_back', 'received', 'processing')
                LIMIT 1
            ");
            $dupCheck->execute([$orderId, $userId]);
            if ($dupCheck->fetchColumn()) {
                $this->send(409, false, 'Đơn hàng này đang có một yêu cầu đổi trả/hoàn tiền chờ xử lý.');
            }

            $stmt = $this->pdo->prepare("
                INSERT INTO return_requests (
                    order_id, user_id, request_type, reason_code, reason_description,
                    refund_channel, bank_name, bank_account_number, bank_account_holder
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $orderId,
                $userId,
                $requestType,
                $reasonCode,
                $reasonDesc,
                $refundChannel !== '' ? $refundChannel : null,
                $bankName !== '' ? $bankName : null,
                $bankAccount !== '' ? $bankAccount : null,
                $bankHolder !== '' ? $bankHolder : null,
            ]);
            $returnRequestId = (int)$this->pdo->lastInsertId();

            require_once __DIR__ . '/../services/NotificationService.php';
            $orderNo = (string)($order['order_number'] ?? $orderId);
            $typeText = $requestType === 'refund' ? 'hoàn tiền' : ($requestType === 'return' ? 'trả hàng' : 'đổi hàng');
            NotificationService::notifyAdmins(
                $this->pdo,
                'return',
                "Yêu cầu {$typeText} mới cho đơn #{$orderNo}",
                "Khách hàng vừa gửi yêu cầu {$typeText} #{$returnRequestId} cho đơn hàng #{$orderNo}. Vui lòng kiểm duyệt tại mục Đổi trả & Hoàn tiền.",
                '/admin/returns',
                'return_request',
                $returnRequestId
            );

            $this->send(201, true, 'Đã gửi yêu cầu thành công. Admin SportHub sẽ kiểm duyệt và phản hồi sớm nhất.', [
                'return_request_id' => $returnRequestId,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan createReturnRequest] ' . $e->getMessage());
            $this->send(500, false, 'Không thể gửi yêu cầu đổi trả/hoàn tiền lúc này.');
        }
    }

    public function resubmitReturnRequest(): void
    {
        $userId = $this->requireUserId();
        $returnId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($returnId <= 0) {
            $this->send(400, false, 'Mã yêu cầu không hợp lệ.');
        }

        $body = $this->readJson();
        $reasonDesc = trim((string)($body['reason_description'] ?? ''));
        $refundChannel = strtolower(trim((string)($body['refund_channel'] ?? 'bank_transfer')));
        $bankName = trim((string)($body['bank_name'] ?? ''));
        $bankAccount = trim((string)($body['bank_account_number'] ?? ''));
        $bankHolder = trim((string)($body['bank_account_holder'] ?? ''));

        if (mb_strlen($reasonDesc) < 5 || mb_strlen($reasonDesc) > 2000) {
            $this->send(422, false, 'Vui lòng nhập nội dung bổ sung từ 5 đến 2000 ký tự.');
        }
        if (!in_array($refundChannel, ['vnpay', 'bank_transfer', 'cash'], true)) {
            $this->send(422, false, 'Kênh nhận tiền hoàn không hợp lệ.');
        }
        if ($refundChannel === 'bank_transfer' && ($bankName === '' || $bankAccount === '' || $bankHolder === '')) {
            $this->send(422, false, 'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Tên chủ tài khoản.');
        }

        try {
            $stmt = $this->pdo->prepare(
                'SELECT rr.return_request_id, rr.order_id, rr.user_id, rr.status, o.order_number, o.payment_method
                 FROM return_requests rr
                 INNER JOIN orders o ON o.order_id = rr.order_id
                 WHERE rr.return_request_id = ? LIMIT 1'
            );
            $stmt->execute([$returnId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || (int)$row['user_id'] !== $userId) {
                $this->send(404, false, 'Không tìm thấy yêu cầu đổi trả/hoàn tiền của bạn.');
            }
            if ((string)$row['status'] !== 'needs_info') {
                $this->send(409, false, 'Chỉ có thể bổ sung thông tin khi Admin đang yêu cầu cập nhật.');
            }
            if ($refundChannel === 'vnpay' && (string)($row['payment_method'] ?? '') !== 'vnpay') {
                $this->send(422, false, 'Chỉ đơn thanh toán qua VNPay mới chọn hoàn về cổng VNPay.');
            }

            $upd = $this->pdo->prepare(
                "UPDATE return_requests
                 SET status = 'pending', reason_description = ?, refund_channel = ?,
                     bank_name = ?, bank_account_number = ?, bank_account_holder = ?
                 WHERE return_request_id = ?"
            );
            $upd->execute([
                $reasonDesc,
                $refundChannel,
                $bankName !== '' ? $bankName : null,
                $bankAccount !== '' ? $bankAccount : null,
                $bankHolder !== '' ? $bankHolder : null,
                $returnId,
            ]);

            require_once __DIR__ . '/../services/NotificationService.php';
            $orderNo = (string)($row['order_number'] ?? $row['order_id']);
            NotificationService::notifyAdmins(
                $this->pdo,
                'return',
                "Khách đã bổ sung thông tin yêu cầu hoàn #{$returnId}",
                "Khách hàng đã cập nhật thông tin nhận hoàn cho đơn #{$orderNo}. Vui lòng kiểm tra và duyệt lại.",
                '/admin/returns',
                'return_request',
                $returnId
            );

            $this->send(200, true, 'Đã gửi lại thông tin bổ sung thành công. Admin sẽ kiểm tra ngay.', [
                'return_request_id' => $returnId,
                'status' => 'pending',
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan resubmitReturnRequest] ' . $e->getMessage());
            $this->send(500, false, 'Không thể gửi bổ sung thông tin lúc này.');
        }
    }

    public function confirmReturnRefund(): void
    {
        $userId = $this->requireUserId();
        $returnId = (int)($GLOBALS['route_params']['identifier'] ?? 0);
        if ($returnId <= 0) {
            $this->send(400, false, 'Mã yêu cầu không hợp lệ.');
        }

        $body = $this->readJson();
        $decision = strtolower(trim((string)($body['decision'] ?? '')));
        $note = trim((string)($body['note'] ?? ''));

        if (!in_array($decision, ['confirmed', 'disputed'], true)) {
            $this->send(422, false, 'Trạng thái xác nhận không hợp lệ.');
        }
        if ($decision === 'disputed' && (mb_strlen($note) < 3 || mb_strlen($note) > 1000)) {
            $this->send(422, false, 'Vui lòng mô tả chi tiết vấn đề chưa nhận được tiền (từ 3 đến 1000 ký tự).');
        }

        try {
            $stmt = $this->pdo->prepare(
                'SELECT rr.return_request_id, rr.order_id, rr.user_id, rr.status, rr.refund_amount, rr.customer_confirm_status, o.order_number
                 FROM return_requests rr
                 INNER JOIN orders o ON o.order_id = rr.order_id
                 WHERE rr.return_request_id = ? LIMIT 1'
            );
            $stmt->execute([$returnId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || (int)$row['user_id'] !== $userId) {
                $this->send(404, false, 'Không tìm thấy yêu cầu hoàn tiền của bạn.');
            }
            if ((string)$row['status'] !== 'completed' || (float)$row['refund_amount'] <= 0) {
                $this->send(409, false, 'Yêu cầu này chưa có khoản hoàn tiền đã chi để xác nhận.');
            }
            if ((string)$row['customer_confirm_status'] === 'confirmed') {
                $this->send(409, false, 'Bạn đã xác nhận nhận được khoản hoàn tiền này trước đó.');
            }

            $upd = $this->pdo->prepare(
                'UPDATE return_requests
                 SET customer_confirm_status = ?, customer_confirm_note = ?, customer_confirmed_at = NOW()
                 WHERE return_request_id = ?'
            );
            $upd->execute([$decision, $note !== '' ? $note : null, $returnId]);

            if ($decision === 'disputed') {
                require_once __DIR__ . '/../services/NotificationService.php';
                $orderNo = (string)($row['order_number'] ?? $row['order_id']);
                NotificationService::notifyAdmins(
                    $this->pdo,
                    'return',
                    "Khách báo chưa nhận được tiền hoàn đơn #{$orderNo}",
                    "Yêu cầu #{$returnId} (đơn #{$orderNo}): {$note}",
                    '/admin/returns?disputed=1',
                    'return_request',
                    $returnId
                );
            }

            $this->send(200, true, $decision === 'confirmed'
                ? 'Cảm ơn bạn đã xác nhận đã nhận được tiền hoàn!'
                : 'Đã gửi phản hồi chưa nhận được tiền đến Admin để đối soát lại.', [
                'return_request_id' => $returnId,
                'customer_confirm_status' => $decision,
            ]);
        } catch (Throwable $e) {
            error_log('[ZoSan confirmReturnRefund] ' . $e->getMessage());
            $this->send(500, false, 'Không thể gửi xác nhận nhận tiền lúc này.');
        }
    }
}
