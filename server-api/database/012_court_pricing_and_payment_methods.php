<?php

declare(strict_types=1);

/**
 * Structure only. Defaults to a read-only plan; no courts/rules/payments seeded.
 * php database/012_court_pricing_and_payment_methods.php
 * php database/012_court_pricing_and_payment_methods.php --apply --backup=/external/full.sql
 * MySQL DDL auto-commits. Compatible existing objects are skipped on every run.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

function court012Backup(string $path): void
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

function court012Columns(PDO $pdo, string $table): array
{
    $stmt = $pdo->prepare('SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA
        FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?');
    $stmt->execute([$table]);
    return array_column($stmt->fetchAll(PDO::FETCH_ASSOC), null, 'COLUMN_NAME');
}

function court012Compatible(array $columns, string $table, string $column, string $type, bool $nullable): void
{
    $actual = $columns[$column] ?? null;
    if ($actual === null || strtolower($actual['COLUMN_TYPE']) !== strtolower($type)
        || ($actual['IS_NULLABLE'] === 'YES') !== $nullable) {
        throw new RuntimeException("Incompatible {$table}.{$column}; expected {$type}, nullable=" . ($nullable ? 'yes' : 'no') . '. No unsafe column rewrite is performed.');
    }
}

function court012Index(PDO $pdo, string $table, string $name, array $columns, bool $unique, array &$plan): void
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
    $existingColumns = court012Columns($pdo, $table);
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

function court012Plan(PDO $pdo): array
{
    $plan = [];
    foreach (['courts', 'bookings', 'booking_payments'] as $table) {
        $stmt = $pdo->prepare('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?');
        $stmt->execute([$table]);
        if ($stmt->fetchColumn() !== 'InnoDB') throw new RuntimeException("Required InnoDB table {$table} is missing or incompatible.");
    }
    court012Compatible(court012Columns($pdo, 'courts'), 'courts', 'court_id', 'int unsigned', false);
    court012Compatible(court012Columns($pdo, 'bookings'), 'bookings', 'booking_id', 'int unsigned', false);
    $extensions = [
        'bookings' => [
            'quoted_amount' => ['decimal(12,2)', true, 'DECIMAL(12,2) NULL'],
            'pricing_snapshot' => ['json', true, 'JSON NULL'],
        ],
        'booking_payments' => [
            'payment_method' => ['varchar(30)', false, "VARCHAR(30) NOT NULL DEFAULT 'bank_transfer'"],
            'vnp_txn_ref' => ['varchar(100)', true, 'VARCHAR(100) NULL'],
            'vnp_transaction_no' => ['varchar(30)', true, 'VARCHAR(30) NULL'],
            'vnp_response_code' => ['varchar(2)', true, 'VARCHAR(2) NULL'],
        ],
    ];
    foreach ($extensions as $table => $fields) {
        $existing = court012Columns($pdo, $table);
        foreach ($fields as $column => [$type, $nullable, $definition]) {
            if (isset($existing[$column])) {
                court012Compatible($existing, $table, $column, $type, $nullable);
            } else {
                $plan[] = "ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}";
            }
        }
    }
    court012Index($pdo, 'booking_payments', 'uq_booking_vnp_ref', ['vnp_txn_ref'], true, $plan);
    court012Index($pdo, 'booking_payments', 'uq_booking_vnp_transaction', ['vnp_transaction_no'], true, $plan);
    $rules = court012Columns($pdo, 'court_pricing_rules');
    if ($rules === []) {
        $plan[] = <<<'SQL'
CREATE TABLE court_pricing_rules (
    rule_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    court_id INT UNSIGNED NOT NULL,
    day_of_week TINYINT NOT NULL DEFAULT -1 COMMENT '-1 all days; 0 Sunday through 6 Saturday',
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    price_per_hour DECIMAL(10,0) NOT NULL,
    label VARCHAR(80) NOT NULL DEFAULT 'Giá theo khung giờ',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    source_type ENUM('owner','reference') NOT NULL DEFAULT 'owner',
    source_url VARCHAR(1000) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (rule_id),
    KEY idx_court_pricing_lookup (court_id,is_active,day_of_week,start_time),
    CONSTRAINT fk_court_pricing_court FOREIGN KEY (court_id) REFERENCES courts (court_id) ON DELETE CASCADE,
    CONSTRAINT chk_court_pricing_day CHECK (day_of_week BETWEEN -1 AND 6),
    CONSTRAINT chk_court_pricing_time CHECK (start_time >= '00:00:00' AND start_time < '24:00:00' AND end_time <= '24:00:00' AND end_time > start_time),
    CONSTRAINT chk_court_pricing_amount CHECK (price_per_hour BETWEEN 1 AND 99999999),
    CONSTRAINT chk_court_pricing_active CHECK (is_active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL;
    } else {
        $required = [
            'rule_id' => ['bigint unsigned', false], 'court_id' => ['int unsigned', false],
            'day_of_week' => ['tinyint', false], 'start_time' => ['time', false], 'end_time' => ['time', false],
            'price_per_hour' => ['decimal(10,0)', false], 'label' => ['varchar(80)', false],
            'is_active' => ['tinyint(1)', false], 'source_type' => ["enum('owner','reference')", false],
            'source_url' => ['varchar(1000)', true], 'created_at' => ['timestamp', false], 'updated_at' => ['timestamp', false],
        ];
        foreach ($required as $column => [$type, $nullable]) court012Compatible($rules, 'court_pricing_rules', $column, $type, $nullable);
        if (!str_contains($rules['rule_id']['EXTRA'], 'auto_increment')) throw new RuntimeException('court_pricing_rules.rule_id must be AUTO_INCREMENT.');
        court012Index($pdo, 'court_pricing_rules', 'idx_court_pricing_lookup', ['court_id', 'is_active', 'day_of_week', 'start_time'], false, $plan);
        $stmt = $pdo->query("SELECT k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE
            FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
              ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
            WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='court_pricing_rules' AND k.COLUMN_NAME='court_id'");
        $relation = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$relation || $relation['REFERENCED_TABLE_NAME'] !== 'courts' || $relation['REFERENCED_COLUMN_NAME'] !== 'court_id'
            || $relation['DELETE_RULE'] !== 'CASCADE') throw new RuntimeException('court_pricing_rules court relation requires manual schema review.');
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
    if ($apply) court012Backup($backup);
    require_once __DIR__ . '/config.php';
    $pdo = (new Database())->getConnection();
    $lockName = 'zosan.court012.' . substr(hash('sha256', (string)$pdo->query('SELECT DATABASE()')->fetchColumn()), 0, 40);
    if ($apply) {
        $stmt = $pdo->prepare('SELECT GET_LOCK(?,0)');
        $stmt->execute([$lockName]);
        if ((int)$stmt->fetchColumn() !== 1) throw new RuntimeException('Another pricing migration is running.');
        $locked = true;
    }
    $plan = court012Plan($pdo);
    echo ($apply ? 'APPLY' : 'DRY RUN') . ': ' . count($plan) . " schema statements planned.\n";
    foreach ($plan as $position => $sql) echo "\n-- " . ($position + 1) . '/' . count($plan) . "\n{$sql};\n";
    if ($apply) {
        foreach ($plan as $sql) { $pdo->exec($sql); $applied++; }
        if (court012Plan($pdo) !== []) throw new RuntimeException('Schema still has a pending plan after applying migration.');
        echo "Applied {$applied} statements; second plan is empty. No business rows seeded or updated.\n";
    } else echo "\nNo DDL executed. No price or payment data changed.\n";
} catch (Throwable $error) {
    $message = $error instanceof PDOException ? 'SQLSTATE ' . $error->getCode() : $error->getMessage();
    fwrite(STDERR, "Court pricing migration stopped: {$message}; {$applied} DDL statements completed.\n");
    $exitCode = 1;
} finally {
    if ($locked && $pdo instanceof PDO) { $stmt = $pdo->prepare('SELECT RELEASE_LOCK(?)'); $stmt->execute([$lockName]); }
}
exit($exitCode);
