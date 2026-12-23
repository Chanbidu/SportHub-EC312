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

    private static bool $tableEnsured = false;

    private static function isTableMissing(Throwable $e): bool
    {
        if (!$e instanceof PDOException) {
            return false;
        }
        $sqlState = (string)$e->getCode();
        $driverCode = (int)($e->errorInfo[1] ?? 0);
        return $sqlState === '42S02' || $driverCode === 1146;
    }

    private static function buildCreateTableSql(bool $withForeignKey): string
    {
        $fkClause = $withForeignKey
            ? ",\n                CONSTRAINT fk_notifications_user\n                    FOREIGN KEY (user_id) REFERENCES users(user_id)\n                    ON DELETE CASCADE"
            : '';

        return "CREATE TABLE IF NOT EXISTS notifications (
                notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                user_id INT UNSIGNED NOT NULL,
                category ENUM('booking', 'order', 'payment', 'return', 'system') NOT NULL DEFAULT 'system',
                title VARCHAR(180) NOT NULL,
                message VARCHAR(600) NOT NULL,
                link_url VARCHAR(255) NULL,
                reference_type VARCHAR(50) NULL,
                reference_id BIGINT UNSIGNED NULL,
                is_read TINYINT(1) NOT NULL DEFAULT 0,
                read_at DATETIME NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_notifications_user_read_created (user_id, is_read, created_at),
                INDEX idx_notifications_user_category (user_id, category, created_at),
                INDEX idx_notifications_reference (reference_type, reference_id){$fkClause}
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
    }

    /**
     * Auto-bootstrap the notifications table on demand when missing (migration 019).
     * Never runs DDL inside an active transaction to avoid MySQL implicit commits.
     */
    public static function ensureTable(PDO $pdo): bool
    {
        if (self::$tableEnsured) {
            return true;
        }
        if ($pdo->inTransaction()) {
            return false;
        }

        try {
            $pdo->exec(self::buildCreateTableSql(true));
            self::$tableEnsured = true;
            return true;
        } catch (PDOException $e) {
            $driverCode = (int)($e->errorInfo[1] ?? 0);
            if (in_array($driverCode, [150, 1005, 1215, 1824, 3780], true)) {
                try {
                    $pdo->exec(self::buildCreateTableSql(false));
                    self::$tableEnsured = true;
                    return true;
                } catch (Throwable $fallbackErr) {
                    error_log('[SportHub NotificationService::ensureTable] ' . $fallbackErr->getMessage());
                    return false;
                }
            }
            error_log('[SportHub NotificationService::ensureTable] ' . $e->getMessage());
            return false;
        } catch (Throwable $e) {
            error_log('[SportHub NotificationService::ensureTable] ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Execute a DB operation and auto-create the notifications table once if missing.
     *
     * @template T
     * @param callable(): T $operation
     * @return T
     */
    private static function withAutoTable(PDO $pdo, callable $operation): mixed
    {
        try {
            return $operation();
        } catch (Throwable $e) {
            if (self::isTableMissing($e)) {
                self::$tableEnsured = false;
                if (self::ensureTable($pdo)) {
                    return $operation();
                }
            }
            throw $e;
        }
    }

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
        $safeRefId = $referenceId !== null && $referenceId > 0 ? $referenceId : null;

        try {
            return self::withAutoTable($pdo, static function () use (
                $pdo,
                $userId,
                $cat,
                $safeTitle,
                $safeMessage,
                $safeLink,
                $safeRefType,
                $safeRefId
            ): int {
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
                    $safeRefId,
                ]);
                return (int)$pdo->lastInsertId();
            });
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

    /**
     * Broadcast an operational notification to all active admin accounts.
     * Safe post-commit helper; never throws to callers.
     */
    public static function notifyAdmins(
        PDO $pdo,
        string $category,
        string $title,
        string $message,
        ?string $linkUrl = null,
        ?string $referenceType = null,
        ?int $referenceId = null
    ): int {
        if (PHP_SAPI === 'cli' && getenv('ALLOW_CLI_NOTIFICATIONS') !== '1') {
            return 0;
        }
        if ($pdo->inTransaction()) {
            return 0;
        }
        try {
            $stmt = $pdo->query("SELECT user_id FROM users WHERE role = 'admin' AND is_banned = 0");
            $adminIds = $stmt ? $stmt->fetchAll(PDO::FETCH_COLUMN) : [];
            $sent = 0;
            foreach ($adminIds as $aid) {
                $id = (int)$aid;
                if ($id > 0 && self::notify($pdo, $id, $category, $title, $message, $linkUrl, $referenceType, $referenceId) !== null) {
                    $sent++;
                }
            }
            return $sent;
        } catch (Throwable $e) {
            error_log('[SportHub NotificationService::notifyAdmins] ' . $e->getMessage());
            return 0;
        }
    }

    public static function unreadCount(PDO $pdo, int $userId): int
    {
        if ($userId < 1) {
            return 0;
        }
        try {
            return self::withAutoTable($pdo, static function () use ($pdo, $userId): int {
                $stmt = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0');
                $stmt->execute([$userId]);
                return max(0, (int)$stmt->fetchColumn());
            });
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
        return self::withAutoTable($pdo, static function () use ($pdo, $userId, $filters): array {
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
        });
    }

    public static function markRead(PDO $pdo, int $userId, int $notificationId): bool
    {
        if ($userId < 1 || $notificationId < 1) {
            return false;
        }
        return self::withAutoTable($pdo, static function () use ($pdo, $userId, $notificationId): bool {
            $check = $pdo->prepare('SELECT notification_id FROM notifications WHERE notification_id = ? AND user_id = ? LIMIT 1');
            $check->execute([$notificationId, $userId]);
            if (!$check->fetchColumn()) {
                return false;
            }
            $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE notification_id = ? AND user_id = ?');
            $stmt->execute([$notificationId, $userId]);
            return true;
        });
    }

    public static function markAllRead(PDO $pdo, int $userId): int
    {
        if ($userId < 1) {
            return 0;
        }
        return self::withAutoTable($pdo, static function () use ($pdo, $userId): int {
            $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE user_id = ? AND is_read = 0');
            $stmt->execute([$userId]);
            return $stmt->rowCount();
        });
    }

    public static function deleteOne(PDO $pdo, int $userId, int $notificationId): bool
    {
        if ($userId < 1 || $notificationId < 1) {
            return false;
        }
        return self::withAutoTable($pdo, static function () use ($pdo, $userId, $notificationId): bool {
            $stmt = $pdo->prepare('DELETE FROM notifications WHERE notification_id = ? AND user_id = ?');
            $stmt->execute([$notificationId, $userId]);
            return $stmt->rowCount() > 0;
        });
    }
}
