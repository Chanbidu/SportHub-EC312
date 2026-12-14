<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Database Configuration
 * ============================================================
 *
 * MySQL + PDO
 *
 * Docker service:
 *   db
 *
 * Database:
 *   zosan_community
 *
 * Authentication:
 *   PHP Session
 *
 * ============================================================
 */

class Database
{
    /**
     * MySQL host.
     *
     * Trong Docker Compose:
     *
     *   db
     *
     * Không dùng localhost vì localhost bên trong
     * container server-api chính là container hiện tại.
     */
    private string $host;

    /**
     * MySQL port.
     *
     * Docker network mặc định dùng 3306.
     */
    private int $port;

    /**
     * Database name.
     */
    private string $dbName;

    /**
     * MySQL username.
     */
    private string $username;

    /**
     * MySQL password.
     */
    private string $password;

    /**
     * PDO connection.
     */
    public ?PDO $conn = null;


    /* ========================================================
       1. CONSTRUCTOR
       ======================================================== */

    public function __construct()
    {
        /*
         * Ưu tiên ENV của Docker.
         *
         * Fallback giúp development vẫn chạy
         * nếu bạn chưa khai báo biến môi trường.
         */

        $this->host =
            trim(
                (string)(
                    getenv('DB_HOST')
                    ?: 'db'
                )
            );

        $this->port =
            (int)(
                getenv('DB_PORT')
                ?: 3306
            );

        $this->dbName =
            trim(
                (string)(
                    getenv('DB_DATABASE')
                    ?: getenv('DB_NAME')
                    ?: 'zosan_community'
                )
            );

        $this->username =
            trim(
                (string)(
                    getenv('DB_USERNAME')
                    ?: getenv('DB_USER')
                    ?: 'root'
                )
            );

        $this->password =
            (string)(
                getenv('DB_PASSWORD')
                ?: getenv('DB_PASS')
                ?: 'rootpassword'
            );
    }


    /* ========================================================
       2. GET CONNECTION
       ======================================================== */

    public function getConnection(): PDO
    {
        /*
         * Nếu đã có connection và connection vẫn hoạt động,
         * tái sử dụng connection hiện tại.
         */
        if (
            $this->conn instanceof PDO
        ) {
            return $this->conn;
        }


        /*
         * DSN.
         */
        $dsn =
            sprintf(
                'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
                $this->host,
                $this->port,
                $this->dbName
            );


        /*
         * PDO options.
         */
        $options = [

            /*
             * SQL lỗi -> throw PDOException.
             */
            PDO::ATTR_ERRMODE =>
            PDO::ERRMODE_EXCEPTION,


            /*
             * SELECT -> associative array.
             */
            PDO::ATTR_DEFAULT_FETCH_MODE =>
            PDO::FETCH_ASSOC,


            /*
             * Native prepared statements.
             *
             * Quan trọng cho security.
             */
            PDO::ATTR_EMULATE_PREPARES =>
            false,


            /*
             * Không tự stringify mọi giá trị.
             */
            PDO::ATTR_STRINGIFY_FETCHES =>
            false,


            /*
             * Timeout kết nối.
             *
             * Tránh request treo vô thời hạn
             * nếu MySQL không phản hồi.
             */
            PDO::ATTR_TIMEOUT =>
            5,
        ];


        try {

            /*
             * Tạo connection.
             */
            $this->conn =
                new PDO(
                    $dsn,
                    $this->username,
                    $this->password,
                    $options
                );


            /*
             * Đảm bảo timezone/database encoding.
             *
             * MySQL client charset đã nằm trong DSN.
             */
            $this->conn->exec(
                "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
            );


            /*
             * Có thể thay bằng timezone phù hợp
             * nếu hệ thống cần xử lý DATETIME.
             *
             * Hiện tại không ép timezone session
             * để tránh làm thay đổi hành vi database
             * đang có của ZoSan.
             */

            return $this->conn;
        } catch (
            PDOException $exception
        ) {

            /*
             * Log chi tiết cho backend.
             *
             * Không trả password cho client.
             */
            error_log(
                sprintf(
                    'ZoSan Database connection failed: host=%s port=%d database=%s user=%s error=%s',
                    $this->host,
                    $this->port,
                    $this->dbName,
                    $this->username,
                    $exception->getMessage()
                )
            );


            /*
             * JSON response thống nhất.
             */
            if (
                !headers_sent()
            ) {
                http_response_code(
                    500
                );

                header(
                    'Content-Type: application/json; charset=utf-8'
                );
            }


            echo json_encode(
                [
                    'success' =>
                    false,

                    'message' =>
                    'Hệ thống đang gặp sự cố kết nối cơ sở dữ liệu.',

                    'data' =>
                    [],
                ],
                JSON_UNESCAPED_UNICODE
                    |
                    JSON_UNESCAPED_SLASHES
            );


            exit;
        }
    }


    /* ========================================================
       3. TEST CONNECTION
       ======================================================== */

    /**
     * Kiểm tra nhanh database.
     *
     * Dùng được trong health check hoặc debug.
     */
    public function ping(): bool
    {
        try {

            $conn =
                $this->getConnection();

            $stmt =
                $conn->query(
                    'SELECT 1'
                );

            return
                $stmt !== false;
        } catch (
            Throwable $exception
        ) {

            error_log(
                'ZoSan Database ping failed: '
                    . $exception->getMessage()
            );

            return false;
        }
    }


    /* ========================================================
       4. GET DATABASE INFO
       ======================================================== */

    /**
     * Chỉ nên dùng trong development/debug.
     *
     * Không trả password.
     */
    public function getConfig(): array
    {
        return [

            'host' =>
            $this->host,

            'port' =>
            $this->port,

            'database' =>
            $this->dbName,

            'username' =>
            $this->username,
        ];
    }
}
