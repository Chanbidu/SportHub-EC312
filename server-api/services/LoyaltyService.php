<?php

declare(strict_types=1);

/**
 * SportHub Loyalty & Membership Tier Service.
 *
 * Computes real net paid spend using the exact same ledger rules as AdminCashFlow
 * and AdminCustomerController:
 *   - Paid product orders (net of refund_amount)
 *   - Paid court bookings (net of real completed non-demo refunds)
 *
 * Rules:
 *   - 1 SportHub Coin per 10,000 VND of net paid spend.
 *   - Tiers:
 *       Bronze:   0 - 1,999,999 VND
 *       Silver:   2,000,000 - 4,999,999 VND
 *       Gold:     5,000,000 - 14,999,999 VND
 *       Platinum: >= 15,000,000 VND
 *
 * Safe on partial-schema / temporary-table CLI test databases: never throws to callers.
 */
final class LoyaltyService
{
    public const VND_PER_COIN = 10000;

    /** @var array<int, array{name: string, threshold: int}> */
    public const TIERS = [
        ['name' => 'Bronze', 'threshold' => 0],
        ['name' => 'Silver', 'threshold' => 2000000],
        ['name' => 'Gold', 'threshold' => 5000000],
        ['name' => 'Platinum', 'threshold' => 15000000],
    ];

    /**
     * Resolve tier & progression metadata for a given net paid spend (VND).
     *
     * @return array{
     *   membership_tier: string,
     *   loyalty_coin: int,
     *   current_threshold: int,
     *   next_tier: ?string,
     *   next_tier_threshold: ?int,
     *   remaining_to_next: int,
     *   progress_percent: int
     * }
     */
    public static function evaluate(float $netSpend): array
    {
        $safeSpend = max(0.0, round($netSpend, 2));
        $coin = (int)floor($safeSpend / self::VND_PER_COIN);

        $currentIndex = 0;
        foreach (self::TIERS as $idx => $tier) {
            if ($safeSpend >= $tier['threshold']) {
                $currentIndex = $idx;
            }
        }

        $current = self::TIERS[$currentIndex];
        $next = self::TIERS[$currentIndex + 1] ?? null;

        if ($next === null) {
            return [
                'membership_tier' => $current['name'],
                'loyalty_coin' => $coin,
                'current_threshold' => $current['threshold'],
                'next_tier' => null,
                'next_tier_threshold' => null,
                'remaining_to_next' => 0,
                'progress_percent' => 100,
            ];
        }

        $span = max(1, $next['threshold'] - $current['threshold']);
        $progress = (int)max(0, min(100, floor((($safeSpend - $current['threshold']) / $span) * 100)));
        $remaining = (int)max(0, ceil($next['threshold'] - $safeSpend));

        return [
            'membership_tier' => $current['name'],
            'loyalty_coin' => $coin,
            'current_threshold' => $current['threshold'],
            'next_tier' => $next['name'],
            'next_tier_threshold' => $next['threshold'],
            'remaining_to_next' => $remaining,
            'progress_percent' => $progress,
        ];
    }

    /**
     * Recalculate a user's net paid spend, loyalty coins, and membership tier,
     * and persist to `users` only if values have changed.
     *
     * Returns null safely if the connection has partial temporary tables or an error occurs.
     *
     * @return ?array<string, mixed>
     */
    public static function syncUser(PDO $pdo, int $userId): ?array
    {
        if ($userId < 1) {
            return null;
        }

        try {
            $prodStmt = $pdo->prepare(
                "SELECT COALESCE(SUM(GREATEST(0, COALESCE(total_amount, 0) - COALESCE(refund_amount, 0))), 0)
                 FROM orders
                 WHERE user_id = ?
                   AND payment_status IN ('paid', 'partially_refunded', 'refunded')
                   AND status <> 'failed'"
            );
            $prodStmt->execute([$userId]);
            $productNet = max(0.0, (float)$prodStmt->fetchColumn());

            $courtGross = 0.0;
            try {
                $courtStmt = $pdo->prepare(
                    "SELECT COALESCE(SUM(p.amount), 0)
                     FROM booking_payments p
                     INNER JOIN bookings b ON b.booking_id = p.booking_id
                     WHERE b.user_id = ?
                       AND p.status IN ('paid', 'needs_review')
                       AND p.paid_at IS NOT NULL"
                );
                $courtStmt->execute([$userId]);
                $courtGross = max(0.0, (float)$courtStmt->fetchColumn());
            } catch (Throwable) {
                $courtGross = 0.0;
            }

            $courtRefunds = 0.0;
            try {
                $refStmt = $pdo->prepare(
                    "SELECT COALESCE(SUM(r.amount), 0)
                     FROM booking_refunds r
                     INNER JOIN bookings b ON b.booking_id = r.booking_id
                     WHERE b.user_id = ?
                       AND r.status = 'completed'
                       AND r.is_demo = 0"
                );
                $refStmt->execute([$userId]);
                $courtRefunds = max(0.0, (float)$refStmt->fetchColumn());
            } catch (Throwable) {
                $courtRefunds = 0.0;
            }

            $courtNet = max(0.0, $courtGross - $courtRefunds);
            $netSpend = round($productNet + $courtNet, 2);
            $eval = self::evaluate($netSpend);

            if (!$pdo->inTransaction()) {
                $upd = $pdo->prepare(
                    'UPDATE users
                     SET loyalty_coin = ?, membership_tier = ?
                     WHERE user_id = ?
                       AND (loyalty_coin <> ? OR membership_tier <> ? OR membership_tier IS NULL)'
                );
                $upd->execute([
                    $eval['loyalty_coin'],
                    $eval['membership_tier'],
                    $userId,
                    $eval['loyalty_coin'],
                    $eval['membership_tier'],
                ]);
            }

            return $eval + [
                'net_spend' => $netSpend,
                'product_net_spend' => round($productNet, 2),
                'court_net_spend' => round($courtNet, 2),
                'vnd_per_coin' => self::VND_PER_COIN,
            ];
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Recalculate & sync all non-banned users in the database.
     */
    public static function syncAllUsers(PDO $pdo): int
    {
        $stmt = $pdo->query('SELECT user_id FROM users WHERE is_banned = 0 ORDER BY user_id ASC');
        $ids = $stmt ? $stmt->fetchAll(PDO::FETCH_COLUMN) : [];
        $count = 0;
        foreach ($ids as $rawId) {
            $id = (int)$rawId;
            if ($id > 0 && self::syncUser($pdo, $id) !== null) {
                $count++;
            }
        }
        return $count;
    }
}
