<?php
declare(strict_types=1);

/**
 * Controller Quản lý Đơn hàng (ZoSan OrderController)
 * Xử lý đặt mua (Order) từ giỏ hàng, hủy đơn, xem danh sách/chi tiết đơn, kiểm tra mã giảm giá (Coupon).
 */

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/NotificationService.php';

// Khởi tạo session nếu chưa có
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

/**
 * Lấy ID người dùng từ session
 */
function getAuthUserId(): ?int {
    if (isset($_SESSION['user_id'])) return (int)$_SESSION['user_id'];
    if (isset($_SESSION['auth_user_id'])) return (int)$_SESSION['auth_user_id'];
    if (isset($_SESSION['user']['user_id'])) return (int)$_SESSION['user']['user_id'];
    return null;
}

/**
 * Xác thực user từ DB: từ chối tài khoản bị khóa hoặc phiên đã bị thu hồi (session_version).
 */
function verifyOrderSessionUser(PDO $pdo, int $userId): void {
    $stmt = $pdo->prepare('SELECT is_banned, session_version FROM users WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        jsonResponse(false, 'Tài khoản không tồn tại. Vui lòng đăng nhập lại.', null, 401);
    }
    if ((int)($row['is_banned'] ?? 0) === 1) {
        jsonResponse(false, 'Tài khoản của bạn đã bị khóa.', null, 403);
    }
    if (isset($_SESSION['session_version']) && (string)$_SESSION['session_version'] !== ''
        && (string)$row['session_version'] !== (string)$_SESSION['session_version']) {
        jsonResponse(false, 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.', null, 401);
    }
}

/**
 * Helper trả về JSON response thống nhất
 */
function jsonResponse(bool $success, string $message, $data = null, int $statusCode = 200): void {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data'    => $data
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Helper trích xuất order_id từ tham số hoặc request
 */
function resolveOrderId(?int $explicitId = null): ?int {
    if ($explicitId !== null && $explicitId > 0) {
        return $explicitId;
    }
    if (!empty($GLOBALS['route_params']['identifier'])) {
        $val = filter_var($GLOBALS['route_params']['identifier'], FILTER_VALIDATE_INT);
        if ($val !== false && $val > 0) return (int)$val;
    }
    if (isset($_GET['order_id'])) {
        $val = filter_var($_GET['order_id'], FILTER_VALIDATE_INT);
        if ($val !== false && $val > 0) return (int)$val;
    }
    if (isset($_GET['id'])) {
        $val = filter_var($_GET['id'], FILTER_VALIDATE_INT);
        if ($val !== false && $val > 0) return (int)$val;
    }
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?? '';
    if (preg_match('#/orders/([0-9]+)#', $path, $matches)) {
        return (int)$matches[1];
    }
    return null;
}

/**
 * Đặt hàng mới
 * POST /api/orders
 */
function placeOrder(): void {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
    $userId = getAuthUserId();
    if (!$userId) {
        orderCheckoutResponse($pdo ?? null, false, 'Vui lòng đăng nhập để đặt hàng', null, 401);
    }

    /* ========================================================
       1. READ REQUEST
       ======================================================== */

    $input = file_get_contents('php://input');
    $data = json_decode($input, true);

    if (!$data || !is_array($data)) {
        orderCheckoutResponse($pdo ?? null, false, 'Dữ liệu không hợp lệ', null, 400);
    }

    /* ========================================================
       2. SELECTED CART ITEMS
       ======================================================== */

    $cartItemIds = [];

    if (
        isset($data['cart_item_ids']) &&
        is_array($data['cart_item_ids'])
    ) {
        foreach ($data['cart_item_ids'] as $id) {
            $id = filter_var($id, FILTER_VALIDATE_INT);

            if ($id !== false && $id > 0) {
                $cartItemIds[] = (int)$id;
            }
        }
    }

    $cartItemIds = array_values(array_unique($cartItemIds));

    if (empty($cartItemIds)) {
        orderCheckoutResponse($pdo ?? null, 
            false,
            'Vui lòng chọn ít nhất một sản phẩm để đặt hàng.',
            null,
            400
        );
    }

    /* ========================================================
       3. PAYMENT METHOD
       ======================================================== */

    $paymentMethod = strtolower(
        trim(
            (string)($data['payment_method'] ?? 'cod')
        )
    );

    if (!in_array($paymentMethod, ['cod', 'vnpay', 'vietqr', 'qr', 'bank_transfer'], true)) {
        orderCheckoutResponse($pdo ?? null, 
            false,
            'Phương thức thanh toán không hợp lệ.',
            null,
            400
        );
    }

    if ($paymentMethod === 'qr') {
        $paymentMethod = 'vietqr';
    }

    /* ========================================================
       4. SHIPPING INFORMATION
       ======================================================== */

    $rawAddressId = $data['address_id'] ?? null;
    $addressId = ($rawAddressId !== null && $rawAddressId !== '' && (int)$rawAddressId > 0)
        ? (int)$rawAddressId
        : null;

    $recipientName = trim(
        (string)($data['shipping_recipient_name'] ?? '')
    );

    $phone = trim(
        (string)($data['shipping_phone'] ?? '')
    );

    $addressLine = trim(
        (string)($data['shipping_address_line'] ?? '')
    );

    $ward = trim(
        (string)($data['shipping_ward'] ?? '')
    );

    $district = trim(
        (string)($data['shipping_district'] ?? '')
    );

    $province = trim(
        (string)($data['shipping_province'] ?? '')
    );

    $couponCode = trim(
        (string)($data['coupon_code'] ?? '')
    );

    $notes = trim(
        (string)($data['notes'] ?? '')
    );

    if (
        empty($recipientName) ||
        empty($phone) ||
        empty($addressLine) ||
        empty($province)
    ) {
        orderCheckoutResponse($pdo ?? null, 
            false,
            'Vui lòng cung cấp đầy đủ thông tin giao hàng bắt buộc (tên, số điện thoại, địa chỉ, tỉnh/thành phố)',
            null,
            400
        );
    }

    try {
        $db = new Database();
        $pdo = $db->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->beginTransaction();
        // Serialize checkout and cart writes for this user, including other devices.
        $actorLock = $pdo->prepare('SELECT user_id, is_banned, session_version FROM users WHERE user_id = ? FOR UPDATE');
        $actorLock->execute([$userId]);
        $actorRow = $actorLock->fetch(PDO::FETCH_ASSOC);
        if (!$actorRow) {
            orderCheckoutResponse($pdo, false, 'Tài khoản không tồn tại.', null, 401);
        }
        if ((int)($actorRow['is_banned'] ?? 0) === 1) {
            orderCheckoutResponse($pdo, false, 'Tài khoản của bạn đã bị khóa.', null, 403);
        }
        if (isset($_SESSION['session_version']) && (string)$_SESSION['session_version'] !== ''
            && (string)$actorRow['session_version'] !== (string)$_SESSION['session_version']) {
            orderCheckoutResponse($pdo, false, 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.', null, 401);
        }
        $requestKey = (string)($data['checkout_key'] ?? '');
        if (!preg_match('/^[A-Za-z0-9-]{16,80}$/D', $requestKey)) {
            orderCheckoutResponse($pdo, false, 'Thiếu mã yêu cầu đặt hàng. Vui lòng tải lại trang.', null, 400);
        }
        $canonical = $data;
        sort($cartItemIds, SORT_NUMERIC);
        $canonical['cart_item_ids'] = $cartItemIds;
        unset($canonical['checkout_key']);
        ksort($canonical);
        $requestHash = hash('sha256', json_encode($canonical, JSON_THROW_ON_ERROR));
        $requestStmt = $pdo->prepare('SELECT request_hash, response_json FROM order_checkout_requests WHERE user_id = ? AND request_key = ? FOR UPDATE');
        $requestStmt->execute([$userId, $requestKey]);
        $previous = $requestStmt->fetch(PDO::FETCH_ASSOC);
        if ($previous) {
            if (!hash_equals($previous['request_hash'], $requestHash)) {
                orderCheckoutResponse($pdo, false, 'Mã yêu cầu đã dùng với thông tin khác. Kiểm tra đơn hàng trước khi đặt lại.', null, 409);
            }
            $response = json_decode($previous['response_json'], true, 512, JSON_THROW_ON_ERROR);
            $pdo->commit();
            orderCheckoutResponse($pdo, true, 'Đơn hàng đã được tạo trước đó.', $response, 200);
        }
        if (in_array($paymentMethod, ['vietqr', 'bank_transfer'], true) && !zosanBankTransferConfig()) {
            orderCheckoutResponse($pdo, false, 'Shop chưa mở thanh toán chuyển khoản. Vui lòng chọn phương thức khác.', null, 409);
        }
        if ($addressId !== null) {
            $address = $pdo->prepare('SELECT address_id FROM user_addresses WHERE address_id = ? AND user_id = ?');
            $address->execute([$addressId, $userId]);
            if (!$address->fetchColumn()) orderCheckoutResponse($pdo, false, 'Địa chỉ không thuộc tài khoản này.', null, 403);
        }

        /* ====================================================
           5. ACTIVE CART
           ==================================================== */

        $stmtCart = $pdo->prepare(
            "SELECT cart_id
             FROM carts
             WHERE user_id = ?
               AND status = 'active'
             ORDER BY cart_id DESC LIMIT 1 FOR UPDATE"
        );

        $stmtCart->execute([$userId]);

        $cart = $stmtCart->fetch(PDO::FETCH_ASSOC);

        if (!$cart) {
            orderCheckoutResponse($pdo ?? null, false, 'Giỏ hàng trống', null, 400);
        }

        $cartId = (int)$cart['cart_id'];

        /* ====================================================
           6. GET ONLY SELECTED CART ITEMS
           ==================================================== */

        $placeholders = implode(
            ',',
            array_fill(0, count($cartItemIds), '?')
        );

        $queryItems = "
            SELECT
                ci.cart_item_id,
                ci.variant_id,
                ci.quantity,
                ci.unit_price AS cart_price,

                pv.sku,
                pv.variant_name,
                pv.is_active AS variant_active,
                pv.price AS variant_price,

                p.product_id,
                p.product_name,
                p.status AS product_status,

                (
                    SELECT image_url
                    FROM product_images pi
                    WHERE pi.product_id = p.product_id
                    ORDER BY
                        pi.is_primary DESC,
                        pi.sort_order ASC
                    LIMIT 1
                ) AS image_url

            FROM cart_items ci

            INNER JOIN product_variants pv
                ON ci.variant_id = pv.variant_id

            INNER JOIN products p
                ON pv.product_id = p.product_id

            WHERE ci.cart_id = ?
              AND ci.cart_item_id IN ($placeholders)
              AND p.deleted_at IS NULL
            ORDER BY ci.variant_id, ci.cart_item_id
            FOR UPDATE
        ";

        $stmtItems = $pdo->prepare($queryItems);

        $stmtItems->execute(
            array_merge([$cartId], $cartItemIds)
        );

        $cartItems = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

        if (count($cartItems) !== count($cartItemIds)) {
            orderCheckoutResponse($pdo ?? null, 
                false,
                'Một hoặc nhiều sản phẩm được chọn không còn trong giỏ hàng.',
                null,
                400
            );
        }

        if (empty($cartItems)) {
            orderCheckoutResponse($pdo ?? null, false, 'Giỏ hàng trống', null, 400);
        }

        /* ====================================================
           7. PRODUCT VALIDATION + SUBTOTAL
           ==================================================== */

        $subtotal = 0.0;

        foreach ($cartItems as $item) {
            if ($item['product_status'] !== 'active' || (int)$item['variant_active'] !== 1) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    "Sản phẩm {$item['product_name']} hiện không còn bán",
                    null,
                    400
                );
            }

            $price = (float)(
                $item['variant_price']
                ?? $item['cart_price']
                ?? 0
            );

            $qty = (int)$item['quantity'];

            if ($qty <= 0) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    "Số lượng sản phẩm {$item['product_name']} không hợp lệ.",
                    null,
                    400
                );
            }

            $subtotal += $price * $qty;
        }

        /* ====================================================
           8. COUPON
           ==================================================== */

        $discountAmount = 0.0;
        $coupon = null;

        if (!empty($couponCode)) {
            $stmtCoupon = $pdo->prepare(
                "SELECT *
                 FROM coupons
                 WHERE code = ?
                   AND is_active = 1
                 LIMIT 1 FOR UPDATE"
            );

            $stmtCoupon->execute([$couponCode]);
            $coupon = $stmtCoupon->fetch(PDO::FETCH_ASSOC);

            if (!$coupon) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    'Mã giảm giá không tồn tại hoặc đã bị khóa',
                    null,
                    400
                );
            }

            $now = date('Y-m-d H:i:s');

            if (!empty($coupon['starts_at']) && $coupon['starts_at'] > $now) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    'Mã giảm giá chưa đến thời gian áp dụng',
                    null,
                    400
                );
            }

            if (!empty($coupon['expires_at']) && $coupon['expires_at'] < $now) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    'Mã giảm giá đã hết hạn sử dụng',
                    null,
                    400
                );
            }

            if (
                !empty($coupon['minimum_order_amount']) &&
                $subtotal < (float)$coupon['minimum_order_amount']
            ) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    'Đơn hàng chưa đạt giá trị tối thiểu để sử dụng mã này (Tối thiểu: ' .
                        number_format((float)$coupon['minimum_order_amount']) .
                        'đ)',
                    null,
                    400
                );
            }

            if (
                $coupon['usage_limit'] !== null &&
                (int)$coupon['used_count'] >= (int)$coupon['usage_limit']
            ) {
                orderCheckoutResponse($pdo ?? null, 
                    false,
                    'Mã giảm giá đã hết lượt sử dụng',
                    null,
                    400
                );
            }

            if ($coupon['usage_limit_per_user'] !== null) {
                $usage = $pdo->prepare('SELECT COUNT(*) FROM order_coupon_usages WHERE coupon_id = ? AND user_id = ?');
                $usage->execute([$coupon['coupon_id'], $userId]);
                if ((int)$usage->fetchColumn() >= (int)$coupon['usage_limit_per_user']) {
                    orderCheckoutResponse($pdo, false, 'Bạn đã dùng hết lượt của mã giảm giá này.', null, 409);
                }
            }

            // Scope coupon to specific products if coupon_products has rows for this coupon.
            $eligibleSubtotal = $subtotal;
            $stmtCouponProducts = $pdo->prepare('SELECT product_id FROM coupon_products WHERE coupon_id = ?');
            $stmtCouponProducts->execute([$coupon['coupon_id']]);
            $allowedProductIds = array_map('intval', $stmtCouponProducts->fetchAll(PDO::FETCH_COLUMN));
            if (!empty($allowedProductIds)) {
                $eligibleSubtotal = 0.0;
                foreach ($cartItems as $item) {
                    if (in_array((int)$item['product_id'], $allowedProductIds, true)) {
                        $itemPrice = (float)(($item['variant_price'] !== null && (float)$item['variant_price'] > 0) ? $item['variant_price'] : ($item['cart_price'] ?? 0));
                        $eligibleSubtotal += $itemPrice * (int)$item['quantity'];
                    }
                }
                if ($eligibleSubtotal <= 0) {
                    orderCheckoutResponse($pdo, false, 'Mã giảm giá này không áp dụng cho các sản phẩm bạn đã chọn.', null, 400);
                }
            }

            if ($coupon['discount_type'] === 'percentage') {
                $discountAmount =
                    $eligibleSubtotal * (
                        (float)$coupon['discount_value'] / 100
                    );

                if (
                    !empty($coupon['maximum_discount']) &&
                    $discountAmount > (float)$coupon['maximum_discount']
                ) {
                    $discountAmount =
                        (float)$coupon['maximum_discount'];
                }
            } else {
                $discountAmount =
                    (float)$coupon['discount_value'];
            }

            if ($discountAmount > $eligibleSubtotal) {
                $discountAmount = $eligibleSubtotal;
            }
        }

        $shippingFee = 0.0;
        $selectedShippingMethod = null;
        $shippingMethodCode = strtolower(trim((string)($data['shipping_method_code'] ?? '')));
        $shippingMethodId = isset($data['shipping_method_id']) ? (int)$data['shipping_method_id'] : 0;

        if ($shippingMethodId > 0 || $shippingMethodCode !== '') {
            if ($shippingMethodId > 0) {
                $stmtShip = $pdo->prepare('SELECT * FROM shipping_methods WHERE shipping_method_id = ? AND is_active = 1 LIMIT 1');
                $stmtShip->execute([$shippingMethodId]);
            } else {
                $stmtShip = $pdo->prepare('SELECT * FROM shipping_methods WHERE LOWER(method_code) = ? AND is_active = 1 LIMIT 1');
                $stmtShip->execute([$shippingMethodCode]);
            }
            $selectedShippingMethod = $stmtShip->fetch(PDO::FETCH_ASSOC) ?: null;
        }

        // Never grant free delivery if client omitted or passed an unknown shipping method.
        if (!$selectedShippingMethod && $shippingMethodCode !== 'store_pickup') {
            $stmtDefaultShip = $pdo->query("
                SELECT * FROM shipping_methods
                WHERE is_active = 1
                ORDER BY (LOWER(method_code) = 'standard') DESC, (LOWER(method_code) <> 'store_pickup') DESC, shipping_method_id ASC
                LIMIT 1
            ");
            $selectedShippingMethod = $stmtDefaultShip ? ($stmtDefaultShip->fetch(PDO::FETCH_ASSOC) ?: null) : null;
        }

        if ($selectedShippingMethod) {
            $code = strtolower((string)($selectedShippingMethod['method_code'] ?? 'standard'));
            $baseFee = (float)($selectedShippingMethod['base_fee'] ?? 0);
            if ($code === 'store_pickup') {
                $shippingFee = 0.0;
            } elseif ($code === 'standard' && $subtotal >= 1000000.0) {
                $shippingFee = 0.0;
            } else {
                $shippingFee = max(0.0, $baseFee);
            }
        } elseif ($shippingMethodCode !== 'store_pickup') {
            $fallbackFees = [
                'standard'    => $subtotal >= 1000000.0 ? 0.0 : 30000.0,
                'express_24h' => 45000.0,
                'instant_2h'  => 65000.0,
            ];
            $shippingFee = $fallbackFees[$shippingMethodCode] ?? ($subtotal >= 1000000.0 ? 0.0 : 30000.0);
        }

        $totalAmount = max(
            0.0,
            $subtotal - $discountAmount + $shippingFee
        );

        /* ====================================================
           9. TRANSACTION ALREADY OPEN
           ==================================================== */



        /* ====================================================
           10. CHECK STOCK + LOCK INVENTORY
           ==================================================== */

        foreach ($cartItems as $item) {
            $stockStmt = $pdo->prepare(
                "
                SELECT
                    vi.inventory_id,
                    vi.quantity,
                    vi.reserved_quantity
                FROM variant_inventories vi
                INNER JOIN inventory_locations il
                    ON il.location_id = vi.location_id
                WHERE vi.variant_id = ?
                  AND il.is_active = 1
                ORDER BY vi.inventory_id
                FOR UPDATE
                "
            );

            $stockStmt->execute([
                (int)$item['variant_id']
            ]);

            $inventoryRows = $stockStmt->fetchAll(PDO::FETCH_ASSOC);

            $availableStock = 0;

            foreach ($inventoryRows as $inventoryRow) {
                $availableStock += max(
                    0,
                    (int)$inventoryRow['quantity'] -
                    (int)$inventoryRow['reserved_quantity']
                );
            }

            $requestedQuantity = (int)$item['quantity'];

            if ($availableStock < $requestedQuantity) {
                $pdo->rollBack();

                orderCheckoutResponse($pdo ?? null, 
                    false,
                    "Sản phẩm {$item['product_name']} không đủ tồn kho.",
                    [
                        'variant_id' => (int)$item['variant_id'],
                        'requested_quantity' => $requestedQuantity,
                        'available_stock' => $availableStock,
                    ],
                    409
                );
            }
        }

        /* ====================================================
           11. CREATE ORDER
           ==================================================== */

        $orderNumber = 'ZS' . date('Ymd') . strtoupper(bin2hex(random_bytes(8)));

        $queryOrder = "
            INSERT INTO orders (
                order_number,
                user_id,
                address_id,
                payment_method,
                status,
                payment_status,
                fulfillment_status,
                currency,
                subtotal_amount,
                discount_amount,
                shipping_fee,
                total_amount,
                coupon_code,
                notes,
                shipping_recipient_name,
                shipping_phone,
                shipping_address_line,
                shipping_ward,
                shipping_district,
                shipping_province
            )
            VALUES (
                ?, ?, ?, ?,
                'pending',
                'unpaid',
                'unfulfilled',
                'VND',
                ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?
            )
        ";

        $stmtOrder = $pdo->prepare($queryOrder);

        $stmtOrder->execute([
            $orderNumber,
            $userId,
            $addressId,
            $paymentMethod,
            $subtotal,
            $discountAmount,
            $shippingFee,
            $totalAmount,
            !empty($couponCode) ? $couponCode : null,
            $notes,
            $recipientName,
            $phone,
            $addressLine,
            $ward,
            $district,
            $province
        ]);

        $orderId = (int)$pdo->lastInsertId();

        /* ====================================================
           12. ORDER ITEMS
           ==================================================== */

        $queryOrderItem = "
            INSERT INTO order_items (
                order_id,
                product_id,
                variant_id,
                product_name,
                variant_name,
                sku,
                image_url,
                unit_price,
                quantity,
                subtotal_amount,
                total_amount
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ";

        $stmtOrderItem = $pdo->prepare($queryOrderItem);
        $orderItemsData = [];

        foreach ($cartItems as $item) {
            $unitPrice = (float)(
                $item['variant_price']
                ?? $item['cart_price']
                ?? 0
            );

            $qty = (int)$item['quantity'];
            $itemSubtotal = $unitPrice * $qty;
            $sku = !empty($item['sku'])
                ? $item['sku']
                : 'SKU-' . $item['variant_id'];

            $stmtOrderItem->execute([
                $orderId,
                $item['product_id'],
                $item['variant_id'],
                $item['product_name'],
                $item['variant_name'],
                $sku,
                $item['image_url'],
                $unitPrice,
                $qty,
                $itemSubtotal,
                $itemSubtotal
            ]);

            $stmtPurchaseCount = $pdo->prepare("UPDATE products SET purchase_count = purchase_count + ? WHERE product_id = ?");
            $stmtPurchaseCount->execute([$qty, (int)$item['product_id']]);

            $orderItemsData[] = [
                'product_id' => $item['product_id'],
                'variant_id' => $item['variant_id'],
                'product_name' => $item['product_name'],
                'variant_name' => $item['variant_name'],
                'sku' => $sku,
                'image_url' => $item['image_url'],
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'total_amount' => $itemSubtotal
            ];
        }

        /* ====================================================
           13. DEDUCT INVENTORY + RECORD INVENTORY MOVEMENTS
           ==================================================== */

        foreach ($cartItems as $item) {
            $remainingToDeduct = (int)$item['quantity'];

            // Lấy các kho đang hoạt động của variant và khóa row
            // để tránh 2 đơn cùng lúc trừ cùng một tồn kho.
            $inventoryStmt = $pdo->prepare(
                "
                SELECT
                    vi.inventory_id,
                    vi.location_id,
                    vi.quantity,
                    vi.reserved_quantity
                FROM variant_inventories vi
                INNER JOIN inventory_locations il
                    ON il.location_id = vi.location_id
                WHERE vi.variant_id = ?
                  AND il.is_active = 1
                  AND (vi.quantity - vi.reserved_quantity) > 0
                ORDER BY
                    vi.location_id ASC,
                    vi.inventory_id ASC
                FOR UPDATE
                "
            );

            $inventoryStmt->execute([
                (int)$item['variant_id']
            ]);

            $inventoryRows = $inventoryStmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($inventoryRows as $inventoryRow) {
                if ($remainingToDeduct <= 0) {
                    break;
                }

                $quantityBefore = (int)$inventoryRow['quantity'];
                $reservedQuantity = (int)$inventoryRow['reserved_quantity'];

                // Tồn có thể bán = tồn thực tế - tồn đã giữ chỗ.
                $availableAtLocation = max(
                    0,
                    $quantityBefore - $reservedQuantity
                );

                if ($availableAtLocation <= 0) {
                    continue;
                }

                $deductQuantity = min(
                    $remainingToDeduct,
                    $availableAtLocation
                );

                $quantityAfter =
                    $quantityBefore - $deductQuantity;

                // Trừ tồn kho. reserved_quantity giữ nguyên.
                $updateInventory = $pdo->prepare(
                    "
                    UPDATE variant_inventories
                    SET quantity = ?
                    WHERE inventory_id = ?
                    "
                );

                $updateInventory->execute([
                    $quantityAfter,
                    (int)$inventoryRow['inventory_id']
                ]);

                // Ghi nhận biến động kho cho giao dịch bán hàng.
                // quantity âm vì đây là giao dịch làm giảm tồn.
                $movementStmt = $pdo->prepare(
                    "
                    INSERT INTO inventory_movements
                    (
                        variant_id,
                        location_id,
                        movement_type,
                        quantity,
                        stock_before,
                        stock_after,
                        reference_type,
                        reference_id,
                        note,
                        created_by
                    )
                    VALUES
                    (
                        ?,
                        ?,
                        'sale',
                        ?,
                        ?,
                        ?,
                        'order',
                        ?,
                        ?,
                        ?
                    )
                    "
                );

                $movementStmt->execute([
                    (int)$item['variant_id'],
                    (int)$inventoryRow['location_id'],
                    -$deductQuantity,
                    $quantityBefore,
                    $quantityAfter,
                    $orderId,
                    "Bán hàng - đơn {$orderNumber}",
                    $userId
                ]);

                $remainingToDeduct -= $deductQuantity;
            }

            // Trường hợp stock check trước đó không còn đúng tại lúc trừ
            // (hoặc dữ liệu kho bất thường), rollback toàn bộ đơn.
            if ($remainingToDeduct > 0) {
                $pdo->rollBack();

                orderCheckoutResponse($pdo ?? null, 
                    false,
                    "Không thể cập nhật tồn kho cho sản phẩm {$item['product_name']}.",
                    [
                        'variant_id' => (int)$item['variant_id'],
                        'requested_quantity' => (int)$item['quantity'],
                        'remaining_quantity' => $remainingToDeduct,
                    ],
                    409
                );
            }
        }

        /* ====================================================
           14. COUPON USAGE
           ==================================================== */

        if ($coupon) {
            $stmtUsage = $pdo->prepare(
                "
                INSERT INTO order_coupon_usages
                (
                    coupon_id,
                    order_id,
                    user_id,
                    discount_amount
                )
                VALUES (?, ?, ?, ?)
                "
            );

            $stmtUsage->execute([
                $coupon['coupon_id'],
                $orderId,
                $userId,
                $discountAmount
            ]);

            $stmtUpdateCoupon = $pdo->prepare(
                "
                UPDATE coupons
                SET used_count = used_count + 1
                WHERE coupon_id = ?
                "
            );

            $stmtUpdateCoupon->execute([
                $coupon['coupon_id']
            ]);
        }

        /* ====================================================
           15. REMOVE ONLY PURCHASED CART ITEMS
           ==================================================== */

        $deletePlaceholders = implode(
            ',',
            array_fill(
                0,
                count($cartItemIds),
                '?'
            )
        );

        $stmtDeleteItems = $pdo->prepare(
            "
            DELETE FROM cart_items
            WHERE cart_id = ?
              AND cart_item_id IN ($deletePlaceholders)
            "
        );

        $stmtDeleteItems->execute(
            array_merge(
                [$cartId],
                $cartItemIds
            )
        );

        /* ====================================================
           16. CONVERT CART ONLY WHEN EMPTY
           ==================================================== */

        $stmtRemaining = $pdo->prepare(
            "
            SELECT COUNT(*)
            FROM cart_items
            WHERE cart_id = ?
            "
        );

        $stmtRemaining->execute([$cartId]);

        $remainingItems = (int)$stmtRemaining->fetchColumn();

        if ($remainingItems === 0) {
            $stmtConvertCart = $pdo->prepare(
                "
                UPDATE carts
                SET status = 'converted'
                WHERE cart_id = ?
                "
            );

            $stmtConvertCart->execute([$cartId]);
        }

        /* ====================================================
           16B. CREATE SHIPMENT & INITIAL TRACKING EVENT
           ==================================================== */
        $trackingNumber = null;
        try {
            $shipMethodRow = $selectedShippingMethod;
            if (!$shipMethodRow) {
                $fallbackMethodStmt = $pdo->query("SELECT * FROM shipping_methods WHERE is_active = 1 ORDER BY shipping_method_id ASC LIMIT 1");
                $shipMethodRow = $fallbackMethodStmt ? ($fallbackMethodStmt->fetch(PDO::FETCH_ASSOC) ?: null) : null;
            }
            if ($shipMethodRow && !empty($shipMethodRow['shipping_method_id'])) {
                $stmtCheckTrack = $pdo->prepare("SELECT 1 FROM shipments WHERE tracking_number = ? LIMIT 1");
                $trackingNumber = null;
                for ($attempt = 0; $attempt < 5; $attempt++) {
                    $candidate = 'ZSN-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(4)));
                    $stmtCheckTrack->execute([$candidate]);
                    if (!$stmtCheckTrack->fetchColumn()) {
                        $trackingNumber = $candidate;
                        break;
                    }
                }
                if ($trackingNumber === null) {
                    $trackingNumber = 'ZSN-' . date('Ymd') . '-' . $orderId . '-' . strtoupper(bin2hex(random_bytes(3)));
                }
                $carrierName = (string)($shipMethodRow['provider_name'] ?: $shipMethodRow['method_name'] ?: 'ZoSan Logistics');
                $stmtCreateShip = $pdo->prepare("
                    INSERT INTO shipments (order_id, shipping_method_id, tracking_number, carrier_name, shipping_fee, status)
                    VALUES (?, ?, ?, ?, ?, 'pending')
                ");
                $stmtCreateShip->execute([
                    $orderId,
                    (int)$shipMethodRow['shipping_method_id'],
                    $trackingNumber,
                    $carrierName,
                    $shippingFee,
                ]);
                $shipmentId = (int)$pdo->lastInsertId();

                $isPickup = strtolower((string)($shipMethodRow['method_code'] ?? '')) === 'store_pickup';
                $initDesc = $isPickup
                    ? 'Đơn hàng Click & Collect đã được tiếp nhận — đang chuẩn bị sẵn tại cửa hàng/cụm sân.'
                    : 'Đơn hàng đã được tiếp nhận — đang chờ xác nhận & đóng gói.';
                $initLocation = trim((string)($data['pickup_location_name'] ?? '')) ?: 'Trung tâm phân phối ZoSan';

                $stmtInitEvent = $pdo->prepare("
                    INSERT INTO shipment_tracking_events (shipment_id, status, description, location, event_time)
                    VALUES (?, 'pending', ?, ?, NOW())
                ");
                $stmtInitEvent->execute([$shipmentId, $initDesc, $initLocation]);
            }
        } catch (Throwable $shipErr) {
            error_log('[ZoSan placeOrder shipment] ' . $shipErr->getMessage());
        }

        /* ====================================================
           17. COMMIT
           ==================================================== */

        $responseData = [
            'order_id' => $orderId, 'order_number' => $orderNumber,
            'tracking_number' => $trackingNumber,
            'subtotal_amount' => $subtotal, 'discount_amount' => $discountAmount,
            'shipping_fee' => $shippingFee, 'total_amount' => $totalAmount,
            'payment_method' => $paymentMethod, 'items' => $orderItemsData,
            'payment_status' => 'unpaid',
        ];
        $saveRequest = $pdo->prepare('INSERT INTO order_checkout_requests (user_id, request_key, request_hash, order_id, response_json) VALUES (?, ?, ?, ?, ?)');
        $saveRequest->execute([$userId, $requestKey, $requestHash, $orderId, json_encode($responseData, JSON_THROW_ON_ERROR)]);
        $pdo->commit();

        if (!empty($shippingPhone)) {
            try {
                $pdo->prepare("UPDATE users SET phone_number = ? WHERE user_id = ? AND (phone_number IS NULL OR phone_number = '')")
                    ->execute([$shippingPhone, $userId]);
            } catch (Throwable) {
                // Non-blocking phone backfill.
            }
        }

        $totalFormatted = number_format((float)$totalAmount, 0, ',', '.') . ' ₫';
        NotificationService::notifyFromHook(
            $pdo,
            $userId,
            'order',
            "Đặt hàng thành công #{$orderNumber}",
            "Đơn hàng #{$orderNumber} ({$totalFormatted}) đã được SportHub tiếp nhận và đang xử lý.",
            "/orders?order_id={$orderId}",
            'order',
            $orderId
        );

        orderCheckoutResponse($pdo ?? null, 
            true,
            'Đặt hàng thành công',
            [
                'order_id' => $orderId,
                'order_number' => $orderNumber,
                'tracking_number' => $trackingNumber,
                'subtotal_amount' => $subtotal,
                'discount_amount' => $discountAmount,
                'shipping_fee' => $shippingFee,
                'total_amount' => $totalAmount,
                'payment_method' => $paymentMethod,
                'items' => $orderItemsData
            ],
            201
        );

    } catch (Throwable $e) {
        error_log('[ZoSan placeOrder] ' . $e->getMessage());
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }

        orderCheckoutResponse($pdo ?? null, 
            false,
            'Không thể đặt hàng lúc này. Vui lòng thử lại với cùng yêu cầu.',
            null,
            500
        );
    }
}

/**
 * Lấy danh sách đơn hàng của người dùng
 * GET /api/orders
 */
function getOrders(): void {
    $userId = getAuthUserId();
    if (!$userId) {
        jsonResponse(false, 'Vui lòng đăng nhập', null, 401);
    }
    
    $page = isset($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
    $limit = isset($_GET['limit']) ? min(50, max(1, (int)$_GET['limit'])) : 10;
    $status = strtolower(trim((string)($_GET['status'] ?? '')));
    $allowedStatuses = ['pending', 'confirmed', 'processing', 'packing', 'shipping', 'delivered', 'completed', 'cancelled', 'refunded', 'failed'];
    if ($status !== '' && !in_array($status, $allowedStatuses, true)) {
        jsonResponse(false, 'Bộ lọc trạng thái đơn hàng không hợp lệ.', null, 400);
    }

    try {
        $db = new Database();
        $pdo = $db->getConnection();
        verifyOrderSessionUser($pdo, $userId);

        $where = "o.user_id = ?";
        $params = [$userId];

        if ($status !== '') {
            $where .= " AND o.status = ?";
            $params[] = $status;
        }

        // Count total
        $stmtCount = $pdo->prepare("SELECT COUNT(*) FROM orders o WHERE $where");
        $stmtCount->execute($params);
        $total = (int)$stmtCount->fetchColumn();
        $totalPages = max(1, (int)ceil($total / $limit));
        $page = min($page, $totalPages);
        $offset = ($page - 1) * $limit;

        // Get data with latest return/refund request summary so customer sees status right on the collapsed card
        $query = "SELECT o.order_id, o.order_number, o.order_type, o.status, o.payment_status, o.payment_method, o.fulfillment_status,
                         o.currency, o.subtotal_amount, o.discount_amount, o.shipping_fee, o.total_amount, o.paid_amount, o.refund_amount,
                         o.created_at,
                         (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count,
                         rr.return_request_id AS latest_return_request_id,
                         rr.request_type AS latest_return_type,
                         rr.status AS latest_return_status,
                         rr.refund_amount AS latest_return_refund_amount,
                         rr.refund_reference AS latest_return_reference,
                         rr.admin_note AS latest_return_admin_note,
                         rr.customer_confirm_status AS latest_return_confirm_status,
                         rr.processed_at AS latest_return_processed_at
                  FROM orders o
                  LEFT JOIN (
                      SELECT r1.*
                      FROM return_requests r1
                      INNER JOIN (
                          SELECT order_id, MAX(return_request_id) AS max_id
                          FROM return_requests
                          GROUP BY order_id
                      ) r2 ON r2.max_id = r1.return_request_id
                  ) rr ON rr.order_id = o.order_id AND rr.user_id = o.user_id
                  WHERE $where ORDER BY o.created_at DESC, o.order_id DESC LIMIT ? OFFSET ?";

        $stmt = $pdo->prepare($query);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k + 1, $v);
        }
        $stmt->bindValue(count($params) + 1, $limit, PDO::PARAM_INT);
        $stmt->bindValue(count($params) + 2, $offset, PDO::PARAM_INT);
        $stmt->execute();

        $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

        jsonResponse(true, 'Lấy danh sách đơn hàng thành công', [
            'orders' => $orders,
            'pagination' => [
                'page'        => $page,
                'limit'       => $limit,
                'total'       => $total,
                'total_pages' => $totalPages
            ]
        ]);

    } catch (PDOException $e) {
        error_log('[ZoSan getOrders] ' . $e->getMessage());
        jsonResponse(false, 'Không thể tải danh sách đơn hàng lúc này.', null, 500);
    }
}

/**
 * Lấy chi tiết đơn hàng
 * GET /api/orders/{identifier}
 */
function getOrderDetail(?int $orderId = null): void {
    $userId = getAuthUserId();
    if (!$userId) {
        jsonResponse(false, 'Vui lòng đăng nhập', null, 401);
    }
    
    $resolvedId = resolveOrderId($orderId);
    if (!$resolvedId) {
        jsonResponse(false, 'Mã đơn hàng không hợp lệ', null, 400);
    }
    
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        verifyOrderSessionUser($pdo, $userId);
        
        // Lấy thông tin đơn hàng
        $stmtOrder = $pdo->prepare("SELECT * FROM orders WHERE order_id = ? AND user_id = ? LIMIT 1");
        $stmtOrder->execute([$resolvedId, $userId]);
        $order = $stmtOrder->fetch(PDO::FETCH_ASSOC);
        
        if (!$order) {
            jsonResponse(false, 'Không tìm thấy đơn hàng', null, 404);
        }
        
        // Lấy danh sách sản phẩm trong đơn
        $stmtItems = $pdo->prepare("SELECT * FROM order_items WHERE order_id = ?");
        $stmtItems->execute([$resolvedId]);
        $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);
        
        $order['items'] = $items;

        // Lấy thông tin vận đơn & lịch sử giao nhận (nếu có)
        $order['shipment'] = null;
        $order['tracking_events'] = [];
        $order['return_requests'] = [];
        try {
            $stmtShip = $pdo->prepare("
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
            $stmtShip->execute([$resolvedId]);
            $ship = $stmtShip->fetch(PDO::FETCH_ASSOC) ?: null;
            if ($ship) {
                $order['shipment'] = $ship;
                $stmtEv = $pdo->prepare("
                    SELECT tracking_event_id, status, description, location, event_time
                    FROM shipment_tracking_events
                    WHERE shipment_id = ?
                    ORDER BY event_time DESC, tracking_event_id DESC
                ");
                $stmtEv->execute([(int)$ship['shipment_id']]);
                $order['tracking_events'] = $stmtEv->fetchAll(PDO::FETCH_ASSOC);
            }

            $stmtRet = $pdo->prepare("
                SELECT return_request_id, request_type, reason_code, reason_description,
                       status, refund_amount, refund_channel, bank_name, bank_account_number, bank_account_holder,
                       refund_reference, gateway_response_code, customer_confirm_status, customer_confirm_note, customer_confirmed_at,
                       admin_note, processed_at, requested_at, requested_at AS created_at
                FROM return_requests
                WHERE order_id = ? AND user_id = ?
                ORDER BY requested_at DESC, return_request_id DESC
            ");
            $stmtRet->execute([$resolvedId, $userId]);
            $order['return_requests'] = $stmtRet->fetchAll(PDO::FETCH_ASSOC);
        } catch (Throwable $extraErr) {
            error_log('[ZoSan getOrderDetail extra] ' . $extraErr->getMessage());
        }
        
        jsonResponse(true, 'Lấy chi tiết đơn hàng thành công', $order);
        
    } catch (PDOException $e) {
        error_log('[ZoSan getOrderDetail] ' . $e->getMessage());
        jsonResponse(false, 'Không thể tải chi tiết đơn hàng lúc này.', null, 500);
    }
}

/**
 * Hủy đơn hàng
 * POST /api/orders/{identifier}/cancel
 */
function cancelOrder(?int $orderId = null): void {
    $userId = getAuthUserId();
    if (!$userId) {
        jsonResponse(false, 'Vui lòng đăng nhập', null, 401);
    }
    
    $resolvedId = resolveOrderId($orderId);
    if (!$resolvedId) {
        jsonResponse(false, 'Mã đơn hàng không hợp lệ', null, 400);
    }
    
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        verifyOrderSessionUser($pdo, $userId);
        
        $pdo->beginTransaction();
        $userLock = $pdo->prepare('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE');
        $userLock->execute([$userId]);
        
        // Kiểm tra đơn hàng thuộc user và trạng thái hợp lệ
        $stmtCheck = $pdo->prepare("SELECT status, payment_status, coupon_code FROM orders WHERE order_id = ? AND user_id = ? FOR UPDATE");
        $stmtCheck->execute([$resolvedId, $userId]);
        $order = $stmtCheck->fetch(PDO::FETCH_ASSOC);
        
        if (!$order) {
            $pdo->rollBack();
            jsonResponse(false, 'Không tìm thấy đơn hàng', null, 404);
        }
        
        if (!in_array($order['status'], ['pending', 'confirmed'], true)
            || in_array($order['payment_status'], ['paid', 'refunded', 'partially_refunded'], true)) {
            $pdo->rollBack();
            jsonResponse(false, 'Không thể hủy đơn hàng ở trạng thái này', null, 400);
        }
        
        // Match checkout lock order: coupon before inventory.
        if (!empty($order['coupon_code'])) {
            $couponLock = $pdo->prepare('SELECT coupon_id FROM coupons WHERE code = ? FOR UPDATE');
            $couponLock->execute([$order['coupon_code']]);
        }

        /* ====================================================
           HOÀN TỒN KHO KHI HỦY ĐƠN
           ==================================================== */

        // Lấy các movement "sale" của đơn để hoàn đúng số lượng
        // về đúng location đã được trừ khi tạo đơn.
        $stmtSaleMovements = $pdo->prepare(
            "
            SELECT
                movement_id,
                variant_id,
                location_id,
                quantity
            FROM inventory_movements
            WHERE movement_type = 'sale'
              AND reference_type = 'order'
              AND reference_id = ?
            ORDER BY movement_id ASC
            FOR UPDATE
            "
        );

        $stmtSaleMovements->execute([$resolvedId]);
        $saleMovements = $stmtSaleMovements->fetchAll(PDO::FETCH_ASSOC);

        foreach ($saleMovements as $movement) {
            $restoreQuantity = abs((int)$movement['quantity']);

            if ($restoreQuantity <= 0) {
                continue;
            }

            $stmtInventory = $pdo->prepare(
                "
                SELECT quantity
                FROM variant_inventories
                WHERE variant_id = ?
                  AND location_id = ?
                FOR UPDATE
                "
            );

            $stmtInventory->execute([
                (int)$movement['variant_id'],
                (int)$movement['location_id']
            ]);

            $inventory = $stmtInventory->fetch(PDO::FETCH_ASSOC);

            if (!$inventory) {
                $pdo->rollBack();
                jsonResponse(
                    false,
                    'Không tìm thấy vị trí tồn kho để hoàn lại hàng cho đơn hàng.',
                    [
                        'variant_id' => (int)$movement['variant_id'],
                        'location_id' => (int)$movement['location_id'],
                    ],
                    409
                );
            }

            $stockBefore = (int)$inventory['quantity'];
            $stockAfter = $stockBefore + $restoreQuantity;

            $stmtRestoreInventory = $pdo->prepare(
                "
                UPDATE variant_inventories
                SET quantity = ?
                WHERE variant_id = ?
                  AND location_id = ?
                "
            );

            $stmtRestoreInventory->execute([
                $stockAfter,
                (int)$movement['variant_id'],
                (int)$movement['location_id']
            ]);

            // quantity dương vì đây là giao dịch hoàn lại tồn kho.
            $stmtCancelMovement = $pdo->prepare(
                "
                INSERT INTO inventory_movements
                (
                    variant_id,
                    location_id,
                    movement_type,
                    quantity,
                    stock_before,
                    stock_after,
                    reference_type,
                    reference_id,
                    note,
                    created_by
                )
                VALUES
                (?, ?, 'cancel', ?, ?, ?, 'order', ?, ?, ?)
                "
            );

            $stmtCancelMovement->execute([
                (int)$movement['variant_id'],
                (int)$movement['location_id'],
                $restoreQuantity,
                $stockBefore,
                $stockAfter,
                $resolvedId,
                'Hoàn tồn do hủy đơn hàng #' . $resolvedId,
                $userId
            ]);
        }

        // Cập nhật trạng thái hủy đơn, giao dịch pending và vận đơn pending
        $stmtUpdate = $pdo->prepare("UPDATE orders SET status = 'cancelled', cancelled_at = NOW() WHERE order_id = ?");
        $stmtUpdate->execute([$resolvedId]);

        $pdo->prepare("UPDATE payment_transactions SET status = 'cancelled' WHERE order_id = ? AND status = 'pending'")
            ->execute([$resolvedId]);
        $pdo->prepare("UPDATE shipments SET status = 'cancelled' WHERE order_id = ? AND status = 'pending'")
            ->execute([$resolvedId]);
        
        // Hoàn lại lượt dùng coupon nếu thực sự xóa được usage record
        if (!empty($order['coupon_code'])) {
            $stmtCoupon = $pdo->prepare("SELECT coupon_id FROM coupons WHERE code = ?");
            $stmtCoupon->execute([$order['coupon_code']]);
            $couponId = $stmtCoupon->fetchColumn();
            
            if ($couponId) {
                $stmtDelUsage = $pdo->prepare("DELETE FROM order_coupon_usages WHERE coupon_id = ? AND order_id = ?");
                $stmtDelUsage->execute([$couponId, $resolvedId]);

                if ($stmtDelUsage->rowCount() > 0) {
                    $stmtDecCoupon = $pdo->prepare("UPDATE coupons SET used_count = GREATEST(0, used_count - 1) WHERE coupon_id = ?");
                    $stmtDecCoupon->execute([$couponId]);
                }
            }
        }
        
        $pdo->commit();

        NotificationService::notifyFromHook(
            $pdo,
            $userId,
            'order',
            'Đã hủy đơn hàng #' . ($order['order_number'] ?? $resolvedId),
            'Đơn hàng #' . ($order['order_number'] ?? $resolvedId) . ' đã được hủy thành công và hoàn lại tồn kho.',
            '/orders',
            'order',
            $resolvedId
        );
        
        jsonResponse(true, 'Hủy đơn hàng thành công');
        
    } catch (Throwable $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[ZoSan cancelOrder] ' . $e->getMessage());
        jsonResponse(false, 'Không thể hủy đơn hàng lúc này.', null, 500);
    }
}

/**
 * Xác thực & áp dụng thử mã giảm giá
 * POST /api/coupons/validate
 */
function validateCoupon(): void {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);
    
    if (!$data || empty($data['coupon_code']) || !isset($data['subtotal'])) {
        jsonResponse(false, 'Vui lòng cung cấp coupon_code và subtotal hợp lệ', null, 400);
    }
    
    $couponCode = trim($data['coupon_code']);
    $subtotal = (float)$data['subtotal'];
    
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        $pdo->exec("SET time_zone = '+07:00'");
        
        $stmtCoupon = $pdo->prepare("SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1");
        $stmtCoupon->execute([$couponCode]);
        $coupon = $stmtCoupon->fetch(PDO::FETCH_ASSOC);
        
        if (!$coupon) {
            jsonResponse(false, 'Mã giảm giá không tồn tại hoặc đã bị khóa', null, 400);
        }
        
        // Kiểm tra điều kiện hiệu lực
        $now = date('Y-m-d H:i:s');
        if (!empty($coupon['starts_at']) && $coupon['starts_at'] > $now) {
            jsonResponse(false, 'Mã giảm giá chưa đến thời gian áp dụng', null, 400);
        }
        if (!empty($coupon['expires_at']) && $coupon['expires_at'] < $now) {
            jsonResponse(false, 'Mã giảm giá đã hết hạn sử dụng', null, 400);
        }
        if (!empty($coupon['minimum_order_amount']) && $subtotal < (float)$coupon['minimum_order_amount']) {
            jsonResponse(false, 'Đơn hàng chưa đạt giá trị tối thiểu để sử dụng mã này (Tối thiểu: ' . number_format((float)$coupon['minimum_order_amount']) . 'đ)', null, 400);
        }
        if ($coupon['usage_limit'] !== null && (int)$coupon['used_count'] >= (int)$coupon['usage_limit']) {
            jsonResponse(false, 'Mã giảm giá đã hết lượt sử dụng', null, 400);
        }
        $userId = getAuthUserId();
        if ($userId && $coupon['usage_limit_per_user'] !== null) {
            $stmtUserUsage = $pdo->prepare('SELECT COUNT(*) FROM order_coupon_usages WHERE coupon_id = ? AND user_id = ?');
            $stmtUserUsage->execute([$coupon['coupon_id'], $userId]);
            if ((int)$stmtUserUsage->fetchColumn() >= (int)$coupon['usage_limit_per_user']) {
                jsonResponse(false, 'Bạn đã dùng hết lượt của mã giảm giá này.', null, 400);
            }
        }
        
        // Tính tiền giảm
        $discountAmount = 0.0;
        if ($coupon['discount_type'] === 'percentage') {
            $discountAmount = $subtotal * ((float)$coupon['discount_value'] / 100);
            if (!empty($coupon['maximum_discount']) && $discountAmount > (float)$coupon['maximum_discount']) {
                $discountAmount = (float)$coupon['maximum_discount'];
            }
        } else {
            $discountAmount = (float)$coupon['discount_value'];
        }
        
        if ($discountAmount > $subtotal) {
            $discountAmount = $subtotal;
        }
        
        jsonResponse(true, 'Mã giảm giá hợp lệ', [
            'coupon_code'     => $coupon['code'],
            'coupon_name'     => $coupon['coupon_name'],
            'discount_type'   => $coupon['discount_type'],
            'discount_value'  => (float)$coupon['discount_value'],
            'discount_amount' => $discountAmount,
            'description'     => $coupon['description']
        ]);
        
    } catch (Throwable $e) {
        error_log('[ZoSan validateCoupon] ' . $e->getMessage());
        jsonResponse(false, 'Không thể kiểm tra mã giảm giá lúc này.', null, 500);
    }
}

/**
 * Admin xác nhận thanh toán thủ công sau khi đối soát (VietQR / chuyển khoản / COD)
 * POST /api/orders/{identifier}/confirm-payment
 * POST /api/orders/{identifier}/pay
 */
function confirmOrderPayment(?int $orderId = null): void {
    $userId = getAuthUserId();
    if (!$userId) {
        jsonResponse(false, 'Vui lòng đăng nhập.', null, 401);
    }
    $data = json_decode(file_get_contents('php://input'), true);
    if (!is_array($data)) {
        jsonResponse(false, 'Dữ liệu thanh toán không hợp lệ.', null, 400);
    }
    $resolvedId = resolveOrderId($orderId);
    if (!$resolvedId) {
        $resolvedId = filter_var($data['order_id'] ?? null, FILTER_VALIDATE_INT);
    }
    if (!$resolvedId || $resolvedId <= 0) {
        jsonResponse(false, 'Mã đơn hàng không hợp lệ.', null, 400);
    }
    $paymentMethod = strtolower(trim((string)($data['payment_method'] ?? 'vietqr')));
    // VNPAY payments must go through the signed callback, not manual confirmation.
    if (!in_array($paymentMethod, ['cod', 'bank_transfer', 'vietqr', 'qr'], true)) {
        jsonResponse(false, 'Phương thức thanh toán không hỗ trợ xác nhận thủ công.', null, 400);
    }
    if ($paymentMethod === 'qr') {
        $paymentMethod = 'vietqr';
    }
    $transactionCode = trim((string)($data['transaction_code'] ?? ''));
    $note = trim((string)($data['note'] ?? ''));
    if (strlen($transactionCode) > 150) {
        jsonResponse(false, 'Mã giao dịch quá dài.', null, 400);
    }

    $pdo = null;
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        // Manual confirmation is an admin reconciliation action, not proof
        // of payment supplied by a buyer clicking a button.
        $actorStmt = $pdo->prepare('SELECT role, is_banned FROM users WHERE user_id = ?');
        $actorStmt->execute([$userId]);
        $actor = $actorStmt->fetch(PDO::FETCH_ASSOC);
        if (!$actor || $actor['role'] !== 'admin' || (int)$actor['is_banned'] === 1) {
            jsonResponse(false, 'Chỉ quản trị viên được xác nhận sau khi đối soát thanh toán.', null, 403);
        }

        $pdo->beginTransaction();
        $stmtOrder = $pdo->prepare('SELECT * FROM orders WHERE order_id = ? LIMIT 1 FOR UPDATE');
        $stmtOrder->execute([$resolvedId]);
        $order = $stmtOrder->fetch(PDO::FETCH_ASSOC);
        if (!$order) {
            $pdo->rollBack();
            jsonResponse(false, 'Không tìm thấy đơn hàng.', null, 404);
        }
        $storedMethod = $order['payment_method'] ?? null;
        if ($storedMethod === 'qr') {
            $storedMethod = 'vietqr';
        }
        if ($storedMethod !== $paymentMethod) {
            $pdo->rollBack();
            jsonResponse(false, 'Phương thức xác nhận không khớp phương thức đã lưu của đơn.', null, 409);
        }
        if (in_array($order['status'], ['cancelled', 'refunded', 'failed'], true)
            || in_array($order['payment_status'], ['refunded', 'partially_refunded'], true)) {
            $pdo->rollBack();
            jsonResponse(false, 'Đơn hàng không thể xác nhận thanh toán ở trạng thái này.', null, 409);
        }
        $paidStmt = $pdo->prepare("SELECT transaction_id, transaction_code FROM payment_transactions WHERE order_id = ? AND status IN ('paid', 'success') ORDER BY transaction_id DESC LIMIT 1 FOR UPDATE");
        $paidStmt->execute([$resolvedId]);
        $existing = $paidStmt->fetch(PDO::FETCH_ASSOC);
        $alreadyProcessed = $order['payment_status'] === 'paid';
        if ($alreadyProcessed) {
            if (!$existing) {
                $pdo->rollBack();
                jsonResponse(false, 'Đơn đã thanh toán nhưng thiếu giao dịch. Cần đối soát dữ liệu cũ.', null, 409);
            }
            $transactionId = (int)$existing['transaction_id'];
            $transactionCode = $existing['transaction_code'];
        } else {
            if ($existing) {
                $pdo->rollBack();
                jsonResponse(false, 'Giao dịch và đơn hàng không khớp trạng thái. Cần đối soát.', null, 409);
            }
            if ($transactionCode === '') {
                $transactionCode = 'MANUAL-' . $resolvedId . '-' . bin2hex(random_bytes(12));
            }
            if ($note === '') {
                $note = 'Admin #' . $userId . ' xác nhận thanh toán đơn #' . $order['order_number'];
            }
            // No nested catch: a failed INSERT must abort the entire transaction.
            // vnp_txn_ref is reserved for VNPAY; manual references use transaction_code.
            $stmtTxn = $pdo->prepare(
                "INSERT INTO payment_transactions
                 (order_id, transaction_code, payment_method, amount, currency, status, notes, paid_at)
                 VALUES (?, ?, ?, ?, ?, 'paid', ?, NOW())"
            );
            $stmtTxn->execute([
                $resolvedId, $transactionCode, $paymentMethod,
                $order['total_amount'], $order['currency'], $note,
            ]);
            $transactionId = (int)$pdo->lastInsertId();
            $stmtUpdate = $pdo->prepare(
                "UPDATE orders SET payment_status = 'paid', paid_amount = total_amount,
                 updated_at = NOW() WHERE order_id = ?"
            );
            $stmtUpdate->execute([$resolvedId]);
        }
        // Read before commit too: any DB failure still has a rollback path.
        $stmtRefetched = $pdo->prepare('SELECT * FROM orders WHERE order_id = ? LIMIT 1');
        $stmtRefetched->execute([$resolvedId]);
        $updatedOrder = $stmtRefetched->fetch(PDO::FETCH_ASSOC);
        $pdo->commit();
        if (!$alreadyProcessed && !empty($order['user_id'])) {
            $paidFormatted = number_format((float)$order['total_amount'], 0, ',', '.') . ' ₫';
            NotificationService::notifyFromHook(
                $pdo,
                (int)$order['user_id'],
                'payment',
                'Đã xác nhận thanh toán đơn #' . ($order['order_number'] ?? $resolvedId),
                "Khoản thanh toán {$paidFormatted} cho đơn hàng #" . ($order['order_number'] ?? $resolvedId) . ' đã được SportHub xác nhận.',
                '/orders',
                'order',
                $resolvedId
            );
        }
    } catch (Throwable $e) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[ZoSan confirmOrderPayment] ' . $e->getMessage());
        jsonResponse(false, 'Không thể ghi nhận thanh toán. Các thay đổi đã được rollback.', null, 500);
    }
    jsonResponse(true, $alreadyProcessed ? 'Đơn hàng đã được ghi nhận thanh toán trước đó.' : 'Xác nhận thanh toán thành công.', [
        'order' => $updatedOrder,
        'transaction_id' => $transactionId,
        'payment_status' => 'paid',
        'status' => $updatedOrder['status'],
        'total_amount' => (float)$updatedOrder['total_amount'],
        'transaction_code' => $transactionCode,
        'already_processed' => $alreadyProcessed,
    ]);
}

/** All early checkout exits release transaction locks and undo partial writes. */
function orderCheckoutResponse(?PDO $pdo, bool $success, string $message, $data = null, int $statusCode = 200): void {
    if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    jsonResponse($success, $message, $data, $statusCode);
}

function zosanBankTransferConfig(): ?array {
    $read = static function (string $key): string {
        $value = getenv($key);
        return trim((string)($value !== false ? $value : ($_ENV[$key] ?? '')));
    };
    if ($read('BANK_TRANSFER_ENABLED') !== '1') return null;
    $bin = $read('BANK_TRANSFER_BIN');
    $account = $read('BANK_TRANSFER_ACCOUNT');
    $name = $read('BANK_TRANSFER_ACCOUNT_NAME');
    $bankName = $read('BANK_TRANSFER_BANK_NAME');
    if (!preg_match('/^[0-9]{6}$/D', $bin) || !preg_match('/^[0-9]{6,30}$/D', $account)
        || $name === '' || $bankName === '' || strlen($name) > 100 || strlen($bankName) > 150) return null;
    return ['bin' => $bin, 'account' => $account, 'account_name' => $name, 'bank_name' => $bankName];
}

function getCheckoutPaymentOptions(): void {
    header('Cache-Control: no-store');
    jsonResponse(true, 'Phương thức thanh toán', ['bank_transfer' => zosanBankTransferConfig()]);
}
