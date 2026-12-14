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

            // Do not count unpaid, canceled, failed, returned/refunded or merely-created orders as revenue.
            $revenueSql = "payment_status IN ('paid','partially_refunded') AND status IN ('delivered','completed')";
            $revenue = (float)$pdo->query("SELECT COALESCE(SUM(GREATEST(0,total_amount - refund_amount)), 0) FROM orders WHERE {$revenueSql}")->fetchColumn();
            $pending = (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE status = 'pending'")->fetchColumn();
            $pendingReturns = 0;
            try {
                $pendingReturns = (int)$pdo->query("SELECT COUNT(*) FROM return_requests WHERE status = 'pending'")->fetchColumn();
            } catch (Throwable $retCountErr) {
                error_log('AdminDashboardController::index return_requests ' . $retCountErr->getMessage());
            }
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
            $stmt = $pdo->prepare("SELECT DATE_FORMAT(COALESCE(delivered_at, completed_at, created_at),'%Y-%m') ym,
                    COALESCE(SUM(GREATEST(0,total_amount - refund_amount)),0) revenue,
                    COUNT(*) orders_count
                FROM orders
                WHERE {$revenueSql}
                  AND COALESCE(delivered_at,completed_at,created_at) >= :from_date
                GROUP BY ym ORDER BY ym");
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
                    'newOrders' => $pending,
                    'totalCustomers' => $customers,
                    'totalStock' => (int)($stockRow['available'] ?? 0),
                    'physicalStock' => (int)($stockRow['physical'] ?? 0),
                    'reservedStock' => (int)($stockRow['reserved'] ?? 0),
                    'totalProducts' => $productCount,
                    'lowStockVariants' => $lowStock,
                    'pendingReturns' => $pendingReturns,
                ],
                'orderStatusData' => $statusData,
                'revenueData' => $revenueData,
                'salesPerformance' => $salesPerformance,
                'cashFlowPerformance' => $cashFlowPerformance,
                'updatedAt' => (new DateTimeImmutable())->format(DATE_ATOM),
                'revenueRule' => 'Đơn đã thanh toán và đã giao/hoàn thành, trừ số tiền hoàn.',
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
