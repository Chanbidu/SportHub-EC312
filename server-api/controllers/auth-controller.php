<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Authentication Controller
 * ============================================================
 *
 * Chức năng:
 * - Đăng ký tài khoản bằng email/password
 * - Gửi email xác thực tài khoản
 * - Đăng nhập email/password
 * - Đăng nhập Google Identity Services
 * - Lấy user hiện tại từ PHP Session
 * - Xác thực email
 * - Đăng xuất
 *
 * Reset password được tách riêng sang:
 * server-api/controllers/reset-controller.php
 *
 * Database:
 * - Primary key: user_id
 * - Password: password_hash
 * - Google ID: google_id
 * - Avatar: avatar_url
 *
 * Authentication:
 * - PHP native session
 * ============================================================
 */


/* ============================================================
 * 1. START SESSION
 * ============================================================ */

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}


/* ============================================================
 * 2. LOAD DEPENDENCIES
 * ============================================================ */

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/NotificationService.php';
require_once __DIR__ . '/../services/MailDelivery.php';


/* ============================================================
 * 3. COMMON HELPERS
 * ============================================================ */


/**
 * Đọc JSON body.
 */
function getJsonInput(): array
{
    $raw = file_get_contents('php://input');

    if (
        $raw === false ||
        trim($raw) === ''
    ) {
        return [];
    }

    $data = json_decode(
        $raw,
        true
    );

    return is_array($data)
        ? $data
        : [];
}


/**
 * Lấy dữ liệu login/register.
 */
function getAuthInput(): array
{
    $input = getJsonInput();

    return [
        'first_name' =>
        trim(
            (string)(
                $input['first_name']
                ?? ''
            )
        ),

        'last_name' =>
        trim(
            (string)(
                $input['last_name']
                ?? ''
            )
        ),

        'email' =>
        strtolower(
            trim(
                (string)(
                    $input['email']
                    ?? ''
                )
            )
        ),

        'password' =>
        (string)(
            $input['password']
            ?? ''
        ),
    ];
}


/**
 * Trả response JSON thống nhất.
 */
function sendJsonResponse(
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
            'success' => $success,
            'message' => $message,
            'data' => $data,
        ],
        JSON_UNESCAPED_UNICODE |
            JSON_UNESCAPED_SLASHES
    );

    exit;
}


/**
 * Tìm user theo user_id.
 */
function getUserById(
    PDO $conn,
    int $userId
): ?array {

    $stmt = $conn->prepare(
        'SELECT *
         FROM users
         WHERE user_id = :user_id
         LIMIT 1'
    );

    $stmt->execute(
        [
            'user_id' => $userId,
        ]
    );

    $user =
        $stmt->fetch();

    return $user ?: null;
}


/**
 * Tìm user theo email.
 */
function getUserByEmail(
    PDO $conn,
    string $email
): ?array {

    $stmt = $conn->prepare(
        'SELECT *
         FROM users
         WHERE email = :email
         LIMIT 1'
    );

    $stmt->execute(
        [
            'email' =>
            strtolower(
                trim($email)
            ),
        ]
    );

    $user =
        $stmt->fetch();

    return $user ?: null;
}


/**
 * Tìm user theo Google ID.
 */
function getUserByGoogleId(
    PDO $conn,
    string $googleId
): ?array {

    $stmt = $conn->prepare(
        'SELECT *
         FROM users
         WHERE google_id = :google_id
         LIMIT 1'
    );

    $stmt->execute(
        [
            'google_id' =>
            $googleId,
        ]
    );

    $user =
        $stmt->fetch();

    return $user ?: null;
}


/**
 * Chỉ trả các trường an toàn cho frontend.
 *
 * Không trả password_hash,
 * reset_token_hash,
 * account_activation_hash...
 */
function formatUserResponse(
    array $user
): array {

    return [
        'id' =>
        isset(
            $user['user_id']
        )
            ? (int)$user['user_id']
            : null,

        'first_name' =>
        $user['first_name']
            ?? '',

        'last_name' =>
        $user['last_name']
            ?? '',

        'email' =>
        $user['email']
            ?? '',

        'phone_number' =>
        $user['phone_number']
            ?? null,

        'role' =>
        $user['role']
            ?? 'member',

        'membership_tier' =>
        $user['membership_tier']
            ?? 'Bronze',

        'loyalty_coin' =>
        isset(
            $user['loyalty_coin']
        )
            ? (int)$user['loyalty_coin']
            : 0,

        'auth_provider' =>
        $user['auth_provider']
            ?? 'local',

        'avatar_url' =>
        $user['avatar_url']
            ?? null,
    ];
}


/**
 * Tạo session sau khi login thành công.
 */
function startAuthenticatedSession(
    array $user,
    string $provider
): void {

    if (
        session_status()
        === PHP_SESSION_NONE
    ) {
        session_start();
    }

    /*
     * Đổi session ID để chống session fixation.
     */
    // Use the user snapshot read while authenticating, never silently adopt
    // a newer version after a concurrent logout-all.
    if (!isset($user['session_version'])
        || !ctype_digit((string) $user['session_version'])
        || (int) $user['session_version'] < 1) {
        throw new RuntimeException('Thiếu session_version. Hãy chạy migration trước.');
    }
    if (!session_regenerate_id(true)) {
        throw new RuntimeException('Không thể tạo phiên đăng nhập mới.');
    }
    $_SESSION = [];
    $_SESSION['session_version'] = (string) $user['session_version'];

    $_SESSION['user_id'] =
        (int)$user['user_id'];

    $_SESSION['role'] =
        $user['role']
        ?? 'member';

    $_SESSION['membership_tier'] =
        $user['membership_tier']
        ?? 'Bronze';

    $_SESSION['auth_provider'] =
        $provider;

    $_SESSION['first_name'] =
        $user['first_name']
        ?? '';

    $_SESSION['last_name'] =
        $user['last_name']
        ?? '';

    $_SESSION['email'] =
        $user['email']
        ?? '';
}


/**
 * Tạo token bảo mật.
 *
 * Raw token:
 * -> gửi cho user
 *
 * Hash:
 * -> lưu DB
 */
function createToken(): array
{
    $token =
        bin2hex(
            random_bytes(32)
        );

    return [
        'token' =>
        $token,

        'hash' =>
        hash(
            'sha256',
            $token
        ),
    ];
}


/**
 * URL public frontend.
 */
function frontendBaseUrl(): string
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
 * Gửi email thông qua MailDelivery (ưu tiên SMTP chính, tự fallback Mailpit ở local).
 */
function sendZoSanMail(
    string $recipient,
    string $subject,
    string $htmlBody
): bool {
    $result = MailDelivery::send($recipient, $subject, $htmlBody);
    return (bool)$result['sent'];
}

/**
 * Nội dung HTML email xác thực tài khoản.
 */
function buildVerificationEmailHtml(string $verificationLink): string
{
    $safeLink = htmlspecialchars(
        $verificationLink,
        ENT_QUOTES,
        'UTF-8'
    );

    return '
                <div style="
                    font-family: Arial, sans-serif;
                    color: #0f172a;
                    line-height: 1.6;
                ">

                    <h2>
                        Chào mừng bạn đến với SportHub
                    </h2>

                    <p>
                        Cảm ơn bạn đã đăng ký
                        tài khoản SportHub.
                    </p>

                    <p>
                        Vui lòng xác thực email
                        để hoàn tất đăng ký.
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
                            Xác thực tài khoản
                        </a>
                    </p>

                    <p style="
                        color:#64748b;
                        font-size:13px;
                    ">
                        Nếu nút trên không hoạt động,
                        hãy mở liên kết xác thực
                        trong email.
                    </p>

                </div>
                ';
}


/* ============================================================
 * 4. REGISTER
 *
 * POST /api/auth/register
 * ============================================================ */

function handleRegister(): never
{
    $data =
        getAuthInput();

    /*
     * Validate name.
     */
    if (
        $data['first_name']
        === ''
    ) {
        sendJsonResponse(
            false,
            'Vui lòng nhập tên.',
            [],
            400
        );
    }

    if (
        $data['last_name']
        === ''
    ) {
        sendJsonResponse(
            false,
            'Vui lòng nhập họ.',
            [],
            400
        );
    }

    /*
     * Validate email/password.
     */
    if (
        $data['email']
        === ''
        ||
        $data['password']
        === ''
    ) {
        sendJsonResponse(
            false,
            'Vui lòng nhập email và mật khẩu.',
            [],
            400
        );
    }

    if (
        !filter_var(
            $data['email'],
            FILTER_VALIDATE_EMAIL
        )
    ) {
        sendJsonResponse(
            false,
            'Địa chỉ email không hợp lệ.',
            [],
            400
        );
    }

    if (
        !is_string($data['password']) ||
        !mb_check_encoding($data['password'], 'UTF-8') ||
        mb_strlen($data['password'], 'UTF-8') < 8 ||
        strlen($data['password']) > 72 ||
        str_contains($data['password'], "\0")
    ) {
        sendJsonResponse(
            false,
            'Mật khẩu phải có ít nhất 8 ký tự, tối đa 72 byte và không chứa ký tự rỗng.',
            [],
            400
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        /*
         * Email đã tồn tại?
         */
        if (
            getUserByEmail(
                $conn,
                $data['email']
            )
        ) {
            sendJsonResponse(
                false,
                'Email này đã được đăng ký.',
                [],
                409
            );
        }

        /*
         * Token xác thực email.
         */
        $verification =
            createToken();

        /*
         * Hash password.
         */
        $passwordHash =
            password_hash(
                $data['password'],
                PASSWORD_DEFAULT
            );

        if (
            $passwordHash === false
        ) {
            throw new RuntimeException(
                'Không thể tạo password hash.'
            );
        }

        /*
         * Insert user.
         */
        $stmt =
            $conn->prepare(
                'INSERT INTO users (
                    first_name,
                    last_name,
                    email,
                    password_hash,
                    account_activation_hash,
                    auth_provider,
                    membership_tier
                 )
                 VALUES (
                    :first_name,
                    :last_name,
                    :email,
                    :password_hash,
                    :account_activation_hash,
                    :auth_provider,
                    :membership_tier
                 )'
            );

        $stmt->execute(
            [
                'first_name' =>
                $data['first_name'],

                'last_name' =>
                $data['last_name'],

                'email' =>
                $data['email'],

                'password_hash' =>
                $passwordHash,

                'account_activation_hash' =>
                $verification['hash'],

                'auth_provider' =>
                'local',

                'membership_tier' =>
                'Bronze',
            ]
        );

        /*
         * Gửi email xác thực.
         *
         * Mail lỗi không rollback user trong
         * môi trường development.
         */
        $verificationLink =
            frontendBaseUrl()
            . '/redirect?action=verify&token='
            . urlencode(
                $verification['token']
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
                $data['email'],
                'Xác thực tài khoản hệ thống SportHub',
                buildVerificationEmailHtml($verificationLink)
            );
        } catch (Throwable $mailError) {

            error_log(
                'Register mail error: '
                    . $mailError->getMessage()
            );
        }

        if ($mailResult['driver'] === 'smtp') {
            sendJsonResponse(
                true,
                'Đăng ký thành công! Vui lòng kiểm tra email để xác thực tài khoản.',
                [],
                201
            );
        }

        if (MailDelivery::isLocalEnvironment()) {
            $responseData = [
                'mail_driver' => $mailResult['driver'],
                'verification_url' => $verificationLink,
            ];

            if (!empty($mailResult['inbox_url'])) {
                $responseData['mail_inbox_url'] = $mailResult['inbox_url'];
            }

            $message = $mailResult['driver'] === 'mailpit'
                ? 'Đăng ký thành công! Email xác thực đã được chuyển vào hộp thư local (Mailpit) do SMTP ngoài không khả dụng. Bạn có thể bấm nút bên dưới để xác thực ngay.'
                : 'Đăng ký thành công! SMTP không khả dụng ở môi trường local. Bạn có thể bấm nút bên dưới để xác thực tài khoản ngay.';

            sendJsonResponse(
                true,
                $message,
                $responseData,
                201
            );
        }

        sendJsonResponse(
            true,
            'Đăng ký thành công! Vui lòng kiểm tra email để xác thực tài khoản.',
            [],
            201
        );
    } catch (PDOException $e) {

        error_log(
            'handleRegister PDO: '
                . $e->getMessage()
        );

        if (
            $e->getCode()
            === '23000'
        ) {
            sendJsonResponse(
                false,
                'Email hoặc thông tin tài khoản đã tồn tại.',
                [],
                409
            );
        }

        sendJsonResponse(
            false,
            'Lỗi hệ thống khi đăng ký.',
            [],
            500
        );
    } catch (Throwable $e) {

    if (
        isset($conn)
        &&
        $conn instanceof PDO
        &&
        $conn->inTransaction()
    ) {
        $conn->rollBack();
    }

    error_log(
        'handleRegister: '
            . $e->getMessage()
    );

    sendJsonResponse(
        false,
        'Lỗi hệ thống khi đăng ký.',
        [],
        500
    );
}
}


/* ============================================================
 * 5. LOCAL LOGIN
 *
 * POST /api/auth/login
 * ============================================================ */

function handleLogin(): never
{
    $data =
        getAuthInput();

    if (
        $data['email']
        === ''
        ||
        $data['password']
        === ''
    ) {
        sendJsonResponse(
            false,
            'Vui lòng nhập email và mật khẩu.',
            [],
            400
        );
    }

    if (
        !filter_var(
            $data['email'],
            FILTER_VALIDATE_EMAIL
        )
    ) {
        sendJsonResponse(
            false,
            'Địa chỉ email không hợp lệ.',
            [],
            400
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getUserByEmail(
                $conn,
                $data['email']
            );

        if (!$user) {
            sendJsonResponse(
                false,
                'Email hoặc mật khẩu không đúng.',
                [],
                401
            );
        }

        /*
         * Verify password BEFORE checking banned status so unauthenticated
         * callers cannot enumerate banned accounts.
         */
        if (
            empty($user['password_hash'])
            ||
            !password_verify(
                $data['password'],
                $user['password_hash']
            )
        ) {
            sendJsonResponse(
                false,
                'Email hoặc mật khẩu không đúng.',
                [],
                401
            );
        }

        /*
         * Banned user.
         */
        if (
            !empty($user['is_banned'])
        ) {
            sendJsonResponse(
                false,
                'Tài khoản của bạn đã bị khóa.',
                [],
                403
            );
        }

        /*
         * Local account must verify email.
         */
        if (
            isset(
                $user['account_activation_hash']
            )
            &&
            $user['account_activation_hash']
            !== null
            &&
            $user['account_activation_hash']
            !== ''
        ) {
            sendJsonResponse(
                false,
                'Tài khoản chưa được xác thực email.',
                [
                    'requires_verification' => true,
                    'email' => (string)($user['email'] ?? $data['email']),
                ],
                401
            );
        }

        /*
         * Login.
         */
        startAuthenticatedSession(
            $user,
            $user['auth_provider']
                ?? 'local'
        );

        sendJsonResponse(
            true,
            'Đăng nhập thành công.',
            formatUserResponse(
                $user
            ),
            200
        );
    } catch (PDOException $e) {

    if (
        isset($conn)
        &&
        $conn instanceof PDO
        &&
        $conn->inTransaction()
    ) {
        $conn->rollBack();
    }

    error_log(
        'handleLogin PDO: '
            . $e->getMessage()
    );

    sendJsonResponse(
        false,
        'Lỗi hệ thống khi đăng nhập.',
        [],
        500
    );
    } catch (Throwable $e) {

        error_log(
            'handleLogin: '
                . $e->getMessage()
        );

        sendJsonResponse(
            false,
            'Không thể đăng nhập.',
            [],
            500
        );
    }
}


/* ============================================================
 * 6. GOOGLE LOGIN
 *
 * POST /api/auth/google
 *
 * {
 *   "credential": "GOOGLE_ID_TOKEN"
 * }
 * ============================================================ */

function handleGoogleLogin(): never
{
    $input =
        getJsonInput();

    $credential =
        trim(
            (string)(
                $input['credential']
                ?? ''
            )
        );

    if (
        $credential === ''
    ) {
        sendJsonResponse(
            false,
            'Thiếu Google credential.',
            [],
            400
        );
    }

    $googleConfig =
        require __DIR__
        . '/../config/google.php';

    $clientId =
        trim(
            (string)(
                $googleConfig['client_id']
                ?? ''
            )
        );

    if (
        $clientId === ''
    ) {
        error_log(
            'Google Login: GOOGLE_CLIENT_ID is empty.'
        );

        sendJsonResponse(
            false,
            'Server chưa được cấu hình Google Client ID.',
            [],
            500
        );
    }

    if (
        !class_exists(
            'Google\Client'
        )
    ) {
        error_log(
            'Google Login: Google API Client missing.'
        );

        sendJsonResponse(
            false,
            'Server thiếu thư viện Google API Client.',
            [],
            500
        );
    }

    try {

        /*
         * Khởi tạo Google Client.
         */
        $client =
            new Google\Client(
                [
                    'client_id' =>
                    $clientId,
                ]
            );

        /*
         * Verify ID token.
         */
        $payload =
            $client->verifyIdToken(
                $credential
            );

        if (!$payload) {
            sendJsonResponse(
                false,
                'Google credential không hợp lệ hoặc đã hết hạn.',
                [],
                401
            );
        }

        /*
         * Google subject = stable identifier.
         */
        $googleId =
            trim(
                (string)(
                    $payload['sub']
                    ?? ''
                )
            );

        $email =
            strtolower(
                trim(
                    (string)(
                        $payload['email']
                        ?? ''
                    )
                )
            );

        $emailVerified =
            ($payload['email_verified'] ?? false) === true;

        $givenName =
            trim(
                (string)(
                    $payload['given_name']
                    ?? ''
                )
            );

        $familyName =
            trim(
                (string)(
                    $payload['family_name']
                    ?? ''
                )
            );

        $fullName =
            trim(
                (string)(
                    $payload['name']
                    ?? ''
                )
            );

        $picture =
            trim(
                (string)(
                    $payload['picture']
                    ?? ''
                )
            );

        if (
            $googleId === ''
            ||
            $email === ''
        ) {
            sendJsonResponse(
                false,
                'Google không trả về đủ thông tin tài khoản.',
                [],
                422
            );
        }

        if (
            !$emailVerified
        ) {
            sendJsonResponse(
                false,
                'Email Google chưa được xác thực.',
                [],
                401
            );
        }

        /*
         * Fallback name parsing.
         */
        if (
            $givenName === ''
            &&
            $fullName !== ''
        ) {

            $parts =
                preg_split(
                    '/\s+/u',
                    $fullName
                ) ?: [];

            if ($parts) {

                $givenName =
                    (string)
                    array_pop(
                        $parts
                    );

                $familyName =
                    trim(
                        implode(
                            ' ',
                            $parts
                        )
                    );
            }
        }

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $conn->beginTransaction();

        /*
         * CASE A:
         * Google ID đã tồn tại.
         */
        $user =
            getUserByGoogleId(
                $conn,
                $googleId
            );

        /*
         * CASE B:
         * Email ZoSan đã tồn tại.
         * Link Google vào account đó.
         */
        if (!$user) {

            $userByEmail =
                getUserByEmail(
                    $conn,
                    $email
                );

            if ($userByEmail) {

                if (
                    !empty($userByEmail['is_banned'])
                ) {

                    $conn->rollBack();

                    sendJsonResponse(
                        false,
                        'Tài khoản của bạn đã bị khóa.',
                        [],
                        403
                    );
                }

                if (
                    !empty($userByEmail['google_id'])
                    && (string)$userByEmail['google_id'] !== $googleId
                ) {
                    $conn->rollBack();

                    sendJsonResponse(
                        false,
                        'Email này đã được liên kết với một tài khoản Google khác.',
                        [],
                        409
                    );
                }

                /*
                 * Gắn Google vào account hiện tại.
                 * Giữ nguyên avatar tùy chỉnh nếu người dùng đã tải lên; xóa activation hash vì email Google đã xác thực.
                 */
                $update =
    $conn->prepare(
        "UPDATE users
         SET google_id = :google_id,
             auth_provider = :auth_provider,
             account_activation_hash = NULL,
             avatar_url = COALESCE(NULLIF(avatar_url, ''), NULLIF(:avatar_url, ''))
         WHERE user_id = :user_id"
    );
                $update->execute(
                    [
                        'google_id' =>
                        $googleId,

                        'auth_provider' =>
                        'google',

                        'avatar_url' =>
                        $picture,

                        'user_id' =>
                        (int)
                        $userByEmail['user_id'],
                    ]
                );

                $user =
                    getUserById(
                        $conn,
                        (int)
                        $userByEmail['user_id']
                    );
            }
        }

        /*
         * CASE C:
         * Google account hoàn toàn mới.
         */
        if (!$user) {

            $insert =
                $conn->prepare(
                    'INSERT INTO users (
                        first_name,
                        last_name,
                        email,
                        password_hash,
                        account_activation_hash,
                        google_id,
                        auth_provider,
                        avatar_url,
                        membership_tier
                     )
                     VALUES (
                        :first_name,
                        :last_name,
                        :email,
                        NULL,
                        NULL,
                        :google_id,
                        :auth_provider,
                        :avatar_url,
                        :membership_tier
                     )'
                );

            $insert->execute(
                [
                    'first_name' =>
                    $givenName,

                    'last_name' =>
                    $familyName,

                    'email' =>
                    $email,

                    'google_id' =>
                    $googleId,

                    'auth_provider' =>
                    'google',

                    'avatar_url' =>
                    $picture !== ''
                        ? $picture
                        : null,

                    'membership_tier' =>
                    'Bronze',
                ]
            );

            $newUserId =
                (int)
                $conn->lastInsertId();

            $user =
                getUserById(
                    $conn,
                    $newUserId
                );
        }

        if (!$user) {

            throw new RuntimeException(
                'Không thể lấy user sau khi xử lý Google Login.'
            );
        }

        if (
            !empty($user['is_banned'])
        ) {

            $conn->rollBack();

            sendJsonResponse(
                false,
                'Tài khoản của bạn đã bị khóa.',
                [],
                403
            );
        }

        $conn->commit();

        startAuthenticatedSession(
            $user,
            'google'
        );

        sendJsonResponse(
            true,
            'Đăng nhập Google thành công.',
            formatUserResponse(
                $user
            ),
            200
        );
    } catch (PDOException $e) {

    if (
        isset($conn)
        &&
        $conn instanceof PDO
        &&
        $conn->inTransaction()
    ) {
        $conn->rollBack();
    }

    error_log(
        'handleGoogleLogin PDO: '
            . $e->getMessage()
    );

    sendJsonResponse(
        false,
        'Lỗi hệ thống khi đăng nhập bằng Google.',
        [],
        500
    );

} catch (Throwable $e) {

    if (
        isset($conn)
        &&
        $conn instanceof PDO
        &&
        $conn->inTransaction()
    ) {
        $conn->rollBack();
    }

    error_log(
        'handleGoogleLogin: '
            . $e->getMessage()
    );

    sendJsonResponse(
        false,
        'Lỗi hệ thống khi đăng nhập bằng Google.',
        [],
        500
    );
}
}


/* ============================================================
 * 7. CURRENT USER
 *
 * GET /api/auth/me
 * ============================================================ */

function handleCurrentUser(): never
{
    requireAuth();
    if (
        session_status()
        === PHP_SESSION_NONE
    ) {
        session_start();
    }

    if (
        empty($_SESSION['user_id'])
    ) {
        sendJsonResponse(
            false,
            'Chưa đăng nhập.',
            [],
            401
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getUserById(
                $conn,
                (int)
                $_SESSION['user_id']
            );

        /*
         * Session tồn tại nhưng database user
         * đã bị xóa.
         */
        if (!$user) {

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

            sendJsonResponse(
                false,
                'Phiên đăng nhập không còn hợp lệ.',
                [],
                401
            );
        }

        if (
            !empty($user['is_banned'])
        ) {
            sendJsonResponse(
                false,
                'Tài khoản của bạn đã bị khóa.',
                [],
                403
            );
        }

        $userIdInt = (int)$user['user_id'];
        require_once __DIR__ . '/../services/LoyaltyService.php';
        $loyaltySummary = LoyaltyService::syncUser($conn, $userIdInt);
        if ($loyaltySummary !== null) {
            $user['membership_tier'] = $loyaltySummary['membership_tier'];
            $user['loyalty_coin'] = $loyaltySummary['loyalty_coin'];
        }

        /*
         * Refresh session từ database.
         * Rất hữu ích sau khi user đổi tên/avatar.
         */
        $_SESSION['user_id'] =
            $userIdInt;

        $_SESSION['role'] =
            $user['role']
            ?? 'member';

        $_SESSION['membership_tier'] =
            $user['membership_tier']
            ?? 'Bronze';

        $_SESSION['auth_provider'] =
            $user['auth_provider']
            ?? 'local';

        $_SESSION['first_name'] =
            $user['first_name']
            ?? '';

        $_SESSION['last_name'] =
            $user['last_name']
            ?? '';

        $_SESSION['email'] =
            $user['email']
            ?? '';

        $userPayload = formatUserResponse($user);
        if ($loyaltySummary !== null) {
            $userPayload['loyalty_summary'] = $loyaltySummary;
        }
        $userPayload['unread_notifications'] = NotificationService::unreadCount($conn, $userIdInt);
        try {
            $ownedStmt = $conn->prepare('SELECT COUNT(*) FROM courts WHERE owner_user_id = ?');
            $ownedStmt->execute([$userIdInt]);
            $userPayload['owned_courts_count'] = (int)$ownedStmt->fetchColumn();
        } catch (Throwable) {
            $userPayload['owned_courts_count'] = 0;
        }

        sendJsonResponse(
            true,
            'Lấy thông tin người dùng thành công.',
            $userPayload,
            200
        );
    } catch (PDOException $e) {

        error_log(
            'handleCurrentUser PDO: '
                . $e->getMessage()
        );

        sendJsonResponse(
            false,
            'Lỗi server khi lấy thông tin người dùng.',
            [],
            500
        );
    } catch (Throwable $e) {

        error_log(
            'handleCurrentUser: '
                . $e->getMessage()
        );

        sendJsonResponse(
            false,
            'Không thể lấy thông tin người dùng.',
            [],
            500
        );
    }
}


/* ============================================================
 * 8. VERIFY EMAIL
 *
 * POST /api/auth/verify
 *
 * {
 *   "token": "..."
 * }
 * ============================================================ */

function handleVerifyEmail(): never
{
    $input =
        getJsonInput();

    $token =
        trim(
            (string)(
                $input['token']
                ?? ''
            )
        );

    if (
        $token === ''
    ) {
        sendJsonResponse(
            false,
            'Token xác thực không hợp lệ.',
            [],
            400
        );
    }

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

        $stmt =
            $conn->prepare(
                'SELECT user_id
                 FROM users
                 WHERE account_activation_hash = :token_hash
                 LIMIT 1'
            );

        $stmt->execute(
            [
                'token_hash' =>
                $tokenHash,
            ]
        );

        $user =
            $stmt->fetch();

        if (!$user) {
            sendJsonResponse(
                false,
                'Token xác thực không hợp lệ hoặc đã được sử dụng.',
                [],
                400
            );
        }

        $update =
            $conn->prepare(
                'UPDATE users
                 SET account_activation_hash = NULL
                 WHERE user_id = :user_id'
            );

        $update->execute(
            [
                'user_id' =>
                (int)
                $user['user_id'],
            ]
        );

        sendJsonResponse(
            true,
            'Xác thực email thành công.',
            [],
            200
        );
    } catch (PDOException $e) {

        error_log(
            'handleVerifyEmail PDO: '
                . $e->getMessage()
        );

        sendJsonResponse(
            false,
            'Lỗi server khi xác thực email.',
            [],
            500
        );
    }
}


/* ============================================================
 * 8b. RESEND VERIFICATION EMAIL
 *
 * POST /api/auth/resend-verification
 *
 * {
 *   "email": "..."
 * }
 * ============================================================ */

function handleResendVerification(): never
{
    $input = getJsonInput();
    $email = strtolower(trim((string)($input['email'] ?? '')));

    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJsonResponse(
            false,
            'Địa chỉ email không hợp lệ.',
            [],
            400
        );
    }

    $publicMessage = 'Nếu email chưa được xác thực, hệ thống đã gửi lại liên kết xác thực.';

    try {
        $db = new Database();
        $conn = $db->getConnection();
        $user = getUserByEmail($conn, $email);

        if (
            !$user
            || !empty($user['is_banned'])
            || empty($user['account_activation_hash'])
        ) {
            sendJsonResponse(true, $publicMessage, [], 200);
        }

        $verification = createToken();
        $update = $conn->prepare(
            'UPDATE users
             SET account_activation_hash = :token_hash
             WHERE user_id = :user_id'
        );
        $update->execute([
            'token_hash' => $verification['hash'],
            'user_id' => (int)$user['user_id'],
        ]);

        $verificationLink = frontendBaseUrl()
            . '/redirect?action=verify&token='
            . urlencode($verification['token']);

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
                'Xác thực tài khoản hệ thống SportHub',
                buildVerificationEmailHtml($verificationLink)
            );
        } catch (Throwable $mailError) {
            error_log('Resend verification mail error: ' . $mailError->getMessage());
        }

        if ($mailResult['driver'] === 'smtp' || !MailDelivery::isLocalEnvironment()) {
            sendJsonResponse(true, $publicMessage, [], 200);
        }

        $responseData = [
            'mail_driver' => $mailResult['driver'],
            'verification_url' => $verificationLink,
        ];
        if (!empty($mailResult['inbox_url'])) {
            $responseData['mail_inbox_url'] = $mailResult['inbox_url'];
        }

        $message = $mailResult['driver'] === 'mailpit'
            ? 'Đã gửi lại email xác thực vào hộp thư local (Mailpit) do SMTP ngoài không khả dụng. Bạn có thể bấm nút bên dưới để xác thực ngay.'
            : 'Đã tạo lại liên kết xác thực (môi trường local). Bạn có thể bấm nút bên dưới để xác thực tài khoản ngay.';

        sendJsonResponse(true, $message, $responseData, 200);
    } catch (PDOException $e) {
        error_log('handleResendVerification PDO: ' . $e->getMessage());
        sendJsonResponse(
            false,
            'Không thể gửi lại email xác thực lúc này.',
            [],
            500
        );
    } catch (Throwable $e) {
        error_log('handleResendVerification: ' . $e->getMessage());
        sendJsonResponse(
            false,
            'Không thể gửi lại email xác thực lúc này.',
            [],
            500
        );
    }
}


/* ============================================================
 * 9. LOGOUT
 *
 * POST /api/auth/logout
 * ============================================================ */

function handleLogout(): never
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    // Revoke the tracked row as well as the PHP session, so signed-out devices
    // disappear immediately from the account's active-device list.
    if (!empty($_SESSION['user_id']) && isset($_SESSION['session_version'])) {
        try { AccountSession::revokeCurrent((new Database())->getConnection(), (int) $_SESSION['user_id']); }
        catch (Throwable $error) { error_log('Logout session tracking: ' . get_class($error)); }
    }
    zosanDestroySession();
    sendJsonResponse(true, 'Đăng xuất thành công.', [], 200);
}


/* ============================================================
 * 10. LEGACY COMPATIBILITY
 *
 * routes/Auth.php cũ vẫn có thể gọi handleReset().
 * Logic reset thật sự đã nằm ở reset-controller.php.
 * ============================================================ */

function handleReset(): never
{
    require_once
        __DIR__
        . '/reset-controller.php';

    handleForgotPassword();
}
