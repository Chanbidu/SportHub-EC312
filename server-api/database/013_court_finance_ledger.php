<?php
declare(strict_types=1);
// Additive schema only. Default dry run; apply requires verified full backup outside repository.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

function court013Backup(string $path): void
{
    $resolved = realpath($path);
    if ($resolved === false || !is_file($resolved) || !is_readable($resolved)
        || ($size = filesize($resolved)) === false || $size <= 0) {
        throw new RuntimeException('--apply requires a readable, nonempty --backup=/external/full.sql.');
    }
    $repository = str_replace('\\', '/', (string)realpath(__DIR__ . '/../..'));
    $normalized = str_replace('\\', '/', $resolved);
    if ($repository !== '' && (strcasecmp($normalized, $repository) === 0
        || strncasecmp($normalized, $repository . '/', strlen($repository) + 1) === 0)) {
        throw new RuntimeException('The database backup must be outside the repository.');
    }
    $file = fopen($resolved, 'rb');
    if ($file === false) throw new RuntimeException('Cannot inspect the backup.');
    try {
        if (fseek($file, max(0, $size - 8192)) !== 0
            || !preg_match('/^-- Dump completed on [^\r\n]+\s*\z/m', (string)stream_get_contents($file))) {
            throw new RuntimeException('The backup has no final mysqldump completion marker.');
        }
    } finally {
        fclose($file);
    }
}

function court013Columns(PDO $pdo, string $table): array
{
    $stmt = $pdo->prepare('SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA
        FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?');
    $stmt->execute([$table]);
    return array_column($stmt->fetchAll(PDO::FETCH_ASSOC), null, 'COLUMN_NAME');
}

function court013Compatible(array $columns, string $table, string $column, string $type, bool $nullable): void
{
    $actual = $columns[$column] ?? null;
    if ($actual === null || strtolower($actual['COLUMN_TYPE']) !== strtolower($type)
        || ($actual['IS_NULLABLE'] === 'YES') !== $nullable) {
        throw new RuntimeException("Incompatible {$table}.{$column}; expected {$type}, nullable=" . ($nullable ? 'yes' : 'no') . '. No unsafe column rewrite is performed.');
    }
}

function court013Index(PDO $pdo, string $table, string $name, array $columns, bool $unique, array &$plan): void
{
    $stmt = $pdo->prepare('SELECT INDEX_NAME,NON_UNIQUE,COLUMN_NAME,SUB_PART
        FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY INDEX_NAME,SEQ_IN_INDEX');
    $stmt->execute([$table]);
    $indexes = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $indexes[$row['INDEX_NAME']]['columns'][] = $row['COLUMN_NAME'];
        $indexes[$row['INDEX_NAME']]['unique'] = (int)$row['NON_UNIQUE'] === 0;
        $indexes[$row['INDEX_NAME']]['prefix'] = ($indexes[$row['INDEX_NAME']]['prefix'] ?? false) || $row['SUB_PART'] !== null;
    }
    foreach ($indexes as $index) {
        if (!$index['prefix'] && $index['columns'] === $columns && (!$unique || $index['unique'])) return;
    }
    if (isset($indexes[$name])) throw new RuntimeException("Index {$table}.{$name} has a different definition.");
    $quote = static fn(string $value): string => '`' . str_replace('`', '``', $value) . '`';
    $existingColumns = court013Columns($pdo, $table);
    if ($unique && count(array_intersect($columns, array_keys($existingColumns))) === count($columns)) {
        $quoted = array_map($quote, $columns);
        $where = implode(' AND ', array_map(static fn(string $value): string => $value . ' IS NOT NULL', $quoted));
        if ($pdo->query('SELECT 1 FROM ' . $quote($table) . ' WHERE ' . $where . ' GROUP BY '
            . implode(',', $quoted) . ' HAVING COUNT(*)>1 LIMIT 1')->fetchColumn() !== false) {
            throw new RuntimeException("Duplicate references prevent {$table}.{$name}; existing payments are not changed.");
        }
    }
    $plan[] = 'ALTER TABLE ' . $quote($table) . ' ADD ' . ($unique ? 'UNIQUE ' : '') . 'KEY '
        . $quote($name) . ' (' . implode(',', array_map($quote, $columns)) . ')';
}

function court013Plan(PDO $pdo): array
{
    $plan = [];
    foreach (['courts','bookings','booking_payments','users'] as $table) {
        $check = $pdo->prepare('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?');
        $check->execute([$table]);
        if ($check->fetchColumn() !== 'InnoDB') throw new RuntimeException("Required InnoDB table {$table} is missing.");
    }
    $extensions = [
        'bookings' => [
            'refund_policy_snapshot' => ['json', true, 'JSON NULL'],
            'cancelled_at' => ['datetime', true, 'DATETIME NULL'],
            'cancelled_by' => ['int unsigned', true, 'INT UNSIGNED NULL'],
            'cancellation_reason' => ['varchar(1000)', true, 'VARCHAR(1000) NULL'],
        ],
        'booking_payments' => ['collected_by' => ['int unsigned', true, 'INT UNSIGNED NULL']],
    ];
    foreach ($extensions as $table => $fields) {
        $existing = court013Columns($pdo, $table);
        foreach ($fields as $column => [$type,$nullable,$definition]) {
            if (isset($existing[$column])) court013Compatible($existing,$table,$column,$type,$nullable);
            else $plan[] = "ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}";
        }
    }
    $status = court013Columns($pdo,'booking_payments')['status'] ?? [];
    $old = "enum('pending','paid','expired','needs_review')";
    $new = "enum('pending','paid','expired','needs_review','unpaid')";
    if (($status['COLUMN_TYPE'] ?? '') === $old) {
        $plan[] = "ALTER TABLE booking_payments MODIFY COLUMN status ENUM('pending','paid','expired','needs_review','unpaid') NOT NULL DEFAULT 'pending'";
    } elseif (($status['COLUMN_TYPE'] ?? '') !== $new) throw new RuntimeException('Payment status ENUM requires manual review; no unsafe rewrite.');
    $tables = [
        'booking_refunds' => <<<'SQL'
CREATE TABLE booking_refunds (
 refund_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 booking_id INT UNSIGNED NOT NULL,
 payment_id BIGINT UNSIGNED NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 payment_method VARCHAR(30) NOT NULL,
 status ENUM('completed','demo_completed') NOT NULL,
 is_demo TINYINT(1) NOT NULL,
 reason VARCHAR(1000) NOT NULL,
 created_by INT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL,
 completed_at DATETIME NULL,
 PRIMARY KEY (refund_id), UNIQUE KEY uq_booking_refund_payment (payment_id),
 KEY idx_booking_refund_date (is_demo,status,completed_at), KEY idx_booking_refund_booking (booking_id),
 CONSTRAINT fk_court_refund_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE RESTRICT,
 CONSTRAINT fk_court_refund_payment FOREIGN KEY (payment_id) REFERENCES booking_payments(payment_id) ON DELETE RESTRICT,
 CONSTRAINT fk_court_refund_actor FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT,
 CONSTRAINT chk_court_refund_amount CHECK (amount > 0),
 CONSTRAINT chk_court_refund_demo CHECK ((is_demo=1 AND status='demo_completed' AND completed_at IS NULL) OR (is_demo=0 AND status='completed' AND completed_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
        'booking_finance_events' => <<<'SQL'
CREATE TABLE booking_finance_events (
 event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 booking_id INT UNSIGNED NOT NULL,
 payment_id BIGINT UNSIGNED NULL,
 event_type VARCHAR(40) NOT NULL,
 amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 payment_method VARCHAR(30) NULL,
 actor_user_id INT UNSIGNED NULL,
 idempotency_key VARCHAR(120) NOT NULL,
 details JSON NOT NULL,
 created_at DATETIME NOT NULL,
 PRIMARY KEY (event_id), UNIQUE KEY uq_booking_finance_event (idempotency_key),
 KEY idx_booking_finance_timeline (booking_id,event_id),
 CONSTRAINT fk_court_event_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE RESTRICT,
 CONSTRAINT fk_court_event_payment FOREIGN KEY (payment_id) REFERENCES booking_payments(payment_id) ON DELETE RESTRICT,
 CONSTRAINT fk_court_event_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
 CONSTRAINT chk_court_event_amount CHECK (amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
    ];
    $required = [
        'booking_refunds' => ['refund_id'=>['bigint unsigned',false],'booking_id'=>['int unsigned',false],'payment_id'=>['bigint unsigned',false],
            'amount'=>['decimal(12,2)',false],'payment_method'=>['varchar(30)',false],'status'=>["enum('completed','demo_completed')",false],
            'is_demo'=>['tinyint(1)',false],'reason'=>['varchar(1000)',false],'created_by'=>['int unsigned',false],
            'created_at'=>['datetime',false],'completed_at'=>['datetime',true]],
        'booking_finance_events' => ['event_id'=>['bigint unsigned',false],'booking_id'=>['int unsigned',false],'payment_id'=>['bigint unsigned',true],
            'event_type'=>['varchar(40)',false],'amount'=>['decimal(12,2)',false],'payment_method'=>['varchar(30)',true],
            'actor_user_id'=>['int unsigned',true],'idempotency_key'=>['varchar(120)',false],'details'=>['json',false],'created_at'=>['datetime',false]],
    ];
    foreach ($tables as $table=>$sql) {
        $columns=court013Columns($pdo,$table);
        if (!$columns) $plan[]=$sql;
        else {
            foreach ($required[$table] as $column=>[$type,$nullable]) court013Compatible($columns,$table,$column,$type,$nullable);
            $pk=$table==='booking_refunds'?'refund_id':'event_id';
            if (!str_contains($columns[$pk]['EXTRA'],'auto_increment')) throw new RuntimeException("{$table} primary key requires AUTO_INCREMENT.");
            court013Index($pdo,$table,$table==='booking_refunds'?'uq_booking_refund_payment':'uq_booking_finance_event',[$table==='booking_refunds'?'payment_id':'idempotency_key'],true,$plan);
        }
    }
    return $plan;
}

$pdo = null;
$locked = false;
$exitCode = 0;
$applied = 0;
try {
    $apply = false;
    $dryRun = false;
    $backup = '';
    foreach (array_slice($argv, 1) as $argument) {
        if ($argument === '--apply') $apply = true;
        elseif ($argument === '--dry-run') $dryRun = true;
        elseif (str_starts_with($argument, '--backup=')) $backup = substr($argument, 9);
        else throw new RuntimeException('Use no arguments for dry run, or --apply --backup=/external/full.sql.');
    }
    if ($apply && $dryRun) throw new RuntimeException('--apply and --dry-run cannot be combined.');
    if ($apply) court013Backup($backup);
    require_once __DIR__ . '/config.php';
    $pdo = (new Database())->getConnection();
    $lockName = 'zosan.court013.' . substr(hash('sha256', (string)$pdo->query('SELECT DATABASE()')->fetchColumn()), 0, 40);
    if ($apply) {
        $stmt = $pdo->prepare('SELECT GET_LOCK(?,0)');
        $stmt->execute([$lockName]);
        if ((int)$stmt->fetchColumn() !== 1) throw new RuntimeException('Another booking finance migration is running.');
        $locked = true;
    }
    $plan = court013Plan($pdo);
    echo ($apply ? 'APPLY' : 'DRY RUN') . ': ' . count($plan) . " schema statements planned.\n";
    foreach ($plan as $position => $sql) echo "\n-- " . ($position + 1) . '/' . count($plan) . "\n{$sql};\n";
    if ($apply) {
        foreach ($plan as $sql) { $pdo->exec($sql); $applied++; }
        if (court013Plan($pdo) !== []) throw new RuntimeException('Schema still has a pending plan after applying migration.');
        echo "Applied {$applied} statements; second plan is empty. No business rows seeded or updated.\n";
    } else echo "\nNo DDL executed. No payment or booking data changed.\n";
} catch (Throwable $error) {
    $message = $error instanceof PDOException ? 'SQLSTATE ' . $error->getCode() : $error->getMessage();
    fwrite(STDERR, "Court finance migration stopped: {$message}; {$applied} DDL statements completed.\n");
    $exitCode = 1;
} finally {
    if ($locked && $pdo instanceof PDO) { $stmt = $pdo->prepare('SELECT RELEASE_LOCK(?)'); $stmt->execute([$lockName]); }
}
exit($exitCode);
