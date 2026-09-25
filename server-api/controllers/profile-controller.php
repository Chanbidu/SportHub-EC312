<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Profile Controller
 * ============================================================
 *
 * API:
 *
 * GET    /api/profile/me
 * PUT    /api/profile
 * POST   /api/profile/change-password
 * POST   /api/profile/avatar
 * POST   /api/profile/delete
 * DELETE /api/profile/delete
 *
 * Legacy PHP form:
 *
 * POST profile-controller.php
 * - changeUsername
 * - changePassword
 * - changeAvatar
 * - password_confirmation_delete
 *
 * Database:
 * - users.user_id
 * - users.first_name
 * - users.last_name
 * - users.email
 * - users.phone_number
 * - users.password_hash
 * - users.avatar_url
 * - users.auth_provider
 * - users.membership_tier
 * - users.loyalty_coin
 * - users.role
 * - users.is_banned
 *
 * Upload:
 * /var/www/html/public/uploads/avatars/
 *
 * Public URL:
 * /uploads/avatars/...
 * ============================================================
 */


/* ============================================================
 * 1. SESSION
 * ============================================================ */

if (
    session_status()
    === PHP_SESSION_NONE
) {
    session_start();
}


/* ============================================================
 * 2. DEPENDENCIES
 * ============================================================ */

require_once
    __DIR__
    . '/../vendor/autoload.php';

require_once
    __DIR__
    . '/../database/config.php';


/* ============================================================
 * 3. RESPONSE
 * ============================================================ */

function sendProfileJsonResponse(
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


/* ============================================================
 * 4. REQUEST HELPERS
 * ============================================================ */


/**
 * Đọc JSON body.
 */
function getProfileJsonInput(): array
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
 * Kiểm tra request JSON.
 */
function isProfileJsonRequest(): bool
{
    $contentType =
        strtolower(
            $_SERVER['CONTENT_TYPE']
                ?? $_SERVER['HTTP_CONTENT_TYPE']
                ?? ''
        );

    return str_contains(
        $contentType,
        'application/json'
    );
}


/**
 * Kiểm tra request thực sự đi qua
 * Nginx API proxy của ZoSan.
 *
 * Nginx:
 * proxy_set_header X-ZoSan-API "1";
 */
function isProfileApiRequest(): bool
{
    return (
        (
            $_SERVER['HTTP_X_ZOSAN_API']
            ?? ''
        ) === '1'
    )
        ||
        isProfileJsonRequest();
}


/**
 * Xác định request API hoặc request
 * legacy PHP form.
 */
function isProfileApiOrJsonRequest(): bool
{
    return isProfileApiRequest();
}


/* ============================================================
 * 5. USER DATABASE
 * ============================================================ */

function getProfileUserById(
    PDO $conn,
    int $userId
): ?array {

    $stmt =
        $conn->prepare(
            'SELECT
                user_id,
                phone_number,
                password_hash,
                loyalty_coin,
                membership_tier,
                email,
                first_name,
                last_name,
                role,
                account_activation_hash,
                google_id,
                auth_provider,
                avatar_url,
                reset_token_hash,
                reset_token_expires_at,
                is_banned,
                created_at
             FROM users
             WHERE user_id = :user_id
             LIMIT 1'
        );

    $stmt->execute(
        [
            'user_id' =>
            $userId,
        ]
    );

    $user =
        $stmt->fetch(
            PDO::FETCH_ASSOC
        );

    return $user ?: null;
}


/* ============================================================
 * 6. AUTHENTICATION
 * ============================================================ */

function requireProfileUserId(): int
{
    if (
        empty($_SESSION['user_id'])
    ) {

        /*
         * API request.
         */
        if (
            isProfileApiRequest()
        ) {

            sendProfileJsonResponse(
                false,
                'Bạn chưa đăng nhập.',
                [],
                401
            );
        }

        /*
         * Legacy page.
         */
        header(
            'Location: /'
        );

        exit;
    }

    return (int)
    $_SESSION['user_id'];
}


/* ============================================================
 * 7. SESSION SYNC
 * ============================================================ */

function syncProfileSession(
    array $user
): void {

    $_SESSION['user_id'] =
        (int)
        $user['user_id'];

    $_SESSION['first_name'] =
        $user['first_name']
        ?? '';

    $_SESSION['last_name'] =
        $user['last_name']
        ?? '';

    $_SESSION['email'] =
        $user['email']
        ?? '';

    $_SESSION['avatar'] =
        $user['avatar_url']
        ?? '';

    $_SESSION['auth_provider'] =
        $user['auth_provider']
        ?? 'local';

    $_SESSION['membership_tier'] =
        $user['membership_tier']
        ?? 'Bronze';

    $_SESSION['role'] =
        $user['role']
        ?? 'member';
}


/* ============================================================
 * 8. SAFE USER RESPONSE
 * ============================================================ */

function formatProfileUser(
    array $user
): array {

    $fullName =
        trim(
            ($user['first_name'] ?? '')
                . ' ' .
                ($user['last_name'] ?? '')
        );

    return [
        'id' =>
        (int)
        $user['user_id'],

        'user_id' =>
        (int)
        $user['user_id'],

        'first_name' =>
        $user['first_name']
            ?? '',

        'last_name' =>
        $user['last_name']
            ?? '',

        'full_name' =>
        $fullName,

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
            ? (int)
            $user['loyalty_coin']
            : 0,

        'auth_provider' =>
        $user['auth_provider']
            ?? 'local',

        'avatar_url' =>
        $user['avatar_url']
            ?? null,
    ];
}


/* ============================================================
 * 9. GET PROFILE
 *
 * GET /api/profile/me
 * ============================================================ */

function handleProfileMe(): never
{
    $userId =
        requireProfileUserId();

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$user) {

            destroyProfileSession();

            sendProfileJsonResponse(
                false,
                'Tài khoản không còn tồn tại.',
                [],
                401
            );
        }

        if (
            !empty($user['is_banned'])
        ) {

            destroyProfileSession();

            sendProfileJsonResponse(
                false,
                'Tài khoản của bạn đã bị khóa.',
                [],
                403
            );
        }

        syncProfileSession(
            $user
        );

        sendProfileJsonResponse(
            true,
            'Lấy thông tin hồ sơ thành công.',
            formatProfileUser(
                $user
            ),
            200
        );
    } catch (Throwable $e) {

        error_log(
            'handleProfileMe: '
                . $e->getMessage()
        );

        sendProfileJsonResponse(
            false,
            'Không thể tải thông tin hồ sơ.',
            [],
            500
        );
    }
}


/* ============================================================
 * 10. UPDATE NAME
 *
 * PUT /api/profile
 *
 * JSON:
 * {
 *   "first_name": "...",
 *   "last_name": "..."
 * }
 * ============================================================ */

function handleProfileUpdateName(): never
{
    $userId =
        requireProfileUserId();

    $data =
        isProfileApiRequest()
        ? getProfileJsonInput()
        : $_POST;

    $firstName =
        trim(
            (string)(
                $data['first_name']
                ?? ''
            )
        );

    $lastName =
        trim(
            (string)(
                $data['last_name']
                ?? ''
            )
        );

    if (
        $firstName === ''
    ) {

        sendProfileUpdateNameError(
            'Tên không được để trống.',
            400
        );
    }

    if (
        $lastName === ''
    ) {

        sendProfileUpdateNameError(
            'Họ không được để trống.',
            400
        );
    }

    if (
        mb_strlen(
            $firstName
        ) > 100
    ) {

        sendProfileUpdateNameError(
            'Tên không được vượt quá 100 ký tự.',
            400
        );
    }

    if (
        mb_strlen(
            $lastName
        ) > 100
    ) {

        sendProfileUpdateNameError(
            'Họ không được vượt quá 100 ký tự.',
            400
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$user) {

            sendProfileUpdateNameError(
                'Tài khoản không tồn tại.',
                401
            );
        }

        $stmt =
            $conn->prepare(
                'UPDATE users
                 SET first_name = :first_name,
                     last_name = :last_name
                 WHERE user_id = :user_id'
            );

        $stmt->execute(
            [
                'first_name' =>
                $firstName,

                'last_name' =>
                $lastName,

                'user_id' =>
                $userId,
            ]
        );

        $updatedUser =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$updatedUser) {

            sendProfileUpdateNameError(
                'Không thể tải lại thông tin tài khoản.',
                500
            );
        }

        syncProfileSession(
            $updatedUser
        );

        if (
            isProfileApiRequest()
        ) {

            sendProfileJsonResponse(
                true,
                'Cập nhật thông tin cá nhân thành công.',
                formatProfileUser(
                    $updatedUser
                ),
                200
            );
        }

        $_SESSION['changeNameResult'] =
            'Cập nhật thông tin cá nhân thành công.';

        redirectToPreviousPage();
    } catch (Throwable $e) {

        error_log(
            'handleProfileUpdateName: '
                . $e->getMessage()
        );

        sendProfileUpdateNameError(
            'Không thể cập nhật thông tin cá nhân.',
            500
        );
    }
}


/* ============================================================
 * 11. UPDATE NAME ERROR
 * ============================================================ */

function sendProfileUpdateNameError(
    string $message,
    int $statusCode
): never {

    if (
        isProfileApiRequest()
    ) {

        sendProfileJsonResponse(
            false,
            $message,
            [],
            $statusCode
        );
    }

    $_SESSION['changeNameResult'] =
        $message;

    redirectToPreviousPage();
}


/* ============================================================
 * 12. CHANGE PASSWORD
 *
 * POST /api/profile/change-password
 * ============================================================ */

function handleProfileChangePassword(): never
{
    $userId =
        requireProfileUserId();

    $data =
        isProfileApiRequest()
        ? getProfileJsonInput()
        : $_POST;

    $currentPassword =
        (string)(
            $data['current_password']
            ?? ''
        );

    $newPassword =
        (string)(
            $data['new_password']
            ?? ''
        );

    $confirmPassword =
        (string)(
            $data['confirm_password']
            ?? ''
        );

    if (
        $currentPassword === ''
    ) {

        sendProfilePasswordError(
            'Vui lòng nhập mật khẩu hiện tại.',
            400
        );
    }

    if (
        $newPassword === ''
    ) {

        sendProfilePasswordError(
            'Vui lòng nhập mật khẩu mới.',
            400
        );
    }

    if (
        strlen(
            $newPassword
        ) < 8
    ) {

        sendProfilePasswordError(
            'Mật khẩu mới phải có ít nhất 8 ký tự.',
            400
        );
    }

    if (
        strlen(
            $newPassword
        ) > 255
    ) {

        sendProfilePasswordError(
            'Mật khẩu mới quá dài.',
            400
        );
    }

    if (
        $confirmPassword === ''
    ) {

        sendProfilePasswordError(
            'Vui lòng xác nhận mật khẩu mới.',
            400
        );
    }

    if (
        !hash_equals(
            $newPassword,
            $confirmPassword
        )
    ) {

        sendProfilePasswordError(
            'Mật khẩu xác nhận không khớp.',
            400
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$user) {

            sendProfilePasswordError(
                'Tài khoản không tồn tại.',
                401
            );
        }

        /*
         * Google-only account.
         */
        if (
            empty($user['password_hash'])
        ) {

            sendProfilePasswordError(
                'Tài khoản hiện tại sử dụng Google và chưa có mật khẩu email.',
                400
            );
        }

        if (
            !password_verify(
                $currentPassword,
                $user['password_hash']
            )
        ) {

            sendProfilePasswordError(
                'Mật khẩu hiện tại không chính xác.',
                400
            );
        }

        /*
         * Không cho dùng lại mật khẩu cũ.
         */
        if (
            password_verify(
                $newPassword,
                $user['password_hash']
            )
        ) {

            sendProfilePasswordError(
                'Mật khẩu mới phải khác mật khẩu hiện tại.',
                400
            );
        }

        $passwordHash =
            password_hash(
                $newPassword,
                PASSWORD_DEFAULT
            );

        if (
            $passwordHash === false
        ) {

            throw new RuntimeException(
                'Không thể tạo password hash.'
            );
        }

        $stmt =
            $conn->prepare(
                'UPDATE users
                 SET password_hash = :password_hash
                 WHERE user_id = :user_id'
            );

        $stmt->execute(
            [
                'password_hash' =>
                $passwordHash,

                'user_id' =>
                $userId,
            ]
        );

        if (
            isProfileApiRequest()
        ) {

            sendProfileJsonResponse(
                true,
                'Đổi mật khẩu thành công.',
                [],
                200
            );
        }

        $_SESSION['changePassResult'] =
            'Đổi mật khẩu thành công.';

        $_SESSION['changePassType'] =
            'success';

        redirectToPreviousPage();
    } catch (Throwable $e) {

        error_log(
            'handleProfileChangePassword: '
                . $e->getMessage()
        );

        sendProfilePasswordError(
            'Không thể đổi mật khẩu.',
            500
        );
    }
}


/* ============================================================
 * 13. PASSWORD ERROR
 * ============================================================ */

function sendProfilePasswordError(
    string $message,
    int $statusCode
): never {

    if (
        isProfileApiRequest()
    ) {

        sendProfileJsonResponse(
            false,
            $message,
            [],
            $statusCode
        );
    }

    $_SESSION['changePassResult'] =
        $message;

    $_SESSION['changePassType'] =
        'error';

    redirectToPreviousPage();
}


/* ============================================================
 * 14. AVATAR UPLOAD
 *
 * POST /api/profile/avatar
 *
 * multipart/form-data:
 * avatar_file
 * ============================================================ */

function handleProfileAvatar(): never
{
    $userId =
        requireProfileUserId();

    /*
     * PHP phải nhận được file.
     */
    if (
        !isset(
            $_FILES['avatar_file']
        )
    ) {

        sendProfileAvatarError(
            'Vui lòng chọn ảnh đại diện.',
            400
        );
    }

    $file =
        $_FILES['avatar_file'];

    if (
        !is_array($file)
    ) {

        sendProfileAvatarError(
            'Dữ liệu file không hợp lệ.',
            400
        );
    }

    $uploadError =
        (int)(
            $file['error']
            ?? UPLOAD_ERR_NO_FILE
        );

    if (
        $uploadError
        !== UPLOAD_ERR_OK
    ) {

        sendProfileAvatarError(
            getProfileUploadErrorMessage(
                $uploadError
            ),
            400
        );
    }

    $tmpName =
        (string)(
            $file['tmp_name']
            ?? ''
        );

    $fileSize =
        (int)(
            $file['size']
            ?? 0
        );

    if (
        $tmpName === ''
        ||
        !is_uploaded_file(
            $tmpName
        )
    ) {

        sendProfileAvatarError(
            'File upload không hợp lệ.',
            400
        );
    }

    /*
     * 5MB.
     */
    if (
        $fileSize <= 0
        ||
        $fileSize > (
            5 * 1024 * 1024
        )
    ) {

        sendProfileAvatarError(
            'Ảnh đại diện phải có dung lượng tối đa 5MB.',
            400
        );
    }

    /*
     * Kiểm tra ảnh thật.
     */
    $imageInfo =
        @getimagesize(
            $tmpName
        );

    if (
        $imageInfo === false
    ) {

        sendProfileAvatarError(
            'File tải lên không phải là ảnh hợp lệ.',
            400
        );
    }

    $mime =
        (string)(
            $imageInfo['mime']
            ?? ''
        );

    $allowedTypes = [
        'image/jpeg' =>
        'jpg',

        'image/png' =>
        'png',

        'image/webp' =>
        'webp',
    ];

    if (
        !isset(
            $allowedTypes[$mime]
        )
    ) {

        sendProfileAvatarError(
            'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.',
            400
        );
    }

    /*
     * Tên file random.
     */
    $filename =
        'avatar_' .
        $userId .
        '_' .
        bin2hex(
            random_bytes(12)
        ) .
        '.' .
        $allowedTypes[$mime];

    /*
     * Directory thật.
     */
    $uploadDirectory =
        __DIR__ .
        '/../public/uploads/avatars';

    if (
        !is_dir(
            $uploadDirectory
        )
    ) {

        if (
            !mkdir(
                $uploadDirectory,
                0755,
                true
            )
            &&
            !is_dir(
                $uploadDirectory
            )
        ) {

            sendProfileAvatarError(
                'Không thể tạo thư mục lưu ảnh.',
                500
            );
        }
    }

    /*
     * Kiểm tra writable.
     */
    if (
        !is_writable(
            $uploadDirectory
        )
    ) {

        sendProfileAvatarError(
            'Thư mục lưu ảnh không có quyền ghi.',
            500
        );
    }

    $destination =
        $uploadDirectory .
        '/' .
        $filename;

    /*
     * Lưu file.
     */
    if (
        !move_uploaded_file(
            $tmpName,
            $destination
        )
    ) {

        sendProfileAvatarError(
            'Không thể lưu ảnh đại diện.',
            500
        );
    }

    /*
     * Public URL.
     */
    $avatarUrl =
        '/api/profile/avatar-file?file=' .
        rawurlencode(
            $filename
        );

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$user) {

            @unlink(
                $destination
            );

            sendProfileAvatarError(
                'Tài khoản không tồn tại.',
                401
            );
        }

        $oldAvatar =
            (string)(
                $user['avatar_url']
                ?? ''
            );

        /*
         * Update DB.
         */
        $stmt =
            $conn->prepare(
                'UPDATE users
                 SET avatar_url = :avatar_url
                 WHERE user_id = :user_id'
            );

        $stmt->execute(
            [
                'avatar_url' =>
                $avatarUrl,

                'user_id' =>
                $userId,
            ]
        );

        $updatedUser =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$updatedUser) {

            @unlink(
                $destination
            );

            sendProfileAvatarError(
                'Không thể tải lại thông tin tài khoản.',
                500
            );
        }

        /*
         * Sync session.
         */
        syncProfileSession(
            $updatedUser
        );

        /*
         * Xóa file cũ nếu là local avatar
         * do ZoSan upload.
         */
        deleteOldLocalAvatar(
            $oldAvatar
        );

        /*
         * API -> JSON 200.
         *
         * Đây là phần quan trọng nhất
         * với React + Nginx hiện tại.
         */
        if (
            isProfileApiRequest()
        ) {

            sendProfileJsonResponse(
                true,
                'Cập nhật ảnh đại diện thành công.',
                formatProfileUser(
                    $updatedUser
                ),
                200
            );
        }

        /*
         * Legacy form.
         */
        $_SESSION['changeAvatarResult'] =
            'Cập nhật ảnh đại diện thành công.';

        redirectToPreviousPage();
    } catch (Throwable $e) {

        @unlink(
            $destination
        );

        error_log(
            'handleProfileAvatar: '
                . $e->getMessage()
        );

        sendProfileAvatarError(
            'Không thể cập nhật ảnh đại diện.',
            500
        );
    }
}


/* ============================================================
 * 15. AVATAR ERROR
 * ============================================================ */

function sendProfileAvatarError(
    string $message,
    int $statusCode
): never {

    if (
        isProfileApiRequest()
    ) {

        sendProfileJsonResponse(
            false,
            $message,
            [],
            $statusCode
        );
    }

    $_SESSION['changeAvatarResult'] =
        $message;

    redirectToPreviousPage();
}


/* ============================================================
 * 16. UPLOAD ERROR
 * ============================================================ */

function getProfileUploadErrorMessage(
    int $error
): string {

    return match ($error) {

        UPLOAD_ERR_INI_SIZE,
        UPLOAD_ERR_FORM_SIZE =>
        'Ảnh tải lên vượt quá dung lượng cho phép.',

        UPLOAD_ERR_PARTIAL =>
        'Ảnh tải lên chưa hoàn tất.',

        UPLOAD_ERR_NO_FILE =>
        'Vui lòng chọn một ảnh.',

        UPLOAD_ERR_NO_TMP_DIR =>
        'Server thiếu thư mục tạm.',

        UPLOAD_ERR_CANT_WRITE =>
        'Server không thể ghi file.',

        UPLOAD_ERR_EXTENSION =>
        'Upload bị chặn bởi PHP extension.',

        default =>
        'Upload ảnh thất bại.',
    };
}


/* ============================================================
 * 17. DELETE OLD AVATAR
 * ============================================================ */

function deleteOldLocalAvatar(
    string $oldAvatar
): void {

    if (
        $oldAvatar === ''
    ) {
        return;
    }

    /*
     * Không đụng vào:
     * - Google avatar
     * - ui-avatars
     * - URL ngoài
     */
    if (
        !str_starts_with(
            $oldAvatar,
            '/uploads/avatars/'
        )
    ) {
        return;
    }

    $oldPath =
        parse_url(
            $oldAvatar,
            PHP_URL_PATH
        );

    if (
        !is_string(
            $oldPath
        )
    ) {
        return;
    }

    $filename =
        basename(
            $oldPath
        );

    if (
        $filename === ''
        ||
        $filename === '.'
        ||
        $filename === '..'
    ) {
        return;
    }

    /*
     * Chỉ cho phép filename tương đối an toàn.
     */
    if (
        !preg_match(
            '/^[a-zA-Z0-9._-]+$/',
            $filename
        )
    ) {
        return;
    }

    $path =
        __DIR__ .
        '/../public/uploads/avatars/' .
        $filename;

    if (
        is_file(
            $path
        )
    ) {
        @unlink(
            $path
        );
    }
}


/* ============================================================
 * 18. DELETE ACCOUNT
 *
 * POST /api/profile/delete
 * DELETE /api/profile/delete
 * ============================================================ */

function handleProfileDeleteAccount(): never
{
    $userId =
        requireProfileUserId();

    $data =
        isProfileJsonRequest()
        ? getProfileJsonInput()
        : $_POST;

    $password =
        (string)(
            $data['password']
            ??
            $data['password_confirmation_delete']
            ??
            ''
        );

    if (
        $password === ''
    ) {

        sendProfileDeleteError(
            'Vui lòng nhập mật khẩu để xác nhận.',
            400
        );
    }

    try {

        $db =
            new Database();

        $conn =
            $db->getConnection();

        $user =
            getProfileUserById(
                $conn,
                $userId
            );

        if (!$user) {

            sendProfileDeleteError(
                'Tài khoản không tồn tại.',
                401
            );
        }

        /*
         * Google-only account.
         */
        if (
            empty($user['password_hash'])
        ) {

            sendProfileDeleteError(
                'Tài khoản Google chưa có mật khẩu để xác nhận xóa.',
                400
            );
        }

        if (
            !password_verify(
                $password,
                $user['password_hash']
            )
        ) {

            sendProfileDeleteError(
                'Mật khẩu xác nhận không chính xác.',
                400
            );
        }

        $oldAvatar =
            (string)(
                $user['avatar_url']
                ?? ''
            );

        /*
         * Transaction.
         */
        $conn->beginTransaction();

        $stmt =
            $conn->prepare(
                'DELETE FROM users
                 WHERE user_id = :user_id'
            );

        $stmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );

        if (
            $stmt->rowCount()
            !== 1
        ) {

            $conn->rollBack();

            sendProfileDeleteError(
                'Không thể xóa tài khoản.',
                500
            );
        }

        $conn->commit();

        /*
         * Xóa avatar local.
         */
        deleteOldLocalAvatar(
            $oldAvatar
        );

        /*
         * Destroy session.
         */
        destroyProfileSession();

        if (
            isProfileApiRequest()
        ) {

            sendProfileJsonResponse(
                true,
                'Tài khoản đã được xóa thành công.',
                [],
                200
            );
        }

        header(
            'Location: /'
        );

        exit;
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
            'handleProfileDeleteAccount: '
                . $e->getMessage()
        );

        sendProfileDeleteError(
            'Không thể xóa tài khoản lúc này.',
            500
        );
    }
}


/* ============================================================
 * 19. DELETE ERROR
 * ============================================================ */

function sendProfileDeleteError(
    string $message,
    int $statusCode
): never {

    if (
        isProfileApiRequest()
    ) {

        sendProfileJsonResponse(
            false,
            $message,
            [],
            $statusCode
        );
    }

    $_SESSION['password_confirmation_result'] =
        $message;

    redirectToPreviousPage();
}


/* ============================================================
 * 20. SESSION DESTROY
 * ============================================================ */

function destroyProfileSession(): void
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
 * 21. LEGACY REDIRECT
 * ============================================================ */

function redirectToPreviousPage(): never
{
    $referer =
        $_SERVER['HTTP_REFERER']
        ?? '';

    if (
        $referer !== ''
    ) {

        header(
            'Location: ' .
                $referer
        );

        exit;
    }

    header(
        'Location: /profile'
    );

    exit;
}


/* ============================================================
 * 22. LEGACY DISPATCH
 *
 * Chỉ dùng khi profile-controller.php được
 * gọi trực tiếp bởi PHP form cũ.
 *
 * ============================================================ */

if (
    ($_SERVER['REQUEST_METHOD'] ?? 'GET')
    !== 'GET'
    &&
    !isset(
        $_SERVER['HTTP_X_ZOSAN_API']
    )
) {

    /*
     * POST legacy.
     */
    if (
        isset(
            $_POST['changeName']
        )
        ||
        isset(
            $_POST['changeUsername']
        )
    ) {

        handleProfileUpdateName();
    }

    if (
        isset(
            $_POST['changePassword']
        )
    ) {

        handleProfileChangePassword();
    }

    if (
        isset(
            $_POST['changeAvatar']
        )
        ||
        isset(
            $_FILES['avatar_file']
        )
    ) {

        handleProfileAvatar();
    }

    if (
        isset(
            $_POST['password_confirmation_delete']
        )
        ||
        isset(
            $_POST['deleteAccount']
        )
    ) {

        handleProfileDeleteAccount();
    }
}
function handleProfileAvatarFile(): never
{
    $file = trim(
        (string) (
            $_GET['file'] ?? ''
        )
    );

    if ($file === '') {
        http_response_code(404);
        exit;
    }

    if (
        !preg_match(
            '/^[a-zA-Z0-9._-]+$/',
            $file
        )
    ) {
        http_response_code(400);
        exit;
    }

    $avatarDirectory = realpath(
        __DIR__ .
            '/../public/uploads/avatars'
    );

    if ($avatarDirectory === false) {
        http_response_code(404);
        exit;
    }

    $filePath = realpath(
        $avatarDirectory .
            DIRECTORY_SEPARATOR .
            $file
    );

    if (
        $filePath === false ||
        !is_file($filePath) ||
        !str_starts_with(
            $filePath,
            $avatarDirectory .
                DIRECTORY_SEPARATOR
        )
    ) {
        http_response_code(404);
        exit;
    }

    $mimeType = mime_content_type(
        $filePath
    );

    $allowedMimeTypes = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    if (
        !in_array(
            $mimeType,
            $allowedMimeTypes,
            true
        )
    ) {
        http_response_code(415);
        exit;
    }

    header(
        'Content-Type: ' . $mimeType
    );

    header(
        'Content-Length: ' .
            filesize($filePath)
    );

    header(
        'Cache-Control: public, max-age=86400'
    );

    readfile($filePath);

    exit;
}
