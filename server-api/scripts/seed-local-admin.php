<?php
/**
 * SportHub - Local Admin Seeder
 *
 * File: server-api/scripts/seed-local-admin.php
 * Compatible with: PHP 8.2+, MySQL 8, current ZoSan schema.
 *
 * PURPOSE
 * -------
 * Create ONE development-only admin account through the existing users table,
 * so team members can sign in using the normal SportHub LoginModal.
 *
 * GUARANTEES
 * ----------
 * - CLI-only; cannot be executed as a web endpoint.
 * - Explicitly enabled with both APP_ENV=local/development/testing and
 *   SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED=1.
 * - Limits DB_HOST to Docker Compose service `db` or local loopback, and
 *   DB_NAME / DB_DATABASE to the development database `zosan_community`.
 * - Requires a strong password via an environment variable; NEVER commits a
 *   password to source code, passes it as a CLI argument, or echoes it.
 * - Stores password_hash() compatible with auth-controller.php::handleLogin().
 * - Does not promote an existing non-admin account to admin.
 * - Re-running with the same credentials is a no-op.
 * - Password rotation is available only with --rotate-password; rotates
 *   session_version to invalidate earlier sessions for that account.
 * - --dry-run checks configuration and existing account without DB changes.
 *
 * REQUIRED PRIVATE VARIABLES (ROOT .env, read by docker-compose env_file):
 *   APP_ENV=local
 *   SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED=1
 *   SPORT_HUB_SEED_ADMIN_EMAIL=admin@sporthub.local
 *   SPORT_HUB_SEED_ADMIN_PASSWORD=<your-own-strong-password>
 *
 * USAGE (from repository root D:\ZoSan):
 *   docker compose exec server-api php scripts/seed-local-admin.php --dry-run
 *   docker compose exec server-api php scripts/seed-local-admin.php
 *   docker compose exec server-api php scripts/seed-local-admin.php --rotate-password
 *
 * IMPORTANT: Never put this script into the web public directory or enable
 * the seeding environment flag in production. Disable the seeding flag after
 * creation; the created local admin can still log in normally.
 */

declare(strict_types=1);

/** Print a safe informational message to the CLI. */
function seedInfo(string $message): void
{
    fwrite(STDOUT, '[SportHub local admin] ' . $message . PHP_EOL);
}

/** Stop without exposing password values. */
function seedFail(string $message, int $exitCode = 1): never
{
    fwrite(STDERR, '[SportHub local admin] ERROR: ' . $message . PHP_EOL);
    exit($exitCode);
}

/** Read an environment variable without accidental `false` coercion. */
function seedEnv(string $key, string $default = ''): string
{
    $value = getenv($key);
    return $value === false ? $default : (string) $value;
}

/** Validate the password without printing any part of it. */
function seedValidatePassword(string $password): void
{
    $length = strlen($password);
    if ($length < 12 || $length > 200) {
        seedFail('Mật khẩu phải dài từ 12 đến 200 ký tự (byte).');
    }
    if (preg_match('/[\r\n\0]/', $password) === 1) {
        seedFail('Mật khẩu không được chứa ký tự xuống dòng hoặc NUL.');
    }
    // Passphrases with spaces are fine; insist on at least two character types.
    $types = 0;
    foreach (['/[a-z]/', '/[A-Z]/', '/[0-9]/', '/[^a-zA-Z0-9]/'] as $regex) {
        $types += preg_match($regex, $password) === 1 ? 1 : 0;
    }
    if ($types < 2) {
        seedFail('Mật khẩu phải kết hợp ít nhất hai loại ký tự (chữ thường, chữ hoa, số, ký tự đặc biệt).');
    }
}

// ===========================================================================
// 1. CLI ONLY + OPTIONS
// ===========================================================================
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Forbidden');
}

$args = array_slice($argv ?? [], 1);
$allowedArgs = ['--help', '-h', '--dry-run', '--rotate-password'];
foreach ($args as $arg) {
    if (!in_array($arg, $allowedArgs, true)) {
        seedFail('Tham số không hợp lệ. Sử dụng --help để xem hướng dẫn.');
    }
}

if (in_array('--help', $args, true) || in_array('-h', $args, true)) {
    echo <<<HELP
SportHub local admin seeder (PHP CLI)

  php scripts/seed-local-admin.php [--dry-run] [--rotate-password]

  --dry-run          Chỉ kiểm tra, không tạo/sửa tài khoản.
  --rotate-password  Đổi mật khẩu cho admin local đã tồn tại;
                     tăng session_version để thu hồi phiên cũ.

Private root .env variables:
  APP_ENV=local
  SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED=1
  SPORT_HUB_SEED_ADMIN_EMAIL=admin@sporthub.local
  SPORT_HUB_SEED_ADMIN_PASSWORD=<strong-private-password>

HELP;
    exit(0);
}

$dryRun = in_array('--dry-run', $args, true);
$rotatePassword = in_array('--rotate-password', $args, true);

// ===========================================================================
// 2. EXPLICIT DEVELOPMENT SAFETY GUARDS
// ===========================================================================
$environment = strtolower(trim(seedEnv('APP_ENV')));
if (!in_array($environment, ['local', 'development', 'testing'], true)) {
    seedFail('Chỉ chạy với APP_ENV=local, development hoặc testing.');
}

if (seedEnv('SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED') !== '1') {
    seedFail('Cần bật SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED=1 trong .env private.');
}

$dbHost = strtolower(trim(seedEnv('DB_HOST', 'db')));
if (!in_array($dbHost, ['db', 'localhost', '127.0.0.1', '::1'], true)) {
    seedFail('DB_HOST không thuộc danh sách host local/Docker được cho phép.');
}

$dbName = trim(seedEnv('DB_DATABASE'));
if ($dbName === '') {
    $dbName = trim(seedEnv('DB_NAME', 'zosan_community'));
}
if ($dbName !== 'zosan_community') {
    seedFail('Script chỉ hỗ trợ database local zosan_community.');
}

// ===========================================================================
// 3. INPUT VALIDATION
// ===========================================================================
$email = strtolower(trim(seedEnv('SPORT_HUB_SEED_ADMIN_EMAIL', 'admin@sporthub.local')));
$password = seedEnv('SPORT_HUB_SEED_ADMIN_PASSWORD');

if (strlen($email) > 255 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    seedFail('Email admin không hợp lệ (SPORT_HUB_SEED_ADMIN_EMAIL).');
}
if ($password === '') {
    seedFail('Thiếu SPORT_HUB_SEED_ADMIN_PASSWORD trong .env private.');
}
seedValidatePassword($password);

// The auth middleware and LoginModal already use the ordinary user login flow.
require_once dirname(__DIR__) . '/database/config.php';

// ===========================================================================
// 4. DATABASE TRANSACTION: CREATE / NO-OP / EXPLICIT ROTATION
// ===========================================================================
$pdo = null;
try {
    $pdo = (new Database())->getConnection();
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->beginTransaction();

    // Email has a UNIQUE index in schema.sql, so this is safe for repeat runs.
    $select = $pdo->prepare(
        'SELECT user_id, email, role, auth_provider, is_banned, '
        . 'password_hash, session_version '
        . 'FROM users WHERE email = :email LIMIT 1 FOR UPDATE'
    );
    $select->execute(['email' => $email]);
    $existing = $select->fetch(PDO::FETCH_ASSOC);

    if ($existing !== false) {
        // Never silently turn a real member/staff/coach into an admin.
        if ($existing['role'] !== 'admin') {
            $pdo->rollBack();
            seedFail('Email này đã thuộc một tài khoản KHÔNG phải admin. Chọn email local khác.');
        }
        if ($existing['auth_provider'] !== 'local') {
            $pdo->rollBack();
            seedFail('Email này thuộc tài khoản không sử dụng đăng nhập local.');
        }
        if ((int) $existing['is_banned'] !== 0) {
            $pdo->rollBack();
            seedFail('Tài khoản admin đang bị khóa. Không tự mở khóa bằng seed.');
        }

        $currentHash = (string) ($existing['password_hash'] ?? '');
        $samePassword = $currentHash !== '' && password_verify($password, $currentHash);

        if (!$rotatePassword) {
            $pdo->rollBack(); // read-only, including on repeat runs
            if (!$samePassword) {
                seedFail('Admin đã tồn tại với mật khẩu khác. Không ghi đè. '
                    . 'Nếu đây là DB local của bạn, dùng --rotate-password để đổi mật khẩu.');
            }
            seedInfo('Admin đã tồn tại; mật khẩu khớp. Không thay đổi dữ liệu.');
            seedInfo('Email: ' . $email);
            exit(0);
        }

        // Avoid INT UNSIGNED overflow. A rotation revokes existing sessions.
        if ((int) $existing['session_version'] >= 4294967295) {
            $pdo->rollBack();
            seedFail('session_version đã đạt giới hạn; cần xử lý thủ công.');
        }

        if ($dryRun) {
            $pdo->rollBack();
            seedInfo('DRY RUN: sẽ đổi mật khẩu admin, tăng session_version và thu hồi phiên cũ.');
            seedInfo('Email: ' . $email);
            exit(0);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        if ($hash === false) {
            throw new RuntimeException('Không thể băm mật khẩu.');
        }

        $update = $pdo->prepare(
            'UPDATE users SET password_hash = :password_hash, '
            . 'session_version = session_version + 1, '
            . 'account_activation_hash = NULL, '
            . 'account_activated_at = COALESCE(account_activated_at, NOW()) '
            . 'WHERE user_id = :user_id AND role = \'admin\' AND auth_provider = \'local\' '
            . 'AND is_banned = 0'
        );
        $update->execute([
            'password_hash' => $hash,
            'user_id' => (int) $existing['user_id'],
        ]);
        if ($update->rowCount() !== 1) {
            throw new RuntimeException('Không thể cập nhật tài khoản admin.');
        }
        $pdo->commit();
        seedInfo('Đã đổi mật khẩu Admin local. Các phiên đăng nhập cũ đã hết hiệu lực.');
        seedInfo('Email: ' . $email);
        exit(0);
    }

    // No user with this email exists.
    if ($rotatePassword) {
        $pdo->rollBack();
        seedFail('Không thể dùng --rotate-password vì admin local chưa tồn tại.');
    }

    if ($dryRun) {
        $pdo->rollBack();
        seedInfo('DRY RUN: tài khoản chưa tồn tại; có thể tạo admin local mới.');
        seedInfo('Email: ' . $email);
        exit(0);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    if ($hash === false) {
        throw new RuntimeException('Không thể băm mật khẩu.');
    }

    // Matches exact users schema and auth-controller.php login validation.
    $insert = $pdo->prepare(
        'INSERT INTO users '
        . '(first_name, last_name, email, password_hash, '
        . 'account_activation_hash, account_activated_at, '
        . 'auth_provider, role, is_banned, session_version) '
        . 'VALUES (:first_name, :last_name, :email, :password_hash, '
        . 'NULL, NOW(), \'local\', \'admin\', 0, 1)'
    );
    $insert->execute([
        'first_name' => 'SportHub',
        'last_name' => 'Local Admin',
        'email' => $email,
        'password_hash' => $hash,
    ]);

    $userId = (int) $pdo->lastInsertId();
    if ($userId < 1) {
        throw new RuntimeException('Không lấy được ID của tài khoản mới.');
    }
    $pdo->commit();

    seedInfo('Đã tạo tài khoản Admin local thành công.');
    seedInfo('User ID: ' . $userId);
    seedInfo('Email: ' . $email);
    seedInfo('Vào http://localhost và đăng nhập bằng email/mật khẩu đã cấu hình trong .env.');
    seedInfo('Khuyến nghị: đặt SPORT_HUB_ENABLE_LOCAL_ADMIN_SEED=0 sau khi tạo xong.');
    exit(0);
} catch (Throwable $error) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    // Do not expose SQL parameters or private settings on screen.
    error_log('seed-local-admin: ' . $error->getMessage());
    seedFail('Không tạo/cập nhật được tài khoản. Kiểm tra DB đã chạy, migration và log PHP.');
}
