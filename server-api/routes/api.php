<?php
// server-api/routes/api.php

header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Origin: http://localhost");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit();
}

$request_uri = $request ?? ($_GET['url'] ?? '');
$request_uri = rtrim(parse_url($request_uri, PHP_URL_PATH) ?: '', '/');
$method = strtoupper($_SERVER['REQUEST_METHOD']);

class APIRouter {
    private array $routes = [];

    public function add(string $method, string $route, array $handler): void {
        $method = strtoupper($method);
        $route = trim($route, '/');
        $this->routes[$method][$route] = $handler;
    }

    public function dispatch(string $method, string $uri): void {
        $uri = trim(parse_url($uri, PHP_URL_PATH) ?: '', '/');

        // If request arrived as /api/auth/login, strip the /api prefix.
        if (str_starts_with($uri, 'api/')) {
            $uri = substr($uri, 4);
        }

        if (isset($this->routes[$method][$uri])) {
            $this->executeHandler($this->routes[$method][$uri]);
            return;
        }

        foreach ($this->routes as $routeMethod => $routeList) {
            if ($routeMethod !== $method && isset($routeList[$uri])) {
                $this->sendError(405, "Method Not Allowed.");
                return;
            }
        }

        $this->sendError(404, "404 Not Found - Endpoint '{$uri}' không tồn tại trong hệ thống ZoSan.");
    }

    private function executeHandler(array $handler): void {
        $file = __DIR__ . '/../controllers/' . ($handler['file'] ?? '');

        if (!is_file($file)) {
            $this->sendError(500, "Internal Error: Controller file không tồn tại.");
        }

        require_once $file;

        if (isset($handler['func'])) {
            $func = $handler['func'];
            if (!function_exists($func)) {
                $this->sendError(500, "Internal Error: Không tìm thấy hàm '{$func}'.");
            }
            call_user_func($func);
            return;
        }

        if (isset($handler['class'], $handler['method'])) {
            $class = $handler['class'];
            $method = $handler['method'];

            if (!class_exists($class)) {
                $this->sendError(500, "Internal Error: Class '{$class}' không tồn tại.");
            }

            $controller = new $class();

            if (!method_exists($controller, $method)) {
                $this->sendError(500, "Internal Error: Method '{$method}' không tồn tại.");
            }

            $controller->{$method}();
            return;
        }

        $this->sendError(500, "Internal Error: Route configuration không hợp lệ.");
    }

    private function sendError(int $code, string $message): void {
        http_response_code($code);
        echo json_encode([
            "success" => false,
            "message" => $message,
            "data" => []
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }
}

$router = new APIRouter();

/*
 * AUTH
 * Google Login:
 * React -> POST /api/auth/google
 * body: { "credential": "<google id token>" }
 */
$router->add('POST', 'auth/login', [
    'file' => 'auth-controller.php',
    'func' => 'handleLogin'
]);

$router->add('POST', 'auth/register', [
    'file' => 'auth-controller.php',
    'func' => 'handleRegister'
]);

$router->add('POST', 'auth/reset', [
    'file' => 'auth-controller.php',
    'func' => 'handleReset'
]);

$router->add('POST', 'auth/logout', [
    'file' => 'auth-controller.php',
    'func' => 'handleLogout'
]);

$router->add('POST', 'auth/google', [
    'file' => 'auth-controller.php',
    'func' => 'handleGoogleLogin'
]);

/*
 * OTHER MODULES
 */
$router->add('GET', 'courts', [
    'file' => 'BookingController.php',
    'class' => 'BookingController',
    'method' => 'getAvailableCourts'
]);

$router->add('POST', 'iot/unlock', [
    'file' => 'IoTController.php',
    'class' => 'IoTController',
    'method' => 'unlockCourt'
]);

$router->dispatch($method, $request_uri);