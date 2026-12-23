<?php
declare(strict_types=1);

/**
 * Migration 021: Interactive 2-Way Admin-Approved Refund Workflow
 *
 * Additive & idempotent:
 *  - Creates `booking_refund_requests` table for customer <-> admin court refund interaction.
 *  - Adds `refund_channel`, `refund_reference`, `gateway_response_code` to `booking_refunds`.
 *  - Adds `refund_channel`, `bank_name`, `bank_account_number`, `bank_account_holder`,
 *    `refund_reference`, `gateway_response_code`, `customer_confirm_status`,
 *    `customer_confirm_note`, `customer_confirmed_at` to `return_requests`,
 *    and adds `'needs_info'` to `return_requests.status` ENUM.
 */

require_once __DIR__ . '/config.php';

function refund021Columns(PDO $pdo, string $table): array
{
    $stmt = $pdo->prepare(
        'SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?'
    );
    $stmt->execute([$table]);
    return array_column($stmt->fetchAll(PDO::FETCH_ASSOC), null, 'COLUMN_NAME');
}

function refund021TableExists(PDO $pdo, string $table): bool
{
    $stmt = $pdo->prepare(
        'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1'
    );
    $stmt->execute([$table]);
    return $stmt->fetchColumn() !== false;
}

function runInteractiveRefundMigration(PDO $pdo): array
{
    $applied = [];

    // 1. Create booking_refund_requests table
    if (!refund021TableExists($pdo, 'booking_refund_requests')) {
        $pdo->exec(<<<'SQL'
CREATE TABLE booking_refund_requests (
    request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    booking_id INT UNSIGNED NOT NULL,
    payment_id BIGINT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    requested_amount DECIMAL(12,2) NOT NULL,
    refund_channel VARCHAR(30) NOT NULL DEFAULT 'bank_transfer',
    bank_name VARCHAR(120) NULL,
    bank_account_number VARCHAR(64) NULL,
    bank_account_holder VARCHAR(120) NULL,
    reason VARCHAR(1000) NOT NULL,
    status ENUM('pending','needs_info','approved','completed','rejected') NOT NULL DEFAULT 'pending',
    admin_note VARCHAR(1000) NULL,
    processed_by INT UNSIGNED NULL,
    processed_at DATETIME NULL,
    refund_id BIGINT UNSIGNED NULL,
    refund_reference VARCHAR(120) NULL,
    gateway_response_code VARCHAR(20) NULL,
    customer_confirm_status ENUM('pending','confirmed','disputed') NOT NULL DEFAULT 'pending',
    customer_confirm_note VARCHAR(1000) NULL,
    customer_confirmed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (request_id),
    INDEX idx_brr_booking (booking_id),
    INDEX idx_brr_payment (payment_id),
    INDEX idx_brr_user (user_id),
    INDEX idx_brr_status_created (status, created_at),
    INDEX idx_brr_confirm_status (customer_confirm_status),
    CONSTRAINT fk_brr_booking FOREIGN KEY (booking_id) REFERENCES bookings (booking_id) ON DELETE CASCADE,
    CONSTRAINT fk_brr_payment FOREIGN KEY (payment_id) REFERENCES booking_payments (payment_id) ON DELETE CASCADE,
    CONSTRAINT fk_brr_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL);
        $applied[] = 'CREATE TABLE booking_refund_requests';
    }

    // 2. Extend booking_refunds with additive metadata columns
    if (refund021TableExists($pdo, 'booking_refunds')) {
        $cols = refund021Columns($pdo, 'booking_refunds');
        $addBookingRefunds = [
            'refund_channel' => 'VARCHAR(30) NULL AFTER payment_method',
            'refund_reference' => 'VARCHAR(120) NULL AFTER reason',
            'gateway_response_code' => 'VARCHAR(20) NULL AFTER refund_reference',
        ];
        foreach ($addBookingRefunds as $col => $def) {
            if (!isset($cols[$col])) {
                $pdo->exec("ALTER TABLE `booking_refunds` ADD COLUMN `{$col}` {$def}");
                $applied[] = "ALTER TABLE booking_refunds ADD COLUMN {$col}";
            }
        }
    }

    // 3. Extend return_requests with interactive refund & receipt confirmation fields + 'needs_info' status
    if (refund021TableExists($pdo, 'return_requests')) {
        $cols = refund021Columns($pdo, 'return_requests');
        $statusType = strtolower((string)($cols['status']['COLUMN_TYPE'] ?? ''));
        if ($statusType !== '' && !str_contains($statusType, "'needs_info'")) {
            $pdo->exec(
                "ALTER TABLE `return_requests`
                 MODIFY COLUMN `status` ENUM('pending','needs_info','approved','rejected','shipping_back','received','processing','completed','cancelled')
                 NOT NULL DEFAULT 'pending'"
            );
            $applied[] = "ALTER TABLE return_requests MODIFY status (+needs_info)";
        }

        $addReturnCols = [
            'refund_channel' => 'VARCHAR(30) NULL AFTER refund_amount',
            'bank_name' => 'VARCHAR(120) NULL AFTER refund_channel',
            'bank_account_number' => 'VARCHAR(64) NULL AFTER bank_name',
            'bank_account_holder' => 'VARCHAR(120) NULL AFTER bank_account_number',
            'refund_reference' => 'VARCHAR(120) NULL AFTER bank_account_holder',
            'gateway_response_code' => 'VARCHAR(20) NULL AFTER refund_reference',
            'customer_confirm_status' => "ENUM('pending','confirmed','disputed') NOT NULL DEFAULT 'pending' AFTER gateway_response_code",
            'customer_confirm_note' => 'VARCHAR(1000) NULL AFTER customer_confirm_status',
            'customer_confirmed_at' => 'DATETIME NULL AFTER customer_confirm_note',
        ];
        foreach ($addReturnCols as $col => $def) {
            if (!isset($cols[$col])) {
                $pdo->exec("ALTER TABLE `return_requests` ADD COLUMN `{$col}` {$def}");
                $applied[] = "ALTER TABLE return_requests ADD COLUMN {$col}";
            }
        }
    }

    return $applied;
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $pdo = (new Database())->getConnection();
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $applied = runInteractiveRefundMigration($pdo);
    echo "Migration 021 completed (" . count($applied) . " changes):\n";
    foreach ($applied as $step) {
        echo "  - {$step}\n";
    }
}
