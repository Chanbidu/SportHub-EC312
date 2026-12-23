<?php

declare(strict_types=1);

/**
 * ZoSan admin dashboard, based on server-api/database/schema.sql (e673bc3).
 * Amounts are VND. Revenue = paid orders delivered/completed (not simply a paid order).
 */
final class AdminDashboardController
{
    public function index(): void
    {
        header('Content-Type: application/json; charset=utf-8');
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin(); // 401 unauthenticated; 403 non-admin/banned.

        try {
            $pdo = (new Database())->getConnection();
            if (!$pdo instanceof PDO) {
                throw new RuntimeException('Database connection unavailable');
            }
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $pdo->exec("SET time_zone = '+07:00'");

            // Align Dashboard KPI revenue 100% with AdminCashFlow (paid product orders + paid court bookings, less real refunds).
            $prodTotals = $pdo->query(<<<'SQL'
                SELECT
                    COALESCE(SUM(t.received), 0) AS product_gross,
                    COALESCE(SUM(t.refunded), 0) AS product_refunded
                FROM (
                    SELECT o.order_id,
                        GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END) AS received,
                        LEAST(
                            GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END),
                            GREATEST(
                                0,
                                COALESCE(o.refund_amount, 0),
                                COALESCE(pt.refunded_amount, 0),
                                CASE WHEN o.payment_status = 'refunded'
                                    THEN GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                                    ELSE 0 END
                            )
                        ) AS refunded
                    FROM orders o
                    LEFT JOIN (
                        SELECT order_id, SUM(amount) AS refunded_amount
                        FROM payment_transactions
                        WHERE status = 'refunded' AND currency = 'VND'
                        GROUP BY order_id
                    ) pt ON pt.order_id = o.order_id
                    WHERE o.order_type = 'product'
                      AND o.currency = 'VND'
                      AND o.payment_status IN ('paid','partially_refunded','refunded')
                ) t
                SQL)->fetch(PDO::FETCH_ASSOC) ?: [];
            $productGrossRevenue = (float)($prodTotals['product_gross'] ?? 0);
            $productRefunded = (float)($prodTotals['product_refunded'] ?? 0);
            $revenue = max(0.0, round($productGrossRevenue - $productRefunded, 2));

            $courtGrossRevenue = 0.0;
            $courtRefunded = 0.0;
            $pendingBookingRefunds = 0;
            $disputedReturns = 0;
            $disputedBookingRefunds = 0;
            $pendingPosts = 0;
            try {
                $courtGrossRevenue = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM booking_payments WHERE status IN ('paid','needs_review')")->fetchColumn();
                $courtRefunded = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM booking_refunds WHERE status = 'completed' AND is_demo = 0")->fetchColumn();
            } catch (Throwable $courtRevErr) {
                error_log('AdminDashboardController::index court finance ' . $courtRevErr->getMessage());
            }
            $courtNetRevenue = max(0.0, round($courtGrossRevenue - $courtRefunded, 2));
            $totalRefunded = round($productRefunded + $courtRefunded, 2);
            $combinedNetRevenue = round($revenue + $courtNetRevenue, 2);

            $pending = (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE status = 'pending'")->fetchColumn();
            $pendingReturns = 0;
            try {
                $pendingReturns = (int)$pdo->query("SELECT COUNT(*) FROM return_requests WHERE status = 'pending'")->fetchColumn();
                $disputedReturns = (int)$pdo->query("SELECT COUNT(*) FROM return_requests WHERE customer_confirm_status = 'disputed'")->fetchColumn();
            } catch (Throwable $retCountErr) {
                error_log('AdminDashboardController::index return_requests ' . $retCountErr->getMessage());
            }
            try {
                $pendingBookingRefunds = (int)$pdo->query("SELECT COUNT(*) FROM booking_refund_requests WHERE status = 'pending'")->fetchColumn();
                $disputedBookingRefunds = (int)$pdo->query("SELECT COUNT(*) FROM booking_refund_requests WHERE customer_confirm_status = 'disputed'")->fetchColumn();
            } catch (Throwable $brrCountErr) {
                error_log('AdminDashboardController::index booking_refund_requests ' . $brrCountErr->getMessage());
            }
            try {
                $pendingPosts = (int)$pdo->query("SELECT COUNT(*) FROM posts WHERE status = 'pending'")->fetchColumn();
            } catch (Throwable $postCountErr) {
                error_log('AdminDashboardController::index posts ' . $postCountErr->getMessage());
            }
            $disputedRefunds = $disputedReturns + $disputedBookingRefunds;
            $customers = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'member' AND is_banned = 0")->fetchColumn();
            $productCount = (int)$pdo->query("SELECT COUNT(*) FROM products WHERE deleted_at IS NULL AND status <> 'archived'")->fetchColumn();

            // Sum stock by inventory record, not product x variants x images (which multiplies rows).
            $stockRow = $pdo->query("SELECT COALESCE(SUM(vi.quantity),0) physical,
                    COALESCE(SUM(GREATEST(0, vi.quantity - vi.reserved_quantity)),0) available,
                    COALESCE(SUM(vi.reserved_quantity),0) reserved
                FROM variant_inventories vi
                INNER JOIN product_variants pv ON pv.variant_id = vi.variant_id
                INNER JOIN products p ON p.product_id = pv.product_id
                WHERE p.deleted_at IS NULL AND p.status <> 'archived' AND pv.is_active = 1")
                ->fetch(PDO::FETCH_ASSOC) ?: [];

            $lowStock = (int)$pdo->query("SELECT COUNT(*) FROM (
                SELECT pv.variant_id,
                       COALESCE(SUM(vi.quantity - vi.reserved_quantity),0) AS available,
                       pv.low_stock_threshold
                FROM product_variants pv
                JOIN products p ON p.product_id = pv.product_id
                LEFT JOIN variant_inventories vi ON vi.variant_id = pv.variant_id
                WHERE pv.is_active = 1 AND p.status = 'active' AND p.deleted_at IS NULL
                GROUP BY pv.variant_id, pv.low_stock_threshold
                HAVING available <= pv.low_stock_threshold
            ) x")->fetchColumn();

            $statusLabels = [
                'pending' => 'Chờ xử lý', 'confirmed' => 'Đã xác nhận',
                'processing' => 'Đang xử lý', 'packing' => 'Đang đóng gói',
                'shipping' => 'Đang giao', 'delivered' => 'Đã giao',
                'completed' => 'Hoàn thành', 'cancelled' => 'Đã hủy',
                'refunded' => 'Hoàn tiền', 'failed' => 'Thất bại',
            ];
            $statusData = [];
            $rawStatuses = $pdo->query('SELECT status, COUNT(*) AS quantity FROM orders GROUP BY status')
                ->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rawStatuses as $row) {
                $status = (string)$row['status'];
                $statusData[] = [
                    'status' => $status,
                    'name' => $statusLabels[$status] ?? $status,
                    'value' => (int)$row['quantity'],
                ];
            }

            // Calendar months, including zero-activity months, in chronological order (Vietnam TZ).
            $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
            $now = new DateTimeImmutable('first day of this month 00:00:00', $tz);
            $from = $now->modify('-5 months');
            $stmt = $pdo->prepare(<<<'SQL'
                SELECT DATE_FORMAT(s.paid_on, '%Y-%m') AS ym,
                       COALESCE(SUM(GREATEST(0, s.received - s.refunded)), 0) AS revenue,
                       COUNT(*) AS orders_count
                FROM (
                    SELECT COALESCE(pt.first_paid_at, o.created_at) AS paid_on,
                           GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END) AS received,
                           LEAST(
                               GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END),
                               GREATEST(
                                   0,
                                   COALESCE(o.refund_amount, 0),
                                   COALESCE(pt.refunded_amount, 0),
                                   CASE WHEN o.payment_status = 'refunded'
                                       THEN GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END)
                                       ELSE 0 END
                               )
                           ) AS refunded
                    FROM orders o
                    LEFT JOIN (
                        SELECT order_id,
                               COALESCE(MIN(paid_at), MIN(created_at)) AS first_paid_at,
                               SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS refunded_amount
                        FROM payment_transactions
                        WHERE status IN ('paid', 'success', 'refunded') AND currency = 'VND'
                        GROUP BY order_id
                    ) pt ON pt.order_id = o.order_id
                    WHERE o.order_type = 'product'
                      AND o.currency = 'VND'
                      AND o.payment_status IN ('paid','partially_refunded','refunded')
                ) s
                WHERE s.paid_on >= :from_date
                GROUP BY ym ORDER BY ym
                SQL);
            $stmt->execute(['from_date' => $from->format('Y-m-d H:i:s')]);
            $revenueByMonth = [];
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $revenueByMonth[$row['ym']] = $row;
            }
            $revenueData = [];
            for ($i = 0; $i < 6; $i++) {
                $date = $from->modify("+{$i} months");
                $ym = $date->format('Y-m');
                $revenueData[] = [
                    'month' => 'T' . $date->format('n') . '/' . $date->format('y'),
                    'yearMonth' => $ym,
                    'revenue' => (float)($revenueByMonth[$ym]['revenue'] ?? 0),
                    'orders' => (int)($revenueByMonth[$ym]['orders_count'] ?? 0),
                ];
            }

            require_once __DIR__ . '/AdminSalesPerformance.php';
            $salesPerformance = AdminSalesPerformance::load($pdo);
            require_once __DIR__ . '/../services/AdminCashFlow.php';
            $cashFlowPerformance = AdminCashFlow::load($pdo);

            $this->respond(200, true, 'Lấy dữ liệu Dashboard thành công.', [
                'stats' => [
                    'totalRevenue' => number_format($revenue, 0, ',', '.') . ' ₫',
                    'totalRevenueValue' => $revenue,
                    'courtRevenueValue' => $courtNetRevenue,
                    'combinedNetRevenueValue' => $combinedNetRevenue,
                    'totalRefundedValue' => $totalRefunded,
                    'productRefundedValue' => $productRefunded,
                    'courtRefundedValue' => $courtRefunded,
                    'newOrders' => $pending,
                    'totalCustomers' => $customers,
                    'totalStock' => (int)($stockRow['available'] ?? 0),
                    'physicalStock' => (int)($stockRow['physical'] ?? 0),
                    'reservedStock' => (int)($stockRow['reserved'] ?? 0),
                    'totalProducts' => $productCount,
                    'lowStockVariants' => $lowStock,
                    'pendingReturns' => $pendingReturns,
                    'pendingBookingRefunds' => $pendingBookingRefunds,
                    'disputedRefunds' => $disputedRefunds,
                    'disputedReturns' => $disputedReturns,
                    'disputedBookingRefunds' => $disputedBookingRefunds,
                    'pendingPosts' => $pendingPosts,
                ],
                'orderStatusData' => $statusData,
                'revenueData' => $revenueData,
                'salesPerformance' => $salesPerformance,
                'cashFlowPerformance' => $cashFlowPerformance,
                'updatedAt' => (new DateTimeImmutable('now', $tz))->format(DATE_ATOM),
                'revenueRule' => 'Tổng thực thu sản phẩm và đặt sân đã xác nhận thanh toán, trừ các khoản đã chi hoàn thực tế (đồng bộ với Dòng tiền).',
            ]);
        } catch (Throwable $e) {
            error_log('AdminDashboardController::index ' . $e->getMessage());
            $this->respond(500, false, 'Không thể tải dữ liệu Dashboard.');
        }
    }

    /** GET /api/admin/dashboard/cash-flow: actual receipts / payouts, all customers. */
    public function cashFlow(): void
    {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        require_once __DIR__ . '/../middleware/auth.php';
        requireAdmin();
        require_once __DIR__ . '/../services/AdminCashFlow.php';
        try {
            // Validate before opening the DB connection, including array-shaped query inputs.
            $filters = AdminCashFlow::filters($_GET);
            $pdo = (new Database())->getConnection();
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $pdo->exec("SET time_zone = '+07:00'");
            $this->respond(200, true, 'Báo cáo dòng tiền thanh toán thành công.', AdminCashFlow::load($pdo, $filters));
        } catch (InvalidArgumentException $error) {
            $this->respond(422, false, $error->getMessage());
        } catch (Throwable $error) {
            error_log('AdminDashboardController::cashFlow ' . $error->getMessage());
            $this->respond(500, false, 'Không thể tải báo cáo dòng tiền.');
        }
    }

    private function respond(int $status, bool $success, string $message, array $data = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => $success, 'message' => $message, 'data' => $data],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }
}
