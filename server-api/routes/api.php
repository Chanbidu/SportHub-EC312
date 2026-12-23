<?php

declare(strict_types=1);

/**
 * ============================================================
 * SportHub API Router
 * ============================================================
 *
 * Browser
 *   ↓
 * Nginx :80
 *   ↓
 * /api/*
 *   ↓
 * server-api
 *   ↓
 * routes/api.php
 * ============================================================
 */


/* ============================================================
 * 1. CORS
 * ============================================================ */

/*
 * SportHub hiện chạy chủ yếu qua:
 *
 * http://localhost
 *
 * Khi debug trực tiếp Vite:
 *
 * http://localhost:5173
 *
 * Không dùng wildcard "*" vì hệ thống sử dụng
 * PHP Session + credentials.
 */

$allowedOrigins = [
    'http://localhost',
    'http://localhost:5173',
];

$origin =
    $_SERVER['HTTP_ORIGIN']
    ?? '';

if (
    $origin !== ''
    &&
    in_array(
        $origin,
        $allowedOrigins,
        true
    )
) {

    header(
        "Access-Control-Allow-Origin: {$origin}"
    );

    header(
        'Access-Control-Allow-Credentials: true'
    );

    header(
        'Vary: Origin'
    );
}

header(
    'Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS'
);

header(
    'Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-CSRF-Token'
);

header(
    'Content-Type: application/json; charset=utf-8'
);


/* ============================================================
 * 2. PREFLIGHT
 * ============================================================ */

if (
    ($_SERVER['REQUEST_METHOD'] ?? '')
    === 'OPTIONS'
) {
    http_response_code(204);
    exit;
}


/* ============================================================
 * 3. REQUEST INFORMATION
 * ============================================================ */

/*
 * server-api/index.php hiện tại truyền $request.
 *
 * Fallback:
 * ?url=...
 */
$request_uri =
    $request
    ??
    (
        isset(
            $_GET['url']
        )
        ? rtrim(
            (string)
            $_GET['url'],
            '/'
        )
        : ''
    );

$method =
    strtoupper(
        $_SERVER['REQUEST_METHOD']
            ?? 'GET'
    );


/* ============================================================
 * 4. ROUTER CORE
 * ============================================================ */

class APIRouter
{
    private array $routes = [];


    /**
     * Đăng ký route.
     */
    public function add(
        string $method,
        string $route,
        array $handler
    ): void {

        $method =
            strtoupper(
                $method
            );

        $route =
            trim(
                $route,
                '/'
            );

        $this->routes[$method][$route] =
            $handler;
    }


    /**
     * Dispatch request.
     *
     * Hỗ trợ cả:
     *
     *   /products
     *   /products/{identifier}
     *   /auth/me
     *   /settings
     *
     * Route động dùng cú pháp:
     *   {identifier}
     *
     * Giá trị route động sẽ được đưa vào:
     *   $GLOBALS['route_params']
     *
     * và đồng thời expose:
     *   $GLOBALS['product_identifier']
     * cho product-controller.php.
     */
    public function dispatch(
        string $method,
        string $uri
    ): void {

        /*
         * Loại query string.
         */
        $uri =
            explode(
                '?',
                $uri
            )[0];

        $uri =
            trim(
                $uri,
                '/'
            );

        $method =
            strtoupper(
                $method
            );

        // Run before loading a controller (including auto-executing controllers).
        require_once __DIR__ . '/../middleware/auth.php';
        $independentRoutes = [
            'auth/register', 'auth/login', 'auth/google', 'auth/logout',
            'auth/verify', 'auth/resend-verification', 'auth/reset', 'auth/update-password',
            'auth/forgot-password', 'vnpay/ipn', 'vnpay/return',
            'bookings/vnpay/ipn', 'payments/sepay/webhook',
        ];
        if (!in_array($uri, $independentRoutes, true)) {
            // Same-origin CSRF guard for state-changing browser requests.
            if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
                $fetchSite = strtolower(trim((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '')));
                if ($fetchSite === 'cross-site') {
                    zosanAuthError('Yêu cầu từ nguồn bên ngoài bị từ chối (CSRF).', 403);
                }
                $origin = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
                if ($origin !== '') {
                    $originHost = strtolower((string)(parse_url($origin, PHP_URL_HOST) ?? ''));
                    $serverHost = strtolower((string)(explode(':', (string)($_SERVER['HTTP_HOST'] ?? ''))[0]));
                    $localHosts = ['localhost', '127.0.0.1'];
                    $isSameLocal = in_array($originHost, $localHosts, true) && in_array($serverHost, $localHosts, true);
                    if ($originHost !== '' && $serverHost !== '' && $originHost !== $serverHost && !$isSameLocal) {
                        zosanAuthError('Nguồn gốc yêu cầu không hợp lệ (CSRF).', 403);
                    }
                }
            }
            if (session_status() === PHP_SESSION_NONE) {
                ini_set('session.use_strict_mode', '1');
                ini_set('session.cookie_httponly', '1');
                ini_set('session.cookie_samesite', 'Lax');
                if (!session_start()) {
                    zosanAuthError('Không thể mở phiên đăng nhập.', 500);
                }
            }
            if ($uri === 'admin' || str_starts_with($uri, 'admin/')) {
                requireAdmin();
            } elseif ($uri === 'auth/me' || $uri === 'settings'
                || str_starts_with($uri, 'settings/')
                || isset($_SESSION['user_id']) || isset($_SESSION['auth_user_id'])
                || isset($_SESSION['user'])) {
                // Even older controllers checking only user_id cannot reuse
                // revoked sessions when routed through this dispatcher.
                requireAuth();
            }
        }

        /*
         * Route root.
         */
        $uri =
            $uri === ''
            ? ''
            : $uri;


        /* ======================================================
         * 1. EXACT MATCH
         * ====================================================== */

        if (
            isset(
                $this->routes[$method][$uri]
            )
        ) {

            $GLOBALS['route_params'] = [];

            $this->executeHandler(
                $this->routes[$method][$uri]
            );

            return;
        }


        /* ======================================================
         * 2. DYNAMIC MATCH
         * ====================================================== */

        $matchedDynamicRoute =
            false;

        if (
            isset(
                $this->routes[$method]
            )
        ) {

            foreach (
                $this->routes[$method]
                as
                $registeredRoute
                =>
                $handler
            ) {

                $routePattern =
                    $this->buildRoutePattern(
                        $registeredRoute
                    );

                if (
                    preg_match(
                        $routePattern,
                        $uri,
                        $matches
                    )
                ) {

                    $params = [];

                    if (
                        preg_match_all(
                            '/\{([A-Za-z_][A-Za-z0-9_]*)\}/',
                            $registeredRoute,
                            $paramNames
                        )
                    ) {

                        foreach (
                            $paramNames[1]
                            as
                            $index
                            =>
                            $paramName
                        ) {

                            $params[$paramName] =
                                isset(
                                    $matches[$index + 1]
                                )
                                ? urldecode(
                                    $matches[$index + 1]
                                )
                                : null;
                        }
                    }

                    $GLOBALS['route_params'] =
                        $params;

                    /*
                     * Product controller dùng biến này
                     * để lấy slug/id.
                     */
                    if (
                        isset(
                            $params['identifier']
                        )
                    ) {

                        $GLOBALS['product_identifier'] =
                            $params['identifier'];
                    }

                    $matchedDynamicRoute =
                        true;

                    $this->executeHandler(
                        $handler
                    );

                    return;
                }
            }
        }


        /* ======================================================
         * 3. METHOD NOT ALLOWED
         * ====================================================== */

        foreach (
            $this->routes
            as
            $routeMethod
            =>
            $routeList
        ) {

            if (
                $routeMethod === $method
            ) {
                continue;
            }

            /* Exact route. */
            if (
                isset(
                    $routeList[$uri]
                )
            ) {

                $this->sendError(
                    405,
                    '405 Method Not Allowed - Bạn đang dùng sai HTTP Method cho API này.'
                );
            }

            /* Dynamic route. */
            foreach (
                $routeList
                as
                $registeredRoute
                =>
                $_handler
            ) {

                $routePattern =
                    $this->buildRoutePattern(
                        $registeredRoute
                    );

                if (
                    preg_match(
                        $routePattern,
                        $uri
                    )
                ) {

                    $this->sendError(
                        405,
                        '405 Method Not Allowed - Bạn đang dùng sai HTTP Method cho API này.'
                    );
                }
            }
        }


        /* ======================================================
         * 4. NOT FOUND
         * ====================================================== */

        $this->sendError(
            404,
            "404 Not Found - Endpoint '{$uri}' không tồn tại trong hệ thống SportHub."
        );
    }


    /**
     * Convert route definition to regex.
     *
     * Ví dụ:
     *   products/{identifier}
     *
     * trở thành regex nhận:
     *   products/1
     *   products/adidas-adizero-adios-pro-4
     */
    private function buildRoutePattern(
        string $route
    ): string {

        $segments =
            explode(
                '/',
                trim(
                    $route,
                    '/'
                )
            );

        $parts = [];

        foreach (
            $segments
            as
            $segment
        ) {

            if (
                preg_match(
                    '/^\{[A-Za-z_][A-Za-z0-9_]*\}$/',
                    $segment
                )
            ) {
                $parts[] =
                    '([^/]+)';
            } else {
                $parts[] =
                    preg_quote(
                        $segment,
                        '#'
                    );
            }
        }

        if (
            empty($parts)
        ) {
            return '#^$#';
        }

        return '#^'
            . implode(
                '/',
                $parts
            )
            . '$#';
    }


    /**
     * Execute controller.
     */
    private function executeHandler(
        array $handler
    ): void {

        if (
            empty($handler['file'])
        ) {

            $this->sendError(
                500,
                'Internal Error: Route thiếu controller file.'
            );
        }


        $controllerFile =
            __DIR__
            . '/../controllers/'
            . $handler['file'];


        if (
            !is_file(
                $controllerFile
            )
        ) {

            $this->sendError(
                500,
                "Controller file không tồn tại: {$handler['file']}"
            );
        }


        require_once
            $controllerFile;

        /*
         * Auto controller.
         *
         * Dùng cho controller tự thực thi sau khi require_once,
         * ví dụ product-controller.php hiện tại.
         */
        if (
            isset(
                $handler['auto']
            )
            &&
            $handler['auto'] === true
        ) {
            return;
        }


        /*
         * Procedural Controller.
         *
         * Ví dụ:
         * handleLogin()
         */
        if (
            isset(
                $handler['func']
            )
        ) {

            $function =
                $handler['func'];


            if (
                function_exists(
                    $function
                )
            ) {

                call_user_func(
                    $function
                );

                return;
            }


            $this->sendError(
                500,
                "Internal Error: Không tìm thấy hàm '{$function}' trong {$handler['file']}"
            );
        }


        /*
         * OOP Controller.
         *
         * Ví dụ:
         * BookingController
         */
        if (
            isset(
                $handler['class'],
                $handler['method']
            )
        ) {

            $class =
                $handler['class'];

            $controllerMethod =
                $handler['method'];


            if (
                !class_exists(
                    $class
                )
            ) {

                $this->sendError(
                    500,
                    "Internal Error: Class '{$class}' không tồn tại."
                );
            }


            $controller =
                new $class();


            if (
                !method_exists(
                    $controller,
                    $controllerMethod
                )
            ) {

                $this->sendError(
                    500,
                    "Internal Error: Method '{$controllerMethod}' không tồn tại trong class {$class}"
                );
            }


            $controller->{$controllerMethod}();

            return;
        }


        $this->sendError(
            500,
            'Internal Error: Khai báo cấu hình Route không hợp lệ.'
        );
    }


    /**
     * JSON error.
     */
    private function sendError(
        int $code,
        string $message
    ): never {

        http_response_code(
            $code
        );

        echo json_encode(
            [
                'success' =>
                false,

                'message' =>
                $message,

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


/* ============================================================
 * 5. CREATE ROUTER
 * ============================================================ */

$router =
    new APIRouter();


/* ============================================================
 * 6. AUTH - LOCAL
 * ============================================================ */


/*
 * Đăng ký.
 *
 * POST /api/auth/register
 */
$router->add(
    'POST',
    'auth/register',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleRegister',
    ]
);


/*
 * Login email/password.
 *
 * POST /api/auth/login
 */
$router->add(
    'POST',
    'auth/login',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleLogin',
    ]
);


/*
 * Current user.
 *
 * GET /api/auth/me
 *
 * UserDropdown + Profile sử dụng endpoint này.
 */
$router->add(
    'GET',
    'auth/me',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleCurrentUser',
    ]
);


/*
 * Verify email.
 *
 * POST /api/auth/verify
 */
$router->add(
    'POST',
    'auth/verify',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleVerifyEmail',
    ]
);


/*
 * Resend verification email.
 *
 * POST /api/auth/resend-verification
 */
$router->add(
    'POST',
    'auth/resend-verification',
    [
        'file' => 'auth-controller.php',
        'func' => 'handleResendVerification',
    ]
);


/*
 * Logout.
 *
 * POST /api/auth/logout
 */
$router->add(
    'POST',
    'auth/logout',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleLogout',
    ]
);


/* ============================================================
 * 7. AUTH - GOOGLE
 * ============================================================ */


/*
 * Google Identity Services.
 *
 * POST /api/auth/google
 *
 * Body:
 * {
 *   "credential": "..."
 * }
 */
$router->add(
    'POST',
    'auth/google',
    [
        'file' =>
        'auth-controller.php',

        'func' =>
        'handleGoogleLogin',
    ]
);


/* ============================================================
 * 8. PASSWORD RESET
 * ============================================================ */


/*
 * Forgot password.
 *
 * POST /api/auth/reset
 *
 * Frontend loginModal.jsx hiện tại
 * đang gọi endpoint này.
 */
$router->add(
    'POST',
    'auth/reset',
    [
        'file' =>
        'reset-controller.php',

        'func' =>
        'handleForgotPassword',
    ]
);


/*
 * Update/reset password.
 *
 * POST /api/auth/update-password
 *
 * redirect.jsx hiện tại
 * đang gọi endpoint này.
 */
$router->add(
    'POST',
    'auth/update-password',
    [
        'file' =>
        'reset-controller.php',

        'func' =>
        'handleUpdatePassword',
    ]
);


/*
 * Alias rõ nghĩa hơn.
 *
 * POST /api/auth/forgot-password
 */
$router->add(
    'POST',
    'auth/forgot-password',
    [
        'file' =>
        'reset-controller.php',

        'func' =>
        'handleForgotPasswordRequest',
    ]
);


/* ============================================================
 * 9. PRODUCTS / E-COMMERCE
 * ============================================================ */

/*
 * GET /api/products
 *
 * Danh sách sản phẩm.
 *
 * Hỗ trợ:
 *   - search
 *   - category
 *   - brand
 *   - min_price
 *   - max_price
 *   - sort
 *   - page
 *   - limit
 *   - language
 */
$router->add(
    'GET',
    'products',
    [
        'file' => 'product-controller.php',
        'auto' => true,
    ]
);

$router->add('GET', 'products/filters', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'productFilters',
]);

$router->add('GET', 'products/{identifier}/reviews', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'listProductReviews',
]);

$router->add('POST', 'products/{identifier}/reviews', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'createProductReview',
]);

$router->add('GET', 'shipping-methods', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'shippingMethods',
]);

$router->add('GET', 'coupons/available', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'availableCoupons',
]);

$router->add('GET', 'addresses', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'listAddresses',
]);

$router->add('POST', 'addresses', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'createAddress',
]);

$router->add('DELETE', 'addresses/{identifier}', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'deleteAddress',
]);


/*
 * GET /api/products/{identifier}
 *
 * identifier có thể là:
 *   - product_id
 *   - product_slug
 *
 * Ví dụ:
 *   /api/products/1
 *   /api/products/adidas-adizero-adios-pro-4
 */
$router->add(
    'GET',
    'products/{identifier}',
    [
        'file' => 'product-controller.php',
        'auto' => true,
    ]
);


/* ============================================================
 * 10. BOOKING
 * ============================================================ */


/*
 * GET /api/courts
 */
$router->add(
    'GET',
    'courts',
    [
        'file' =>
        'BookingController.php',

        'class' =>
        'BookingController',

        'method' =>
        'getAvailableCourts',
    ]
);

$router->add('GET', 'courts/areas', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getAreas',
]);

$router->add('GET', 'courts/{identifier}', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getCourtDetails',
]);

$router->add('GET', 'courts/{identifier}/slots', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getCourtSlots',
]);

$router->add('GET', 'courts/{identifier}/quote', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getCourtQuote',
]);

$router->add('GET', 'bookings/csrf', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'csrf',
]);

$router->add('GET', 'bookings/vnpay/ipn', [
    'file' => 'BookingVnpayController.php', 'class' => 'BookingVnpayController', 'method' => 'ipn',
]);

$router->add('GET', 'bookings/vnpay/return', [
    'file' => 'BookingVnpayController.php', 'class' => 'BookingVnpayController', 'method' => 'browserReturn',
]);

$router->add('POST', 'bookings', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'createBooking',
]);

$router->add('GET', 'bookings/mine', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getMyBookings',
]);

$router->add('GET', 'bookings/{identifier}/payment', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getBookingPaymentStatus',
]);

$router->add('POST', 'bookings/{identifier}/cancel', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'cancelBooking',
]);

$router->add('GET', 'owner/courts', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getOwnerCourts',
]);

$router->add('PUT', 'owner/courts/{identifier}', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'updateOwnerCourt',
]);

$router->add('PUT', 'owner/courts/{identifier}/hours', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'updateOwnerHours',
]);

$router->add('GET', 'owner/bookings', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getOwnerBookings',
]);

$router->add('PATCH', 'owner/bookings/{identifier}/status', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'updateOwnerBookingStatus',
]);

$router->add('POST', 'owner/bookings/{identifier}/collect-cash', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'collectOwnerBookingCash',
]);

$router->add('GET', 'owner/courts/{identifier}/pricing', [
    'file' => 'CourtPricingController.php', 'class' => 'CourtPricingController', 'method' => 'show',
]);
$router->add('PUT', 'owner/courts/{identifier}/pricing', [
    'file' => 'CourtPricingController.php', 'class' => 'CourtPricingController', 'method' => 'update',
]);
$router->add('GET', 'admin/courts/{identifier}/pricing', [
    'file' => 'CourtPricingController.php', 'class' => 'CourtPricingController', 'method' => 'show',
]);
$router->add('PUT', 'admin/courts/{identifier}/pricing', [
    'file' => 'CourtPricingController.php', 'class' => 'CourtPricingController', 'method' => 'update',
]);

$router->add('POST', 'payments/sepay/webhook', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'sepayWebhook',
]);

$router->add('GET', 'admin/booking-payments', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'getAdminPayments',
]);

// ===== ADMIN COURTS =====

$router->add('GET', 'admin/courts/csrf', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'csrf',
]);

$router->add('GET', 'admin/courts/owners', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'owners',
]);

$router->add('GET', 'admin/courts', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'index',
]);

$router->add('POST', 'admin/courts', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'store',
]);

$router->add('GET', 'admin/courts/{identifier}', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'show',
]);

$router->add('PUT', 'admin/courts/{identifier}', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'update',
]);

$router->add('PUT', 'admin/courts/{identifier}/owner', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'assignOwner',
]);

$router->add('PATCH', 'admin/courts/{identifier}/status', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'updateStatus',
]);

$router->add('PUT', 'admin/courts/{identifier}/hours', [
    'file' => 'AdminCourtController.php',
    'class' => 'AdminCourtController',
    'method' => 'updateHours',
]);

$router->add('POST', 'admin/booking-payments/{identifier}/retry-email', [
    'file' => 'BookingController.php', 'class' => 'BookingController', 'method' => 'retryReceiptEmail',
]);


/* ============================================================
 * PROFILE
 * ============================================================ */

$router->add(
    'GET',
    'profile/me',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileMe',
    ]
);

$router->add(
    'PUT',
    'profile',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileUpdateName',
    ]
);

$router->add(
    'POST',
    'profile/change-password',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileChangePassword',
    ]
);

$router->add(
    'POST',
    'profile/avatar',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileAvatar',
    ]
);

/*
 * Lấy file avatar.
 *
 * GET /api/profile/avatar-file?file=...
 */
$router->add(
    'GET',
    'profile/avatar-file',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileAvatarFile',
    ]
);

$router->add(
    'POST',
    'profile/delete',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileDeleteAccount',
    ]
);

$router->add(
    'DELETE',
    'profile/delete',
    [
        'file' =>
        'profile-controller.php',

        'func' =>
        'handleProfileDeleteAccount',
    ]
);

/* ============================================================
 * SETTINGS
 * ============================================================ */

$router->add('GET', 'profile/google/link-options', ['file'=>'AccountGoogleController.php','class'=>'AccountGoogleController','method'=>'options']);
$router->add('POST', 'profile/google/link', ['file'=>'AccountGoogleController.php','class'=>'AccountGoogleController','method'=>'link']);

$router->add(
    'GET',
    'settings',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsGet',
    ]
);

$router->add(
    'PUT',
    'settings',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsUpdate',
    ]
);

$router->add(
    'PATCH',
    'settings',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsUpdate',
    ]
);

$router->add(
    'DELETE',
    'settings',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsDelete',
    ]
);

$router->add(
    'POST',
    'settings/reset',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsReset',
    ]
);

$router->add(
    'GET',
    'settings/sessions',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsSessions',
    ]
);

$router->add(
    'POST',
    'settings/logout-all',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsLogoutAll',
    ]
);

$router->add(
    'POST',
    'settings/data/export',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsExportData',
    ]
);

$router->add(
    'POST',
    'settings/data/delete-history',
    [
        'file' => 'settings-controller.php',
        'func' => 'handleSettingsDeleteHistory',
    ]
);
$router->add(
    'GET',
    'cart',
    [
        'file' => 'cart-controller.php',
        'func' => 'handleCartController',
    ]
);

$router->add(
    'POST',
    'cart/items',
    [
        'file' => 'cart-controller.php',
        'func' => 'handleCartController',
    ]
);

$router->add(
    'PATCH',
    'cart/items/{identifier}',
    [
        'file' => 'cart-controller.php',
        'func' => 'handleCartController',
    ]
);

$router->add(
    'DELETE',
    'cart/items/{identifier}',
    [
        'file' => 'cart-controller.php',
        'func' => 'handleCartController',
    ]
);

$router->add(
    'DELETE',
    'cart',
    [
        'file' => 'cart-controller.php',
        'func' => 'handleCartController',
    ]
);
$router->add(
    'POST',
    'chat',
    [
        'file' => 'chat-controller.php',
        'func' => 'handleChat',
    ]
);
/* ============================================================
 * DISPATCH
 * ============================================================ */

$router->add('POST', 'checkout', [
    'file' => 'PaymentController.php',
    'func' => 'checkout',
]);

$router->add('GET', 'vnpay/ipn', [
    'file' => 'BookingVnpayController.php',
    'func' => 'courtAwareVnpayIpn',
]);

$router->add('GET', 'vnpay/return', [
    'file' => 'PaymentController.php',
    'func' => 'ipn',
]);


/* ============================================================
 * ORDERS
 * ============================================================ */

/*
 * POST /api/coupons/validate
 * Validate a product checkout coupon before order submission.
 */
$router->add('POST', 'coupons/validate', [
    'file' => 'OrderController.php',
    'func' => 'validateCoupon',
]);

/*
 * POST /api/orders
 * Đặt mua – tạo đơn hàng từ giỏ hàng
 */
$router->add('POST', 'orders', [
    'file' => 'OrderController.php',
    'func' => 'placeOrder',
]);

/*
 * GET /api/orders
 * Danh sách đơn hàng của user hiện tại
 */
$router->add('GET', 'orders', [
    'file' => 'OrderController.php',
    'func' => 'getOrders',
]);

/*
 * GET /api/orders/track
 * Tra cứu đơn hàng công khai bằng Mã đơn + SĐT (FPT Shop / ShopVNB style)
 */
$router->add('GET', 'orders/track', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'trackOrder',
]);

/*
 * GET/POST /api/orders/{identifier}/return-request(s)
 * Yêu cầu đổi trả / bảo hành sau mua
 */
$router->add('GET', 'orders/{identifier}/return-requests', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'listReturnRequests',
]);
$router->add('POST', 'orders/{identifier}/return-request', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'createReturnRequest',
]);
$router->add('PATCH', 'return-requests/{identifier}', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'resubmitReturnRequest',
]);
$router->add('POST', 'return-requests/{identifier}/confirm', [
    'file' => 'EcommerceFeatureController.php',
    'class' => 'EcommerceFeatureController',
    'method' => 'confirmReturnRefund',
]);

/*
 * GET /api/orders/{identifier}
 * Chi tiết đơn hàng
 */
$router->add('GET', 'orders/{identifier}', [
    'file' => 'OrderController.php',
    'func' => 'getOrderDetail',
]);

/*
 * POST /api/orders/{identifier}/cancel
 * Hủy đơn hàng
 */
$router->add('POST', 'orders/{identifier}/cancel', [
    'file' => 'OrderController.php',
    'func' => 'cancelOrder',
]);

/*
 * POST /api/orders/{identifier}/confirm-payment
 * Xác nhận thanh toán QR / cập nhật doanh thu
 */
$router->add('POST', 'orders/{identifier}/confirm-payment', [
    'file' => 'OrderController.php',
    'func' => 'confirmOrderPayment',
]);

/*
 * POST /api/orders/{identifier}/pay
 * Alias xác nhận thanh toán đơn hàng
 */
$router->add('POST', 'orders/{identifier}/pay', [
    'file' => 'OrderController.php',
    'func' => 'confirmOrderPayment',
]);

// ===== ADMIN COUPONS =====

$router->add('GET', 'admin/coupons/csrf', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'csrf',
]);

$router->add('GET', 'admin/coupons', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'index',
]);

$router->add('POST', 'admin/coupons', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'store',
]);

$router->add('GET', 'admin/coupons/{identifier}', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'show',
]);

$router->add('PUT', 'admin/coupons/{identifier}', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'update',
]);

$router->add('PATCH', 'admin/coupons/{identifier}/status', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'updateStatus',
]);

$router->add('DELETE', 'admin/coupons/{identifier}', [
    'file' => 'AdminCouponController.php',
    'class' => 'AdminCouponController',
    'method' => 'delete',
]);
 
/* ============================================================
 * 12. ADMIN
 * ============================================================ */

/*
 * GET /api/admin/products
 * Lấy danh sách sản phẩm cho trang Dashboard
 */
$router->add(
    'GET',
    'admin/products',
    [
        'file' => 'AdminProductController.php',
        'class' => 'AdminProductController',
        'method' => 'index',
    ]
);
/*
 * GET /api/admin/dashboard
 * Lấy dữ liệu thống kê tổng quan
 */
$router->add(
    'GET',
    'admin/dashboard',
    [
        'file' => 'AdminDashboardController.php',
        'class' => 'AdminDashboardController',
        'method' => 'index',
    ]
);

// --- ADMIN ORDERS ---
$router->add('GET', 'admin/orders/csrf', [
    'file' => 'AdminOrderController.php', 'class' => 'AdminOrderController', 'method' => 'csrf'
]);
$router->add('GET', 'admin/orders', [
    'file' => 'AdminOrderController.php', 'class' => 'AdminOrderController', 'method' => 'index'
]);
$router->add('GET', 'admin/orders/{identifier}', [
    'file' => 'AdminOrderController.php', 'class' => 'AdminOrderController', 'method' => 'show'
]);
$router->add('PATCH', 'admin/orders/{identifier}/status', [
    'file' => 'AdminOrderController.php', 'class' => 'AdminOrderController', 'method' => 'updateStatus'
]);
$router->add('POST', 'admin/orders/{identifier}/confirm-payment', [
    'file' => 'AdminOrderController.php', 'class' => 'AdminOrderController', 'method' => 'confirmPayment'
]);

// --- ADMIN RETURNS ---
$router->add('GET', 'admin/returns/csrf', [
    'file' => 'AdminReturnController.php', 'class' => 'AdminReturnController', 'method' => 'csrf'
]);
$router->add('GET', 'admin/returns', [
    'file' => 'AdminReturnController.php', 'class' => 'AdminReturnController', 'method' => 'index'
]);
$router->add('GET', 'admin/returns/{identifier}', [
    'file' => 'AdminReturnController.php', 'class' => 'AdminReturnController', 'method' => 'show'
]);
$router->add('PATCH', 'admin/returns/{identifier}/status', [
    'file' => 'AdminReturnController.php', 'class' => 'AdminReturnController', 'method' => 'updateStatus'
]);
$router->add('POST', 'admin/returns/{identifier}/resolve-dispute', [
    'file' => 'AdminReturnController.php', 'class' => 'AdminReturnController', 'method' => 'resolveDispute'
]);

// ADMIN CUSTOMERS
$router->add('GET', 'admin/customers/csrf', [
    'file' => 'AdminCustomerController.php',
    'class' => 'AdminCustomerController',
    'method' => 'csrf',
]);

$router->add('GET', 'admin/customers', [
    'file' => 'AdminCustomerController.php',
    'class' => 'AdminCustomerController',
    'method' => 'index',
]);

$router->add('GET', 'admin/customers/{identifier}', [
    'file' => 'AdminCustomerController.php',
    'class' => 'AdminCustomerController',
    'method' => 'show',
]);

$router->add('PATCH', 'admin/customers/{identifier}/status', [
    'file' => 'AdminCustomerController.php',
    'class' => 'AdminCustomerController',
    'method' => 'updateStatus',
]);
// Booking finance: separate from schedule, product payments and refund liabilities.
$router->add('GET', 'admin/dashboard/cash-flow', ['file'=>'AdminDashboardController.php','class'=>'AdminDashboardController','method'=>'cashFlow']);
$router->add('GET', 'bookings/{identifier}/finance', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'showOwn']);
$router->add('POST', 'bookings/{identifier}/refund-request', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'submitOwnRefundRequest']);
$router->add('POST', 'bookings/{identifier}/refund-confirm', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'confirmOwnRefundReceipt']);
$router->add('GET', 'admin/bookings/{identifier}/finance', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'show']);
$router->add('POST', 'admin/bookings/{identifier}/collect-cash', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'collectCash']);
$router->add('POST', 'admin/bookings/{identifier}/cancel', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'cancel']);
$router->add('POST', 'admin/bookings/{identifier}/refund', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'refund']);
$router->add('POST', 'admin/bookings/{identifier}/refund-review', ['file'=>'AdminBookingFinanceController.php','class'=>'AdminBookingFinanceController','method'=>'reviewRefundRequest']);

// ===== ADMIN BOOKINGS =====

$router->add('GET', 'admin/bookings/csrf', [
    'file' => 'AdminBookingController.php',
    'class' => 'AdminBookingController',
    'method' => 'csrf',
]);

$router->add('GET', 'admin/bookings', [
    'file' => 'AdminBookingController.php',
    'class' => 'AdminBookingController',
    'method' => 'index',
]);

$router->add('GET', 'admin/bookings/{identifier}', [
    'file' => 'AdminBookingController.php',
    'class' => 'AdminBookingController',
    'method' => 'show',
]);

$router->add('PATCH', 'admin/bookings/{identifier}/status', [
    'file' => 'AdminBookingController.php',
    'class' => 'AdminBookingController',
    'method' => 'updateStatus',
]);
/* ============================================================
 * DISPATCH
 * ============================================================ */

$router->add('GET', 'admin/products/metadata', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'metadata']);
$router->add('GET', 'admin/products/import/csrf', ['file' => 'AdminProductImportController.php', 'class' => 'AdminProductImportController', 'method' => 'csrf']);
$router->add('GET', 'admin/products/import/template', ['file' => 'AdminProductImportController.php', 'class' => 'AdminProductImportController', 'method' => 'template']);
$router->add('POST', 'admin/products/import/preview', ['file' => 'AdminProductImportController.php', 'class' => 'AdminProductImportController', 'method' => 'preview']);
$router->add('POST', 'admin/products/import/commit', ['file' => 'AdminProductImportController.php', 'class' => 'AdminProductImportController', 'method' => 'commit']);
$router->add('POST', 'admin/products/import/discard', ['file' => 'AdminProductImportController.php', 'class' => 'AdminProductImportController', 'method' => 'discard']);
$router->add('GET', 'admin/products/{identifier}', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'show']);
$router->add('POST', 'admin/products', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'store']);
$router->add('PUT', 'admin/products/{identifier}', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'update']);
$router->add('DELETE', 'admin/products/{identifier}', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'destroy']);
$router->add('POST', 'admin/products/{identifier}/restore', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'restore']);
$router->add('POST', 'admin/products/{identifier}/stock', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'adjustStock']);
$router->add('POST', 'admin/products/{identifier}/variants', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'createVariant']);
$router->add('PATCH', 'admin/products/{identifier}/variants/{variantId}', ['file' => 'AdminProductController.php', 'class' => 'AdminProductController', 'method' => 'updateVariant']);
$router->add('GET', 'checkout/payment-options', ['file' => 'OrderController.php', 'func' => 'getCheckoutPaymentOptions']);

// COMMUNITY
// ============================================================

$router->add(
    'GET',
    'community/categories',
    [
        'file' => 'CommunityController.php',
        'class' => 'CommunityController',
        'method' => 'categories',
    ]
);

$router->add(
    'GET',
    'community/posts',
    [
        'file' => 'CommunityController.php',
        'class' => 'CommunityController',
        'method' => 'index',
    ]
);

$router->add(
    'GET',
    'community/posts/{id}',
    [
        'file' => 'CommunityController.php',
        'class' => 'CommunityController',
        'method' => 'show',
    ]
);
// ============================================================
// ADMIN COMMUNITY
// ============================================================

$router->add(
    'GET',
    'admin/community/csrf',
    [
        'file' => 'AdminCommunityController.php',
        'class' => 'AdminCommunityController',
        'method' => 'csrf',
    ]
);

$router->add(
    'GET',
    'admin/community/posts',
    [
        'file' => 'AdminCommunityController.php',
        'class' => 'AdminCommunityController',
        'method' => 'index',
    ]
);

$router->add(
    'PUT',
    'admin/community/posts/{id}/status',
    [
        'file' => 'AdminCommunityController.php',
        'class' => 'AdminCommunityController',
        'method' => 'updateStatus',
    ]
);

$router->add(
    'DELETE',
    'admin/community/posts/{id}',
    [
        'file' => 'AdminCommunityController.php',
        'class' => 'AdminCommunityController',
        'method' => 'destroy',
    ]
);
// COMMUNITY: USER ACTIONS

$router->add(
    'GET',
    'community/csrf',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'csrf',
    ]
);

$router->add(
    'POST',
    'community/posts',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'store',
    ]
);

$router->add(
    'GET',
    'community/my-posts',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'mine',
    ]
);
$router->add(
    'GET',
    'community/my-posts/{id}',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'edit',
    ]
);

$router->add(
    'PUT',
    'community/posts/{id}',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'update',
    ]
);

$router->add(
    'DELETE',
    'community/posts/{id}',
    [
        'file' => 'CommunityAuthorController.php',
        'class' => 'CommunityAuthorController',
        'method' => 'destroy',
    ]
);
// COMMUNITY: LIKES

$router->add(
    'GET',
    'community/posts/{id}/likes',
    [
        'file' => 'CommunityLikeController.php',
        'class' => 'CommunityLikeController',
        'method' => 'show',
    ]
);

$router->add(
    'PUT',
    'community/posts/{id}/like',
    [
        'file' => 'CommunityLikeController.php',
        'class' => 'CommunityLikeController',
        'method' => 'like',
    ]
);

$router->add(
    'DELETE',
    'community/posts/{id}/like',
    [
        'file' => 'CommunityLikeController.php',
        'class' => 'CommunityLikeController',
        'method' => 'unlike',
    ]
);
// COMMUNITY: COMMENTS

$router->add(
    'GET',
    'community/posts/{id}/comments',
    [
        'file' => 'CommunityCommentController.php',
        'class' => 'CommunityCommentController',
        'method' => 'index',
    ]
);

$router->add(
    'POST',
    'community/posts/{id}/comments',
    [
        'file' => 'CommunityCommentController.php',
        'class' => 'CommunityCommentController',
        'method' => 'store',
    ]
);

$router->add(
    'PUT',
    'community/comments/{id}',
    [
        'file' => 'CommunityCommentController.php',
        'class' => 'CommunityCommentController',
        'method' => 'update',
    ]
);

$router->add(
    'DELETE',
    'community/comments/{id}',
    [
        'file' => 'CommunityCommentController.php',
        'class' => 'CommunityCommentController',
        'method' => 'destroy',
    ]
);
$router->add('POST', 'community/images', [
    'file' => 'CommunityUploadController.php',
    'class' => 'CommunityUploadController',
    'method' => 'upload',
]);

/* ============================================================
 * IN-APP NOTIFICATIONS
 * ============================================================ */

$router->add('GET', 'notifications', [
    'file' => 'NotificationController.php',
    'class' => 'NotificationController',
    'method' => 'index',
]);

$router->add('GET', 'notifications/unread-count', [
    'file' => 'NotificationController.php',
    'class' => 'NotificationController',
    'method' => 'unreadCount',
]);

$router->add('POST', 'notifications/read-all', [
    'file' => 'NotificationController.php',
    'class' => 'NotificationController',
    'method' => 'markAllRead',
]);

$router->add('PATCH', 'notifications/{identifier}/read', [
    'file' => 'NotificationController.php',
    'class' => 'NotificationController',
    'method' => 'markRead',
]);

$router->add('DELETE', 'notifications/{identifier}', [
    'file' => 'NotificationController.php',
    'class' => 'NotificationController',
    'method' => 'delete',
]);

$router->dispatch(
    $method,
    $request_uri
);
