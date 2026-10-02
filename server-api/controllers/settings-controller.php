<?php

declare(strict_types=1);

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
function settingsDefaults(): array
{
    return [

        /* ======================================================
         * GENERAL
         * ====================================================== */

        'theme' =>
        'system',

        'language' =>
        'vi',

        'compact_mode' =>
        false,

        'auto_play_media' =>
        true,

        'reduce_motion' =>
        false,


        /* ======================================================
         * PRIVACY
         * ====================================================== */

        'profile_visibility' =>
        'public',

        'activity_visibility' =>
        'friends',

        'contact_permission' =>
        'friends',


        /* ======================================================
         * SECURITY
         * ====================================================== */

        'login_alert' =>
        true,

        'two_factor_enabled' =>
        false,


        /* ======================================================
         * DATA
         * ====================================================== */

        'analytics_enabled' =>
        true,

        'personalization_enabled' =>
        true,

        'marketing_enabled' =>
        false,


        /* ======================================================
         * NOTIFICATIONS
         * ====================================================== */

        'email_order_notifications' =>
        true,

        'email_booking_notifications' =>
        true,

        'email_security_notifications' =>
        true,

        'email_marketing_notifications' =>
        false,

        'push_order_notifications' =>
        true,

        'push_booking_notifications' =>
        true,

        'push_security_notifications' =>
        true,

        'push_marketing_notifications' =>
        false,
    ];
}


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

function getSettingsJsonInput(): array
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


    try {

        $data =
            json_decode(
                $raw,
                true,
                512,
                JSON_THROW_ON_ERROR
            );
    } catch (
        JsonException $e
    ) {

        sendSettingsJsonResponse(
            false,
            'Dữ liệu JSON không hợp lệ.',
            [],
            400
        );
    }


    return is_array($data)
        ? $data
        : [];
}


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
    if (
        session_status()
        === PHP_SESSION_NONE
    ) {
        session_start();
    }


    $userId =
        (int)(
            $_SESSION['user_id']
            ?? 0
        );


    if (
        $userId <= 0
    ) {

        sendSettingsJsonResponse(
            false,
            'Bạn cần đăng nhập để sử dụng phần cài đặt.',
            [],
            401
        );
    }


    return $userId;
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

function validateSetting(
    string $key,
    mixed $value
): mixed {

    switch ($key) {

        /* ======================================================
         * THEME
         * ====================================================== */

        case 'theme':

            if (
                !is_string($value)
            ) {

                throw new InvalidArgumentException(
                    'Theme không hợp lệ.'
                );
            }


            $value =
                strtolower(
                    trim($value)
                );


            if (
                !in_array(
                    $value,
                    [
                        'light',
                        'dark',
                        'system',
                    ],
                    true
                )
            ) {

                throw new InvalidArgumentException(
                    'Theme chỉ được phép là light, dark hoặc system.'
                );
            }


            return $value;


            /* ======================================================
         * LANGUAGE
         * ====================================================== */

        case 'language':

            if (
                !is_string($value)
            ) {

                throw new InvalidArgumentException(
                    'Ngôn ngữ không hợp lệ.'
                );
            }


            $value =
                strtolower(
                    trim($value)
                );


            if (
                !in_array(
                    $value,
                    [
                        'vi',
                        'en',
                    ],
                    true
                )
            ) {

                throw new InvalidArgumentException(
                    'Ngôn ngữ chỉ hỗ trợ vi hoặc en.'
                );
            }


            return $value;


            /* ======================================================
         * PROFILE VISIBILITY
         * ====================================================== */

        case 'profile_visibility':

            return validateEnumSetting(
                $key,
                $value,
                [
                    'public',
                    'friends',
                    'private',
                ],
                'Quyền hiển thị hồ sơ'
            );


            /* ======================================================
         * ACTIVITY VISIBILITY
         * ====================================================== */

        case 'activity_visibility':

            return validateEnumSetting(
                $key,
                $value,
                [
                    'public',
                    'friends',
                    'private',
                ],
                'Quyền hiển thị hoạt động'
            );


            /* ======================================================
         * CONTACT
         * ====================================================== */

        case 'contact_permission':

            return validateEnumSetting(
                $key,
                $value,
                [
                    'everyone',
                    'friends',
                    'nobody',
                ],
                'Quyền liên hệ'
            );


            /* ======================================================
         * BOOLEAN
         * ====================================================== */

        case 'compact_mode':
        case 'auto_play_media':
        case 'reduce_motion':
        case 'login_alert':
        case 'two_factor_enabled':
        case 'analytics_enabled':
        case 'personalization_enabled':
        case 'marketing_enabled':
        case 'email_order_notifications':
        case 'email_booking_notifications':
        case 'email_security_notifications':
        case 'email_marketing_notifications':
        case 'push_order_notifications':
        case 'push_booking_notifications':
        case 'push_security_notifications':
        case 'push_marketing_notifications':

            return normalizeBooleanSetting(
                $key,
                $value
            );


            /* ======================================================
         * UNKNOWN
         * ====================================================== */

        default:

            throw new InvalidArgumentException(
                "Setting '{$key}' không được hệ thống hỗ trợ."
            );
    }
}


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
    $userId =
        requireSettingsUserId();


    try {

        $conn =
            getSettingsConnection();


        requireSettingsTable(
            $conn
        );


        /*
         * Kiểm tra user còn tồn tại.
         */
        $userStmt =
            $conn->prepare(
                '
                SELECT user_id
                FROM users
                WHERE user_id = :user_id
                LIMIT 1
                '
            );


        $userStmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );


        if (
            !$userStmt->fetch()
        ) {

            sendSettingsJsonResponse(
                false,
                'Tài khoản không còn tồn tại.',
                [],
                401
            );
        }


        $settings =
            getUserSettings(
                $conn,
                $userId
            );


        sendSettingsJsonResponse(
            true,
            'Lấy cài đặt thành công.',
            [
                'settings' =>
                $settings,

                'groups' =>
                settingsGroups(),
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

        error_log(
            'handleSettingsGet PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể tải cài đặt tài khoản.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

        error_log(
            'handleSettingsGet: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            $e->getMessage(),
            [],
            500
        );
    }
}


/* ============================================================
 * 20. UPDATE SETTINGS
 *
 * PUT /api/settings
 * PATCH /api/settings
 * ============================================================ */

function handleSettingsUpdate(): never
{
    $userId =
        requireSettingsUserId();


    $input =
        getSettingsJsonInput();


    if (
        empty($input)
    ) {

        sendSettingsJsonResponse(
            false,
            'Không có dữ liệu cài đặt cần cập nhật.',
            [],
            400
        );
    }


    /*
     * Không cho client gửi nested object kiểu:
     *
     * {
     *   "general": {...}
     * }
     *
     * Backend chỉ nhận setting key trực tiếp.
     */
    $defaults =
        settingsDefaults();


    $validatedChanges =
        [];


    try {

        /*
         * Validate trước khi mở transaction.
         */
        foreach (
            $input
            as $key
            =>
            $value
        ) {

            $key =
                trim(
                    (string)$key
                );


            if (
                !array_key_exists(
                    $key,
                    $defaults
                )
            ) {

                /*
                 * Bỏ qua unknown field.
                 *
                 * Không ghi dữ liệu rác vào DB.
                 */
                continue;
            }


            $validatedChanges[$key] =
                validateSetting(
                    $key,
                    $value
                );
        }


        if (
            empty($validatedChanges)
        ) {

            sendSettingsJsonResponse(
                false,
                'Không có cài đặt hợp lệ để cập nhật.',
                [],
                422
            );
        }


        $conn =
            getSettingsConnection();


        requireSettingsTable(
            $conn
        );


        /*
         * Kiểm tra user.
         */
        $userStmt =
            $conn->prepare(
                '
                SELECT user_id
                FROM users
                WHERE user_id = :user_id
                LIMIT 1
                '
            );


        $userStmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );


        if (
            !$userStmt->fetch()
        ) {

            sendSettingsJsonResponse(
                false,
                'Tài khoản không tồn tại.',
                [],
                401
            );
        }


        $conn->beginTransaction();


        foreach (
            $validatedChanges
            as $key
            =>
            $value
        ) {

            saveUserSetting(
                $conn,
                $userId,
                $key,
                $value
            );
        }


        /*
         * Activity log.
         */
        recordSettingsActivity(
            $conn,
            $userId,
            'settings_updated',
            'Người dùng cập nhật cài đặt tài khoản.',
            [
                'keys' =>
                array_keys(
                    $validatedChanges
                ),
            ]
        );


        $conn->commit();


        /*
         * Đồng bộ theme với PHP session.
         */
        if (
            array_key_exists(
                'theme',
                $validatedChanges
            )
        ) {

            $_SESSION['theme'] =
                $validatedChanges['theme'];
        }


        $settings =
            getUserSettings(
                $conn,
                $userId
            );


        sendSettingsJsonResponse(
            true,
            'Cập nhật cài đặt thành công.',
            [
                'settings' =>
                $settings,

                'updated' =>
                array_keys(
                    $validatedChanges
                ),
            ],
            200
        );
    } catch (
        InvalidArgumentException $e
    ) {

        if (
            isset($conn)
            &&
            $conn instanceof PDO
            &&
            $conn->inTransaction()
        ) {
            $conn->rollBack();
        }


        sendSettingsJsonResponse(
            false,
            $e->getMessage(),
            [],
            422
        );
    } catch (
        PDOException $e
    ) {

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
            'handleSettingsUpdate PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể cập nhật cài đặt tài khoản.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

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
            'handleSettingsUpdate: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Có lỗi xảy ra khi cập nhật cài đặt.',
            [],
            500
        );
    }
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
    $userId =
        requireSettingsUserId();


    $input =
        getSettingsJsonInput();


    $defaults =
        settingsDefaults();

    $groups =
        settingsGroups();


    $keysToReset =
        [];


    /*
     * Không có body:
     * reset toàn bộ.
     */
    if (
        empty($input)
    ) {

        $keysToReset =
            array_keys(
                $defaults
            );
    }


    /*
     * Reset group.
     */ elseif (
        isset(
            $input['group']
        )
    ) {

        $group =
            trim(
                (string)(
                    $input['group']
                )
            );


        if (
            !isset(
                $groups[$group]
            )
        ) {

            sendSettingsJsonResponse(
                false,
                'Nhóm cài đặt không tồn tại.',
                [],
                422
            );
        }


        $keysToReset =
            $groups[$group];
    }


    /*
     * Reset single key.
     */ elseif (
        isset(
            $input['key']
        )
    ) {

        $key =
            trim(
                (string)(
                    $input['key']
                )
            );


        if (
            !array_key_exists(
                $key,
                $defaults
            )
        ) {

            sendSettingsJsonResponse(
                false,
                'Cài đặt không tồn tại.',
                [],
                422
            );
        }


        $keysToReset = [
            $key,
        ];
    } else {

        sendSettingsJsonResponse(
            false,
            'Vui lòng chỉ định group hoặc key cần reset.',
            [],
            400
        );
    }


    try {

        $conn =
            getSettingsConnection();


        requireSettingsTable(
            $conn
        );


        $conn->beginTransaction();


        foreach (
            $keysToReset
            as
            $key
        ) {

            deleteUserSetting(
                $conn,
                $userId,
                $key
            );
        }


        recordSettingsActivity(
            $conn,
            $userId,
            'settings_reset',
            'Người dùng khôi phục cài đặt mặc định.',
            [
                'keys' =>
                $keysToReset,
            ]
        );


        $conn->commit();


        /*
         * Theme reset:
         * system
         */
        $settings =
            getUserSettings(
                $conn,
                $userId
            );


        if (
            in_array(
                'theme',
                $keysToReset,
                true
            )
        ) {

            $_SESSION['theme'] =
                $settings['theme'];
        }


        sendSettingsJsonResponse(
            true,
            'Đã khôi phục cài đặt mặc định.',
            [
                'settings' =>
                $settings,

                'reset' =>
                $keysToReset,
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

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
            'handleSettingsReset PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể khôi phục cài đặt.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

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
            'handleSettingsReset: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể khôi phục cài đặt.',
            [],
            500
        );
    }
}


/* ============================================================
 * 22. GET LOGIN SESSIONS
 *
 * GET /api/settings/sessions
 * ============================================================ */

function handleSettingsSessions(): never
{
    $userId =
        requireSettingsUserId();


    try {

        $conn =
            getSettingsConnection();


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
                'user_sessions',
            ]
        );


        $tableExists =
            (int)$stmt->fetchColumn()
            > 0;


        /*
         * Nếu chưa có bảng:
         * trả current PHP session.
         */
        if (
            !$tableExists
        ) {

            sendSettingsJsonResponse(
                true,
                'Lấy phiên đăng nhập thành công.',
                [
                    'sessions' => [
                        [
                            'session_id' =>
                            session_id(),

                            'is_current' =>
                            true,

                            'device_name' =>
                            null,

                            'browser_name' =>
                            null,

                            'operating_system' =>
                            null,

                            'device_type' =>
                            'unknown',

                            'ip_address' =>
                            $_SERVER['REMOTE_ADDR']
                                ?? null,

                            'user_agent' =>
                            $_SERVER['HTTP_USER_AGENT']
                                ?? null,

                            'created_at' =>
                            null,

                            'last_activity_at' =>
                            null,
                        ],
                    ],

                    'total' =>
                    1,

                    'database_tracking' =>
                    false,
                ],
                200
            );
        }


        /*
         * Lấy session records.
         */
        $sessionStmt =
            $conn->prepare(
                '
                SELECT
                    session_id,
                    device_name,
                    browser_name,
                    operating_system,
                    device_type,
                    ip_address,
                    user_agent,
                    last_activity_at,
                    created_at,
                    expires_at,
                    revoked_at
                FROM user_sessions
                WHERE user_id = :user_id
                  AND revoked_at IS NULL
                  AND (
                      expires_at IS NULL
                      OR expires_at > NOW()
                  )
                ORDER BY
                    last_activity_at DESC,
                    created_at DESC
                '
            );


        $sessionStmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );


        $sessions =
            $sessionStmt->fetchAll(
                PDO::FETCH_ASSOC
            );


        /*
         * Không trả session_token_hash.
         */


        sendSettingsJsonResponse(
            true,
            'Lấy phiên đăng nhập thành công.',
            [
                'sessions' =>
                $sessions,

                'total' =>
                count(
                    $sessions
                ),

                'database_tracking' =>
                true,
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

        error_log(
            'handleSettingsSessions PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể lấy thông tin phiên đăng nhập.',
            [],
            500
        );
    }
}


/* ============================================================
 * 23. LOGOUT ALL
 *
 * POST /api/settings/logout-all
 * ============================================================ */

function handleSettingsLogoutAll(): never
{
    $userId =
        requireSettingsUserId();


    try {

        $conn =
            getSettingsConnection();


        /*
         * Nếu có user_sessions:
         * revoke toàn bộ session.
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
                'user_sessions',
            ]
        );


        $hasSessionTable =
            (int)$stmt->fetchColumn()
            > 0;


        if (
            $hasSessionTable
        ) {

            $revoke =
                $conn->prepare(
                    '
                    UPDATE user_sessions
                    SET revoked_at = NOW()
                    WHERE user_id = :user_id
                      AND revoked_at IS NULL
                    '
                );


            $revoke->execute(
                [
                    'user_id' =>
                    $userId,
                ]
            );
        }


        /*
         * Hủy current PHP session.
         */
        recordSettingsActivity(
            $conn,
            $userId,
            'logout_all',
            'Người dùng yêu cầu đăng xuất các phiên đăng nhập.',
            [
                'database_session_tracking' =>
                $hasSessionTable,
            ]
        );


        /*
         * Xóa session.
         */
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


        sendSettingsJsonResponse(
            true,
            'Đã đăng xuất khỏi các phiên hiện có.',
            [
                'database_session_tracking' =>
                $hasSessionTable,
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

        error_log(
            'handleSettingsLogoutAll PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể đăng xuất các phiên.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

        error_log(
            'handleSettingsLogoutAll: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể đăng xuất các phiên.',
            [],
            500
        );
    }
}


/* ============================================================
 * 24. EXPORT DATA
 *
 * POST /api/settings/data/export
 * ============================================================ */

function handleSettingsExportData(): never
{
    $userId =
        requireSettingsUserId();


    try {

        $conn =
            getSettingsConnection();


        /*
         * Profile.
         *
         * KHÔNG export:
         * - password_hash
         * - google_id
         * - reset token
         * - activation hash
         */
        $userStmt =
            $conn->prepare(
                '
                SELECT
                    user_id,
                    first_name,
                    last_name,
                    email,
                    phone_number,
                    role,
                    is_banned,
                    auth_provider,
                    avatar_url,
                    loyalty_coin,
                    membership_tier,
                    created_at
                FROM users
                WHERE user_id = :user_id
                LIMIT 1
                '
            );


        $userStmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );


        $user =
            $userStmt->fetch(
                PDO::FETCH_ASSOC
            );


        if (
            !$user
        ) {

            sendSettingsJsonResponse(
                false,
                'Không tìm thấy tài khoản.',
                [],
                404
            );
        }


        /*
         * Settings.
         */
        $settings = [];


        if (
            settingsTableExists(
                $conn
            )
        ) {

            $settings =
                getUserSettings(
                    $conn,
                    $userId
                );
        }


        /*
         * Export object.
         */
        $export = [

            'export_version' =>
            '1.0',

            'exported_at' =>
            date(
                DATE_ATOM
            ),

            'profile' =>
            $user,

            'settings' =>
            $settings,

            'data_policy' => [
                'sensitive_authentication_data_excluded' =>
                true,
            ],
        ];


        /*
         * Ghi request nếu bảng tồn tại.
         */
        $requestLogged =
            false;


        try {

            $requestStmt =
                $conn->prepare(
                    '
                    SELECT COUNT(*)
                    FROM information_schema.tables
                    WHERE table_schema = DATABASE()
                      AND table_name = :table_name
                    '
                );


            $requestStmt->execute(
                [
                    'table_name' =>
                    'user_data_requests',
                ]
            );


            if (
                (int)$requestStmt->fetchColumn()
                > 0
            ) {

                $requestInsert =
                    $conn->prepare(
                        '
                        INSERT INTO user_data_requests (
                            user_id,
                            request_type,
                            status,
                            request_payload,
                            requested_at
                        )
                        VALUES (
                            :user_id,
                            :request_type,
                            :status,
                            :request_payload,
                            CURRENT_TIMESTAMP
                        )
                        '
                    );


                $requestInsert->execute(
                    [
                        'user_id' =>
                        $userId,

                        'request_type' =>
                        'export',

                        'status' =>
                        'completed',

                        'request_payload' =>
                        json_encode(
                            [
                                'type' =>
                                'profile_and_settings',
                            ],
                            JSON_UNESCAPED_UNICODE
                        ),
                    ]
                );


                $requestLogged =
                    true;
            }
        } catch (
            Throwable $requestError
        ) {

            error_log(
                'Export request log warning: '
                    . $requestError->getMessage()
            );
        }


        recordSettingsActivity(
            $conn,
            $userId,
            'data_export',
            'Người dùng yêu cầu xuất dữ liệu.',
            [
                'request_logged' =>
                $requestLogged,
            ]
        );


        sendSettingsJsonResponse(
            true,
            'Đã tạo dữ liệu xuất tài khoản.',
            [
                'export' =>
                $export,

                'request_logged' =>
                $requestLogged,
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

        error_log(
            'handleSettingsExportData PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể xuất dữ liệu tài khoản.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

        error_log(
            'handleSettingsExportData: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể xuất dữ liệu tài khoản.',
            [],
            500
        );
    }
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
    $userId =
        requireSettingsUserId();


    $input =
        getSettingsJsonInput();


    $type =
        strtolower(
            trim(
                (string)(
                    $input['type']
                    ?? 'all'
                )
            )
        );


    $allowedTypes = [
        'search',
        'view',
        'booking',
        'all',
    ];


    if (
        !in_array(
            $type,
            $allowedTypes,
            true
        )
    ) {

        sendSettingsJsonResponse(
            false,
            'Loại lịch sử không được hỗ trợ.',
            [],
            422
        );
    }


    try {

        $conn =
            getSettingsConnection();


        /*
         * Hiện tại schema ZoSan bạn cung cấp
         * chưa có:
         *
         * search_history
         * viewed_products
         * booking_history riêng
         *
         * nên chưa được phép DELETE giả.
         */


        recordSettingsActivity(
            $conn,
            $userId,
            'delete_history_requested',
            'Người dùng yêu cầu xóa lịch sử.',
            [
                'type' =>
                $type,
            ]
        );


        sendSettingsJsonResponse(
            true,
            'Yêu cầu xóa lịch sử đã được tiếp nhận.',
            [
                'type' =>
                $type,

                'processed' =>
                false,

                'reason' =>
                'Schema hiện tại chưa có bảng lịch sử tương ứng để xóa dữ liệu thật.',
            ],
            200
        );
    } catch (
        Throwable $e
    ) {

        error_log(
            'handleSettingsDeleteHistory: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể xử lý yêu cầu xóa lịch sử.',
            [],
            500
        );
    }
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
    $userId =
        requireSettingsUserId();


    try {

        $conn =
            getSettingsConnection();


        requireSettingsTable(
            $conn
        );


        $conn->beginTransaction();


        $stmt =
            $conn->prepare(
                '
                DELETE FROM user_settings
                WHERE user_id = :user_id
                '
            );


        $stmt->execute(
            [
                'user_id' =>
                $userId,
            ]
        );


        recordSettingsActivity(
            $conn,
            $userId,
            'settings_reset_all',
            'Người dùng khôi phục toàn bộ cài đặt mặc định.'
        );


        $conn->commit();


        $settings =
            settingsDefaults();


        $_SESSION['theme'] =
            $settings['theme'];


        sendSettingsJsonResponse(
            true,
            'Đã khôi phục toàn bộ cài đặt mặc định.',
            [
                'settings' =>
                $settings,
            ],
            200
        );
    } catch (
        PDOException $e
    ) {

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
            'handleSettingsDelete PDO: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể khôi phục cài đặt.',
            [],
            500
        );
    } catch (
        Throwable $e
    ) {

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
            'handleSettingsDelete: '
                . $e->getMessage()
        );


        sendSettingsJsonResponse(
            false,
            'Không thể khôi phục cài đặt.',
            [],
            500
        );
    }
}
