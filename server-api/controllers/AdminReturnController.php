<?php

declare(strict_types=1);

/**
 * SportHub Admin Return / Exchange / Refund Requests API.
 *
 * GET   /api/admin/returns/csrf
 * GET   /api/admin/returns
 * GET   /api/admin/returns/{identifier}
 * PATCH /api/admin/returns/{identifier}/status
 */
final class AdminReturnController
{
    private const PAGE_LIMIT_MAX = 50;
    private const REQUEST_TYPES = ['return', 'exchange', 'refund'];
    private const RETURN_STATUSES = [
        'pending',
        'approved',
        'rejected',
        'shipping_back',
        'received',
        'processing',
        'completed',
        'cancelled',
    ];
    private const ACTIVE_REFUND_STATUSES = [
        'approved',
        'shipping_back',
        'received',
        'processing',
        'completed',
    ];
    private const ALLOWED_TRANSITIONS = [
        'pending' => ['approved', 'rejected'],
        'approved' => ['shipping_back', 'received', 'processing', 'completed', 'cancelled'],
        'shipping_back' => ['received', 'processing', 'completed', 'cancelled'],
        'received' => ['processing', 'completed', 'cancelled'],
        'processing' => ['completed', 'cancelled'],
        'completed' => [],
        'rejected' => [],
        'cancelled' => [],
    ];

    private function db(): PDO
    {
        require_once __DIR__ . '/../database/config.php';
        $pdo = (new Database())->getConnection();
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        return $pdo;
    }

    private function authorize(): array
    {
        require_once __DIR__ . '/../middleware/auth.php';
        return requireAdmin();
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

    private function returnId(): int
    {
        $params = $GLOBALS['route_params'] ?? [];
        $id = $this->positiveInteger($params['identifier'] ?? null);
        if ($id === null) {
            $this->send(400, false, 'Mã yêu cầu đổi trả không hợp lệ.');
        }
        return $id;
    }

    private function maxRefundable(PDO $pdo, array $order, int $excludeReturnId): float
    {
        $paymentStatus = (string)($order['payment_status'] ?? '');
        if (!in_array($paymentStatus, ['paid', 'partially_refunded'], true)) {
            return 0.0;
        }
        $paidAmount = (float)($order['order_paid_amount'] ?? $order['paid_amount'] ?? 0);
        if ($paidAmount <= 0) {
            $paidAmount = (float)($order['order_total_amount'] ?? $order['total_amount'] ?? 0);
        }
        $paidAmount = max(0.0, round($paidAmount, 2));

        $placeholders = implode(',', array_fill(0, count(self::ACTIVE_REFUND_STATUSES), '?'));
        $stmt = $pdo->prepare(
            "SELECT COALESCE(SUM(refund_amount), 0)
             FROM return_requests
             WHERE order_id = ? AND return_request_id <> ? AND status IN ({$placeholders})"
        );
        $stmt->execute(array_merge([(int)$order['order_id'], $excludeReturnId], self::ACTIVE_REFUND_STATUSES));
        $otherReserved = (float)$stmt->fetchColumn();

        $alreadyOrderRefunded = (float)($order['order_refund_amount'] ?? $order['refund_amount'] ?? 0);
        $allocated = max($otherReserved, $alreadyOrderRefunded);

        return max(0.0, round($paidAmount - $allocated, 2));
    }

    public function csrf(): void
    {
        $this->authorize();
        if (empty($_SESSION['admin_returns_csrf'])) {
            $_SESSION['admin_returns_csrf'] = bin2hex(random_bytes(32));
        }
        $this->send(200, true, 'Token hợp lệ.', [
            'csrf_token' => $_SESSION['admin_returns_csrf'],
        ]);
    }

    public function index(): void
    {
        $this->authorize();
        $page = min(100000, $this->positiveInteger($_GET['page'] ?? 1) ?? 1);
        $limit = min(self::PAGE_LIMIT_MAX, $this->positiveInteger($_GET['limit'] ?? 10) ?? 10);
        $status = trim((string)($_GET['status'] ?? ''));
        $requestType = trim((string)($_GET['request_type'] ?? ''));
        $query = trim((string)($_GET['q'] ?? ''));

        if ($status !== '' && !in_array($status, self::RETURN_STATUSES, true)) {
            $this->send(400, false, 'Bộ lọc trạng thái yêu cầu đổi trả không hợp lệ.');
        }
        if ($requestType !== '' && !in_array($requestType, self::REQUEST_TYPES, true)) {
            $this->send(400, false, 'Bộ lọc loại yêu cầu đổi trả không hợp lệ.');
        }
        if (strlen($query) > 120) {
            $this->send(400, false, 'Từ khóa tìm kiếm quá dài (tối đa 120 ký tự).');
        }

        $clauses = [];
        $params = [];
        if ($status !== '') {
            $clauses[] = 'rr.status = ?';
            $params[] = $status;
        }
        if ($requestType !== '') {
            $clauses[] = 'rr.request_type = ?';
            $params[] = $requestType;
        }
        if ($query !== '') {
            $clauses[] = '(o.order_number LIKE ? OR u.email LIKE ? OR o.shipping_recipient_name LIKE ? OR rr.reason_description LIKE ?)';
            $pattern = '%' . $query . '%';
            array_push($params, $pattern, $pattern, $pattern, $pattern);
        }
        $where = $clauses ? ' WHERE ' . implode(' AND ', $clauses) : '';

        try {
            $pdo = $this->db();
            $from = ' FROM return_requests rr'
                . ' INNER JOIN orders o ON o.order_id = rr.order_id'
                . ' INNER JOIN users u ON u.user_id = rr.user_id';

            $countStmt = $pdo->prepare('SELECT COUNT(*)' . $from . $where);
            $countStmt->execute($params);
            $total = (int)$countStmt->fetchColumn();
            $totalPages = max(1, (int)ceil($total / $limit));
            $page = min($page, $totalPages);
            $offset = ($page - 1) * $limit;

            $sql = 'SELECT rr.return_request_id, rr.order_id, rr.user_id, rr.request_type,'
                . ' rr.reason_code, rr.reason_description, rr.status, rr.refund_amount,'
                . ' rr.requested_at, rr.processed_at, rr.processed_by, rr.admin_note,'
                . ' o.order_number, o.status AS order_status, o.payment_status, o.payment_method,'
                . ' o.total_amount AS order_total_amount, o.paid_amount AS order_paid_amount,'
                . ' o.refund_amount AS order_refund_amount, o.shipping_recipient_name,'
                . ' u.email, u.first_name, u.last_name'
                . $from . $where
                . ' ORDER BY FIELD(rr.status, "pending", "approved", "shipping_back", "received", "processing", "completed", "rejected", "cancelled"),'
                . ' rr.requested_at DESC, rr.return_request_id DESC LIMIT ? OFFSET ?';

            $stmt = $pdo->prepare($sql);
            $pos = 1;
            foreach ($params as $param) {
                $stmt->bindValue($pos++, $param, PDO::PARAM_STR);
            }
            $stmt->bindValue($pos++, $limit, PDO::PARAM_INT);
            $stmt->bindValue($pos, $offset, PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $summary = $pdo->query("SELECT COUNT(*) total,
                SUM(status = 'pending') pending,
                SUM(status IN ('approved', 'shipping_back', 'received', 'processing')) in_progress,
                SUM(status = 'completed') completed,
                SUM(status IN ('rejected', 'cancelled')) closed_negative
                FROM return_requests")->fetch(PDO::FETCH_ASSOC) ?: [];

            $this->send(200, true, 'Lấy danh sách yêu cầu đổi trả thành công.', [
                'returns' => $rows,
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                    'total_pages' => $totalPages,
                ],
                'summary' => array_map('intval', [
                    'total' => $summary['total'] ?? 0,
                    'pending' => $summary['pending'] ?? 0,
                    'in_progress' => $summary['in_progress'] ?? 0,
                    'completed' => $summary['completed'] ?? 0,
                    'rejected' => $summary['closed_negative'] ?? 0,
                ]),
            ]);
        } catch (Throwable $e) {
            error_log('AdminReturnController::index ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải danh sách yêu cầu đổi trả.');
        }
    }

    public function show(): void
    {
        $this->authorize();
        $id = $this->returnId();

        try {
            $pdo = $this->db();
            $stmt = $pdo->prepare(
                'SELECT rr.*, '
                . 'o.order_number, o.order_type, o.status AS order_status, o.payment_status, o.payment_method, '
                . 'o.total_amount AS order_total_amount, o.paid_amount AS order_paid_amount, '
                . 'o.refund_amount AS order_refund_amount, o.currency, o.shipping_recipient_name, '
                . 'o.shipping_phone, o.created_at AS order_created_at, '
                . 'u.email, u.first_name, u.last_name, '
                . 'p.first_name AS processed_by_first_name, p.last_name AS processed_by_last_name, p.email AS processed_by_email '
                . 'FROM return_requests rr '
                . 'INNER JOIN orders o ON o.order_id = rr.order_id '
                . 'INNER JOIN users u ON u.user_id = rr.user_id '
                . 'LEFT JOIN users p ON p.user_id = rr.processed_by '
                . 'WHERE rr.return_request_id = ? LIMIT 1'
            );
            $stmt->execute([$id]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                $this->send(404, false, 'Không tìm thấy yêu cầu đổi trả.');
            }

            $itemsStmt = $pdo->prepare(
                'SELECT order_item_id, product_name, variant_name, sku, image_url, quantity, unit_price, total_amount '
                . 'FROM order_items WHERE order_id = ? ORDER BY order_item_id'
            );
            $itemsStmt->execute([(int)$row['order_id']]);

            $returnItemsStmt = $pdo->prepare(
                'SELECT ri.return_item_id, ri.order_item_id, ri.quantity, ri.reason, '
                . 'oi.product_name, oi.variant_name, oi.sku, oi.unit_price '
                . 'FROM return_items ri '
                . 'INNER JOIN order_items oi ON oi.order_item_id = ri.order_item_id '
                . 'WHERE ri.return_request_id = ? ORDER BY ri.return_item_id'
            );
            $returnItemsStmt->execute([$id]);

            $maxRefundable = $this->maxRefundable($pdo, $row, $id);
            $status = (string)$row['status'];

            $this->send(200, true, 'Lấy chi tiết yêu cầu đổi trả thành công.', [
                'return_request' => $row,
                'order_items' => $itemsStmt->fetchAll(PDO::FETCH_ASSOC),
                'return_items' => $returnItemsStmt->fetchAll(PDO::FETCH_ASSOC),
                'allowed_transitions' => self::ALLOWED_TRANSITIONS[$status] ?? [],
                'max_refundable' => $maxRefundable,
            ]);
        } catch (Throwable $e) {
            error_log('AdminReturnController::show ' . $e->getMessage());
            $this->send(500, false, 'Không thể tải chi tiết yêu cầu đổi trả.');
        }
    }

    public function updateStatus(): void
    {
        $admin = $this->authorize();
        $adminId = (int)($admin['user_id'] ?? 0);
        $id = $this->returnId();

        $expectedToken = (string)($_SESSION['admin_returns_csrf'] ?? '');
        $providedToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expectedToken === '' || $providedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            $this->send(403, false, 'Phiên xác thực thao tác đã hết hạn. Hãy tải lại trang.');
        }

        $raw = file_get_contents('php://input');
        if ($raw === false || strlen($raw) > 8192) {
            $this->send(400, false, 'Nội dung yêu cầu quá lớn hoặc không hợp lệ.');
        }
        $body = json_decode($raw, true);
        if (!is_array($body) || !is_string($body['status'] ?? null) || !is_string($body['expected_status'] ?? null)) {
            $this->send(400, false, 'Thiếu trạng thái mới hoặc trạng thái đang xem.');
        }

        $target = trim($body['status']);
        $expected = trim($body['expected_status']);
        if (!in_array($target, self::RETURN_STATUSES, true) || !in_array($expected, self::RETURN_STATUSES, true)) {
            $this->send(400, false, 'Trạng thái yêu cầu đổi trả không hợp lệ.');
        }

        $adminNote = isset($body['admin_note']) ? trim((string)$body['admin_note']) : null;
        if ($adminNote !== null && mb_strlen($adminNote) > 1000) {
            $this->send(400, false, 'Ghi chú xử lý quá dài (tối đa 1000 ký tự).');
        }
        if ($target === 'rejected' && ($adminNote === null || mb_strlen($adminNote) < 3)) {
            $this->send(422, false, 'Vui lòng nhập lý do từ chối yêu cầu (tối thiểu 3 ký tự).');
        }

        $hasRefundInput = array_key_exists('refund_amount', $body) && $body['refund_amount'] !== '' && $body['refund_amount'] !== null;
        $requestedRefund = null;
        if ($hasRefundInput) {
            if (!is_numeric($body['refund_amount'])) {
                $this->send(422, false, 'Số tiền hoàn không hợp lệ.');
            }
            $requestedRefund = round((float)$body['refund_amount'], 2);
            if (!is_finite($requestedRefund)) {
                $this->send(422, false, 'Số tiền hoàn không hợp lệ.');
            }
            if ($requestedRefund < 0) {
                $this->send(422, false, 'Số tiền hoàn không thể âm.');
            }
        }

        $pdo = null;
        try {
            $pdo = $this->db();
            $pdo->beginTransaction();

            $stmt = $pdo->prepare('SELECT * FROM return_requests WHERE return_request_id = ? FOR UPDATE');
            $stmt->execute([$id]);
            $ret = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$ret) {
                $pdo->rollBack();
                $this->send(404, false, 'Không tìm thấy yêu cầu đổi trả.');
            }

            $currentStatus = (string)$ret['status'];
            if ($currentStatus !== $expected) {
                $pdo->rollBack();
                $this->send(409, false, 'Yêu cầu đổi trả đã thay đổi ở nơi khác. Vui lòng tải lại.');
            }

            $allowed = self::ALLOWED_TRANSITIONS[$currentStatus] ?? [];
            if (!in_array($target, $allowed, true)) {
                $pdo->rollBack();
                $this->send(409, false, 'Không thể chuyển yêu cầu đổi trả sang trạng thái này.');
            }

            $orderStmt = $pdo->prepare(
                'SELECT order_id, user_id, order_number, status, payment_status, payment_method, total_amount, paid_amount, refund_amount, currency '
                . 'FROM orders WHERE order_id = ? FOR UPDATE'
            );
            $orderStmt->execute([(int)$ret['order_id']]);
            $order = $orderStmt->fetch(PDO::FETCH_ASSOC);
            if (!$order) {
                $pdo->rollBack();
                $this->send(404, false, 'Không tìm thấy đơn hàng liên kết với yêu cầu này.');
            }

            $maxRefundable = $this->maxRefundable($pdo, $order, $id);
            $finalRefund = $requestedRefund !== null ? $requestedRefund : round((float)$ret['refund_amount'], 2);

            if (in_array($target, ['rejected', 'cancelled'], true)) {
                $finalRefund = 0.0;
            } elseif ($finalRefund > $maxRefundable + 0.001) {
                $pdo->rollBack();
                $this->send(422, false, 'Số tiền hoàn vượt quá số tiền có thể hoàn của đơn hàng.');
            }

            $noteToSave = $adminNote !== null ? $adminNote : $ret['admin_note'];
            $updateRet = $pdo->prepare(
                'UPDATE return_requests '
                . 'SET status = ?, refund_amount = ?, admin_note = ?, processed_by = ?, processed_at = NOW() '
                . 'WHERE return_request_id = ?'
            );
            $updateRet->execute([$target, $finalRefund, $noteToSave, $adminId, $id]);

            // Khi hoàn tất yêu cầu có khoản hoàn tiền > 0: đồng bộ orders & ghi giao dịch hoàn tiền.
            if ($target === 'completed' && $finalRefund > 0) {
                $paidAmount = (float)$order['paid_amount'];
                if ($paidAmount <= 0) {
                    $paidAmount = (float)$order['total_amount'];
                }
                $newOrderRefund = min($paidAmount, round((float)$order['refund_amount'] + $finalRefund, 2));
                $isFullRefund = $newOrderRefund >= ($paidAmount - 0.01);
                $newPaymentStatus = $isFullRefund ? 'refunded' : 'partially_refunded';

                $orderFields = ['refund_amount = ?', 'payment_status = ?', 'updated_at = NOW()'];
                $orderParams = [$newOrderRefund, $newPaymentStatus];
                if ($isFullRefund && (string)$ret['request_type'] !== 'exchange') {
                    $orderFields[] = 'status = ?';
                    $orderParams[] = 'refunded';
                    if ((string)$ret['request_type'] === 'return') {
                        $orderFields[] = 'fulfillment_status = ?';
                        $orderParams[] = 'returned';
                    }
                }
                $orderParams[] = (int)$order['order_id'];

                $updateOrder = $pdo->prepare('UPDATE orders SET ' . implode(', ', $orderFields) . ' WHERE order_id = ?');
                $updateOrder->execute($orderParams);

                $refundTxCode = 'REFUND-RR-' . $id . '-' . bin2hex(random_bytes(6));
                $refundNote = 'Hoàn tiền theo yêu cầu #' . $id . ' (đơn #' . $order['order_number'] . ') bởi Admin #' . $adminId;
                if ($noteToSave !== null && $noteToSave !== '') {
                    $refundNote .= ' — ' . $noteToSave;
                }
                $insertTx = $pdo->prepare(
                    "INSERT INTO payment_transactions
                     (order_id, transaction_code, payment_method, amount, currency, status, notes, paid_at)
                     VALUES (?, ?, ?, ?, ?, 'refunded', ?, NULL)"
                );
                $insertTx->execute([
                    (int)$order['order_id'],
                    $refundTxCode,
                    (string)($order['payment_method'] ?: 'bank_transfer'),
                    $finalRefund,
                    (string)($order['currency'] ?: 'VND'),
                    $refundNote,
                ]);
            }

            $pdo->commit();
            $notifyUserId = (int)($ret['user_id'] ?? $order['user_id'] ?? 0);
            if ($notifyUserId > 0) {
                require_once __DIR__ . '/../services/NotificationService.php';
                $returnLabels = [
                    'approved'  => 'đã được duyệt',
                    'rejected'  => 'đã bị từ chối',
                    'received'  => 'đã nhận hàng hoàn trả tại kho',
                    'refunded'  => 'đã được xử lý hoàn tiền' . ($finalRefund > 0 ? ' (' . number_format($finalRefund, 0, ',', '.') . ' ₫)' : ''),
                    'completed' => 'đã hoàn tất',
                    'cancelled' => 'đã bị hủy',
                ];
                $label = $returnLabels[$target] ?? $target;
                $orderNo = (string)($order['order_number'] ?? $ret['order_id']);
                NotificationService::notifyFromHook(
                    $pdo,
                    $notifyUserId,
                    'return',
                    "Cập nhật yêu cầu đổi trả đơn #{$orderNo}",
                    "Yêu cầu đổi trả #{$id} cho đơn hàng #{$orderNo} {$label}.",
                    '/orders',
                    'return_request',
                    $id
                );
            }
            $this->send(200, true, 'Đã cập nhật yêu cầu đổi trả thành công.', [
                'return_request_id' => $id,
                'from_status' => $currentStatus,
                'status' => $target,
                'refund_amount' => $finalRefund,
                'allowed_transitions' => self::ALLOWED_TRANSITIONS[$target] ?? [],
            ]);
        } catch (Throwable $e) {
            if ($pdo instanceof PDO && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('AdminReturnController::updateStatus ' . $e->getMessage());
            $this->send(500, false, 'Không thể cập nhật yêu cầu đổi trả.');
        }
    }
}
