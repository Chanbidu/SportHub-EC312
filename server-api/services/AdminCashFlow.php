<?php

declare(strict_types=1);

/**
 * Cash received and paid out, independently of booking / delivery progress.
 * Read-only: refund approval, cancellation and demo payouts are never cash events.
 */
final class AdminCashFlow
{
    public const TIMEZONE = 'Asia/Ho_Chi_Minh';
    private const SOURCES = ['all', 'products', 'courts', 'court_cash', 'court_vnpay', 'court_transfer'];
    private const MONEY_KEYS = ['productPayments', 'courtCash', 'courtVnpay', 'courtTransfer', 'refunds'];

    public static function filters(array $input = [], ?DateTimeImmutable $now = null): array
    {
        $tz = new DateTimeZone(self::TIMEZONE);
        $today = ($now ?? new DateTimeImmutable('now', $tz))->setTimezone($tz)->setTime(0, 0);
        $defaults = [
            'from_date' => $today->modify('first day of this month')->modify('-11 months')->format('Y-m-d'),
            'to_date' => $today->format('Y-m-d'),
            'group_by' => 'month',
            'source' => 'all',
        ];
        $filters = [];
        foreach ($defaults as $key => $default) {
            $value = $input[$key] ?? $default;
            if (!is_string($value) || $value === '') throw new InvalidArgumentException('Bộ lọc dòng tiền không hợp lệ.');
            $filters[$key] = $value;
        }
        foreach (['from_date', 'to_date'] as $key) {
            $date = DateTimeImmutable::createFromFormat('!Y-m-d', $filters[$key], $tz);
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D', $filters[$key]) || !$date
                || $date->format('Y-m-d') !== $filters[$key]) {
                throw new InvalidArgumentException('Ngày báo cáo phải là ngày hợp lệ theo dạng YYYY-MM-DD.');
            }
        }
        $from = new DateTimeImmutable($filters['from_date'], $tz);
        $to = new DateTimeImmutable($filters['to_date'], $tz);
        if ($from > $to || (int)$from->diff($to)->days > 365) {
            throw new InvalidArgumentException('Chọn khoảng thời gian tối đa 366 ngày, ngày bắt đầu không sau ngày kết thúc.');
        }
        if (!in_array($filters['group_by'], ['day', 'week', 'month'], true)
            || !in_array($filters['source'], self::SOURCES, true)) {
            throw new InvalidArgumentException('Nguồn doanh thu hoặc cách nhóm ngày / tuần / tháng không hợp lệ.');
        }
        return $filters;
    }

    private static function money(mixed $value): float
    {
        return round((float)$value, 2);
    }

    private static function emptyAmounts(): array
    {
        return array_fill_keys(self::MONEY_KEYS, 0.0);
    }

    private static function bucketKey(DateTimeImmutable $day, string $group): string
    {
        return match ($group) {
            'week' => $day->modify('-' . ((int)$day->format('N') - 1) . ' days')->format('Y-m-d'),
            'month' => $day->format('Y-m-01'),
            default => $day->format('Y-m-d'),
        };
    }

    private static function finishAmounts(array $amounts): array
    {
        foreach (self::MONEY_KEYS as $key) $amounts[$key] = self::money($amounts[$key]);
        $amounts['totalPayments'] = self::money($amounts['productPayments'] + $amounts['courtCash']
            + $amounts['courtVnpay'] + $amounts['courtTransfer']);
        $amounts['netCashFlow'] = self::money($amounts['totalPayments'] - $amounts['refunds']);
        return $amounts;
    }

    /** A consistent database snapshot; caller-owned transactions remain caller-owned. */
    public static function load(PDO $pdo, array $input = [], ?DateTimeImmutable $now = null): array
    {
        $filters = self::filters($input, $now);
        $tz = new DateTimeZone(self::TIMEZONE);
        $from = new DateTimeImmutable($filters['from_date'], $tz);
        $to = new DateTimeImmutable($filters['to_date'], $tz);
        $until = $to->modify('+1 day');
        $buckets = [];
        for ($day = $from; $day <= $to; $day = $day->modify('+1 day')) {
            $key = self::bucketKey($day, $filters['group_by']);
            if (!isset($buckets[$key])) $buckets[$key] = [
                'periodStart' => $day->format('Y-m-d'), 'periodEnd' => $day->format('Y-m-d'),
                ...self::emptyAmounts(),
            ];
            $buckets[$key]['periodEnd'] = $day->format('Y-m-d');
        }
        $limitations = [];
        $record = static function (string $when, string $key, mixed $amount) use (&$buckets, $filters, $from, $until, $tz): void {
            $date = new DateTimeImmutable($when, $tz);
            if ($date < $from || $date >= $until) return;
            $bucketKey = self::bucketKey($date, $filters['group_by']);
            $buckets[$bucketKey][$key] += self::money($amount);
        };
        $source = $filters['source'];
        $params = ['from_date' => $from->format('Y-m-d H:i:s'), 'until_date' => $until->format('Y-m-d H:i:s')];
        $demo = ['amount' => 0.0, 'count' => 0, 'excluded' => true];
        $review = ['amount' => 0.0, 'count' => 0];
        $ownTransaction = !$pdo->inTransaction();
        if ($ownTransaction) $pdo->beginTransaction();
        try {
            if (in_array($source, ['all', 'products'], true)) {
                // Product payment writers use the database session clock. Convert that
                // clock to VN without changing this connection (or legacy reports).
                // Collapse attempts / returns BEFORE joining to avoid multiplying money.
                $products = $pdo->prepare(<<<'SQL'
                    SELECT * FROM (
                        SELECT o.order_id,
                            TIMESTAMPADD(SECOND, 25200 - TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()),
                                COALESCE(p.first_paid_at, o.created_at)) AS received_on,
                            GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END) AS received,
                            LEAST(GREATEST(0, CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END),
                                GREATEST(0, o.refund_amount, COALESCE(p.refunded_amount, 0),
                                    CASE WHEN o.payment_status = 'refunded' THEN
                                        CASE WHEN o.paid_amount > 0 THEN o.paid_amount ELSE o.total_amount END ELSE 0 END)) AS refunded,
                            TIMESTAMPADD(SECOND, 25200 - TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()),
                                COALESCE(p.refunded_on, r.completed_on, o.updated_at)) AS refunded_on,
                            COALESCE(p.missing_paid_at, 1) AS estimated_payment_date
                        FROM orders o
                        LEFT JOIN (
                            SELECT order_id, COALESCE(MIN(paid_at), MIN(created_at)) AS first_paid_at,
                                (COUNT(paid_at) = 0) AS missing_paid_at,
                                SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS refunded_amount,
                                MAX(CASE WHEN status = 'refunded' THEN COALESCE(paid_at, updated_at) ELSE NULL END) AS refunded_on
                            FROM payment_transactions
                            WHERE status IN ('paid', 'success', 'refunded') AND currency = 'VND'
                            GROUP BY order_id
                        ) p ON p.order_id = o.order_id
                        LEFT JOIN (
                            SELECT order_id, MAX(processed_at) AS completed_on
                            FROM return_requests WHERE status = 'completed' AND refund_amount > 0
                            GROUP BY order_id
                        ) r ON r.order_id = o.order_id
                        WHERE o.order_type = 'product' AND o.currency = 'VND'
                            AND o.payment_status IN ('paid', 'partially_refunded', 'refunded')
                    ) events
                    WHERE (received_on >= :from_received AND received_on < :until_received)
                       OR (refunded > 0 AND refunded_on >= :from_refund AND refunded_on < :until_refund)
                    SQL);
                $products->execute([
                    'from_received' => $params['from_date'], 'until_received' => $params['until_date'],
                    'from_refund' => $params['from_date'], 'until_refund' => $params['until_date'],
                ]);
                foreach ($products->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    $record($row['received_on'], 'productPayments', $row['received']);
                    if ($row['estimated_payment_date']) $limitations['product_payment_date_estimated'] = true;
                    if ((float)$row['refunded'] > 0) {
                        $record($row['refunded_on'], 'refunds', $row['refunded']);
                        // Old product schema has an aggregate, not an immutable payout
                        // ledger. The report NEVER treats approved returns as paid out.
                        $limitations['product_refund_ledger_legacy'] = true;
                        $limitations['product_refund_date_estimated'] = true;
                    }
                }
                $mixed = $pdo->query("SELECT COUNT(*) FROM orders WHERE order_type = 'mixed'
                    AND payment_status IN ('paid','partially_refunded','refunded')
                    AND currency = 'VND'")->fetchColumn();
                if ((int)$mixed > 0) $limitations['mixed_orders_excluded'] = true;
            }
            if ($source !== 'products') {
                $method = match ($source) {
                    'court_cash' => 'cash', 'court_vnpay' => 'vnpay', 'court_transfer' => 'bank_transfer', default => null,
                };
                $methodWhere = $method === null ? '' : ' AND p.payment_method = :payment_method';
                // Court writers explicitly use +07:00 for DATETIME paid_at; unlike
                // product DATETIME, that value must NOT be shifted a second time.
                $payments = $pdo->prepare("SELECT * FROM (
                    SELECT p.payment_id, p.amount, p.payment_method, p.status,
                        COALESCE(p.paid_at, TIMESTAMPADD(SECOND,
                            25200 - TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()), p.updated_at)) AS received_on,
                        (p.paid_at IS NULL) AS estimated_payment_date
                    FROM booking_payments p
                    WHERE p.status IN ('paid','needs_review')
                        AND p.payment_method IN ('cash','vnpay','bank_transfer') {$methodWhere}
                    ) events WHERE received_on >= :from_date AND received_on < :until_date");
                $payments->execute($method === null ? $params : [...$params, 'payment_method' => $method]);
                foreach ($payments->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    $key = match ($row['payment_method']) {
                        'cash' => 'courtCash', 'vnpay' => 'courtVnpay', default => 'courtTransfer',
                    };
                    $record($row['received_on'], $key, $row['amount']);
                    if ($row['estimated_payment_date']) $limitations['court_payment_date_estimated'] = true;
                    if ($row['status'] === 'needs_review') {
                        $review['amount'] += self::money($row['amount']);
                        $review['count']++;
                    }
                }
                $refundMethodWhere = $method === null ? '' : ' AND payment_method = :payment_method';
                $refunds = $pdo->prepare("SELECT amount, completed_at FROM booking_refunds
                    WHERE status = 'completed' AND is_demo = 0 AND completed_at IS NOT NULL
                        AND completed_at >= :from_date AND completed_at < :until_date {$refundMethodWhere}");
                $refunds->execute($method === null ? $params : [...$params, 'payment_method' => $method]);
                foreach ($refunds->fetchAll(PDO::FETCH_ASSOC) as $row) $record($row['completed_at'], 'refunds', $row['amount']);
                $demos = $pdo->prepare("SELECT COALESCE(SUM(amount),0) AS amount, COUNT(*) AS count
                    FROM booking_refunds WHERE status = 'demo_completed' AND is_demo = 1
                        AND created_at >= :from_date AND created_at < :until_date {$refundMethodWhere}");
                $demos->execute($method === null ? $params : [...$params, 'payment_method' => $method]);
                $demoRow = $demos->fetch(PDO::FETCH_ASSOC);
                $demo['amount'] = self::money($demoRow['amount']);
                $demo['count'] = (int)$demoRow['count'];
            }
            if ($ownTransaction) $pdo->commit();
        } catch (Throwable $error) {
            if ($ownTransaction && $pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        $totals = self::emptyAmounts();
        foreach ($buckets as &$bucket) {
            foreach (self::MONEY_KEYS as $key) $totals[$key] += $bucket[$key];
            $bucket = self::finishAmounts($bucket);
        }
        unset($bucket);
        $review['amount'] = self::money($review['amount']);
        return [
            'scope' => 'all_customers', 'currency' => 'VND', 'timezone' => self::TIMEZONE,
            'basis' => 'cash_event_date', 'filters' => $filters,
            'buckets' => array_values($buckets), 'totals' => self::finishAmounts($totals),
            'demoRefunds' => $demo, 'reviewPayments' => $review,
            'limitations' => array_keys($limitations),
            'updatedAt' => ($now ?? new DateTimeImmutable('now', $tz))->setTimezone($tz)->format(DATE_ATOM),
        ];
    }
}
