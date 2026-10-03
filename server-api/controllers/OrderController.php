<?php
declare(strict_types=1);

/**
 * Controller Quản lý Đơn hàng (ZoSan OrderController)
 * Xử lý đặt mua (Order) từ giỏ hàng, hủy đơn, xem danh sách/chi tiết đơn, kiểm tra mã giảm giá (Coupon).
 */

require_once __DIR__ . '/../database/config.php';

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
    $userId = getAuthUserId();
    if (!$userId) {
        jsonResponse(false, 'Vui lòng đăng nhập để đặt hàng', null, 401);
    }

    $input = file_get_contents('php://input');
    $data = json_decode($input, true);
    
    if (!$data || !is_array($data)) {
        jsonResponse(false, 'Dữ liệu không hợp lệ', null, 400);
    }

    $addressId = isset($data['address_id']) ? (int)$data['address_id'] : null;
    $recipientName = trim($data['shipping_recipient_name'] ?? '');
    $phone = trim($data['shipping_phone'] ?? '');
    $addressLine = trim($data['shipping_address_line'] ?? '');
    $ward = trim($data['shipping_ward'] ?? '');
    $district = trim($data['shipping_district'] ?? '');
    $province = trim($data['shipping_province'] ?? '');
    $couponCode = trim($data['coupon_code'] ?? '');
    $notes = trim($data['notes'] ?? '');

    // Validate thông tin giao hàng
    if (empty($recipientName) || empty($phone) || empty($addressLine) || empty($province)) {
        jsonResponse(false, 'Vui lòng cung cấp đầy đủ thông tin giao hàng bắt buộc (tên, số điện thoại, địa chỉ, tỉnh/thành phố)', null, 400);
    }

    try {
        $db = new Database();
        $pdo = $db->getConnection();
        
        // 1. Lấy giỏ hàng đang active của user
        $stmtCart = $pdo->prepare("SELECT cart_id FROM carts WHERE user_id = ? AND status = 'active' LIMIT 1");
        $stmtCart->execute([$userId]);
        $cart = $stmtCart->fetch(PDO::FETCH_ASSOC);
        
        if (!$cart) {
            jsonResponse(false, 'Giỏ hàng trống', null, 400);
        }
        
        $cartId = (int)$cart['cart_id'];
        
        // Lấy chi tiết giỏ hàng
        $queryItems = "
            SELECT ci.cart_item_id, ci.variant_id, ci.quantity, ci.unit_price as cart_price,
                   pv.sku, pv.variant_name, pv.price as variant_price, 
                   p.product_id, p.product_name, p.status as product_status,
                   (SELECT image_url FROM product_images pi WHERE pi.product_id = p.product_id ORDER BY is_primary DESC, sort_order ASC LIMIT 1) as image_url
            FROM cart_items ci
            JOIN product_variants pv ON ci.variant_id = pv.variant_id
            JOIN products p ON pv.product_id = p.product_id
            WHERE ci.cart_id = ?
        ";
        $stmtItems = $pdo->prepare($queryItems);
        $stmtItems->execute([$cartId]);
        $cartItems = $stmtItems->fetchAll(PDO::FETCH_ASSOC);
        
        if (empty($cartItems)) {
            jsonResponse(false, 'Giỏ hàng trống', null, 400);
        }
        
        $subtotal = 0.0;
        foreach ($cartItems as $item) {
            if ($item['product_status'] !== 'active') {
                jsonResponse(false, "Sản phẩm {$item['product_name']} hiện không còn bán", null, 400);
            }
            $price = (float)($item['variant_price'] ?? $item['cart_price'] ?? 0);
            $qty = (int)$item['quantity'];
            $subtotal += ($price * $qty);
        }
        
        // 2. Tính toán giảm giá từ coupon nếu có
        $discountAmount = 0.0;
        $coupon = null;
        
        if (!empty($couponCode)) {
            $stmtCoupon = $pdo->prepare("SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1");
            $stmtCoupon->execute([$couponCode]);
            $coupon = $stmtCoupon->fetch(PDO::FETCH_ASSOC);
            
            if (!$coupon) {
                jsonResponse(false, 'Mã giảm giá không tồn tại hoặc đã bị khóa', null, 400);
            }
            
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
            if (!empty($coupon['usage_limit']) && (int)$coupon['used_count'] >= (int)$coupon['usage_limit']) {
                jsonResponse(false, 'Mã giảm giá đã hết lượt sử dụng', null, 400);
            }
            
            // Tính số tiền giảm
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
        }
        
        $shippingFee = 0.0;
        $totalAmount = max(0.0, $subtotal - $discountAmount + $shippingFee);
        
        // Tạo order number: ZS + NămThángNgày + 4 số ngẫu nhiên
        $orderNumber = 'ZS' . date('Ymd') . str_pad((string)random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
        
        $pdo->beginTransaction();
        
        // 3. Tạo đơn hàng (orders)
        $queryOrder = "
            INSERT INTO orders (
                order_number, user_id, address_id, status, payment_status, fulfillment_status,
                currency, subtotal_amount, discount_amount, shipping_fee, total_amount,
                coupon_code, notes, shipping_recipient_name, shipping_phone, shipping_address_line,
                shipping_ward, shipping_district, shipping_province
            ) VALUES (
                ?, ?, ?, 'pending', 'unpaid', 'unfulfilled',
                'VND', ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?
            )
        ";
        $stmtOrder = $pdo->prepare($queryOrder);
        $stmtOrder->execute([
            $orderNumber, $userId, $addressId,
            $subtotal, $discountAmount, $shippingFee, $totalAmount,
            !empty($couponCode) ? $couponCode : null, $notes, $recipientName, $phone, $addressLine,
            $ward, $district, $province
        ]);
        
        $orderId = (int)$pdo->lastInsertId();
        
        // 4. Thêm chi tiết đơn hàng (order_items)
        $queryOrderItem = "
            INSERT INTO order_items (
                order_id, product_id, variant_id, product_name, variant_name, sku,
                image_url, unit_price, quantity, subtotal_amount, total_amount
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ";
        $stmtOrderItem = $pdo->prepare($queryOrderItem);
        
        $orderItemsData = [];
        foreach ($cartItems as $item) {
            $unitPrice = (float)($item['variant_price'] ?? $item['cart_price'] ?? 0);
            $qty = (int)$item['quantity'];
            $itemSubtotal = $unitPrice * $qty;
            $itemTotal = $itemSubtotal;
            $sku = !empty($item['sku']) ? $item['sku'] : ('SKU-' . $item['variant_id']);
            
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
                $itemTotal
            ]);
            
            $orderItemsData[] = [
                'product_id'   => $item['product_id'],
                'variant_id'   => $item['variant_id'],
                'product_name' => $item['product_name'],
                'variant_name' => $item['variant_name'],
                'sku'          => $sku,
                'image_url'    => $item['image_url'],
                'quantity'     => $qty,
                'unit_price'   => $unitPrice,
                'total_amount' => $itemTotal
            ];
        }
        
        // 5. Ghi nhận sử dụng coupon nếu có
        if ($coupon) {
            $stmtUsage = $pdo->prepare("INSERT INTO order_coupon_usages (coupon_id, order_id, user_id, discount_amount) VALUES (?, ?, ?, ?)");
            $stmtUsage->execute([$coupon['coupon_id'], $orderId, $userId, $discountAmount]);
            
            $stmtUpdateCoupon = $pdo->prepare("UPDATE coupons SET used_count = used_count + 1 WHERE coupon_id = ?");
            $stmtUpdateCoupon->execute([$coupon['coupon_id']]);
        }
        
        // 6. Cập nhật giỏ hàng sang trạng thái completed
        $stmtClearCart = $pdo->prepare("UPDATE carts SET status = 'completed' WHERE cart_id = ?");
        $stmtClearCart->execute([$cartId]);
        
        $pdo->commit();
        
        jsonResponse(true, 'Đặt hàng thành công', [
            'order_id'        => $orderId,
            'order_number'    => $orderNumber,
            'subtotal_amount' => $subtotal,
            'discount_amount' => $discountAmount,
            'shipping_fee'    => $shippingFee,
            'total_amount'    => $totalAmount,
            'items'           => $orderItemsData
        ], 201);
        
    } catch (PDOException $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(false, 'Lỗi cơ sở dữ liệu: ' . $e->getMessage(), null, 500);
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
    $limit = isset($_GET['limit']) ? max(1, (int)$_GET['limit']) : 10;
    $status = trim($_GET['status'] ?? '');
    
    $offset = ($page - 1) * $limit;
    
    try {
        $db = new Database();
        $pdo = $db->getConnection();
        
        $where = "user_id = ?";
        $params = [$userId];
        
        if (!empty($status)) {
            $where .= " AND status = ?";
            $params[] = $status;
        }
        
        // Count total
        $stmtCount = $pdo->prepare("SELECT COUNT(*) FROM orders WHERE $where");
        $stmtCount->execute($params);
        $total = (int)$stmtCount->fetchColumn();
        
        // Get data
        $query = "SELECT order_id, order_number, status, payment_status, fulfillment_status, 
                         currency, subtotal_amount, discount_amount, shipping_fee, total_amount, 
                         created_at 
                  FROM orders WHERE $where ORDER BY created_at DESC LIMIT ? OFFSET ?";
        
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
                'total_pages' => ceil($total / $limit)
            ]
        ]);
        
    } catch (PDOException $e) {
        jsonResponse(false, 'Lỗi cơ sở dữ liệu: ' . $e->getMessage(), null, 500);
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
        
        jsonResponse(true, 'Lấy chi tiết đơn hàng thành công', $order);
        
    } catch (PDOException $e) {
        jsonResponse(false, 'Lỗi cơ sở dữ liệu: ' . $e->getMessage(), null, 500);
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
        
        $pdo->beginTransaction();
        
        // Kiểm tra đơn hàng thuộc user và trạng thái hợp lệ
        $stmtCheck = $pdo->prepare("SELECT status, coupon_code FROM orders WHERE order_id = ? AND user_id = ?");
        $stmtCheck->execute([$resolvedId, $userId]);
        $order = $stmtCheck->fetch(PDO::FETCH_ASSOC);
        
        if (!$order) {
            $pdo->rollBack();
            jsonResponse(false, 'Không tìm thấy đơn hàng', null, 404);
        }
        
        if (!in_array($order['status'], ['pending', 'confirmed'])) {
            $pdo->rollBack();
            jsonResponse(false, 'Không thể hủy đơn hàng ở trạng thái này', null, 400);
        }
        
        // Cập nhật trạng thái hủy
        $stmtUpdate = $pdo->prepare("UPDATE orders SET status = 'cancelled', cancelled_at = NOW() WHERE order_id = ?");
        $stmtUpdate->execute([$resolvedId]);
        
        // Hoàn lại lượt dùng coupon nếu có
        if (!empty($order['coupon_code'])) {
            $stmtCoupon = $pdo->prepare("SELECT coupon_id FROM coupons WHERE code = ?");
            $stmtCoupon->execute([$order['coupon_code']]);
            $couponId = $stmtCoupon->fetchColumn();
            
            if ($couponId) {
                $stmtDelUsage = $pdo->prepare("DELETE FROM order_coupon_usages WHERE coupon_id = ? AND order_id = ?");
                $stmtDelUsage->execute([$couponId, $resolvedId]);
                
                $stmtDecCoupon = $pdo->prepare("UPDATE coupons SET used_count = GREATEST(0, used_count - 1) WHERE coupon_id = ?");
                $stmtDecCoupon->execute([$couponId]);
            }
        }
        
        $pdo->commit();
        
        jsonResponse(true, 'Hủy đơn hàng thành công');
        
    } catch (PDOException $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(false, 'Lỗi cơ sở dữ liệu: ' . $e->getMessage(), null, 500);
    }
}

/**
 * Xác thực & áp dụng thử mã giảm giá
 * POST /api/coupons/validate
 */
function validateCoupon(): void {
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
        if (!empty($coupon['usage_limit']) && (int)$coupon['used_count'] >= (int)$coupon['usage_limit']) {
            jsonResponse(false, 'Mã giảm giá đã hết lượt sử dụng', null, 400);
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
        
    } catch (PDOException $e) {
        jsonResponse(false, 'Lỗi cơ sở dữ liệu: ' . $e->getMessage(), null, 500);
    }
}
