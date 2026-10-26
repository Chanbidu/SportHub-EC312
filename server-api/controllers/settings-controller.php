<?php

declare(strict_types=1);

require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/AccountApi.php';
require_once __DIR__ . '/../services/AccountSession.php';

/**
 * ============================================================
 * ZoSan - Settings Controller
 * ============================================================
 *
 * Authentication:
 *   PHP Native Session
 *
 * Database:
 *   user_settings
 *   user_sessions
 *   user_data_requests
 *   user_activity_logs
 *
 * Endpoints:
 *
 * GET    /api/settings
 * PUT    /api/settings
 * PATCH  /api/settings
 * DELETE /api/settings
 *
 * POST   /api/settings/reset
 *
 * GET    /api/settings/sessions
 * POST   /api/settings/logout-all
 *
 * POST   /api/settings/data/export
 * POST   /api/settings/data/delete-history
 *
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
 * 3. DEFAULT SETTINGS
 * ============================================================ */

/**
 * Giá trị mặc định của toàn bộ hệ thống Settings.
 *
 * Lưu ý:
 * Database không bắt buộc phải có record cho mọi setting.
 * Setting chưa tồn tại sẽ dùng default này.
 */
function settingsDefaults(): array { return AccountService::defaults(); }
/* ============================================================
 * 4. SETTINGS GROUPS
 * ============================================================ */

function settingsGroups(): array
{
    return [

        'general' => [
            'theme',
            'language',
            'compact_mode',
            'auto_play_media',
            'reduce_motion',
        ],

        'privacy' => [
            'profile_visibility',
            'activity_visibility',
            'contact_permission',
        ],

        'security' => [
            'login_alert',
            'two_factor_enabled',
        ],

        'data' => [
            'analytics_enabled',
            'personalization_enabled',
            'marketing_enabled',
        ],

        'notification' => [
            'email_order_notifications',
            'email_booking_notifications',
            'email_security_notifications',
            'email_marketing_notifications',
            'push_order_notifications',
            'push_booking_notifications',
            'push_security_notifications',
            'push_marketing_notifications',
        ],
    ];
}


/* ============================================================
 * 5. JSON INPUT
 * ============================================================ */

function getSettingsJsonInput(): array { return accountJson(); }
/* ============================================================
 * 6. JSON RESPONSE
 * ============================================================ */

function sendSettingsJsonResponse(
    bool $success,
    string $message,
    array $data = [],
    int $statusCode = 200
): never {

    http_response_code(
        $statusCode
    );


    if (
        !headers_sent()
    ) {

        header(
            'Content-Type: application/json; charset=utf-8'
        );
    }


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
            |
            JSON_INVALID_UTF8_SUBSTITUTE
    );


    exit;
}


/* ============================================================
 * 7. CURRENT USER
 * ============================================================ */

/**
 * Bắt buộc phải đăng nhập.
 */
function requireSettingsUserId(): int
{
    $user = requireAuth();
    return (int) $user['user_id'];
}


/* ============================================================
 * 8. DATABASE CONNECTION
 * ============================================================ */

function getSettingsConnection(): PDO
{
    $database =
        new Database();


    $connection =
        $database->getConnection();


    if (
        !$connection instanceof PDO
    ) {

        throw new RuntimeException(
            'Database connection không hợp lệ.'
        );
    }


    return $connection;
}


/* ============================================================
 * 9. CHECK TABLE
 * ============================================================ */

/**
 * Không tạo bảng trong request.
 *
 * Schema phải được tạo từ schema.sql.
 */
function settingsTableExists(
    PDO $conn
): bool {

    $stmt =
        $conn->prepare(
            '
            SELECT COUNT(*)
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_name = :table_name
            '
        );


    $stmt->execute(
        [
            'table_name' =>
            'user_settings',
        ]
    );


    return
        (int)$stmt->fetchColumn()
        > 0;
}


/**
 * Bắt buộc bảng settings tồn tại.
 */
function requireSettingsTable(
    PDO $conn
): void {

    if (
        !settingsTableExists(
            $conn
        )
    ) {

        throw new RuntimeException(
            'Bảng user_settings chưa tồn tại. Vui lòng chạy schema.sql trước.'
        );
    }
}


/* ============================================================
 * 10. SERIALIZE
 * ============================================================ */

function serializeSettingValue(
    mixed $value
): string {

    if (
        is_bool($value)
    ) {
        return $value
            ? 'true'
            : 'false';
    }


    if (
        is_int($value)
        ||
        is_float($value)
    ) {

        return (string)$value;
    }


    return trim(
        (string)$value
    );
}


/* ============================================================
 * 11. DESERIALIZE
 * ============================================================ */

function deserializeSettingValue(
    string $value,
    mixed $default
): mixed {

    if (
        is_bool($default)
    ) {

        return
            strtolower(
                trim($value)
            ) === 'true';
    }


    if (
        is_int($default)
    ) {

        return (int)$value;
    }


    if (
        is_float($default)
    ) {

        return (float)$value;
    }


    return $value;
}


/* ============================================================
 * 12. LOAD SETTINGS
 * ============================================================ */

function getUserSettings(
    PDO $conn,
    int $userId
): array {

    $defaults =
        settingsDefaults();


    /*
     * Bắt đầu bằng default.
     */
    $settings =
        $defaults;


    $stmt =
        $conn->prepare(
            '
            SELECT
                setting_key,
                setting_value
            FROM user_settings
            WHERE user_id = :user_id
            ORDER BY setting_key ASC
            '
        );


    $stmt->execute(
        [
            'user_id' =>
            $userId,
        ]
    );


    $rows =
        $stmt->fetchAll(
            PDO::FETCH_ASSOC
        );


    foreach (
        $rows
        as $row
    ) {

        $key =
            trim(
                (string)(
                    $row['setting_key']
                    ?? ''
                )
            );


        if (
            $key === ''
        ) {
            continue;
        }


        /*
         * Không trả setting ngoài whitelist.
         */
        if (
            !array_key_exists(
                $key,
                $defaults
            )
        ) {
            continue;
        }


        $settings[$key] =
            deserializeSettingValue(
                (string)(
                    $row['setting_value']
                    ?? ''
                ),
                $defaults[$key]
            );
    }


    return $settings;
}


/* ============================================================
 * 13. VALIDATION
 * ============================================================ */

function validateSetting(string $key, mixed $value): mixed { return AccountService::validateSetting($key,$value); }
/* ============================================================
 * 14. ENUM VALIDATOR
 * ============================================================ */

function validateEnumSetting(
    string $key,
    mixed $value,
    array $allowed,
    string $label
): string {

    if (
        !is_string($value)
    ) {

        throw new InvalidArgumentException(
            "{$label} không hợp lệ."
        );
    }


    $value =
        strtolower(
            trim($value)
        );


    if (
        !in_array(
            $value,
            $allowed,
            true
        )
    ) {

        throw new InvalidArgumentException(
            "{$label} không hợp lệ."
        );
    }


    return $value;
}


/* ============================================================
 * 15. BOOLEAN VALIDATOR
 * ============================================================ */

function normalizeBooleanSetting(
    string $key,
    mixed $value
): bool {

    if (
        is_bool($value)
    ) {
        return $value;
    }


    if (
        $value === 1
        ||
        $value === '1'
        ||
        $value === 'true'
        ||
        $value === 'TRUE'
    ) {
        return true;
    }


    if (
        $value === 0
        ||
        $value === '0'
        ||
        $value === 'false'
        ||
        $value === 'FALSE'
    ) {
        return false;
    }


    throw new InvalidArgumentException(
        "Setting '{$key}' phải có giá trị true hoặc false."
    );
}


/* ============================================================
 * 16. SAVE SETTING
 * ============================================================ */

function saveUserSetting(
    PDO $conn,
    int $userId,
    string $key,
    mixed $value
): void {

    $stmt =
        $conn->prepare(
            '
            INSERT INTO user_settings (
                user_id,
                setting_key,
                setting_value
            )
            VALUES (
                :user_id,
                :setting_key,
                :setting_value
            )
            ON DUPLICATE KEY UPDATE
                setting_value = :updated_value,
                updated_at = CURRENT_TIMESTAMP
            '
        );


    /*
     * Dùng parameter riêng cho updated_value
     * để tương thích với native prepared statements.
     */
    $stmt->execute(
        [
            'user_id' =>
            $userId,

            'setting_key' =>
            $key,

            'setting_value' =>
            serializeSettingValue(
                $value
            ),

            'updated_value' =>
            serializeSettingValue(
                $value
            ),
        ]
    );
}


/* ============================================================
 * 17. DELETE SETTING
 * ============================================================ */

function deleteUserSetting(
    PDO $conn,
    int $userId,
    string $key
): void {

    $stmt =
        $conn->prepare(
            '
            DELETE FROM user_settings
            WHERE user_id = :user_id
              AND setting_key = :setting_key
            '
        );


    $stmt->execute(
        [
            'user_id' =>
            $userId,

            'setting_key' =>
            $key,
        ]
    );
}


/* ============================================================
 * 18. ACTIVITY LOG
 * ============================================================ */

/**
 * Ghi activity nếu bảng tồn tại.
 *
 * Failure của activity log không làm hỏng request chính.
 */
function recordSettingsActivity(
    PDO $conn,
    int $userId,
    string $activityType,
    ?string $description = null,
    array $metadata = []
): void {

    try {

        /*
         * Kiểm tra bảng.
         */
        $stmt =
            $conn->prepare(
                '
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = DATABASE()
                  AND table_name = :table_name
                '
            );


        $stmt->execute(
            [
                'table_name' =>
                'user_activity_logs',
            ]
        );


        if (
            (int)$stmt->fetchColumn()
            <= 0
        ) {
            return;
        }


        $insert =
            $conn->prepare(
                '
                INSERT INTO user_activity_logs (
                    user_id,
                    activity_type,
                    description,
                    metadata,
                    ip_address,
                    user_agent
                )
                VALUES (
                    :user_id,
                    :activity_type,
                    :description,
                    :metadata,
                    :ip_address,
                    :user_agent
                )
                '
            );


        $metadataJson =
            empty($metadata)
            ? null
            : json_encode(
                $metadata,
                JSON_UNESCAPED_UNICODE
                    |
                    JSON_UNESCAPED_SLASHES
            );


        $insert->execute(
            [
                'user_id' =>
                $userId,

                'activity_type' =>
                $activityType,

                'description' =>
                $description,

                'metadata' =>
                $metadataJson,

                'ip_address' =>
                $_SERVER['REMOTE_ADDR']
                    ?? null,

                'user_agent' =>
                $_SERVER['HTTP_USER_AGENT']
                    ?? null,
            ]
        );
    } catch (
        Throwable $e
    ) {

        error_log(
            'recordSettingsActivity: '
                . $e->getMessage()
        );
    }
}


/* ============================================================
 * 19. GET SETTINGS
 *
 * GET /api/settings
 * ============================================================ */

function handleSettingsGet(): never
{
    $id=requireSettingsUserId();
    accountRun(function()use($id):array{
        $service=accountService($id);$user=$service->user();
        return ['settings'=>$service->settings(),'groups'=>settingsGroups(),'csrf_token'=>accountCsrfToken(),
            'account'=>['email'=>$user['email'],'is_verified'=>empty($user['account_activation_hash']),'email_verified'=>empty($user['account_activation_hash']),
                'auth_provider'=>$user['auth_provider'],'has_google'=>!empty($user['google_id']),'has_password'=>!empty($user['password_hash'])],
            'capabilities'=>['delete_history'=>true,'profile_visibility'=>false,'activity_visibility'=>false,'contact_permission'=>false,'two_factor'=>false]];
    },'Lấy cài đặt thành công.','Settings loaded.');
}
/* ============================================================
 * 20. UPDATE SETTINGS
 *
 * PUT /api/settings
 * PATCH /api/settings
 * ============================================================ */

function handleSettingsUpdate(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();$input=accountJson();
    accountRun(fn()=>accountService($id)->saveSettings($input),'Đã lưu cài đặt.','Settings saved.');
}
/* ============================================================
 * 21. RESET SETTINGS
 *
 * POST /api/settings/reset
 *
 * Body:
 *
 * {}
 *
 * hoặc:
 *
 * {
 *   "group": "general"
 * }
 *
 * hoặc:
 *
 * {
 *   "key": "theme"
 * }
 * ============================================================ */

function handleSettingsReset(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();$input=accountJson();
    accountRun(function()use($id,$input):array{
        if(!$input)$keys=array_keys(settingsDefaults());
        elseif(array_keys($input)===['group'] && is_string($input['group']) && isset(settingsGroups()[$input['group']]))$keys=settingsGroups()[$input['group']];
        elseif(array_keys($input)===['key'] && is_string($input['key']) && array_key_exists($input['key'],settingsDefaults()))$keys=[$input['key']];
        else throw new AccountException('Nhóm hoặc khóa cài đặt không hợp lệ.',422,'Invalid settings group or key.');
        return accountService($id)->resetSettings($keys);
    },'Đã khôi phục cài đặt mặc định.','Default settings restored.');
}
/* ============================================================
 * 22. GET LOGIN SESSIONS
 *
 * GET /api/settings/sessions
 * ============================================================ */

function handleSettingsSessions(): never
{
    $id=requireSettingsUserId();
    accountRun(fn()=>AccountSession::list(getSettingsConnection(),$id),'Lấy phiên đăng nhập thành công.','Signed-in devices loaded.');
}
/* ============================================================
 * 23. LOGOUT ALL
 *
 * POST /api/settings/logout-all
 * ============================================================ */

function handleSettingsLogoutAll(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();accountJson();
    accountRun(function()use($id):array{
        accountService($id)->logoutAll((int)$_SESSION['session_version']);zosanDestroySession();
        return ['requires_login'=>true,'revocation_method'=>'session_version','database_session_tracking'=>true];
    },'Đã đăng xuất tất cả thiết bị, bao gồm thiết bị hiện tại.','All devices have been signed out, including this one.');
}
/* ============================================================
 * 24. EXPORT DATA
 *
 * POST /api/settings/data/export
 * ============================================================ */

function handleSettingsExportData(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();accountJson();
    accountRun(fn()=>accountService($id)->export(),'Đã tạo dữ liệu xuất tài khoản.','Account data exported.');
}
/* ============================================================
 * 25. DELETE HISTORY
 *
 * POST /api/settings/data/delete-history
 *
 * Body:
 *
 * {
 *   "type": "search"
 * }
 *
 * Allowed:
 * - search
 * - view
 * - booking
 * - all
 * ============================================================ */

function handleSettingsDeleteHistory(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();$input=accountJson();
    accountRun(function()use($id,$input):array{
        if(!is_string($input['type'] ?? 'all'))throw new AccountException('Loại lịch sử không hợp lệ.',422,'Invalid history type.');
        return accountService($id)->clearHistory($input['type'] ?? 'all');
    },'Đã xóa nhật ký hoạt động đã chọn. Đơn hàng, đặt sân và thanh toán được giữ nguyên.','Selected activity history cleared. Orders, bookings and payments are retained.');
}
/* ============================================================
 * 26. DELETE ALL USER SETTINGS
 *
 * DELETE /api/settings
 *
 * Chức năng:
 * Khôi phục toàn bộ preferences về default.
 * ============================================================ */

function handleSettingsDelete(): never
{
    $id=requireSettingsUserId();requireAccountCsrf();accountJson();
    accountRun(fn()=>accountService($id)->resetSettings(array_keys(settingsDefaults())),'Đã khôi phục toàn bộ cài đặt mặc định.','All preferences restored to their defaults.');
}
