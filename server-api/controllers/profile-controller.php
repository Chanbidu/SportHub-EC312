<?php

declare(strict_types=1);
require_once __DIR__.'/../services/AccountApi.php';
require_once __DIR__.'/../services/AccountSession.php';
require_once __DIR__.'/../services/LoyaltyService.php';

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
function getProfileJsonInput(): array { return accountJson(); }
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

function requireProfileUserId(): int { return (int)requireAuth()['user_id']; }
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

function formatProfileUser(array $user): array
{
    return ['id'=>(int)$user['user_id'],'user_id'=>(int)$user['user_id'],'first_name'=>$user['first_name'] ?? '',
        'last_name'=>$user['last_name'] ?? '','full_name'=>trim(($user['first_name'] ?? '').' '.($user['last_name'] ?? '')),
        'email'=>$user['email'] ?? '','phone_number'=>$user['phone_number'] ?? null,'role'=>$user['role'] ?? 'member',
        'membership_tier'=>$user['membership_tier'] ?? 'Bronze','loyalty_coin'=>(int)($user['loyalty_coin'] ?? 0),
        'auth_provider'=>$user['auth_provider'] ?? 'local','avatar_url'=>$user['avatar_url'] ?? null,'created_at'=>$user['created_at'] ?? null,
        'has_password'=>!empty($user['password_hash']),'has_google'=>!empty($user['google_id']),
        'email_verified'=>empty($user['account_activation_hash']),'csrf_token'=>accountCsrfToken(),
        'avatar_max_bytes'=>AccountService::AVATAR_MAX_BYTES];
}
/* ============================================================
 * 9. GET PROFILE
 *
 * GET /api/profile/me
 * ============================================================ */

function handleProfileMe(): never
{
    $id=requireProfileUserId();
    accountRun(function()use($id):array{
        $loyalty=LoyaltyService::syncUser((new Database())->getConnection(),$id);
        $service=accountService($id);$user=$service->user();
        if($loyalty!==null){$user['membership_tier']=$loyalty['membership_tier'];$user['loyalty_coin']=$loyalty['loyalty_coin'];}
        syncProfileSession($user);
        $payload=formatProfileUser($user)+['default_shipping_address'=>$service->defaultAddress()];
        if($loyalty!==null){$payload['loyalty_summary']=$loyalty;}
        return $payload;
    },'Lấy thông tin hồ sơ thành công.','Profile loaded.');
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
    $id=requireProfileUserId();requireAccountCsrf();$input=isProfileJsonRequest()?accountJson():array_intersect_key($_POST,array_flip(['first_name','last_name','default_shipping_address']));
    accountRun(function()use($id,$input):array{
        $service=accountService($id);$user=$service->updateProfile($input);syncProfileSession($user);
        return formatProfileUser($user)+['default_shipping_address'=>$service->defaultAddress()];
    },'Đã lưu thông tin cá nhân.','Profile saved.');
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
    $id=requireProfileUserId();requireAccountCsrf();$input=isProfileJsonRequest()?accountJson():$_POST;
    accountRun(function()use($id,$input):array{
        $version=accountService($id)->changePassword($input);$_SESSION['session_version']=(string)$version;
        session_regenerate_id(true);unset($_SESSION['account_tracking_hash'],$_SESSION['account_tracked_at']);
        AccountSession::track((new Database())->getConnection(),$id);
        return ['has_password'=>true,'other_sessions_revoked'=>true];
    },'Đã đổi mật khẩu và đăng xuất các thiết bị khác.','Password changed. Other devices have been signed out.');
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
    $id=requireProfileUserId();requireAccountCsrf();
    $file=$_FILES['avatar_file'] ?? null;
    if(!is_array($file) || !is_int($file['error'] ?? null) || $file['error']!==UPLOAD_ERR_OK || !is_string($file['tmp_name'] ?? null) || !is_uploaded_file($file['tmp_name']))
        accountRespond(false,'Vui lòng tải lên một ảnh JPG, PNG hoặc WebP hợp lệ.','Upload a valid JPG, PNG or WebP image.',[],422);
    $size=filesize($file['tmp_name']);
    if($size===false||$size<1||$size>AccountService::AVATAR_MAX_BYTES)accountRespond(false,'Ảnh đại diện tối đa 1,5 MiB.','The avatar image limit is 1.5 MiB.',[],413);
    $info=@getimagesize($file['tmp_name']);$mime=(new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $types=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
    if(!$info||!isset($types[$mime])||($info['mime'] ?? '')!==$mime||$info[0]<1||$info[1]<1||$info[0]*$info[1]>16000000)
        accountRespond(false,'Ảnh không hợp lệ hoặc vượt quá 16 triệu điểm ảnh.','The image is invalid or exceeds 16 million pixels.',[],422);
    accountRun(function()use($id,$file,$types,$mime):array{
        $service=accountService($id);$service->user();
        $directory=__DIR__.'/../public/uploads/avatars';
        if(is_link($directory)||(!is_dir($directory)&&!mkdir($directory,0755,true)&&!is_dir($directory)))throw new RuntimeException('Avatar directory unavailable.');
        $name='avatar_'.$id.'_'.bin2hex(random_bytes(16)).'.'.$types[$mime];$path=$directory.'/'.$name;
        if(!move_uploaded_file($file['tmp_name'],$path))throw new RuntimeException('Avatar file could not be saved.');
        // Keep the new image on an uncertain database outcome; never break a committed avatar.
        $result=$service->updateAvatar('/api/profile/avatar-file?file='.rawurlencode($name));
        syncProfileSession($result['user']);deleteOldLocalAvatar($result['old_avatar']);
        return formatProfileUser($result['user'])+['default_shipping_address'=>$service->defaultAddress()];
    },'Đã cập nhật ảnh đại diện.','Avatar updated.');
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

function deleteOldLocalAvatar(string $oldAvatar): void
{
    $file=null;
    if(str_starts_with($oldAvatar,'/uploads/avatars/'))$file=basename((string)parse_url($oldAvatar,PHP_URL_PATH));
    elseif(str_starts_with($oldAvatar,'/api/profile/avatar-file?')){parse_str((string)parse_url($oldAvatar,PHP_URL_QUERY),$query);$file=$query['file'] ?? null;}
    $owner=(int)($_SESSION['user_id'] ?? 0);
    if(!is_string($file)||!preg_match('/^avatar_'.preg_quote((string)$owner,'/').'_[a-f0-9]+\.(?:jpg|png|webp)$/D',$file))return;
    $directory=realpath(__DIR__.'/../public/uploads/avatars');
    if($directory===false)return;$path=$directory.DIRECTORY_SEPARATOR.$file;$resolved=realpath($path);
    if($resolved!==false&&!is_link($path)&&dirname($resolved)===$directory&&is_file($resolved))@unlink($resolved);
}
/* ============================================================
 * 18. DELETE ACCOUNT
 *
 * POST /api/profile/delete
 * DELETE /api/profile/delete
 * ============================================================ */

function handleProfileDeleteAccount(): never
{
    $id=requireProfileUserId();requireAccountCsrf();$input=isProfileJsonRequest()?accountJson():$_POST;
    accountRun(function()use($id,$input):array{
        $old=accountService($id)->closeAccount($input);deleteOldLocalAvatar($old);zosanDestroySession();
        return ['requires_login'=>true,'financial_records_retained'=>true];
    },'Đã đóng tài khoản và xóa thông tin hồ sơ. Lịch sử giao dịch được giữ để đối soát.','Account closed and profile details removed. Transaction records are retained for reconciliation.');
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
    realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__
    &&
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
    header('X-Content-Type-Options: nosniff');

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
