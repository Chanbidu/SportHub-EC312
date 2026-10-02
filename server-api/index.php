<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

header(
    'Content-Type: application/json; charset=utf-8'
);

try {
    /*
     * URL hiện tại.
     */
    $path = parse_url(
        $_SERVER['REQUEST_URI'] ?? '/',
        PHP_URL_PATH
    );

    /*
     * Bỏ /api/ để lấy route:
     *
     * /api/auth/login
     *       ↓
     * auth/login
     */
    $request = str_replace(
        ['/server/api/', '/api/'],
        '',
        (string) $path
    );

    $request = trim(
        $request,
        '/'
    );

    /*
     * Router duy nhất.
     */
    require_once __DIR__ . '/routes/api.php';

} catch (Throwable $e) {

    http_response_code(500);

    echo json_encode(
        [
            'success' => false,
            'message' => 'Internal server error.',
            'data' => [],
        ],
        JSON_UNESCAPED_UNICODE |
        JSON_UNESCAPED_SLASHES
    );
}