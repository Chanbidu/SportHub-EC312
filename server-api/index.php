<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

header(
    'Content-Type: application/json; charset=utf-8'
);

$apiResponseBufferLevel = ob_get_level();
ob_start();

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

    // Preserve the public entry point's explicit ?url=... form as well as
    // Apache rewrite requests, whose REQUEST_URI already contains the route.
    if (($request === 'index.php' || $request === '')
        && isset($_GET['url']) && is_string($_GET['url'])) {
        $request = trim($_GET['url'], '/');
    }

    /*
     * Router duy nhất.
     */
    require_once __DIR__ . '/routes/api.php';

} catch (Throwable $e) {

    // Discard any partial controller output before emitting one JSON document.
    while (ob_get_level() > $apiResponseBufferLevel) {
        ob_end_clean();
    }

    // Avoid logging exception messages or traces, which may contain secrets.
    error_log(sprintf(
        'SportHub API unhandled %s at %s:%d',
        get_class($e),
        basename($e->getFile()),
        $e->getLine()
    ));

    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');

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
