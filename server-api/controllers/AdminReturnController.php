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
        'needs_info',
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
        'pending' => ['approved', 'needs_info', 'rejected'],
        'needs_info' => ['approved', 'rejected', 'cancelled'],
        'approved' => ['shipping_back', 'received', 'processing', 'completed', 'needs_info', 'cancelled'],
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
        if (($_GET['disputed'] ?? '') === '1') {
            $clauses[] = "rr.customer_confirm_status = 'disputed'";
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
                . ' rr.refund_channel, rr.bank_name, rr.bank_account_number, rr.bank_account_holder,'
                . ' rr.refund_reference, rr.gateway_response_code,'
                . ' rr.customer_confirm_status, rr.customer_confirm_note, rr.customer_confirmed_at,'
                . ' rr.requested_at, rr.processed_at, rr.processed_by, rr.admin_note,'
                . ' o.order_number, o.status AS order_status, o.payment_status, o.payment_method,'
                . ' o.total_amount AS order_total_amount, o.paid_amount AS order_paid_amount,'
                . ' o.refund_amount AS order_refund_amount, o.shipping_recipient_name,'
                . ' u.email, u.first_name, u.last_name'
                . $from . $where
                . ' ORDER BY FIELD(rr.customer_confirm_status, "disputed") DESC,'
                . ' FIELD(rr.status, "pending", "needs_info", "approved", "shipping_back", "received", "processing", "completed", "rejected", "cancelled"),'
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
                SUM(status = 'needs_info') needs_info,
                SUM(status IN ('approved', 'shipping_back', 'received', 'processing')) in_progress,
                SUM(status = 'completed') completed,
                SUM(status IN ('rejected', 'cancelled')) closed_negative,
                SUM(customer_confirm_status = 'disputed') disputed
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
                    'needs_info' => $summary['needs_info'] ?? 0,
                    'in_progress' => $summary['in_progress'] ?? 0,
                    'completed' => $summary['completed'] ?? 0,
                    'rejected' => $summary['closed_negative'] ?? 0,
                    'disputed' => $summary['disputed'] ?? 0,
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
        if ($target === 'needs_info' && ($adminNote === null || mb_strlen($adminNote) < 3)) {
            $this->send(422, false, 'Vui lòng nhập nội dung yêu cầu khách bổ sung (tối thiểu 3 ký tự).');
        }

        $explicitChannel = array_key_exists('refund_channel', $body) && is_string($body['refund_channel'])
            ? strtolower(trim($body['refund_channel']))
            : '';
        if ($explicitChannel !== '' && !in_array($explicitChannel, ['vnpay', 'bank_transfer', 'cash'], true)) {
            $this->send(422, false, 'Kênh chi hoàn tiền không hợp lệ.');
        }
        $manualRef = isset($body['refund_reference']) && is_string($body['refund_reference'])
            ? trim($body['refund_reference'])
            : '';
        $sandboxChallengeId = isset($body['sandbox_challenge_id']) && is_string($body['sandbox_challenge_id'])
            ? trim($body['sandbox_challenge_id'])
            : '';
        $sandboxOtp = isset($body['sandbox_otp']) && (is_string($body['sandbox_otp']) || is_int($body['sandbox_otp']))
            ? trim((string)$body['sandbox_otp'])
            : '';
        if (mb_strlen($manualRef) > 120) {
            $this->send(422, false, 'Mã giao dịch hoàn tiền tối đa 120 ký tự.');
        }
        if ($target === 'completed' && $explicitChannel === 'bank_transfer' && mb_strlen($manualRef) < 3) {
            $this->send(422, false, 'Vui lòng nhập mã giao dịch chuyển khoản hoàn tiền (tối thiểu 3 ký tự).');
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
            $refundChannelToSave = $explicitChannel !== '' ? $explicitChannel : (string)($ret['refund_channel'] ?? '');
            $refundRefToSave = $manualRef !== '' ? $manualRef : ($ret['refund_reference'] ?? null);
            $gatewayCodeToSave = $ret['gateway_response_code'] ?? null;

            // Khi hoàn tất yêu cầu có khoản hoàn tiền > 0: gọi VNPay API (nếu chọn vnpay), đồng bộ orders & ghi giao dịch hoàn tiền.
            if ($target === 'completed' && $finalRefund > 0) {
                $paidAmount = (float)$order['paid_amount'];
                if ($paidAmount <= 0) {
                    $paidAmount = (float)$order['total_amount'];
                }

                if ($refundChannelToSave === 'vnpay') {
                    if ((string)($order['payment_method'] ?? '') !== 'vnpay') {
                        $pdo->rollBack();
                        $this->send(422, false, 'Đơn hàng này không thanh toán bằng VNPay; hãy chọn hoàn chuyển khoản ngân hàng hoặc tiền mặt.');
                    }
                    require_once __DIR__ . '/../services/VnpayRefundService.php';
                    $origTxStmt = $pdo->prepare(
                        "SELECT transaction_code, vnp_txn_ref, provider_transaction_id, gateway_response, paid_at, created_at
                         FROM payment_transactions
                         WHERE order_id = ? AND status IN ('paid', 'success', 'refunded')
                           AND transaction_code NOT LIKE 'RF-%'
                           AND transaction_code NOT LIKE 'REFUND-RR-%'
                         ORDER BY transaction_id ASC LIMIT 1"
                    );
                    $origTxStmt->execute([(int)$order['order_id']]);
                    $origTx = $origTxStmt->fetch(PDO::FETCH_ASSOC) ?: [];
                    $gatewayJson = is_string($origTx['gateway_response'] ?? null)
                        ? (json_decode($origTx['gateway_response'], true) ?: [])
                        : [];
                    $origTxnRef = (string)(($origTx['vnp_txn_ref'] ?? '') !== '' ? $origTx['vnp_txn_ref']
                        : (($gatewayJson['vnp_TxnRef'] ?? '') !== '' ? $gatewayJson['vnp_TxnRef']
                        : (($origTx['transaction_code'] ?? '') !== '' ? $origTx['transaction_code'] : ($order['order_number'] ?? ''))));
                    $origTxnNo = (string)(($origTx['provider_transaction_id'] ?? '') !== '' ? $origTx['provider_transaction_id']
                        : ($gatewayJson['vnp_TransactionNo'] ?? ''));
                    $origTxnDate = (string)(($gatewayJson['vnp_PayDate'] ?? '') !== '' ? $gatewayJson['vnp_PayDate']
                        : ($origTx['paid_at'] ?? $origTx['created_at'] ?? ''));
                    $vnpInput = [
                        'txn_ref' => $origTxnRef,
                        'amount' => (string)$finalRefund,
                        'original_amount' => (string)$paidAmount,
                        'transaction_no' => $origTxnNo,
                        'transaction_date' => $origTxnDate,
                        'create_by' => 'admin#' . $adminId,
                        'order_info' => 'Hoan tien don ' . (string)$order['order_number'],
                    ];
                    if (VnpayRefundService::isSandbox()) {
                        if ($sandboxChallengeId === '') {
                            $pdo->rollBack();
                            $session = VnpayRefundService::createSandboxChallenge($adminId, 'order_return', $id, $vnpInput);
                            $this->send(200, true, 'Vui lòng xác thực OTP trên cổng VNPay Sandbox để hoàn tất hoàn tiền.', [
                                'sandbox_verification_required' => true,
                                'sandbox_session' => $session,
                            ]);
                        }
                        $verified = VnpayRefundService::verifySandboxChallenge($adminId, 'order_return', $id, $sandboxChallengeId, $sandboxOtp, $finalRefund);
                        if (!$verified['ok']) {
                            $pdo->rollBack();
                            $this->send((int)$verified['http_status'], false, (string)$verified['message']);
                        }
                        $refundRefToSave = (string)$verified['transaction_no'];
                        $gatewayCodeToSave = (string)$verified['response_code'];
                    } else {
                        $vnp = VnpayRefundService::execute($vnpInput);
                        if (!$vnp['ok']) {
                            $pdo->rollBack();
                            $this->send(502, false, $vnp['message'], [
                                'fallback_recommended' => (bool)$vnp['fallback_recommended'],
                                'gateway_response_code' => $vnp['response_code'],
                            ]);
                        }
                        $refundRefToSave = $vnp['transaction_no'];
                        $gatewayCodeToSave = $vnp['response_code'];
                    }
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

                $refundTxCode = $refundRefToSave ? ('RF-' . mb_substr((string)$refundRefToSave, 0, 48) . '-' . $id) : ('REFUND-RR-' . $id . '-' . bin2hex(random_bytes(6)));
                $payoutMethod = $refundChannelToSave !== '' ? $refundChannelToSave : (string)($order['payment_method'] ?: 'bank_transfer');
                $refundNote = 'Hoàn tiền theo yêu cầu #' . $id . ' (đơn #' . $order['order_number'] . ') qua ' . $payoutMethod . ' bởi Admin #' . $adminId;
                if ($refundRefToSave) {
                    $refundNote .= ' · Mã GD: ' . $refundRefToSave;
                }
                if ($noteToSave !== null && $noteToSave !== '') {
                    $refundNote .= ' — ' . $noteToSave;
                }
                $insertTx = $pdo->prepare(
                    "INSERT INTO payment_transactions
                     (order_id, transaction_code, payment_method, amount, currency, status, notes, paid_at)
                     VALUES (?, ?, ?, ?, ?, 'refunded', ?, NOW())"
                );
                $insertTx->execute([
                    (int)$order['order_id'],
                    $refundTxCode,
                    $payoutMethod,
                    $finalRefund,
                    (string)($order['currency'] ?: 'VND'),
                    $refundNote,
                ]);
            }

            $updateRet = $pdo->prepare(
                'UPDATE return_requests '
                . 'SET status = ?, refund_amount = ?, refund_channel = ?, refund_reference = ?, gateway_response_code = ?, admin_note = ?, processed_by = ?, processed_at = NOW() '
                . 'WHERE return_request_id = ?'
            );
            $updateRet->execute([
                $target,
                $finalRefund,
                $refundChannelToSave !== '' ? $refundChannelToSave : null,
                $refundRefToSave,
                $gatewayCodeToSave,
                $noteToSave,
                $adminId,
                $id,
            ]);

            $pdo->commit();
            $notifyUserId = (int)($ret['user_id'] ?? $order['user_id'] ?? 0);
            if ($notifyUserId > 0 && $target === 'completed' && $finalRefund > 0) {
                require_once __DIR__ . '/../services/LoyaltyService.php';
                LoyaltyService::syncUser($pdo, $notifyUserId);
            }
            if ($notifyUserId > 0) {
                require_once __DIR__ . '/../services/NotificationService.php';
                $refSuffix = $refundRefToSave ? " (Mã GD: {$refundRefToSave})" : '';
                $noteSuffix = ($noteToSave !== null && $noteToSave !== '') ? " — Ghi chú: {$noteToSave}" : '';
                $returnLabels = [
                    'needs_info' => 'cần bạn bổ sung thêm thông tin' . ($noteToSave ? ": {$noteToSave}" : ''),
                    'approved'  => 'đã được Admin duyệt'
                        . ($finalRefund > 0 ? ' (dự kiến hoàn ' . number_format($finalRefund, 0, ',', '.') . ' ₫, đang chờ Admin chi hoàn)' : '')
                        . $noteSuffix,
                    'rejected'  => 'đã bị từ chối' . ($noteToSave ? ": {$noteToSave}" : ''),
                    'shipping_back' => 'đã cập nhật trạng thái gửi trả hàng' . $noteSuffix,
                    'received'  => 'đã nhận hàng hoàn trả tại kho' . $noteSuffix,
                    'processing' => 'đang được Admin xử lý đổi/hoàn' . $noteSuffix,
                    'completed' => $finalRefund > 0
                        ? 'đã chi hoàn ' . number_format($finalRefund, 0, ',', '.') . ' ₫' . $refSuffix . '. Vui lòng kiểm tra và bấm xác nhận đã nhận tiền'
                        : 'đã hoàn tất',
                    'cancelled' => 'đã bị hủy',
                ];
                $label = $returnLabels[$target] ?? $target;
                $orderNo = (string)($order['order_number'] ?? $ret['order_id']);
                $orderLink = '/orders?order_id=' . (int)$order['order_id'];
                NotificationService::notifyFromHook(
                    $pdo,
                    $notifyUserId,
                    'return',
                    "Cập nhật hoàn tiền/đổi trả đơn #{$orderNo}",
                    "Yêu cầu #{$id} cho đơn hàng #{$orderNo} {$label}.",
                    $orderLink,
                    'return_request',
                    $id
                );
            }
            $this->send(200, true, 'Đã cập nhật yêu cầu đổi trả/hoàn tiền thành công.', [
                'return_request_id' => $id,
                'from_status' => $currentStatus,
                'status' => $target,
                'refund_amount' => $finalRefund,
                'refund_channel' => $refundChannelToSave !== '' ? $refundChannelToSave : null,
                'refund_reference' => $refundRefToSave,
                'gateway_response_code' => $gatewayCodeToSave,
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

    public function resolveDispute(): void
    {
        $admin = $this->authorize();
        $adminId = (int)($admin['user_id'] ?? 0);
        $id = $this->returnId();

        $expectedToken = (string)($_SESSION['admin_returns_csrf'] ?? '');
        $providedToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($expectedToken === '' || $providedToken === '' || !hash_equals($expectedToken, $providedToken)) {
            $this->send(403, false, 'Phiên xác thực thao tác đã hết hạn. Hãy tải lại trang.');
        }

        $body = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($body)) {
            $this->send(400, false, 'Dữ liệu yêu cầu không hợp lệ.');
        }
        $note = trim((string)($body['admin_note'] ?? $body['note'] ?? ''));
        $ref = isset($body['refund_reference']) && is_string($body['refund_reference']) ? trim($body['refund_reference']) : null;
        if (mb_strlen($note) < 3 || mb_strlen($note) > 1000) {
            $this->send(422, false, 'Vui lòng nhập nội dung phản hồi đối soát (từ 3 đến 1000 ký tự).');
        }

        $pdo = null;
        try {
            $pdo = $this->db();
            $pdo->beginTransaction();
            $stmt = $pdo->prepare(
                'SELECT rr.return_request_id, rr.order_id, rr.user_id, rr.status, rr.customer_confirm_status, rr.refund_reference, o.order_number
                 FROM return_requests rr
                 INNER JOIN orders o ON o.order_id = rr.order_id
                 WHERE rr.return_request_id = ? FOR UPDATE'
            );
            $stmt->execute([$id]);
            $ret = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$ret) {
                $pdo->rollBack();
                $this->send(404, false, 'Không tìm thấy yêu cầu đổi trả.');
            }
            if ((string)$ret['status'] !== 'completed' || (string)$ret['customer_confirm_status'] !== 'disputed') {
                $pdo->rollBack();
                $this->send(409, false, 'Chỉ có thể giải quyết đối soát khi khách đang báo chưa nhận được tiền.');
            }

            $newRef = ($ref !== null && $ref !== '') ? mb_substr($ref, 0, 120) : ($ret['refund_reference'] ?? null);
            $upd = $pdo->prepare(
                "UPDATE return_requests
                 SET admin_note = ?, refund_reference = ?, customer_confirm_status = 'pending', processed_by = ?, processed_at = NOW()
                 WHERE return_request_id = ?"
            );
            $upd->execute([$note, $newRef, $adminId, $id]);
            $pdo->commit();

            require_once __DIR__ . '/../services/NotificationService.php';
            $orderNo = (string)($ret['order_number'] ?? $ret['order_id']);
            NotificationService::notifyFromHook(
                $pdo,
                (int)$ret['user_id'],
                'return',
                "Admin đã đối soát lại khoản hoàn đơn #{$orderNo}",
                $note . ($newRef ? " (Mã GD: {$newRef})" : '') . '. Vui lòng kiểm tra và xác nhận lại.',
                '/orders?order_id=' . (int)$ret['order_id'],
                'return_request',
                $id
            );

            $this->send(200, true, 'Đã gửi thông tin đối soát lại cho khách hàng.', [
                'return_request_id' => $id,
                'customer_confirm_status' => 'pending',
                'refund_reference' => $newRef,
            ]);
        } catch (Throwable $e) {
            if ($pdo instanceof PDO && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('AdminReturnController::resolveDispute ' . $e->getMessage());
            $this->send(500, false, 'Không thể cập nhật thông tin đối soát lúc này.');
        }
    }
}
