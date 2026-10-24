<?php
declare(strict_types=1);

/**
 * Restore the community structures required by the merged PHP controllers.
 * No seed data, updates, deletes, or changes to existing tables are performed.
 *
 * php database/011_reconcile_community_schema.php                 # dry run
 * php database/011_reconcile_community_schema.php --apply --backup=/path/dump.sql
 *
 * MySQL DDL commits implicitly. The complete preflight runs before the first
 * CREATE; if a CREATE fails, rerun after fixing its cause. Existing compatible
 * tables are skipped, including tables created by a partially completed run.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/config.php';

function community011Columns(PDO $db, string $table): array
{
    $stmt = $db->prepare(
        'SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, EXTRA
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?'
    );
    $stmt->execute([$table]);
    return array_column($stmt->fetchAll(), null, 'COLUMN_NAME');
}

function community011RequireIndex(PDO $db, string $table, array $columns, bool $unique): void
{
    $stmt = $db->prepare(
        'SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SUB_PART
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
         ORDER BY INDEX_NAME, SEQ_IN_INDEX'
    );
    $stmt->execute([$table]);
    $indexes = [];
    foreach ($stmt->fetchAll() as $row) {
        $name = $row['INDEX_NAME'];
        $indexes[$name]['columns'][] = $row['COLUMN_NAME'];
        $indexes[$name]['unique'] = (int) $row['NON_UNIQUE'] === 0;
        $indexes[$name]['prefix'] = ($indexes[$name]['prefix'] ?? false)
            || $row['SUB_PART'] !== null;
    }
    foreach ($indexes as $index) {
        if (!$index['prefix'] && (!$unique || $index['unique'])
            && ($unique ? $index['columns'] === $columns
                : array_slice($index['columns'], 0, count($columns)) === $columns)) {
            return;
        }
    }
    throw new RuntimeException("Incompatible {$table}: missing "
        . ($unique ? 'unique ' : '') . 'index (' . implode(', ', $columns) . ').');
}

function community011RequireForeignKey(
    PDO $db,
    string $table,
    string $column,
    string $referencedTable,
    string $referencedColumn,
    string $deleteRule
): void {
    $stmt = $db->prepare(
        'SELECT k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME,
                k.REFERENCED_COLUMN_NAME, r.DELETE_RULE
         FROM information_schema.KEY_COLUMN_USAGE k
         JOIN information_schema.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
          AND r.TABLE_NAME = k.TABLE_NAME AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
         WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = ?
           AND k.COLUMN_NAME = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL'
    );
    $stmt->execute([$table, $column]);
    $database = $db->query('SELECT DATABASE()')->fetchColumn();
    foreach ($stmt->fetchAll() as $row) {
        if ($row['REFERENCED_TABLE_SCHEMA'] === $database
            && $row['REFERENCED_TABLE_NAME'] === $referencedTable
            && $row['REFERENCED_COLUMN_NAME'] === $referencedColumn
            && ($row['DELETE_RULE'] === $deleteRule
                || ($deleteRule === 'RESTRICT' && $row['DELETE_RULE'] === 'NO ACTION'))) {
            return;
        }
    }
    throw new RuntimeException("Incompatible {$table}.{$column}: missing expected foreign key.");
}

function community011CheckBackup(string $path): void
{
    if ($path === '' || !is_file($path) || !is_readable($path)
        || ($size = filesize($path)) === false || $size <= 0) {
        throw new RuntimeException('--apply requires --backup=/path/to/a/readable/nonempty/dump.sql.');
    }
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new RuntimeException('Cannot open the backup file.');
    }
    try {
        if (fseek($handle, max(0, $size - 8192)) !== 0) {
            throw new RuntimeException('Cannot inspect the backup completion marker.');
        }
        $tail = stream_get_contents($handle);
        if ($tail === false || !preg_match('/^-- Dump completed on .+$/m', $tail)) {
            throw new RuntimeException('Backup has no mysqldump completion marker; refusing DDL.');
        }
    } finally {
        fclose($handle);
    }
}

$definitions = [
    'post_categories' => <<<'SQL'
CREATE TABLE post_categories (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_post_category_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
    'posts' => <<<'SQL'
CREATE TABLE posts (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    author_id INT UNSIGNED NOT NULL,
    category_id INT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    excerpt VARCHAR(500) NULL,
    content MEDIUMTEXT NOT NULL,
    cover_image_url VARCHAR(500) NULL,
    status ENUM('draft','pending','published','rejected') NOT NULL DEFAULT 'pending',
    published_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_post_slug (slug),
    KEY idx_post_public_feed (status, published_at, id),
    KEY idx_post_category_feed (category_id, status, published_at, id),
    KEY idx_post_author_created (author_id, created_at, id),
    CONSTRAINT fk_post_author FOREIGN KEY (author_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_post_category FOREIGN KEY (category_id) REFERENCES post_categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
    'post_likes' => <<<'SQL'
CREATE TABLE post_likes (
    post_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (post_id, user_id),
    KEY idx_post_like_user (user_id),
    CONSTRAINT fk_post_like_post FOREIGN KEY (post_id) REFERENCES posts (id) ON DELETE CASCADE,
    CONSTRAINT fk_post_like_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
    'post_comments' => <<<'SQL'
CREATE TABLE post_comments (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    post_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_post_comment_created (post_id, created_at, id),
    KEY idx_post_comment_user (user_id),
    CONSTRAINT fk_post_comment_post FOREIGN KEY (post_id) REFERENCES posts (id) ON DELETE CASCADE,
    CONSTRAINT fk_post_comment_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
SQL,
];

// Exact required types reflect the controllers' input limits and users.user_id.
// Existing tables are never silently altered to this shape.
$requiredColumns = [
    'post_categories' => [
        'id' => ['int unsigned', 'NO'], 'name' => ['varchar(150)', 'NO'],
        'slug' => ['varchar(150)', 'NO'], 'description' => ['text', 'YES'],
        'created_at' => ['timestamp', 'NO'], 'updated_at' => ['timestamp', 'NO'],
    ],
    'posts' => [
        'id' => ['int unsigned', 'NO'], 'author_id' => ['int unsigned', 'NO'],
        'category_id' => ['int unsigned', 'NO'], 'title' => ['varchar(255)', 'NO'],
        'slug' => ['varchar(255)', 'NO'], 'excerpt' => ['varchar(500)', 'YES'],
        'content' => ['mediumtext', 'NO'], 'cover_image_url' => ['varchar(500)', 'YES'],
        'status' => ["enum('draft','pending','published','rejected')", 'NO'],
        'published_at' => ['datetime', 'YES'], 'created_at' => ['timestamp', 'NO'],
        'updated_at' => ['timestamp', 'NO'],
    ],
    'post_likes' => [
        'post_id' => ['int unsigned', 'NO'], 'user_id' => ['int unsigned', 'NO'],
        'created_at' => ['timestamp', 'NO'],
    ],
    'post_comments' => [
        'id' => ['int unsigned', 'NO'], 'post_id' => ['int unsigned', 'NO'],
        'user_id' => ['int unsigned', 'NO'], 'content' => ['text', 'NO'],
        'created_at' => ['timestamp', 'NO'], 'updated_at' => ['timestamp', 'NO'],
    ],
];
$requiredIndexes = [
    'post_categories' => [[['id'], true], [['slug'], true]],
    'posts' => [[['id'], true], [['slug'], true], [['status', 'published_at', 'id'], false],
        [['category_id', 'status', 'published_at', 'id'], false], [['author_id', 'created_at', 'id'], false]],
    'post_likes' => [[['post_id', 'user_id'], true], [['user_id'], false]],
    'post_comments' => [[['id'], true], [['post_id', 'created_at', 'id'], false], [['user_id'], false]],
];
$requiredForeignKeys = [
    'post_categories' => [],
    'posts' => [['author_id', 'users', 'user_id', 'CASCADE'],
        ['category_id', 'post_categories', 'id', 'RESTRICT']],
    'post_likes' => [['post_id', 'posts', 'id', 'CASCADE'], ['user_id', 'users', 'user_id', 'CASCADE']],
    'post_comments' => [['post_id', 'posts', 'id', 'CASCADE'], ['user_id', 'users', 'user_id', 'CASCADE']],
];

$db = null;
$locked = false;
try {
    $apply = false;
    $backup = '';
    foreach (array_slice($argv, 1) as $argument) {
        if ($argument === '--apply') {
            $apply = true;
        } elseif (str_starts_with($argument, '--backup=')) {
            $backup = substr($argument, strlen('--backup='));
        } else {
            throw new RuntimeException('Unknown argument. Use --apply --backup=/path/dump.sql or no arguments for dry run.');
        }
    }
    if ($apply) {
        community011CheckBackup($backup);
    }
    $db = (new Database())->getConnection();
    $database = (string) $db->query('SELECT DATABASE()')->fetchColumn();
    $lockName = substr('zosan.community011.' . $database, 0, 64);
    if ($apply) {
        $stmt = $db->prepare('SELECT GET_LOCK(?, 0)');
        $stmt->execute([$lockName]);
        if ((int) $stmt->fetchColumn() !== 1) {
            throw new RuntimeException('Another community migration is running.');
        }
        $locked = true;
    }

    $users = community011Columns($db, 'users');
    if (($users['user_id']['COLUMN_TYPE'] ?? '') !== 'int unsigned') {
        throw new RuntimeException('Expected users.user_id INT UNSIGNED; refusing incompatible foreign keys.');
    }
    if ($db->query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'")->fetchColumn() !== 'InnoDB') {
        throw new RuntimeException('Expected users to be an InnoDB base table; refusing incompatible foreign keys.');
    }
    community011RequireIndex($db, 'users', ['user_id'], true);
    $plan = [];
    foreach ($definitions as $table => $sql) {
        $stmt = $db->prepare('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?');
        $stmt->execute([$table]);
        $engine = $stmt->fetchColumn();
        if ($engine === false) {
            $plan[$table] = $sql;
            continue;
        }
        if ($engine !== 'InnoDB') {
            throw new RuntimeException("Incompatible {$table}: expected InnoDB base table.");
        }
        $columns = community011Columns($db, $table);
        foreach ($requiredColumns[$table] as $column => [$type, $nullable]) {
            if (!isset($columns[$column]) || $columns[$column]['COLUMN_TYPE'] !== $type
                || $columns[$column]['IS_NULLABLE'] !== $nullable) {
                throw new RuntimeException("Incompatible {$table}.{$column}: expected {$type}, nullable={$nullable}; no tables changed.");
            }
        }
        if (isset($columns['id']) && !str_contains($columns['id']['EXTRA'], 'auto_increment')) {
            throw new RuntimeException("Incompatible {$table}.id: expected AUTO_INCREMENT.");
        }
        foreach ($requiredIndexes[$table] as [$indexColumns, $unique]) {
            community011RequireIndex($db, $table, $indexColumns, $unique);
        }
        foreach ($requiredForeignKeys[$table] as [$column, $target, $targetColumn, $deleteRule]) {
            community011RequireForeignKey($db, $table, $column, $target, $targetColumn, $deleteRule);
        }
    }
    $created = [];
    if ($apply) {
        foreach ($plan as $table => $sql) {
            $db->exec($sql);
            $created[] = $table;
        }
    }
    echo json_encode([
        'mode' => $apply ? 'apply' : 'dry_run',
        'database' => $database,
        'planned_tables' => array_keys($plan),
        'created_tables' => $created,
        'seeded_rows' => 0,
        'existing_tables_changed' => 0,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, 'Community migration stopped: ' . $error->getMessage() . PHP_EOL);
    exit(1);
} finally {
    if ($locked && $db instanceof PDO) {
        $stmt = $db->prepare('SELECT RELEASE_LOCK(?)');
        $stmt->execute([$lockName]);
    }
}
