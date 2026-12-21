<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Reset Password Controller
 * ============================================================
 *
 * Chức năng:
 *
 * 1. Quên mật khẩu
 *    POST /api/auth/reset
 *
 * 2. Đặt lại mật khẩu bằng token
 *    POST /api/auth/update-password
 *
 * 3. Alias dễ đọc:
 *    POST /api/auth/forgot-password
 *
 * Database:
 * - reset_token_hash
 * - reset_token_expires_at
 * - password_hash
 *
 * Reset token:
 * - Token thật KHÔNG lưu DB
 * - Chỉ lưu SHA-256 hash
 * - Có hiệu lực 15 phút
 * - Chỉ dùng được 1 lần
 * ============================================================
 */


date_default_timezone_set('Asia/Ho_Chi_Minh');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/MailDelivery.php';


/* ============================================================
 * 1. HELPERS
 * ============================================================ */


/**
 * Đọc JSON request.
 */
function getResetJsonInput(): array
{
    $raw =
        file_get_contents(
            'php://input'
        );

    if (
        $raw === false
        ||
        trim($raw) === ''
    ) {
        return [];
    }

    $data =
        json_decode(
            $raw,
            true
        );

    return is_array($data)
        ? $data
        : [];
}


/**
 * JSON response.
 */
function sendResetJsonResponse(
    bool $success,
    string $message,
    array $data = [],
    int $statusCode = 200
): never {

    http_response_code(
        $statusCode
    );

    header(
        'Content-Type: application/json; charset=utf-8'
    );

    echo json_encode(
        [
            'success' =>
            $success,

            'message' =>
            $message,

            'data' =>
            $data,
        ],
        JSON_UNESCAPED_UNICODE
            |
            JSON_UNESCAPED_SLASHES
    );

    exit;
}


/**
 * Frontend public URL.
 */
function resetFrontendBaseUrl(): string
{
    return rtrim(
        getenv(
            'FRONTEND_BASE_URL'
        )
            ?: 'http://localhost',
        '/'
    );
}


/**
 * Gửi email qua MailDelivery (ưu tiên SMTP chính, tự fallback Mailpit ở local).
 */
function sendResetMail(
    string $recipient,
    string $subject,
    string $htmlBody
): bool {
    $result = MailDelivery::send($recipient, $subject, $htmlBody);
    return (bool)$result['sent'];
}


/**
 * Xóa session hiện tại.
 *
 * Sau reset password:
 * user phải đăng nhập lại.
 */
function destroyResetSession(): void
{
    if (
        session_status()
        === PHP_SESSION_NONE
    ) {
        session_start();
    }

    $_SESSION = [];

    if (
        ini_get(
            'session.use_cookies'
        )
    ) {

        $params =
            session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            [
                'expires' =>
                time() - 42000,

                'path' =>
                $params['path']
                    ?? '/',

                'domain' =>
                $params['domain']
                    ?? '',

                'secure' =>
                (bool)(
                    $params['secure']
                    ?? false
                ),

                'httponly' =>
                (bool)(
                    $params['httponly']
                    ?? true
                ),

                'samesite' =>
                $params['samesite']
                    ?? 'Lax',
            ]
        );
    }

    if (
        session_status()
        === PHP_SESSION_ACTIVE
    ) {
        session_destroy();
    }
}


/* ============================================================
 * 2. FORGOT PASSWORD
 *
 * POST /api/auth/reset
 *
 * Body:
 * {
 *   "email": "user@gmail.com"
 * }
 * ============================================================ */

function handleForgotPassword(): never
{
    $input =
        getResetJsonInput();

    $email =
        strtolower(
            trim(
                (string)(
                    $input['email']
                    ?? ''
                )
            )
        );

    /*
     * Validate empty.
     */
    if (
        $email === ''
    ) {
        sendResetJsonResponse(
            false,
            'Vui lòng nhập email.',
            [],
            400
        );
    }

    /*
     * Validate email.
     */
    if (
        !filter_var(
            $email,
            FILTER_VALIDATE_EMAIL
        )
    ) {
        sendResetJsonResponse(
            false,
            'Địa chỉ email không hợp lệ.',
            [],
            400
        );
    }

    /*
     * Luôn trả message giống nhau
     * để không làm lộ email nào đã đăng ký.
     */
    $publicMessage =
        'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.';

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        /*
         * Tìm account.
         */
        $stmt =
            $conn->prepare(
                'SELECT
                    user_id,
                    first_name,
                    last_name,
                    email,
                    is_banned
                 FROM users
                 WHERE email = :email
                 LIMIT 1'
            );

        $stmt->execute(
            [
                'email' =>
                $email,
            ]
        );

        $user =
            $stmt->fetch();

        /*
         * Email không tồn tại hoặc tài khoản bị khóa:
         * vẫn trả success giả lập để tránh lộ trạng thái tài khoản.
         */
        if (!$user || !empty($user['is_banned'])) {

            sendResetJsonResponse(
                true,
                $publicMessage,
                [],
                200
            );
        }

        /*
         * Tạo token mới.
         *
         * 32 random bytes
         * = 64 hex characters.
         */
        $token =
            bin2hex(
                random_bytes(32)
            );

        $tokenHash =
            hash(
                'sha256',
                $token
            );

        /*
         * Token sống 15 phút.
         */
        $expiresAt =
            date(
                'Y-m-d H:i:s',
                time() + (
                    15 * 60
                )
            );

        /*
         * Lưu hash + expiry.
         */
        $update =
            $conn->prepare(
                'UPDATE users
                 SET reset_token_hash = :reset_token_hash,
                     reset_token_expires_at = :reset_token_expires_at
                 WHERE user_id = :user_id'
            );

        $update->execute(
            [
                'reset_token_hash' =>
                $tokenHash,

                'reset_token_expires_at' =>
                $expiresAt,

                'user_id' =>
                (int)
                $user['user_id'],
            ]
        );

        /*
         * Gửi email.
         */
        $resetLink =
            resetFrontendBaseUrl()
            . '/redirect?action=reset&token='
            . urlencode(
                $token
            );

        $safeLink =
            htmlspecialchars(
                $resetLink,
                ENT_QUOTES,
                'UTF-8'
            );

        $firstName =
            htmlspecialchars(
                (string)(
                    $user['first_name']
                    ?? ''
                ),
                ENT_QUOTES,
                'UTF-8'
            );

        $mailResult = [
            'sent' => false,
            'driver' => 'none',
            'primary_error' => null,
            'fallback_error' => null,
            'inbox_url' => null,
        ];

        try {
            $mailResult = MailDelivery::send(
                $email,
                'Đặt lại mật khẩu ZoSan',
                '
                <div style="
                    font-family:Arial,sans-serif;
                    color:#0f172a;
                    line-height:1.6;
                ">

                    <h2>
                        Đặt lại mật khẩu ZoSan
                    </h2>

                    <p>
                        Xin chào '
                    . $firstName .
                    ',
                    </p>

                    <p>
                        Chúng tôi nhận được yêu cầu
                        đặt lại mật khẩu cho tài khoản
                        ZoSan của bạn.
                    </p>

                    <p>
                        <a
                            href="' . $safeLink . '"
                            style="
                                display:inline-block;
                                padding:12px 20px;
                                background:#05102b;
                                color:#ffffff;
                                text-decoration:none;
                                border-radius:8px;
                                font-weight:600;
                            "
                        >
                            Đặt lại mật khẩu
                        </a>
                    </p>

                    <p>
                        Liên kết này có hiệu lực
                        trong <strong>15 phút</strong>.
                    </p>

                    <p style="
                        color:#64748b;
                        font-size:13px;
                    ">
                        Nếu bạn không yêu cầu
                        đặt lại mật khẩu,
                        hãy bỏ qua email này.
                    </p>

                </div>
                '
            );
        } catch (Throwable $mailError) {

            /*
             * Không tiết lộ lỗi mail cho client.
             */
            error_log(
                'handleForgotPassword mail error: '
                    . $mailError->getMessage()
            );
        }

        if ($mailResult['driver'] === 'smtp' || !MailDelivery::isLocalEnvironment()) {
            sendResetJsonResponse(
                true,
                $publicMessage,
                [],
                200
            );
        }

        $responseData = [
            'mail_driver' => $mailResult['driver'],
            'reset_url' => $resetLink,
        ];

        if (!empty($mailResult['inbox_url'])) {
            $responseData['mail_inbox_url'] = $mailResult['inbox_url'];
        }

        $message = $mailResult['driver'] === 'mailpit'
            ? 'Liên kết đặt lại mật khẩu đã được gửi vào hộp thư local (Mailpit) do SMTP ngoài không khả dụng. Bạn có thể bấm nút bên dưới để đặt lại mật khẩu ngay.'
            : 'Đã tạo liên kết đặt lại mật khẩu (môi trường local). Vui lòng bấm nút bên dưới để tiếp tục.';

        sendResetJsonResponse(
            true,
            $message,
            $responseData,
            200
        );
    } catch (PDOException $e) {

        error_log(
            'handleForgotPassword PDO: '
                . $e->getMessage()
        );

        sendResetJsonResponse(
            false,
            'Không thể xử lý yêu cầu đặt lại mật khẩu.',
            [],
            500
        );
    } catch (Throwable $e) {

        error_log(
            'handleForgotPassword: '
                . $e->getMessage()
        );

        sendResetJsonResponse(
            false,
            'Không thể xử lý yêu cầu đặt lại mật khẩu.',
            [],
            500
        );
    }
}


/* ============================================================
 * 3. RESET PASSWORD
 *
 * POST /api/auth/update-password
 *
 * Body:
 * {
 *   "token": "...",
 *   "new_password": "..."
 * }
 * ============================================================ */

function handleUpdatePassword(): never
{
    $input =
        getResetJsonInput();

    $token =
        trim(
            (string)(
                $input['token']
                ?? ''
            )
        );

    $newPassword =
        (string)(
            $input['new_password']
            ?? ''
        );

    /*
     * Validate token.
     */
    if (
        $token === ''
    ) {
        sendResetJsonResponse(
            false,
            'Thiếu token đặt lại mật khẩu.',
            [],
            400
        );
    }

    /*
     * Validate password.
     */
    if (
        $newPassword === ''
    ) {
        sendResetJsonResponse(
            false,
            'Vui lòng nhập mật khẩu mới.',
            [],
            400
        );
    }

    if (
        mb_strlen(
            $newPassword,
            'UTF-8'
        ) < 8
    ) {
        sendResetJsonResponse(
            false,
            'Mật khẩu mới phải có ít nhất 8 ký tự.',
            [],
            400
        );
    }

    if (
        strlen(
            $newPassword
        ) > 72
        || str_contains($newPassword, "\0")
    ) {
        sendResetJsonResponse(
            false,
            'Mật khẩu mới quá dài (tối đa 72 byte) hoặc chứa ký tự không hợp lệ.',
            [],
            400
        );
    }

    /*
     * Hash token để tìm DB.
     */
    $tokenHash =
        hash(
            'sha256',
            $token
        );

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $conn->beginTransaction();

        $stmt =
            $conn->prepare(
                'SELECT user_id, is_banned
                 FROM users
                 WHERE reset_token_hash = :token_hash
                   AND reset_token_expires_at IS NOT NULL
                   AND reset_token_expires_at > NOW()
                 LIMIT 1
                 FOR UPDATE'
            );

        $stmt->execute(
            [
                'token_hash' =>
                $tokenHash,
            ]
        );

        $user =
            $stmt->fetch();

        if (!$user || !empty($user['is_banned'])) {
            $conn->rollBack();

            sendResetJsonResponse(
                false,
                'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
                [],
                400
            );
        }

        /*
         * Hash password mới.
         */
        $passwordHash =
            password_hash(
                $newPassword,
                PASSWORD_DEFAULT
            );

        if (
            $passwordHash === false
        ) {
            $conn->rollBack();
            throw new RuntimeException(
                'Không thể tạo password hash.'
            );
        }

        /*
         * Cập nhật password, tăng session_version và thu hồi toàn bộ phiên cũ.
         */
        $update =
            $conn->prepare(
                'UPDATE users
                 SET password_hash = :password_hash,
                     reset_token_hash = NULL,
                     reset_token_expires_at = NULL,
                     account_activation_hash = NULL,
                     session_version = session_version + 1
                 WHERE user_id = :user_id
                   AND reset_token_hash = :token_hash'
            );

        $update->execute(
            [
                'password_hash' =>
                $passwordHash,

                'user_id' =>
                (int)
                $user['user_id'],

                'token_hash' =>
                $tokenHash,
            ]
        );

        $revoke = $conn->prepare(
            'UPDATE user_sessions
             SET revoked_at = NOW()
             WHERE user_id = :user_id
               AND revoked_at IS NULL'
        );
        $revoke->execute(['user_id' => (int)$user['user_id']]);

        $conn->commit();

        /*
         * Hủy session hiện tại.
         */
        destroyResetSession();

        sendResetJsonResponse(
            true,
            'Đổi mật khẩu thành công.',
            [],
            200
        );
    } catch (PDOException $e) {

        error_log(
            'handleUpdatePassword PDO: '
                . $e->getMessage()
        );

        sendResetJsonResponse(
            false,
            'Lỗi server khi cập nhật mật khẩu.',
            [],
            500
        );
    } catch (Throwable $e) {

        error_log(
            'handleUpdatePassword: '
                . $e->getMessage()
        );

        sendResetJsonResponse(
            false,
            'Không thể cập nhật mật khẩu.',
            [],
            500
        );
    }
}


/* ============================================================
 * 4. OPTIONAL ALIAS
 *
 * POST /api/auth/forgot-password
 * ============================================================ */

function handleForgotPasswordRequest(): never
{
    handleForgotPassword();
}
