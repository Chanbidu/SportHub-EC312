<?php

declare(strict_types=1);

/**
 * Repair the booking schema after merging dev, without loading demo courts.
 *
 * Read-only plan (the default):
 *   php database/010_reconcile_court_booking_schema.php
 * Apply only after making and checking a complete, external mysqldump:
 *   php database/010_reconcile_court_booking_schema.php --apply --backup=/backup/zosan.sql
 *
 * MySQL DDL auto-commits. All compatibility/data checks run before the first DDL;
 * a failure during application may leave completed additive DDL in place. Fix
 * the reported problem and rerun. Never rerun schema.sql on an existing DB.
 * This script has no INSERT, UPDATE, DELETE, seed import or payment/webhook call.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

final class CourtBookingSchemaReconciler
{
    private array $tables = [];
    private array $columns = [];
    private array $indexes = [];
    private array $foreignKeys = [];
    private array $constraintNames = [];
    private array $rowCounts = [];
    private array $addedColumns = [];
    private array $plan = [];
    private string $database;

    public function __construct(private PDO $pdo)
    {
        $this->database = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
        if ($this->database === '') {
            throw new RuntimeException('No application database is selected.');
        }
        $query = $pdo->prepare('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?');
        $query->execute([$this->database]);
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $this->tables[$row['TABLE_NAME']] = $row;
        }
        $query = $pdo->prepare('SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, DATA_TYPE, IS_NULLABLE,
            COLUMN_DEFAULT, EXTRA, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE,
            CHARACTER_SET_NAME, COLLATION_NAME, COLUMN_COMMENT
            FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY ORDINAL_POSITION');
        $query->execute([$this->database]);
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $this->columns[$row['TABLE_NAME']][$row['COLUMN_NAME']] = $row;
        }
        $query = $pdo->prepare('SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SUB_PART
            FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX');
        $query->execute([$this->database]);
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $table = $row['TABLE_NAME'];
            $name = $row['INDEX_NAME'];
            $this->indexes[$table][$name]['columns'][] = $row['COLUMN_NAME'];
            $this->indexes[$table][$name]['unique'] = (int)$row['NON_UNIQUE'] === 0;
            $this->indexes[$table][$name]['prefix'] = ($this->indexes[$table][$name]['prefix'] ?? false)
                || $row['SUB_PART'] !== null;
        }
        $query = $pdo->prepare('SELECT k.TABLE_NAME, k.CONSTRAINT_NAME, k.COLUMN_NAME,
            k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.DELETE_RULE, r.UPDATE_RULE
            FROM information_schema.KEY_COLUMN_USAGE k
            JOIN information_schema.REFERENTIAL_CONSTRAINTS r
              ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME
             AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
            WHERE k.CONSTRAINT_SCHEMA = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL
            ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION');
        $query->execute([$this->database]);
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $key = &$this->foreignKeys[$row['TABLE_NAME']][$row['CONSTRAINT_NAME']];
            $key['columns'][] = $row['COLUMN_NAME'];
            $key['references'][] = $row['REFERENCED_COLUMN_NAME'];
            $key['table'] = $row['REFERENCED_TABLE_NAME'];
            $key['delete'] = $row['DELETE_RULE'];
            $key['update'] = $row['UPDATE_RULE'];
            unset($key);
        }
        $query = $pdo->prepare('SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = \'FOREIGN KEY\'');
        $query->execute([$this->database]);
        $this->constraintNames = array_fill_keys($query->fetchAll(PDO::FETCH_COLUMN), true);
    }

    private function identifier(string $value): string
    {
        return '`' . str_replace('`', '``', $value) . '`';
    }

    private function countRows(string $table): int
    {
        return $this->rowCounts[$table] ??= (int)$this->pdo
            ->query('SELECT COUNT(*) FROM ' . $this->identifier($table))->fetchColumn();
    }

    private function requireTable(string $table): void
    {
        if (!isset($this->tables[$table])) {
            throw new RuntimeException("Required base table $table is missing; no changes were made.");
        }
        if (strcasecmp((string)$this->tables[$table]['ENGINE'], 'InnoDB') !== 0) {
            throw new RuntimeException("$table must use InnoDB; review its existing storage engine manually.");
        }
    }

    private function requirePrimaryKey(string $table, string $column, string $type): void
    {
        $this->requireTable($table);
        $this->assertColumn($table, $column, "$type NOT NULL AUTO_INCREMENT");
        if (($this->indexes[$table]['PRIMARY']['columns'] ?? []) !== [$column]) {
            throw new RuntimeException("$table must have the existing single-column primary key $column.");
        }
    }

    /** Existing incompatible columns are reported, never silently narrowed/rewritten. */
    private function assertColumn(string $table, string $column, string $definition): void
    {
        $actual = $this->columns[$table][$column] ?? null;
        if ($actual === null) {
            throw new RuntimeException("Required existing column $table.$column is missing.");
        }
        if (!preg_match('/^([a-z]+)(?:\(([^)]*)\))?(\s+UNSIGNED)?/i', $definition, $match)) {
            throw new LogicException("Invalid migration definition for $table.$column.");
        }
        $type = strtolower($match[1]);
        $args = $match[2] ?? '';
        $compatible = strtolower($actual['DATA_TYPE']) === $type;
        if (in_array($type, ['int', 'bigint', 'tinyint'], true)) {
            $compatible = $compatible && (str_contains(strtolower($actual['COLUMN_TYPE']), 'unsigned')
                === (trim($match[3] ?? '') !== ''));
        } elseif (in_array($type, ['varchar', 'char'], true)) {
            $compatible = $compatible && (int)$actual['CHARACTER_MAXIMUM_LENGTH'] >= (int)$args;
        } elseif ($type === 'decimal') {
            [$precision, $scale] = array_map('intval', explode(',', $args));
            $compatible = $compatible && (int)$actual['NUMERIC_SCALE'] >= $scale
                && (int)$actual['NUMERIC_PRECISION'] - (int)$actual['NUMERIC_SCALE'] >= $precision - $scale;
        } elseif ($type === 'enum') {
            preg_match_all("/'([^']*)'/", $args, $values);
            foreach ($values[1] as $value) {
                $compatible = $compatible && str_contains($actual['COLUMN_TYPE'], "'$value'");
            }
        }
        $nullable = !preg_match('/\bNOT\s+NULL\b/i', $definition);
        $compatible = $compatible && (($actual['IS_NULLABLE'] === 'YES') === $nullable);
        if (stripos($definition, 'AUTO_INCREMENT') !== false) {
            $compatible = $compatible && str_contains(strtolower($actual['EXTRA']), 'auto_increment');
        }
        if (preg_match("/\bDEFAULT\s+('(?:[^']|'')*'|CURRENT_TIMESTAMP(?:\(\))?|NULL|[0-9]+)/i", $definition, $default)) {
            $expectedDefault = trim($default[1], "'");
            $actualDefault = $actual['COLUMN_DEFAULT'];
            if (strcasecmp($expectedDefault, 'NULL') === 0) {
                $compatible = $compatible && $actualDefault === null;
            } elseif (str_starts_with(strtoupper($expectedDefault), 'CURRENT_TIMESTAMP')) {
                $compatible = $compatible && in_array(strtoupper((string)$actualDefault), ['CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP()'], true);
            } else {
                $compatible = $compatible && $actualDefault !== null && (string)$actualDefault === $expectedDefault;
            }
        }
        if (stripos($definition, 'ON UPDATE CURRENT_TIMESTAMP') !== false) {
            $compatible = $compatible && str_contains(strtolower($actual['EXTRA']), 'on update current_timestamp');
        }
        if (!$compatible) {
            throw new RuntimeException("Incompatible existing column $table.$column; expected $definition. Review manually; no unsafe MODIFY is attempted.");
        }
    }

    private function addColumn(string $table, string $column, string $definition): void
    {
        if (isset($this->columns[$table][$column])) {
            $this->assertColumn($table, $column, $definition);
            return;
        }
        // Existing extension tables with missing required fields need manual
        // review if populated; filling transaction fields with invented values
        // would violate this migration's structure-only contract.
        if (!in_array($table, ['courts', 'bookings'], true)
            && preg_match('/\bNOT\s+NULL\b/i', $definition) && $this->countRows($table) > 0) {
            throw new RuntimeException("Cannot invent values for missing required column $table.$column on a populated table.");
        }
        $this->plan[] = 'ALTER TABLE ' . $this->identifier($table) . ' ADD COLUMN '
            . $this->identifier($column) . ' ' . $definition;
        $this->addedColumns[$table][$column] = $definition;
    }

    private function addIndex(string $table, string $name, array $columns, bool $unique = false): void
    {
        foreach ($this->indexes[$table] ?? [] as $index) {
            if (!$index['prefix'] && $index['columns'] === $columns && (!$unique || $index['unique'])) {
                return;
            }
        }
        if (isset($this->indexes[$table][$name])) {
            throw new RuntimeException("Index name $table.$name already has a different definition.");
        }
        $quoted = array_map(fn (string $column): string => $this->identifier($column), $columns);
        if ($unique) {
            $missing = array_filter($columns, fn (string $column): bool => !isset($this->columns[$table][$column]));
            if (!$missing) {
                $notNull = implode(' AND ', array_map(fn (string $column): string => $column . ' IS NOT NULL', $quoted));
                $duplicates = $this->pdo->query('SELECT 1 FROM ' . $this->identifier($table)
                    . ' WHERE ' . $notNull . ' GROUP BY ' . implode(', ', $quoted) . ' HAVING COUNT(*) > 1 LIMIT 1');
                if ($duplicates->fetchColumn() !== false) {
                    throw new RuntimeException("Duplicate values prevent unique index $table.$name; reconcile manually without deleting transactions.");
                }
            } elseif ($this->countRows($table) > 0) {
                // A newly nullable column contains NULL for all existing rows,
                // which MySQL permits repeatedly in a unique key.
                $allNull = false;
                foreach ($missing as $column) {
                    $definition = $this->addedColumns[$table][$column] ?? '';
                    $allNull = $allNull || ($definition !== '' && !preg_match('/\bNOT\s+NULL\b/i', $definition)
                        && !preg_match('/\bDEFAULT\s+(?!NULL\b)/i', $definition));
                }
                if (!$allNull) {
                    throw new RuntimeException("Cannot safely validate unique index $table.$name while its required columns are missing.");
                }
            }
        }
        $this->plan[] = 'ALTER TABLE ' . $this->identifier($table) . ' ADD '
            . ($unique ? 'UNIQUE ' : '') . 'KEY ' . $this->identifier($name) . ' (' . implode(', ', $quoted) . ')';
    }

    private function addForeignKey(string $table, string $column, string $name, string $parent, string $parentColumn, string $onDelete): void
    {
        foreach ($this->foreignKeys[$table] ?? [] as $key) {
            if ($key['columns'] !== [$column]) {
                continue;
            }
            if ($key['table'] !== $parent || $key['references'] !== [$parentColumn]
                || $key['delete'] !== $onDelete || !in_array($key['update'], ['RESTRICT', 'NO ACTION'], true)) {
                throw new RuntimeException("Existing foreign key on $table.$column has an incompatible relation or action.");
            }
            return; // Same relation, even if another migration used another name.
        }
        if (isset($this->constraintNames[$name])) {
            throw new RuntimeException("Foreign key name $name is already used by another relation.");
        }
        if (isset($this->columns[$table][$column])) {
            $orphans = $this->pdo->query('SELECT 1 FROM ' . $this->identifier($table) . ' child LEFT JOIN '
                . $this->identifier($parent) . ' parent ON child.' . $this->identifier($column)
                . ' = parent.' . $this->identifier($parentColumn) . ' WHERE child.' . $this->identifier($column)
                . ' IS NOT NULL AND parent.' . $this->identifier($parentColumn) . ' IS NULL LIMIT 1');
            if ($orphans->fetchColumn() !== false) {
                throw new RuntimeException("Orphan references prevent $name; reconcile manually without removing existing records.");
            }
        }
        $this->plan[] = 'ALTER TABLE ' . $this->identifier($table) . ' ADD CONSTRAINT ' . $this->identifier($name)
            . ' FOREIGN KEY (' . $this->identifier($column) . ') REFERENCES ' . $this->identifier($parent)
            . ' (' . $this->identifier($parentColumn) . ') ON DELETE ' . $onDelete;
    }

    private function extendBookingStatus(): void
    {
        $column = $this->columns['bookings']['status'] ?? null;
        if ($column === null || $column['IS_NULLABLE'] !== 'NO') {
            throw new RuntimeException('bookings.status is missing or nullable; review the base schema manually.');
        }
        $type = strtolower($column['DATA_TYPE']);
        if ($type === 'varchar' && (int)$column['CHARACTER_MAXIMUM_LENGTH'] >= strlen('checked_in')) {
            return; // Existing string columns already accept expired.
        }
        if ($type !== 'enum' || !str_ends_with($column['COLUMN_TYPE'], ')') || $column['EXTRA'] !== '') {
            throw new RuntimeException('bookings.status has an unsupported definition; no status values will be rewritten.');
        }
        foreach (['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'] as $status) {
            if (!str_contains($column['COLUMN_TYPE'], "'$status'")) {
                throw new RuntimeException("bookings.status cannot represent required existing status $status.");
            }
        }
        if (str_contains($column['COLUMN_TYPE'], "'expired'")) {
            return;
        }
        // Append at the end: existing ENUM numeric positions and extra legacy
        // values remain intact. Preserve nullability, default, collation/comment.
        $definition = substr($column['COLUMN_TYPE'], 0, -1) . ",'expired')";
        if ($column['CHARACTER_SET_NAME'] !== null) {
            $definition .= ' CHARACTER SET ' . $this->identifier($column['CHARACTER_SET_NAME']);
        }
        if ($column['COLLATION_NAME'] !== null) {
            $definition .= ' COLLATE ' . $this->identifier($column['COLLATION_NAME']);
        }
        $definition .= ' NOT NULL';
        if ($column['COLUMN_DEFAULT'] !== null) {
            $definition .= ' DEFAULT ' . $this->pdo->quote((string)$column['COLUMN_DEFAULT']);
        }
        $definition .= ' COMMENT ' . $this->pdo->quote($column['COLUMN_COMMENT']);
        $this->plan[] = 'ALTER TABLE `bookings` MODIFY COLUMN `status` ' . $definition;
    }

    private function extensionTable(string $table, string $primaryKey, array $fields, array $keys, array $foreignKeys, array $checks = []): void
    {
        if (!isset($this->tables[$table])) {
            foreach ($foreignKeys as $key) {
                if (isset($this->constraintNames[$key[1]])) {
                    throw new RuntimeException("Foreign key name {$key[1]} is already used by another relation.");
                }
            }
            $parts = [];
            foreach ($fields as $column => $definition) {
                $parts[] = '    ' . $this->identifier($column) . ' ' . $definition;
            }
            $parts[] = '    PRIMARY KEY (' . $this->identifier($primaryKey) . ')';
            foreach ($keys as [$name, $columns, $unique]) {
                $parts[] = '    ' . ($unique ? 'UNIQUE ' : '') . 'KEY ' . $this->identifier($name) . ' ('
                    . implode(', ', array_map(fn (string $column): string => $this->identifier($column), $columns)) . ')';
            }
            foreach ($foreignKeys as [$column, $name, $parent, $parentColumn, $onDelete]) {
                $parts[] = '    CONSTRAINT ' . $this->identifier($name) . ' FOREIGN KEY (' . $this->identifier($column)
                    . ') REFERENCES ' . $this->identifier($parent) . ' (' . $this->identifier($parentColumn) . ') ON DELETE ' . $onDelete;
            }
            foreach ($checks as $name => $expression) {
                $parts[] = '    CONSTRAINT ' . $this->identifier($name) . ' CHECK (' . $expression . ')';
            }
            $this->plan[] = 'CREATE TABLE ' . $this->identifier($table) . " (\n" . implode(",\n", $parts)
                . "\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
            return;
        }
        $this->requirePrimaryKey($table, $primaryKey, str_starts_with($fields[$primaryKey], 'BIGINT') ? 'BIGINT UNSIGNED' : 'INT UNSIGNED');
        foreach ($fields as $column => $definition) {
            $this->addColumn($table, $column, $definition);
        }
        foreach ($keys as [$name, $columns, $unique]) {
            $this->addIndex($table, $name, $columns, $unique);
        }
        foreach ($foreignKeys as [$column, $name, $parent, $parentColumn, $onDelete]) {
            $this->addForeignKey($table, $column, $name, $parent, $parentColumn, $onDelete);
        }
    }

    public function buildPlan(): array
    {
        foreach (['users' => 'user_id', 'courts' => 'court_id', 'bookings' => 'booking_id'] as $table => $key) {
            $this->requirePrimaryKey($table, $key, 'INT UNSIGNED');
        }
        foreach (['court_type' => 'VARCHAR(100) NOT NULL', 'price_per_hour' => 'DECIMAL(10,2) NOT NULL',
            'created_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
            'updated_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'] as $column => $definition) {
            $this->assertColumn('courts', $column, $definition);
        }
        foreach (['user_id' => 'INT UNSIGNED NOT NULL', 'court_id' => 'INT UNSIGNED NOT NULL',
            'start_time' => 'DATETIME NOT NULL', 'end_time' => 'DATETIME NOT NULL',
            'created_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
            'updated_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'] as $column => $definition) {
            $this->assertColumn('bookings', $column, $definition);
        }
        foreach ([
            'owner_user_id' => 'INT UNSIGNED NULL',
            'court_name' => "VARCHAR(150) NOT NULL DEFAULT 'Sân thể thao'",
            'address_line' => "VARCHAR(255) NOT NULL DEFAULT ''",
            'district' => 'VARCHAR(150) NULL', 'province' => 'VARCHAR(150) NULL',
            'latitude' => 'DECIMAL(10,7) NULL', 'longitude' => 'DECIMAL(10,7) NULL',
            'image_url' => 'VARCHAR(500) NULL', 'description' => 'TEXT NULL',
            'status' => "ENUM('active','inactive') NOT NULL DEFAULT 'active'",
        ] as $column => $definition) {
            $this->addColumn('courts', $column, $definition);
        }
        $this->extendBookingStatus();
        foreach (['expires_at' => 'DATETIME NULL', 'customer_name' => 'VARCHAR(150) NULL',
            'customer_email' => 'VARCHAR(255) NULL', 'customer_phone' => 'VARCHAR(30) NULL',
            'customer_note' => 'VARCHAR(1000) NULL'] as $column => $definition) {
            $this->addColumn('bookings', $column, $definition);
        }
        $this->addIndex('courts', 'idx_court_owner', ['owner_user_id']);
        $this->addIndex('courts', 'idx_court_area', ['province', 'district']);
        $this->addForeignKey('courts', 'owner_user_id', 'fk_court_owner', 'users', 'user_id', 'SET NULL');
        $this->addIndex('bookings', 'idx_booking_user', ['user_id']);
        $this->addIndex('bookings', 'idx_booking_court_time', ['court_id', 'start_time', 'end_time']);
        $this->addIndex('bookings', 'idx_booking_status', ['status']);
        $this->addIndex('bookings', 'idx_booking_start', ['start_time']);
        $this->addIndex('bookings', 'idx_booking_expiry', ['status', 'expires_at']);
        $this->addForeignKey('bookings', 'user_id', 'fk_booking_user', 'users', 'user_id', 'CASCADE');
        $this->addForeignKey('bookings', 'court_id', 'fk_booking_court', 'courts', 'court_id', 'RESTRICT');
        $this->requireTable('orders');
        $this->assertColumn('orders', 'linked_booking_id', 'INT UNSIGNED NULL');
        $this->addForeignKey('orders', 'linked_booking_id', 'fk_order_booking', 'bookings', 'booking_id', 'SET NULL');

        $timestamps = ['created_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
            'updated_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'];
        $this->extensionTable('court_operating_hours', 'operating_hour_id', [
            'operating_hour_id' => 'INT UNSIGNED NOT NULL AUTO_INCREMENT',
            'court_id' => 'INT UNSIGNED NOT NULL', 'day_of_week' => 'TINYINT UNSIGNED NOT NULL',
            'opens_at' => 'TIME NULL', 'closes_at' => 'TIME NULL', 'is_closed' => 'TINYINT(1) NOT NULL DEFAULT 0',
        ] + $timestamps, [['uq_court_operating_day', ['court_id', 'day_of_week'], true]], [
            ['court_id', 'fk_operating_hours_court', 'courts', 'court_id', 'CASCADE'],
        ], ['chk_court_operating_day' => 'day_of_week BETWEEN 0 AND 6',
            'chk_court_operating_time' => 'is_closed = TRUE OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at)']);
        $this->extensionTable('court_images', 'image_id', [
            'image_id' => 'INT UNSIGNED NOT NULL AUTO_INCREMENT', 'court_id' => 'INT UNSIGNED NOT NULL',
            'image_url' => 'VARCHAR(700) NOT NULL', 'sort_order' => 'TINYINT UNSIGNED NOT NULL DEFAULT 0',
            'created_at' => $timestamps['created_at'],
        ], [['uq_court_image_order', ['court_id', 'sort_order'], true]], [
            ['court_id', 'fk_court_images_court', 'courts', 'court_id', 'CASCADE'],
        ]);
        $this->extensionTable('booking_payments', 'payment_id', [
            'payment_id' => 'BIGINT UNSIGNED NOT NULL AUTO_INCREMENT', 'booking_id' => 'INT UNSIGNED NOT NULL',
            'transfer_code' => 'VARCHAR(40) NOT NULL', 'amount' => 'DECIMAL(12,2) NOT NULL',
            'status' => "ENUM('pending','paid','expired','needs_review') NOT NULL DEFAULT 'pending'",
            'sepay_transaction_id' => 'VARCHAR(100) NULL', 'transfer_reference' => 'VARCHAR(150) NULL',
            'paid_at' => 'DATETIME NULL', 'email_status' => "ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending'",
            'email_error' => 'TEXT NULL',
        ] + $timestamps, [
            ['uq_booking_payment', ['booking_id'], true], ['uq_booking_transfer_code', ['transfer_code'], true],
            ['uq_sepay_transaction', ['sepay_transaction_id'], true],
            ['idx_booking_payment_status', ['status', 'created_at'], false], ['idx_booking_payment_email', ['email_status'], false],
        ], [['booking_id', 'fk_booking_payment_booking', 'bookings', 'booking_id', 'CASCADE']]);
        return $this->plan;
    }
}

function verifyCourtBookingBackup(string $path): array
{
    $resolved = realpath($path);
    if ($resolved === false || !is_file($resolved) || !is_readable($resolved)) {
        throw new RuntimeException('--backup must point to a readable complete SQL dump.');
    }
    $repository = realpath(__DIR__ . '/../..');
    $normalized = str_replace('\\', '/', $resolved);
    $repositoryPath = str_replace('\\', '/', (string)$repository);
    if ($repository !== false && (strcasecmp($normalized, $repositoryPath) === 0
        || strncasecmp($normalized, $repositoryPath . '/', strlen($repositoryPath) + 1) === 0)) {
        throw new RuntimeException('The database backup must be stored outside the repository.');
    }
    $size = filesize($resolved);
    if ($size === false || $size < 1) {
        throw new RuntimeException('The database backup is empty.');
    }
    $handle = fopen($resolved, 'rb');
    if ($handle === false) {
        throw new RuntimeException('The database backup cannot be read.');
    }
    try {
        if (fseek($handle, max(0, $size - 65536)) !== 0) {
            throw new RuntimeException('Cannot inspect the database backup completion marker.');
        }
        $tail = stream_get_contents($handle);
    } finally {
        fclose($handle);
    }
    if ($tail === false || !preg_match('/^-- Dump completed on [^\r\n]+\s*\z/m', $tail)) {
        throw new RuntimeException('The SQL dump has no final mysqldump completion marker; no DDL is permitted.');
    }
    return [$resolved, $size];
}

$pdo = null;
$locked = false;
$applied = 0;
try {
    $apply = false;
    $explicitDryRun = false;
    $backup = null;
    foreach (array_slice($argv, 1) as $argument) {
        if ($argument === '--apply') {
            $apply = true;
        } elseif ($argument === '--dry-run') {
            $explicitDryRun = true;
        } elseif (str_starts_with($argument, '--backup=')) {
            $backup = substr($argument, strlen('--backup='));
        } elseif ($argument === '--help') {
            echo "Usage: php database/010_reconcile_court_booking_schema.php [--dry-run]\n"
                . "       php database/010_reconcile_court_booking_schema.php --apply --backup=/external/complete.sql\n"
                . "The default only reads metadata/data checks and prints a plan. No demo or transaction data is written.\n";
            exit(0);
        } else {
            throw new RuntimeException('Unknown option; use --help.');
        }
    }
    if ($apply && $explicitDryRun) {
        throw new RuntimeException('--apply and --dry-run cannot be combined.');
    }
    if ($apply) {
        if ($backup === null || $backup === '') {
            throw new RuntimeException('--apply requires --backup=/external/complete.sql.');
        }
        [$backupPath, $backupSize] = verifyCourtBookingBackup($backup);
        echo 'Backup verified: ' . basename($backupPath) . ' (' . $backupSize . " bytes, completion marker present).\n";
    }
    require_once __DIR__ . '/config.php';
    $pdo = (new Database())->getConnection();
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    if ($apply) {
        $lock = $pdo->prepare('SELECT GET_LOCK(?, 0)');
        $lockName = 'zosan:010:' . substr(hash('sha256', (string)$pdo->query('SELECT DATABASE()')->fetchColumn()), 0, 40);
        $lock->execute([$lockName]);
        $locked = (int)$lock->fetchColumn() === 1;
        if (!$locked) {
            throw new RuntimeException('Another schema repair is running; no DDL was executed.');
        }
    }
    $plan = (new CourtBookingSchemaReconciler($pdo))->buildPlan();
    echo ($apply ? 'APPLY' : 'DRY RUN') . ': ' . count($plan) . " additive schema statements planned.\n";
    foreach ($plan as $position => $sql) {
        echo "\n-- " . ($position + 1) . '/' . count($plan) . "\n" . $sql . ";\n";
    }
    if (!$apply) {
        echo "\nNo DDL executed. Existing business data and demo data were not changed.\n";
    } else {
        foreach ($plan as $sql) {
            $pdo->exec($sql);
            $applied++;
            echo 'Applied ' . $applied . '/' . count($plan) . ".\n";
        }
        $remaining = (new CourtBookingSchemaReconciler($pdo))->buildPlan();
        if ($remaining !== []) {
            throw new RuntimeException('Schema validation still has pending statements; review and rerun safely.');
        }
        echo "Schema repair complete; a second plan contains 0 statements. No demo or transaction rows were written.\n";
    }
} catch (Throwable $error) {
    $message = $error instanceof PDOException
        ? 'Database preflight/DDL failed (SQLSTATE ' . $error->getCode() . '); review the server database log.'
        : $error->getMessage();
    fwrite(STDERR, 'ERROR: ' . $message . "\n");
    if ($applied > 0) {
        fwrite(STDERR, "$applied DDL statements completed before this error. MySQL DDL auto-commits; do not reset the database.\n");
    }
    $exitCode = 1;
} finally {
    if ($locked && $pdo instanceof PDO) {
        $release = $pdo->prepare('SELECT RELEASE_LOCK(?)');
        $release->execute([$lockName]);
    }
}
exit($exitCode ?? 0);
