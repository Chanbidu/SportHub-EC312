<?php
declare(strict_types=1);

// server-api/controllers/auth-controller.php
//
// ZoSan authentication controller.
// Database users PK: user_id
// Local password column: password_hash
// Google identity: google_id
// Session-based authentication.

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../database/config.php';

/* =========================
 * Common helpers
 * ========================= */

function getJsonInput(): array
{
    $raw = file_get_contents('php://input');

    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function getAuthInput(): array
{
    $input = getJsonInput();

    return [
        'first_name' => trim((string)($input['first_name'] ?? '')),
        'last_name'  => trim((string)($input['last_name'] ?? '')),
        'email'      => trim((string)($input['email'] ?? '')),
        'password'   => (string)($input['password'] ?? ''),
    ];
}

function sendJsonResponse(
    bool $success,
    string $message,
    array $data = [],
    int $statusCode = 200
): never {
    http_response_code($statusCode);

    echo json_encode(
        [
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );

    exit;
}

function getUserById(PDO $conn, int $userId): ?array
{
    $stmt = $conn->prepare(
        'SELECT * FROM users WHERE user_id = :user_id LIMIT 1'
    );
    $stmt->execute(['user_id' => $userId]);

    $user = $stmt->fetch();
    return $user ?: null;
}

function getUserByEmail(PDO $conn, string $email): ?array
{
    $stmt = $conn->prepare(
        'SELECT * FROM users WHERE email = :email LIMIT 1'
    );
    $stmt->execute(['email' => $email]);

    $user = $stmt->fetch();
    return $user ?: null;
}

function getUserByGoogleId(PDO $conn, string $googleId): ?array
{
    $stmt = $conn->prepare(
        'SELECT * FROM users WHERE google_id = :google_id LIMIT 1'
    );
    $stmt->execute(['google_id' => $googleId]);

    $user = $stmt->fetch();
    return $user ?: null;
}

function formatUserResponse(array $user): array
{
    return [
        'id' => isset($user['user_id']) ? (int)$user['user_id'] : null,
        'first_name' => $user['first_name'] ?? '',
        'last_name' => $user['last_name'] ?? '',
        'email' => $user['email'] ?? '',
        'phone_number' => $user['phone_number'] ?? null,
        'role' => $user['role'] ?? 'member',
        'membership_tier' => $user['membership_tier'] ?? 'Bronze',
        'loyalty_coin' => isset($user['loyalty_coin']) ? (int)$user['loyalty_coin'] : 0,
        'auth_provider' => $user['auth_provider'] ?? 'local',
        'avatar_url' => $user['avatar_url'] ?? null,
    ];
}

function startAuthenticatedSession(array $user, string $provider): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    session_regenerate_id(true);

    $_SESSION['user_id'] = (int)$user['user_id'];
    $_SESSION['role'] = $user['role'] ?? 'member';
    $_SESSION['membership_tier'] = $user['membership_tier'] ?? 'Bronze';
    $_SESSION['auth_provider'] = $provider;
    $_SESSION['first_name'] = $user['first_name'] ?? '';
    $_SESSION['last_name'] = $user['last_name'] ?? '';
    $_SESSION['email'] = $user['email'] ?? '';
}

function createToken(): array
{
    $token = bin2hex(random_bytes(32));

    return [
        'token' => $token,
        'hash' => hash('sha256', $token),
    ];
}

function frontendBaseUrl(): string
{
    return rtrim(
        getenv('FRONTEND_BASE_URL') ?: 'http://localhost',
        '/'
    );
}

/* =========================
 * Register
 * ========================= */

function handleRegister(): never
{
    $db = new Database();
    $conn = $db->getConnection();
    $data = getAuthInput();

    if ($data['email'] === '' || $data['password'] === '') {
        sendJsonResponse(false, 'Vui lòng nhập email và mật khẩu.', [], 400);
    }

    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        sendJsonResponse(false, 'Địa chỉ email không hợp lệ.', [], 400);
    }

    if (strlen($data['password']) < 8) {
        sendJsonResponse(false, 'Mật khẩu phải có ít nhất 8 ký tự.', [], 400);
    }

    try {
        if (getUserByEmail($conn, $data['email'])) {
            sendJsonResponse(false, 'Email này đã được đăng ký.', [], 409);
        }

        $verification = createToken();
        $passwordHash = password_hash($data['password'], PASSWORD_DEFAULT);

        $stmt = $conn->prepare(
            'INSERT INTO users
             (first_name, last_name, email, password_hash,
              account_activation_hash, auth_provider, membership_tier)
             VALUES
             (:first_name, :last_name, :email, :password_hash,
              :account_activation_hash, :auth_provider, :membership_tier)'
        );

        $stmt->execute([
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'email' => $data['email'],
            'password_hash' => $passwordHash,
            'account_activation_hash' => $verification['hash'],
            'auth_provider' => 'local',
            'membership_tier' => 'Bronze',
        ]);

        // Mail failure does not cancel registration in local development.
        try {
            $mailerFile = __DIR__ . '/../services/mailer.php';

            if (is_file($mailerFile)) {
                $mail = require $mailerFile;

                if (is_object($mail)) {
                    $mail->addAddress($data['email']);
                    $mail->Subject = 'Xác thực tài khoản hệ thống ZoSan';

                    $verificationLink =
                        frontendBaseUrl() .
                        '/redirect?action=verify&token=' .
                        urlencode($verification['token']);

                    $mail->Body =
                        'Vui lòng click vào link sau để xác thực tài khoản ZoSan: ' .
                        htmlspecialchars($verificationLink, ENT_QUOTES, 'UTF-8');

                    $mail->send();
                }
            }
        } catch (Throwable $mailError) {
            error_log('handleRegister mail error: ' . $mailError->getMessage());
        }

        sendJsonResponse(
            true,
            'Đăng ký thành công! Vui lòng kiểm tra email để xác thực.',
            [],
            201
        );
    } catch (PDOException $e) {
        error_log('handleRegister: ' . $e->getMessage());
        sendJsonResponse(false, 'Lỗi hệ thống khi đăng ký.', [], 500);
    }
}

/* =========================
 * Email / password login
 * ========================= */

function handleLogin(): never
{
    $db = new Database();
    $conn = $db->getConnection();
    $data = getAuthInput();

    if ($data['email'] === '' || $data['password'] === '') {
        sendJsonResponse(false, 'Vui lòng nhập email và mật khẩu.', [], 400);
    }

    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        sendJsonResponse(false, 'Địa chỉ email không hợp lệ.', [], 400);
    }

    try {
        $user = getUserByEmail($conn, $data['email']);

        if (!$user) {
            sendJsonResponse(false, 'Email hoặc mật khẩu không đúng.', [], 401);
        }

        if (!empty($user['is_banned'])) {
            sendJsonResponse(false, 'Tài khoản của bạn đã bị khóa.', [], 403);
        }

        if (
            empty($user['password_hash']) ||
            !password_verify($data['password'], $user['password_hash'])
        ) {
            sendJsonResponse(false, 'Email hoặc mật khẩu không đúng.', [], 401);
        }

        if (
            isset($user['account_activation_hash']) &&
            $user['account_activation_hash'] !== null &&
            $user['account_activation_hash'] !== ''
        ) {
            sendJsonResponse(
                false,
                'Tài khoản chưa được xác thực email.',
                [],
                401
            );
        }

        startAuthenticatedSession(
            $user,
            $user['auth_provider'] ?? 'local'
        );

        sendJsonResponse(
            true,
            'Đăng nhập thành công.',
            formatUserResponse($user),
            200
        );
    } catch (PDOException $e) {
        error_log('handleLogin: ' . $e->getMessage());
        sendJsonResponse(false, 'Lỗi server khi đăng nhập.', [], 500);
    }
}

/* =========================
 * Google Login
 *
 * POST /api/auth/google
 * { "credential": "<Google ID token>" }
 * ========================= */

function handleGoogleLogin(): never
{
    $input = getJsonInput();
    $credential = trim((string)($input['credential'] ?? ''));

    if ($credential === '') {
        sendJsonResponse(false, 'Thiếu Google credential.', [], 400);
    }

    $googleConfig = require __DIR__ . '/../config/google.php';
    $clientId = trim((string)($googleConfig['client_id'] ?? ''));

    if ($clientId === '') {
        error_log('handleGoogleLogin: GOOGLE_CLIENT_ID is empty.');
        sendJsonResponse(
            false,
            'Server chưa được cấu hình Google Client ID.',
            [],
            500
        );
    }

    if (!class_exists('Google\Client')) {
        error_log('handleGoogleLogin: google/apiclient is not loaded.');
        sendJsonResponse(
            false,
            'Server thiếu thư viện Google API Client.',
            [],
            500
        );
    }

    try {
        $client = new Google\Client([
            'client_id' => $clientId,
        ]);

        // Google client verifies the token signature, audience, issuer and expiry.
        $payload = $client->verifyIdToken($credential);

        if (!$payload) {
            sendJsonResponse(
                false,
                'Google credential không hợp lệ hoặc đã hết hạn.',
                [],
                401
            );
        }

        $googleId = trim((string)($payload['sub'] ?? ''));
        $email = trim((string)($payload['email'] ?? ''));
        $emailVerified = (bool)($payload['email_verified'] ?? false);
        $givenName = trim((string)($payload['given_name'] ?? ''));
        $familyName = trim((string)($payload['family_name'] ?? ''));
        $fullName = trim((string)($payload['name'] ?? ''));
        $picture = trim((string)($payload['picture'] ?? ''));

        if ($googleId === '' || $email === '') {
            sendJsonResponse(
                false,
                'Google không trả về đủ thông tin tài khoản.',
                [],
                422
            );
        }

        if (!$emailVerified) {
            sendJsonResponse(
                false,
                'Email Google chưa được xác thực.',
                [],
                401
            );
        }

        // Fallback name parsing.
        if ($givenName === '' && $fullName !== '') {
            $parts = preg_split('/\s+/u', $fullName) ?: [];

            if ($parts) {
                $givenName = (string)array_pop($parts);
                $familyName = trim(implode(' ', $parts));
            }
        }

        $db = new Database();
        $conn = $db->getConnection();
        $conn->beginTransaction();

        // A. Existing Google account.
       $userByEmail = getUserByEmail($conn, $email);

if ($userByEmail) {
    if (!empty($userByEmail['is_banned'])) {
        $conn->rollBack();

        sendJsonResponse(
            false,
            'Tài khoản của bạn đã bị khóa.',
            [],
            403
        );
    }

    $update = $conn->prepare(
        'UPDATE users
         SET google_id = :google_id,
             auth_provider = :auth_provider,
             avatar_url = COALESCE(NULLIF(:avatar_url, \'\'), avatar_url)
         WHERE user_id = :user_id'
    );

    $update->execute([
        'google_id' => $googleId,
        'auth_provider' => 'google',
        'avatar_url' => $picture,
        'user_id' => (int)$userByEmail['user_id'],
    ]);

    $user = getUserById(
        $conn,
        (int)$userByEmail['user_id']
    );
}

        // C. Brand-new Google account.
        if (!$user) {
            $insert = $conn->prepare(
                'INSERT INTO users
                 (first_name, last_name, email, password_hash,
                  account_activation_hash, google_id, auth_provider,
                  avatar_url, membership_tier)
                 VALUES
                 (:first_name, :last_name, :email, NULL,
                  NULL, :google_id, :auth_provider,
                  :avatar_url, :membership_tier)'
            );

            $insert->execute([
                'first_name' => $givenName,
                'last_name' => $familyName,
                'email' => $email,
                'google_id' => $googleId,
                'auth_provider' => 'google',
                'avatar_url' => $picture !== '' ? $picture : null,
                'membership_tier' => 'Bronze',
            ]);

            $newUserId = (int)$conn->lastInsertId();

            $user = getUserById($conn, $newUserId);
        }

        if (!$user) {
            throw new RuntimeException(
                'Không thể lấy user sau khi xử lý Google Login.'
            );
        }

        if (!empty($user['is_banned'])) {
            $conn->rollBack();
            sendJsonResponse(
                false,
                'Tài khoản của bạn đã bị khóa.',
                [],
                403
            );
        }

        $conn->commit();

        startAuthenticatedSession($user, 'google');

        sendJsonResponse(
            true,
            'Đăng nhập Google thành công.',
            formatUserResponse($user),
            200
        );
    } catch (PDOException $e) {
        if (
            isset($conn) &&
            $conn instanceof PDO &&
            $conn->inTransaction()
        ) {
            $conn->rollBack();
        }

        error_log('handleGoogleLogin PDO: ' . $e->getMessage());

        if ($e->getCode() === '23000') {
            sendJsonResponse(
                false,
                'Email hoặc tài khoản Google đã được liên kết với tài khoản khác.',
                [],
                409
            );
        }

        sendJsonResponse(
            false,
            'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
            [],
            500
        );
    } catch (Throwable $e) {
        if (
            isset($conn) &&
            $conn instanceof PDO &&
            $conn->inTransaction()
        ) {
            $conn->rollBack();
        }

        error_log('handleGoogleLogin: ' . $e->getMessage());

        sendJsonResponse(
            false,
            'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
            [],
            500
        );
    }
}

/* =========================
 * Reset password request
 * ========================= */

function handleReset(): never
{
    $db = new Database();
    $conn = $db->getConnection();
    $data = getAuthInput();

    if ($data['email'] === '') {
        sendJsonResponse(false, 'Vui lòng nhập email.', [], 400);
    }

    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        sendJsonResponse(false, 'Địa chỉ email không hợp lệ.', [], 400);
    }

    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    $expiresAt = date('Y-m-d H:i:s', time() + (15 * 60));

    try {
        $stmt = $conn->prepare(
            'UPDATE users
             SET reset_token_hash = :reset_token_hash,
                 reset_token_expires_at = :reset_token_expires_at
             WHERE email = :email'
        );

        $stmt->execute([
            'reset_token_hash' => $tokenHash,
            'reset_token_expires_at' => $expiresAt,
            'email' => $data['email'],
        ]);

        // Do not reveal whether the email exists.
        if ($stmt->rowCount() > 0) {
            try {
                $mailerFile = __DIR__ . '/../services/mailer.php';

                if (is_file($mailerFile)) {
                    $mail = require $mailerFile;

                    if (is_object($mail)) {
                        $mail->addAddress($data['email']);
                        $mail->Subject = 'Đặt lại mật khẩu ZoSan';

                        $resetLink =
                            frontendBaseUrl() .
                            '/redirect?action=reset&token=' .
                            urlencode($token);

                        $mail->Body =
                            'Link đặt lại mật khẩu của bạn: ' .
                            htmlspecialchars(
                                $resetLink,
                                ENT_QUOTES,
                                'UTF-8'
                            );

                        $mail->send();
                    }
                }
            } catch (Throwable $mailError) {
                error_log('handleReset mail error: ' . $mailError->getMessage());
            }
        }

        sendJsonResponse(
            true,
            'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.',
            [],
            200
        );
    } catch (PDOException $e) {
        error_log('handleReset: ' . $e->getMessage());
        sendJsonResponse(false, 'Lỗi server.', [], 500);
    }
}

/* =========================
 * Verify email
 * ========================= */

function handleVerifyEmail(): never
{
    $input = getJsonInput();
    $token = trim((string)($input['token'] ?? ''));

    if ($token === '') {
        sendJsonResponse(false, 'Token xác thực không hợp lệ.', [], 400);
    }

    $tokenHash = hash('sha256', $token);

    try {
        $db = new Database();
        $conn = $db->getConnection();

        $stmt = $conn->prepare(
            'SELECT user_id
             FROM users
             WHERE account_activation_hash = :token_hash
             LIMIT 1'
        );

        $stmt->execute(['token_hash' => $tokenHash]);
        $user = $stmt->fetch();

        if (!$user) {
            sendJsonResponse(
                false,
                'Token xác thực không hợp lệ hoặc đã được sử dụng.',
                [],
                400
            );
        }

        $update = $conn->prepare(
            'UPDATE users
             SET account_activation_hash = NULL
             WHERE user_id = :user_id'
        );

        $update->execute([
            'user_id' => (int)$user['user_id'],
        ]);

        sendJsonResponse(true, 'Xác thực email thành công.', [], 200);
    } catch (PDOException $e) {
        error_log('handleVerifyEmail: ' . $e->getMessage());
        sendJsonResponse(false, 'Lỗi server.', [], 500);
    }
}

/* =========================
 * Update password
 * ========================= */

function handleUpdatePassword(): never
{
    $input = getJsonInput();

    $token = trim((string)($input['token'] ?? ''));
    $newPassword = (string)($input['new_password'] ?? '');

    if ($token === '' || $newPassword === '') {
        sendJsonResponse(
            false,
            'Thiếu token hoặc mật khẩu mới.',
            [],
            400
        );
    }

    if (strlen($newPassword) < 8) {
        sendJsonResponse(
            false,
            'Mật khẩu phải có ít nhất 8 ký tự.',
            [],
            400
        );
    }

    $tokenHash = hash('sha256', $token);

    try {
        $db = new Database();
        $conn = $db->getConnection();

        $stmt = $conn->prepare(
            'SELECT user_id
             FROM users
             WHERE reset_token_hash = :token_hash
               AND reset_token_expires_at IS NOT NULL
               AND reset_token_expires_at > NOW()
             LIMIT 1'
        );

        $stmt->execute(['token_hash' => $tokenHash]);
        $user = $stmt->fetch();

        if (!$user) {
            sendJsonResponse(
                false,
                'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
                [],
                400
            );
        }

        $passwordHash = password_hash(
            $newPassword,
            PASSWORD_DEFAULT
        );

        $update = $conn->prepare(
            'UPDATE users
             SET password_hash = :password_hash,
                 reset_token_hash = NULL,
                 reset_token_expires_at = NULL,
                 account_activation_hash = NULL
             WHERE user_id = :user_id'
        );

        $update->execute([
            'password_hash' => $passwordHash,
            'user_id' => (int)$user['user_id'],
        ]);

        sendJsonResponse(true, 'Đổi mật khẩu thành công.', [], 200);
    } catch (PDOException $e) {
        error_log('handleUpdatePassword: ' . $e->getMessage());
        sendJsonResponse(false, 'Lỗi server.', [], 500);
    }
}

/* =========================
 * Logout
 * ========================= */

function handleLogout(): never
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'] ?? '',
            (bool)$params['secure'],
            (bool)$params['httponly']
        );
    }

    session_destroy();

    sendJsonResponse(true, 'Đăng xuất thành công.', [], 200);
}
