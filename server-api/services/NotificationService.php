<?php

declare(strict_types=1);

/**
 * SportHub In-App Notification Service
 *
 * Manages persisted user notifications for court bookings, product orders,
 * payments, returns, and system updates.
 *
 * Follows PDO native prepared statements guardrail (positional `?` placeholders only).
 */
final class NotificationService
{
    public const VALID_CATEGORIES = ['booking', 'order', 'payment', 'return', 'system'];

    /**
     * Direct insert into notifications table.
     */
    public static function notify(
        PDO $pdo,
        int $userId,
        string $category,
        string $title,
        string $message,
        ?string $linkUrl = null,
        ?string $referenceType = null,
        ?int $referenceId = null
    ): ?int {
        if ($userId < 1) {
            return null;
        }
        $cat = in_array($category, self::VALID_CATEGORIES, true) ? $category : 'system';
        $safeTitle = mb_substr(trim($title), 0, 180, 'UTF-8');
        $safeMessage = mb_substr(trim($message), 0, 600, 'UTF-8');
        if ($safeTitle === '' || $safeMessage === '') {
            return null;
        }
        $safeLink = $linkUrl !== null && trim($linkUrl) !== ''
            ? mb_substr(trim($linkUrl), 0, 255, 'UTF-8')
            : null;
        $safeRefType = $referenceType !== null && trim($referenceType) !== ''
            ? mb_substr(trim($referenceType), 0, 50, 'UTF-8')
            : null;

        try {
            $stmt = $pdo->prepare(
                'INSERT INTO notifications (user_id, category, title, message, link_url, reference_type, reference_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $userId,
                $cat,
                $safeTitle,
                $safeMessage,
                $safeLink,
                $safeRefType,
                $referenceId !== null && $referenceId > 0 ? $referenceId : null,
            ]);
            return (int)$pdo->lastInsertId();
        } catch (Throwable $e) {
            error_log('[SportHub NotificationService::notify] ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Safe post-commit hook wrapper used by Booking/Order services.
     * Skips silently during CLI temporary-table tests unless ALLOW_CLI_NOTIFICATIONS=1.
     */
    public static function notifyFromHook(
        PDO $pdo,
        int $userId,
        string $category,
        string $title,
        string $message,
        ?string $linkUrl = null,
        ?string $referenceType = null,
        ?int $referenceId = null
    ): ?int {
        if (PHP_SAPI === 'cli' && getenv('ALLOW_CLI_NOTIFICATIONS') !== '1') {
            return null;
        }
        if ($pdo->inTransaction()) {
            return null;
        }
        return self::notify($pdo, $userId, $category, $title, $message, $linkUrl, $referenceType, $referenceId);
    }

    public static function unreadCount(PDO $pdo, int $userId): int
    {
        if ($userId < 1) {
            return 0;
        }
        try {
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0');
            $stmt->execute([$userId]);
            return max(0, (int)$stmt->fetchColumn());
        } catch (Throwable) {
            return 0;
        }
    }

    /**
     * List notifications for a user with optional filters & pagination.
     *
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public static function listForUser(PDO $pdo, int $userId, array $filters = []): array
    {
        $page = max(1, (int)($filters['page'] ?? 1));
        $limit = max(1, min(50, (int)($filters['limit'] ?? 20)));
        $category = trim((string)($filters['category'] ?? ''));
        $unreadOnly = !empty($filters['unread_only']);

        $where = ['user_id = ?'];
        $params = [$userId];

        if ($category !== '' && in_array($category, self::VALID_CATEGORIES, true)) {
            $where[] = 'category = ?';
            $params[] = $category;
        }
        if ($unreadOnly) {
            $where[] = 'is_read = 0';
        }

        $whereSql = implode(' AND ', $where);

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM notifications WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();
        $totalPages = max(1, (int)ceil($total / $limit));
        $page = min($page, $totalPages);
        $offset = ($page - 1) * $limit;

        $sql = "SELECT notification_id, user_id, category, title, message, link_url,
                       reference_type, reference_id, is_read, read_at, created_at
                FROM notifications
                WHERE {$whereSql}
                ORDER BY is_read ASC, created_at DESC, notification_id DESC
                LIMIT ? OFFSET ?";
        $stmt = $pdo->prepare($sql);
        $pos = 1;
        foreach ($params as $p) {
            $stmt->bindValue($pos++, $p, is_int($p) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $stmt->bindValue($pos++, $limit, PDO::PARAM_INT);
        $stmt->bindValue($pos, $offset, PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$row) {
            $row['notification_id'] = (int)$row['notification_id'];
            $row['user_id'] = (int)$row['user_id'];
            $row['reference_id'] = $row['reference_id'] !== null ? (int)$row['reference_id'] : null;
            $row['is_read'] = (bool)(int)$row['is_read'];
        }
        unset($row);

        $unreadCount = self::unreadCount($pdo, $userId);

        // Category counts for badge tabs
        $catStmt = $pdo->prepare(
            'SELECT category, COUNT(*) AS total_count, SUM(is_read = 0) AS unread_count
             FROM notifications
             WHERE user_id = ?
             GROUP BY category'
        );
        $catStmt->execute([$userId]);
        $categorySummary = [];
        foreach ($catStmt->fetchAll(PDO::FETCH_ASSOC) as $cRow) {
            $categorySummary[(string)$cRow['category']] = [
                'total' => (int)$cRow['total_count'],
                'unread' => (int)$cRow['unread_count'],
            ];
        }

        return [
            'notifications' => $rows,
            'unread_count' => $unreadCount,
            'category_summary' => $categorySummary,
            'pagination' => [
                'page' => $page,
                'limit' => $limit,
                'total' => $total,
                'total_pages' => $totalPages,
            ],
        ];
    }

    public static function markRead(PDO $pdo, int $userId, int $notificationId): bool
    {
        if ($userId < 1 || $notificationId < 1) {
            return false;
        }
        $check = $pdo->prepare('SELECT notification_id FROM notifications WHERE notification_id = ? AND user_id = ? LIMIT 1');
        $check->execute([$notificationId, $userId]);
        if (!$check->fetchColumn()) {
            return false;
        }
        $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE notification_id = ? AND user_id = ?');
        $stmt->execute([$notificationId, $userId]);
        return true;
    }

    public static function markAllRead(PDO $pdo, int $userId): int
    {
        if ($userId < 1) {
            return 0;
        }
        $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE user_id = ? AND is_read = 0');
        $stmt->execute([$userId]);
        return $stmt->rowCount();
    }

    public static function deleteOne(PDO $pdo, int $userId, int $notificationId): bool
    {
        if ($userId < 1 || $notificationId < 1) {
            return false;
        }
        $stmt = $pdo->prepare('DELETE FROM notifications WHERE notification_id = ? AND user_id = ?');
        $stmt->execute([$notificationId, $userId]);
        return $stmt->rowCount() > 0;
    }
}
