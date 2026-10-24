<?php

declare(strict_types=1);

/** Read-only sales report; payment/return workflows remain responsible for writes. */
final class AdminSalesPerformance
{
    public static function load(PDO $pdo, ?DateTimeImmutable $now = null): array
    {
        $timezone = new DateTimeZone('Asia/Ho_Chi_Minh');
        $currentMonth = ($now ?? new DateTimeImmutable())->setTimezone($timezone)
            ->modify('first day of this month')->setTime(0, 0);
        $from = $currentMonth->modify('-11 months');
        $until = $currentMonth->modify('+1 month');

        // Aggregate each child table before joining, so multiple payment attempts
        // and multiple returned items cannot multiply the value of an order.
        $stmt = $pdo->prepare(<<<'SQL'
            SELECT DATE_FORMAT(s.paid_on, '%Y-%m') AS ym,
                   SUM(s.paid_revenue) AS paid_revenue,
                   SUM(LEAST(s.paid_revenue, s.refunds)) AS refunds,
                   COUNT(*) AS orders_count,
                   SUM(s.legacy_payment_date) AS legacy_payment_dates
            FROM (
                SELECT TIMESTAMPADD(SECOND,
                           25200 - TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()),
                           COALESCE(p.first_paid_at, o.created_at)) AS paid_on,
                       GREATEST(0, CASE WHEN o.paid_amount > 0
                           THEN o.paid_amount ELSE o.total_amount END) AS paid_revenue,
                       CASE WHEN o.payment_status = 'refunded'
                           THEN GREATEST(0, CASE WHEN o.paid_amount > 0
                               THEN o.paid_amount ELSE o.total_amount END)
                           ELSE GREATEST(0, o.refund_amount, COALESCE(r.approved_refunds, 0))
                       END AS refunds,
                       COALESCE(p.missing_paid_at, 1) AS legacy_payment_date
                FROM orders o
                LEFT JOIN (
                    SELECT order_id,
                           COALESCE(MIN(paid_at), MIN(created_at)) AS first_paid_at,
                           (COUNT(paid_at) = 0) AS missing_paid_at
                    FROM payment_transactions
                    WHERE status IN ('paid', 'success', 'refunded')
                    GROUP BY order_id
                ) p ON p.order_id = o.order_id
                LEFT JOIN (
                    SELECT order_id, SUM(refund_amount) AS approved_refunds
                    FROM return_requests
                    WHERE status IN ('approved', 'shipping_back', 'received', 'processing', 'completed')
                      AND refund_amount > 0
                    GROUP BY order_id
                ) r ON r.order_id = o.order_id
                WHERE o.payment_status IN ('paid', 'partially_refunded', 'refunded')
                  AND o.currency = 'VND'
            ) s
            WHERE s.paid_on >= :from_date AND s.paid_on < :until_date
            GROUP BY ym
            ORDER BY ym
            SQL);
        $stmt->execute([
            'from_date' => $from->format('Y-m-d H:i:s'),
            'until_date' => $until->format('Y-m-d H:i:s'),
        ]);

        $byMonth = [];
        $legacyPaymentDates = 0;
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $byMonth[$row['ym']] = $row;
            $legacyPaymentDates += (int)$row['legacy_payment_dates'];
        }

        $months = [];
        for ($i = 0; $i < 12; $i++) {
            $yearMonth = $from->modify("+{$i} months")->format('Y-m');
            $row = $byMonth[$yearMonth] ?? [];
            $paid = (float)($row['paid_revenue'] ?? 0);
            $refunds = (float)($row['refunds'] ?? 0);
            $months[] = [
                'yearMonth' => $yearMonth,
                'paidRevenue' => $paid,
                'refunds' => $refunds,
                'netRevenue' => $paid - $refunds,
                'orders' => (int)($row['orders_count'] ?? 0),
            ];
        }

        // Payment writers use MySQL NOW(); TIMESTAMP fallbacks are read in the
        // same database session zone. Shift only this report to Vietnam time
        // using the current DB UTC offset, without changing connection state.
        // Historical DATETIME values assume the writer/read DB zone is stable;
        // the schema does not preserve a per-payment timezone for old imports.
        // Refunds belong to the original payment cohort. There is no dated
        // refund ledger in the current schema. The order refund and approved
        // request totals may describe the same money, so use their maximum,
        // rather than adding them and deducting that refund twice. Positive
        // refunds on approved exchanges also represent money owed to customers.
        return [
            'scope' => 'all_customers',
            'currency' => 'VND',
            'timezone' => $timezone->getName(),
            'basis' => 'payment_month',
            'months' => $months,
            'legacyPaymentDateCount' => $legacyPaymentDates,
        ];
    }
}
