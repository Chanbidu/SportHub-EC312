<?php

declare(strict_types=1);

/**
 * SportHub Admin Orders API.
 *
 * GET   /api/admin/orders
 * GET   /api/admin/orders/csrf
 * GET   /api/admin/orders/{identifier}
 * PATCH /api/admin/orders/{identifier}/status
 * POST  /api/admin/orders/{identifier}/confirm-payment
 *
 * Cập nhật trạng thái đơn hàng tách riêng với xác nhận thanh toán thủ công
 * (COD / VietQR / chuyển khoản) để bảo đảm tính toàn vẹn dữ liệu giao dịch.
 */
final class AdminOrderController
{
    private const PAGE_LIMIT_MAX = 50;
    private const ORDER_STATUSES = [
        'pending', 'confirmed', 'processing', 'packing', 'shipping',
        'delivered', 'completed', 'cancelled', 'refunded', 'failed',
    ];
    private const PAYMENT_STATUSES = [
        'unpaid', 'pending', 'paid', 'partially_refunded', 'refunded', 'failed',
    ];
    private const NEXT_STATUS = [
        'pending' => 'confirmed',
        'confirmed' => 'processing',
        'processing' => 'packing',
        'packing' => 'shipping',
        'shipping' => 'delivered',
        'delivered' => 'completed',
    ];
    private const FULFILLMENT_FOR_STATUS = [
        'processing' => 'processing',
        'packing' => 'packed',
        'shipping' => 'shipped',
        'delivered' => 'delivered',
        'completed' => 'delivered',
    ];

    private function db(): PDO
    {
        require_once __DIR__ . '/../database/config.php';
        $pdo = (new Database())->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        return $pdo;
    }

    private const MANUAL_PAYMENT_METHODS = ['cod', 'bank_transfer', 'vietqr', 'qr'];

    private function authorize(): array
    {
        require_once __DIR__ . '/../middleware/auth.php';
        return requireAdmin();
    }

    private function normalizePaymentMethod(?string $method): string
    {
        $normalized = strtolower(trim((string)$method));
        return $normalized === 'qr' ? 'vietqr' : $normalized;
    }

    private function canConfirmPayment(array $order): bool
    {
        if ((string)($order['order_type'] ?? '') !== 'product') {
            return false;
        }
        if (in_array((string)($order['status'] ?? ''), ['cancelled', 'refunded', 'failed'], true)) {
            return false;
        }
        if (!in_array((string)($order['payment_status'] ?? ''), ['unpaid', 'pending'], true)) {
            return false;
        }
        $method = $this->normalizePaymentMethod($order['payment_method'] ?? null);
        return in_array($method, ['cod', 'bank_transfer', 'vietqr'], true);
    }

    private function paymentBlockReason(array $order): ?string
    {
        if ((string)($order['order_type'] ?? '') !== 'product') {
            return null;
        }
        $status = (string)($order['status'] ?? '');
        $payment = (string)($order['payment_status'] ?? '');
        $method = $this->normalizePaymentMethod($order['payment_method'] ?? null);
        $next = self::NEXT_STATUS[$status] ?? null;
        if ($next === null || !in_array($payment, ['unpaid', 'pending'], true)) {
            return null;
        }
        if ($next === 'shipping' && $method !== 'cod') {
            return 'prepaid_shipping_requires_payment';
        }
        if ($next === 'completed') {
            return 'completion_requires_payment';
        }
        return null;
    }

    private function send(int $status, bool $success, string $message, array $data = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function positiveInteger(mixed $value): ?int
    {
        $parsed = filter_var($value, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        return $parsed === false ? null : (int)$parsed;
    }

    private function orderId(): int
    {
        $params = $GLOBALS['route_params'] ?? [];
        $id = $this->positiveInteger($params['identifier'] ?? null);
        if ($id === null) {
            $this->send(400, false, 'Mã đơn hàng không hợp lệ.');
        }
        return $id;
    }

    private function nextStatus(array $order): ?string
    {
        $type = (string)($order['order_type'] ?? '');
        $status = (string)($order['status'] ?? '');
        $payment = (string)($order['payment_status'] ?? '');
        $method = strtolower((string)($order['payment_method'] ?? ''));

        // Đơn sân hoặc hỗn hợp cần workflow riêng.
        if ($type !== 'product') {
            return null;
        }
        if (in_array($payment, ['refunded', 'partially_refunded', 'failed'], true)) {
            return null;
        }
        $next = self::NEXT_STATUS[$status] ?? null;
        if ($next === null) {
            return null;
        }
        // Không giao đơn chưa thanh toán bằng hình thức trả trước.
        if ($next === 'shipping' && $payment !== 'paid' && $method !== 'cod') {
            return null;
        }
        // Tránh vô tình tính doanh thu COD chưa thu hoặc đơn chưa thanh toán.
        if ($next === 'completed' && $payment !== 'paid') {
            return null;
        }
        return $next;
    }

    /** Danh sach co loc, tim kiem, phan trang tu server. */
    public function index(): void
    {
        $this->authorize();
        $page = min(100000, $this->positiveInteger($_GET['page'] ?? 1) ?? 1);
        $limit = min(self::PAGE_LIMIT_MAX, $this->positiveInteger($_GET['limit'] ?? 10) ?? 10);
        $status = trim((string)($_GET['status'] ?? ''));
        $payment = trim((string)($_GET['payment_status'] ?? ''));
        $type = trim((string)($_GET['order_type'] ?? ''));
        $query = trim((string)($_GET['q'] ?? ''));

        if ($status !== '' && !in_array($status, self::ORDER_STATUSES, true)) {
            $this->send(400, false, 'Bộ lọc trạng thái đơn hàng không hợp lệ.');
        }
        if ($payment !== '' && !in_array($payment, self::PAYMENT_STATUSES, true)) {
            $this->send(400, false, 'Bộ lọc trạng thái thanh toán không hợp lệ.');
        }
        if ($type !== '' && !in_array($type, ['product', 'booking', 'mixed'], true)) {
            $this->send(400, false, 'Bộ lọc loại đơn không hợp lệ.');
        }
        if (strlen($query) > 120) {
            $this->send(400, false, 'Từ khóa tìm kiếm quá dài (tối đa 120 ký tự).');
        }

        $clauses = [];
        $params = [];
        if ($status !== '') {
            $clauses[] = 'o.status = ?';
            $params[] = $status;
        }
        if ($payment !== '') {
            $clauses[] = 'o.payment_status = ?';
            $params[] = $payment;
        }
        if ($type !== '') {
            $clauses[] = 'o.order_type = ?';
            $params[] = $type;
        }
        if ($query !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $query);
            $clauses[] = '(o.order_number LIKE ? OR u.email LIKE ? OR o.shipping_recipient_name LIKE ? OR o.shipping_phone LIKE ?)';
            $pattern = '%' . $escaped . '%';
            array_push($params, $pattern, $pattern, $pattern, $pattern);
        }
        $where = $clauses ? ' WHERE ' . implode(' AND ', $clauses) : '';

        try {
            $pdo = $this->db();
            $from = ' FROM orders o INNER JOIN users u ON u.user_id = o.user_id';
            $countStmt = $pdo->prepare('SELECT COUNT(*)' . $from . $where);
            $countStmt->execute($params);
            $total = (int)$countStmt->fetchColumn();
            $totalPages = max(1, (int)ceil($total / $limit));
            $page = min($page, $totalPages);
            $offset = ($page - 1) * $limit;

            $sql = 'SELECT o.order_id, o.order_number, o.order_type, o.status, '
                . 'o.payment_status, o.payment_method, o.fulfillment_status, '
                . 'o.currency, o.total_amount, o.paid_amount, o.refund_amount, '
                . 'o.shipping_recipient_name, o.created_at, o.updated_at, '
                . 'u.email, u.first_name, u.last_name'
                . $from . $where
                . ' ORDER BY o.created_at DESC, o.order_id DESC LIMIT ? OFFSET ?';
            $stmt = $pdo->prepare($sql);
            $position = 1;
            foreach ($params as $param) {
                $stmt->bindValue($position++, $param, PDO::PARAM_STR);
            }
            $stmt->bindValue($position++, $limit, PDO::PARAM_INT);
            $stmt->bindValue($position, $offset, PDO::PARAM_INT);
            $stmt->execute();
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Chỉ số tổng quan toàn hệ thống, không phải tổng của trang hiện tại.
            $summary = $pdo->query("SELECT COUNT(*) total,
                SUM(status = 'pending') pending,
                SUM(status IN ('confirmed','processing','packing')) processing,
                SUM(status = 'shipping') shipping,
                SUM(status IN ('delivered','completed')) finished
                FROM orders")->fetch(PDO::FETCH_ASSOC) ?: [];

            $this->send(200, true, 'Lấy danh sách đơn hàng thành công.', [
                'orders' => $orders,
                'pagination' => [
                    'page' => $page, 'limit' => $limit,
                    'total' => $total, 'total_pages' => $totalPages,
                ],
                'summary' => array_map('intval', [
                    'total' => $summary['total'] ?? 0,
                    'pending' => $summary['pending'] ?? 0,
                    'processing' => $summary['processing'] ?? 0,
                    'shipping' => $summary['shipping'] ?? 0,
                    'finished' => $summary['finished'] ?? 0,
                ]),
            ]);
        } catch (Throwable $e) {
            error_log('AdminOrderController::index ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh sách đơn hàng.');
        }
    }

    /** Lấy dữ liệu chi tiết ở thời điểm click, không dùng API đơn của khách hàng. */
    public function show(): void
    {
        $this->authorize();
        $id = $this->orderId();
        try {
            $pdo = $this->db();
            $stmt = $pdo->prepare('SELECT o.*, u.email, u.first_name, u.last_name '
                . 'FROM orders o INNER JOIN users u ON u.user_id = o.user_id '
                . 'WHERE o.order_id = ? LIMIT 1');
            $stmt->execute([$id]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$order) {
                $this->send(404, false, 'Không tìm thấy đơn hàng.');
            }
            $itemsStmt = $pdo->prepare('SELECT order_item_id, product_name, variant_name, sku, image_url, '
                . 'quantity, unit_price, discount_amount, total_amount FROM order_items WHERE order_id = ? ORDER BY order_item_id');
            $itemsStmt->execute([$id]);
            $transactionsStmt = $pdo->prepare('SELECT transaction_id, transaction_code, payment_method, amount, status, notes, paid_at, created_at '
                . 'FROM payment_transactions WHERE order_id = ? ORDER BY transaction_id DESC');
            $transactionsStmt->execute([$id]);
            $returnRequests = [];
            try {
                $retStmt = $pdo->prepare('SELECT return_request_id, request_type, reason_code, reason_description, status, refund_amount, requested_at, processed_at, admin_note '
                    . 'FROM return_requests WHERE order_id = ? ORDER BY requested_at DESC, return_request_id DESC');
                $retStmt->execute([$id]);
                $returnRequests = $retStmt->fetchAll(PDO::FETCH_ASSOC);
            } catch (Throwable $retErr) {
                error_log('AdminOrderController::show returns ' . $retErr->getMessage());
            }
            $this->send(200, true, 'Lấy chi tiết đơn hàng thành công.', [
                'order' => $order,
                'items' => $itemsStmt->fetchAll(PDO::FETCH_ASSOC),
                'transactions' => $transactionsStmt->fetchAll(PDO::FETCH_ASSOC),
                'return_requests' => $returnRequests,
                'next_status' => $this->nextStatus($order),
                'can_confirm_payment' => $this->canConfirmPayment($order),
                'payment_block_reason' => $this->paymentBlockReason($order),
            ]);
        } catch (Throwable $e) {
            error_log('AdminOrderController::show ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải chi tiết đơn hàng.');
        }
    }

    /** Token session cho request ghi dữ liệu. Chỉ Admin mới được nhận token. */
    public function csrf(): void
    {
        $this->authorize();
        if (empty($_SESSION['admin_orders_csrf'])) {
            $_SESSION['admin_orders_csrf'] = bin2hex(random_bytes(32));
        }
        $this->send(200, true, 'Token hợp lệ.', [
            'csrf_token' => $_SESSION['admin_orders_csrf'],
        ]);
    }

    /** Chỉ cho phép tiến 1 bước workflow; tuyệt đối không đánh dấu paid hoặc hoàn tiền. */
    public function updateStatus(): void
    {
        $this->authorize();
        $id = $this->orderId();
        $expectedToken = (string)($_SESSION['admin_orders_csrf'] ?? '');
        $providedToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expectedToken === '' || $providedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            $this->send(403, false, 'Phiên xác thực thao tác đã hết hạn. Hãy tải lại trang.');
        }
        $raw = file_get_contents('php://input');
        if ($raw === false || strlen($raw) > 8192) {
            $this->send(400, false, 'Nội dung yêu cầu quá lớn hoặc không hợp lệ.');
        }
        $body = json_decode($raw, true);
        if (!is_array($body) || !is_string($body['status'] ?? null)
            || !is_string($body['expected_status'] ?? null)) {
            $this->send(400, false, 'Thiếu trạng thái mới hoặc trạng thái đơn hàng đang xem.');
        }
        $target = $body['status'];
        $expected = $body['expected_status'];
        if (!in_array($target, self::ORDER_STATUSES, true)
            || !in_array($expected, self::ORDER_STATUSES, true)) {
            $this->send(400, false, 'Trạng thái đơn hàng không hợp lệ.');
        }

        $pdo = null;
        try {
            $pdo = $this->db();
            $pdo->beginTransaction();
            $stmt = $pdo->prepare('SELECT order_id, user_id, order_number, order_type, status, payment_status, payment_method '
                . 'FROM orders WHERE order_id = ? FOR UPDATE');
            $stmt->execute([$id]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$order) {
                $pdo->rollBack();
                $this->send(404, false, 'Đơn hàng không tồn tại.');
            }
            if ($order['status'] !== $expected) {
                $pdo->rollBack();
                $this->send(409, false, 'Đơn hàng đã được thay đổi ở nơi khác. Vui lòng tải lại.');
            }
            $next = $this->nextStatus($order);
            if ($next === null || $next !== $target) {
                $pdo->rollBack();
                $this->send(409, false, 'Không thể chuyển sang trạng thái này. Kiểm tra luồng xử lý và thanh toán.');
            }

            $fields = ['status = ?', 'updated_at = NOW()'];
            $params = [$target];
            if (isset(self::FULFILLMENT_FOR_STATUS[$target])) {
                $fields[] = 'fulfillment_status = ?';
                $params[] = self::FULFILLMENT_FOR_STATUS[$target];
            }
            $timestampColumn = [
                'confirmed' => 'confirmed_at',
                'shipping' => 'shipped_at',
                'delivered' => 'delivered_at',
                'completed' => 'completed_at',
            ][$target] ?? null;
            if ($timestampColumn !== null) {
                $fields[] = $timestampColumn . ' = COALESCE(' . $timestampColumn . ', NOW())';
            }
            $params[] = $id;
            $update = $pdo->prepare('UPDATE orders SET ' . implode(', ', $fields) . ' WHERE order_id = ?');
            $update->execute($params);

            // Đồng bộ trạng thái vận đơn & ghi lịch sử tracking_events
            try {
                $shipStmt = $pdo->prepare('SELECT shipment_id FROM shipments WHERE order_id = ? ORDER BY shipment_id DESC LIMIT 1');
                $shipStmt->execute([$id]);
                $shipmentId = $shipStmt->fetchColumn();
                if ($shipmentId) {
                    $shipStatusMap = [
                        'confirmed'  => 'pending',
                        'processing' => 'pending',
                        'packing'    => 'picked_up',
                        'shipping'   => 'in_transit',
                        'delivered'  => 'delivered',
                        'completed'  => 'delivered',
                    ];
                    $descMap = [
                        'confirmed'  => 'Đơn hàng đã được SportHub xác nhận.',
                        'processing' => 'Đang chuẩn bị hàng / thực hiện dịch vụ kỹ thuật (đan vợt, dán mặt vợt).',
                        'packing'    => 'Đơn hàng đã được đóng gói xong và sẵn sàng bàn giao.',
                        'shipping'   => 'Đơn hàng đã bàn giao cho đơn vị vận chuyển và đang trên đường giao.',
                        'delivered'  => 'Đơn hàng đã được giao thành công đến người nhận.',
                        'completed'  => 'Đơn hàng hoàn tất. Cảm ơn bạn đã mua sắm tại SportHub!',
                    ];
                    $newShipStatus = $shipStatusMap[$target] ?? 'pending';
                    $shipUpdate = $pdo->prepare('UPDATE shipments SET status = ?, shipped_at = CASE WHEN ? = "in_transit" THEN COALESCE(shipped_at, NOW()) ELSE shipped_at END, delivered_at = CASE WHEN ? = "delivered" THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END WHERE shipment_id = ?');
                    $shipUpdate->execute([$newShipStatus, $newShipStatus, $newShipStatus, (int)$shipmentId]);

                    $evInsert = $pdo->prepare('INSERT INTO shipment_tracking_events (shipment_id, status, description, location, event_time) VALUES (?, ?, ?, ?, NOW())');
                    $evInsert->execute([(int)$shipmentId, $target, $descMap[$target] ?? ('Cập nhật trạng thái: ' . $target), 'Hệ thống SportHub O2O']);
                }
            } catch (Throwable $shipSyncErr) {
                error_log('AdminOrderController shipment sync: ' . $shipSyncErr->getMessage());
            }

            $pdo->commit();
            if (!empty($order['user_id'])) {
                require_once __DIR__ . '/../services/NotificationService.php';
                $statusLabels = [
                    'confirmed' => 'đã được xác nhận',
                    'processing' => 'đang được chuẩn bị',
                    'packing' => 'đã đóng gói xong',
                    'shipping' => 'đang trên đường giao đến bạn',
                    'delivered' => 'đã được giao thành công',
                    'completed' => 'đã hoàn tất',
                ];
                $label = $statusLabels[$target] ?? $target;
                $orderNo = (string)($order['order_number'] ?? $id);
                NotificationService::notifyFromHook(
                    $pdo,
                    (int)$order['user_id'],
                    'order',
                    "Cập nhật đơn hàng #{$orderNo}",
                    "Đơn hàng #{$orderNo} của bạn {$label}.",
                    '/orders?order_id=' . $id,
                    'order',
                    $id
                );
            }
            $this->send(200, true, 'Đã cập nhật trạng thái đơn hàng.', [
                'order_id' => $id, 'from_status' => $expected, 'status' => $target,
            ]);
        } catch (Throwable $e) {
            if ($pdo instanceof PDO && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('AdminOrderController::updateStatus ' . $e->getMessage());
            $this->send(500, false, 'Không thể cập nhật trạng thái đơn hàng.');
        }
    }

    /**
     * Xác nhận đã thu tiền thủ công (COD / VietQR / chuyển khoản ngân hàng).
     * POST /api/admin/orders/{identifier}/confirm-payment
     * Không cho phép xác nhận thủ công VNPAY (phải đi qua chữ ký IPN/callback).
     */
    public function confirmPayment(): void
    {
        $admin = $this->authorize();
        $adminId = (int)($admin['user_id'] ?? 0);
        $id = $this->orderId();

        $expectedToken = (string)($_SESSION['admin_orders_csrf'] ?? '');
        $providedToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expectedToken === '' || $providedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            $this->send(403, false, 'Phiên xác thực thao tác đã hết hạn. Hãy tải lại trang.');
        }

        $raw = file_get_contents('php://input');
        if ($raw === false || strlen($raw) > 8192) {
            $this->send(400, false, 'Nội dung yêu cầu quá lớn hoặc không hợp lệ.');
        }
        $body = trim($raw) === '' ? [] : json_decode($raw, true);
        if (!is_array($body)) {
            $this->send(400, false, 'Dữ liệu xác nhận thanh toán không hợp lệ.');
        }

        $transactionCode = trim((string)($body['transaction_code'] ?? ''));
        $note = trim((string)($body['note'] ?? ''));
        if (strlen($transactionCode) > 150) {
            $this->send(400, false, 'Mã giao dịch quá dài (tối đa 150 ký tự).');
        }
        if (mb_strlen($note) > 500) {
            $this->send(400, false, 'Ghi chú đối soát quá dài (tối đa 500 ký tự).');
        }

        $pdo = null;
        try {
            $pdo = $this->db();
            $pdo->beginTransaction();

            $stmt = $pdo->prepare('SELECT order_id, user_id, order_number, order_type, status, payment_status, payment_method, total_amount, currency '
                . 'FROM orders WHERE order_id = ? FOR UPDATE');
            $stmt->execute([$id]);
            $order = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$order) {
                $pdo->rollBack();
                $this->send(404, false, 'Đơn hàng không tồn tại.');
            }
            if ((string)$order['order_type'] !== 'product') {
                $pdo->rollBack();
                $this->send(409, false, 'Chỉ hỗ trợ xác nhận thanh toán đơn sản phẩm tại đây.');
            }

            $storedMethod = $this->normalizePaymentMethod($order['payment_method'] ?? null);
            if (!in_array($storedMethod, self::MANUAL_PAYMENT_METHODS, true)) {
                $pdo->rollBack();
                $this->send(409, false, 'Phương thức thanh toán này không hỗ trợ xác nhận thủ công.');
            }
            if (in_array((string)$order['status'], ['cancelled', 'refunded', 'failed'], true)
                || in_array((string)$order['payment_status'], ['refunded', 'partially_refunded', 'failed'], true)) {
                $pdo->rollBack();
                $this->send(409, false, 'Đơn hàng không thể xác nhận thanh toán ở trạng thái hiện tại.');
            }

            $paidStmt = $pdo->prepare("SELECT transaction_id, transaction_code FROM payment_transactions WHERE order_id = ? AND status IN ('paid', 'success') ORDER BY transaction_id DESC LIMIT 1 FOR UPDATE");
            $paidStmt->execute([$id]);
            $existing = $paidStmt->fetch(PDO::FETCH_ASSOC);

            $alreadyProcessed = $order['payment_status'] === 'paid';
            if ($alreadyProcessed) {
                if (!$existing) {
                    $pdo->rollBack();
                    $this->send(409, false, 'Đơn đã thanh toán nhưng thiếu giao dịch. Cần đối soát dữ liệu cũ.');
                }
                $transactionId = (int)$existing['transaction_id'];
                $transactionCode = (string)$existing['transaction_code'];
            } else {
                if ($existing) {
                    $pdo->rollBack();
                    $this->send(409, false, 'Giao dịch và đơn hàng không khớp trạng thái. Cần đối soát.');
                }
                if ($transactionCode === '') {
                    $transactionCode = 'MANUAL-' . $id . '-' . bin2hex(random_bytes(8));
                }
                if ($note === '') {
                    $note = 'Admin #' . $adminId . ' xác nhận đối soát thanh toán (' . strtoupper($storedMethod) . ') đơn #' . $order['order_number'];
                }

                $stmtTxn = $pdo->prepare(
                    "INSERT INTO payment_transactions
                     (order_id, transaction_code, payment_method, amount, currency, status, notes, paid_at)
                     VALUES (?, ?, ?, ?, ?, 'paid', ?, NOW())"
                );
                $stmtTxn->execute([
                    $id,
                    $transactionCode,
                    $storedMethod,
                    $order['total_amount'],
                    $order['currency'] ?: 'VND',
                    $note,
                ]);
                $transactionId = (int)$pdo->lastInsertId();

                $stmtUpdate = $pdo->prepare(
                    "UPDATE orders SET payment_status = 'paid', paid_amount = total_amount, updated_at = NOW() WHERE order_id = ?"
                );
                $stmtUpdate->execute([$id]);
            }

            $refetch = $pdo->prepare('SELECT order_id, order_type, status, payment_status, payment_method, total_amount, paid_amount FROM orders WHERE order_id = ? LIMIT 1');
            $refetch->execute([$id]);
            $updated = $refetch->fetch(PDO::FETCH_ASSOC);

            $pdo->commit();
            if (!$alreadyProcessed && !empty($order['user_id'])) {
                require_once __DIR__ . '/../services/LoyaltyService.php';
                LoyaltyService::syncUser($pdo, (int)$order['user_id']);
                require_once __DIR__ . '/../services/NotificationService.php';
                $paidText = number_format((float)$order['total_amount'], 0, ',', '.') . ' ₫';
                NotificationService::notifyFromHook(
                    $pdo,
                    (int)$order['user_id'],
                    'payment',
                    "Thanh toán đơn #{$order['order_number']} đã được xác nhận",
                    "SportHub đã ghi nhận thanh toán {$paidText} cho đơn hàng #{$order['order_number']}.",
                    '/orders?order_id=' . $id,
                    'order',
                    $id
                );
            }
            $this->send(200, true, $alreadyProcessed ? 'Đơn hàng đã được ghi nhận thanh toán trước đó.' : 'Đã xác nhận thanh toán đơn hàng thành công.', [
                'order_id' => $id,
                'payment_status' => 'paid',
                'paid_amount' => (float)($updated['paid_amount'] ?? $order['total_amount']),
                'transaction_id' => $transactionId,
                'transaction_code' => $transactionCode,
                'already_processed' => $alreadyProcessed,
                'next_status' => $updated ? $this->nextStatus($updated) : null,
            ]);
        } catch (Throwable $e) {
            if ($pdo instanceof PDO && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('AdminOrderController::confirmPayment ' . $e->getMessage());
            $this->send(500, false, 'Không thể xác nhận thanh toán lúc này.');
        }
    }
}
