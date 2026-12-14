<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan Cart Controller
 * ============================================================
 *
 * File:
 *   server-api/controllers/cart-controller.php
 *
 * API:
 *
 *   GET    /api/cart
 *   POST   /api/cart/items
 *   PATCH  /api/cart/items/{cart_item_id}
 *   DELETE /api/cart/items/{cart_item_id}
 *
 * Request examples:
 *
 *   POST /api/cart/items
 *   {
 *     "variant_id": 1,
 *     "quantity": 2
 *   }
 *
 *   PATCH /api/cart/items/1
 *   {
 *     "quantity": 3
 *   }
 *
 *   DELETE /api/cart/items/1
 *
 * ============================================================
 *
 * DATABASE USED:
 *
 *   carts
 *   cart_items
 *   products
 *   product_variants
 *   product_images
 *   product_translations
 *   brands
 *   categories
 *   variant_inventories
 *   inventory_locations
 *
 * ============================================================
 *
 * AUTH:
 *
 * The project uses PHP Session + credentials: "include".
 *
 * This controller supports the common session shapes:
 *
 *   $_SESSION['user_id']
 *   $_SESSION['auth_user_id']
 *   $_SESSION['user']['user_id']
 *
 * ============================================================
 */


/* ============================================================
 * 1. RESPONSE HEADERS
 * ============================================================ */

header(
    'Content-Type: application/json; charset=utf-8'
);

header(
    'Cache-Control: no-store, no-cache, must-revalidate, max-age=0'
);

header(
    'Pragma: no-cache'
);


/* ============================================================
 * 2. SESSION
 * ============================================================ */

if (
    session_status() !== PHP_SESSION_ACTIVE
) {
    session_start();
}


/* ============================================================
 * 3. DATABASE CONNECTION
 * ============================================================ */

/**
 * Create PDO connection from environment variables.
 *
 * Docker Compose currently provides:
 *
 *   MySQL host:
 *     db
 *
 *   Database:
 *     zosan_community
 *
 *   Root password:
 *     rootpassword
 *
 * The environment names are flexible so the controller
 * can also work when you later introduce DB_USERNAME
 * / DB_PASSWORD in .env.
 */
function cartDatabase(): PDO
{
    static $pdo = null;

    if (
        $pdo instanceof PDO
    ) {
        return $pdo;
    }


    $host =
    getenv('DB_HOST')
    ?: 'db';

$port =
    getenv('DB_PORT')
    ?: '3306';

$database =
    getenv('DB_DATABASE')
    ?: getenv('DB_NAME')
    ?: getenv('MYSQL_DATABASE')
    ?: 'zosan_community';

$username =
    getenv('DB_USERNAME')
    ?: getenv('DB_USER')
    ?: getenv('MYSQL_USER')
    ?: 'root';

$password =
    getenv('DB_PASSWORD')
    ?: getenv('DB_PASS')
    ?: getenv('MYSQL_ROOT_PASSWORD')
    ?: 'rootpassword';

    $dsn =
        "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4";


    try {
        $pdo = new PDO(
            $dsn,
            (string) $username,
            (string) $password,
            [
                PDO::ATTR_ERRMODE =>
                PDO::ERRMODE_EXCEPTION,

                PDO::ATTR_DEFAULT_FETCH_MODE =>
                PDO::FETCH_ASSOC,

                PDO::ATTR_EMULATE_PREPARES =>
                false,

                PDO::ATTR_STRINGIFY_FETCHES =>
                false,
            ]
        );

        return $pdo;
    } catch (
        Throwable $error
    ) {
        error_log('[ZoSan Cart DB] ' . $error->getMessage());
        cartJsonError(
            500,
            'Không thể kết nối cơ sở dữ liệu.'
        );
    }
}


/* ============================================================
 * 4. JSON HELPERS
 * ============================================================ */

/**
 * Send a JSON response and stop execution.
 */
function cartJsonResponse(
    bool $success,
    string $message,
    mixed $data = null,
    int $statusCode = 200
): never {
    http_response_code(
        $statusCode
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
        JSON_UNESCAPED_UNICODE |
            JSON_UNESCAPED_SLASHES |
            JSON_PRESERVE_ZERO_FRACTION
    );

    exit;
}


/**
 * Send an error response.
 *
 * Internal details are deliberately not exposed to the browser
 * except when APP_DEBUG is enabled.
 */
function cartJsonError(
    int $statusCode,
    string $message,
    array $debug = []
): never {
    $payload = null;

    $appDebug =
        filter_var(
            $_ENV['APP_DEBUG']
                ??
                getenv('APP_DEBUG')
                ??
                false,
            FILTER_VALIDATE_BOOL
        );

    if (
        $appDebug &&
        !empty($debug)
    ) {
        $payload = [
            'debug' =>
            $debug,
        ];
    }

    cartJsonResponse(
        false,
        $message,
        $payload,
        $statusCode
    );
}


/* ============================================================
 * 5. REQUEST HELPERS
 * ============================================================ */

/**
 * Read JSON request body.
 */
function cartReadJsonBody(): array
{
    $raw =
        file_get_contents(
            'php://input'
        );

    if (
        $raw === false ||
        trim($raw) === ''
    ) {
        return [];
    }

    $decoded =
        json_decode(
            $raw,
            true
        );

    if (
        !is_array($decoded)
    ) {
        cartJsonError(
            400,
            'Request body phải là JSON object hợp lệ.'
        );
    }

    return $decoded;
}


/**
 * Return current request method.
 */
function cartRequestMethod(): string
{
    return strtoupper(
        $_SERVER['REQUEST_METHOD']
            ??
            'GET'
    );
}


/**
 * Get current request URI/path.
 */
function cartRequestPath(): string
{
    $path =
        parse_url(
            $_SERVER['REQUEST_URI']
                ??
                '',
            PHP_URL_PATH
        );

    if (
        !is_string($path)
    ) {
        $path = '';
    }

    return rtrim(
        $path,
        '/'
    );
}


/**
 * Try to extract cart_item_id from:
 *
 *   /api/cart/items/123
 *
 * It also supports a query string:
 *
 *   /api/cart/items?cart_item_id=123
 */
function cartExtractItemId(): ?int
{
    if (
        isset(
            $_GET['cart_item_id']
        )
    ) {
        $value =
            filter_var(
                $_GET['cart_item_id'],
                FILTER_VALIDATE_INT,
                [
                    'options' => [
                        'min_range' => 1,
                    ],
                ]
            );

        if (
            $value !== false
        ) {
            return $value;
        }
    }


    $path =
        cartRequestPath();

    if (
        $path === ''
    ) {
        return null;
    }


    /*
     * Supported:
     *
     * /api/cart/items/123
     * /cart/items/123
     */
    if (
        preg_match(
            '#/cart/items/([0-9]+)$#',
            $path,
            $matches
        )
    ) {
        $value =
            (int)
            $matches[1];

        return $value > 0
            ? $value
            : null;
    }

    return null;
}


/**
 * Current user id from PHP session.
 */
function cartCurrentUserId(): ?int
{
    $candidates = [
        $_SESSION['user_id']
            ?? null,

        $_SESSION['auth_user_id']
            ?? null,

        $_SESSION['user']['user_id']
            ?? null,

        $_SESSION['user']['id']
            ?? null,
    ];


    foreach (
        $candidates
        as $candidate
    ) {
        if (
            $candidate === null ||
            $candidate === ''
        ) {
            continue;
        }

        $value =
            filter_var(
                $candidate,
                FILTER_VALIDATE_INT,
                [
                    'options' => [
                        'min_range' => 1,
                    ],
                ]
            );

        if (
            $value !== false
        ) {
            return (int) $value;
        }
    }

    return null;
}


/**
 * Require authenticated user.
 */
function cartRequireUserId(): int
{
    $userId =
        cartCurrentUserId();

    if (
        $userId === null
    ) {
        cartJsonError(
            401,
            'Bạn cần đăng nhập để sử dụng giỏ hàng.'
        );
    }

    return $userId;
}


/* ============================================================
 * 6. VALIDATION HELPERS
 * ============================================================ */

function cartValidatePositiveInt(
    mixed $value,
    string $field,
    int $max = 1000000
): int {
    if (
        $value === null ||
        $value === ''
    ) {
        cartJsonError(
            422,
            "Trường '{$field}' là bắt buộc."
        );
    }

    if (
        is_string($value) &&
        !preg_match(
            '/^\d+$/',
            trim($value)
        )
    ) {
        cartJsonError(
            422,
            "Trường '{$field}' phải là số nguyên dương."
        );
    }

    $number =
        filter_var(
            $value,
            FILTER_VALIDATE_INT,
            [
                'options' => [
                    'min_range' => 1,
                    'max_range' => $max,
                ],
            ]
        );

    if (
        $number === false
    ) {
        cartJsonError(
            422,
            "Trường '{$field}' không hợp lệ."
        );
    }

    return (int) $number;
}


/**
 * Normalise a database number for JSON.
 */
function cartMoney(
    mixed $value
): float {
    return round(
        (float)
        $value,
        2
    );
}


/* ============================================================
 * 7. CART ROW
 * ============================================================ */

/**
 * Find an active cart for a user.
 *
 * If none exists and $create = true,
 * create one.
 */
function cartGetOrCreate(
    PDO $pdo,
    int $userId,
    bool $create = true
): ?array {
    $select =
        $pdo->prepare(
            "
            SELECT
                cart_id,
                user_id,
                status,
                currency,
                created_at,
                updated_at
            FROM carts
            WHERE user_id = :user_id
              AND status = 'active'
            ORDER BY cart_id DESC
            LIMIT 1
            "
        );

    $select->execute(
        [
            ':user_id' =>
            $userId,
        ]
    );

    $cart =
        $select->fetch();

    if (
        $cart
    ) {
        return $cart;
    }

    if (
        !$create
    ) {
        return null;
    }


    $insert =
        $pdo->prepare(
            "
            INSERT INTO carts
                (
                    user_id,
                    status,
                    currency
                )
            VALUES
                (
                    :user_id,
                    'active',
                    'VND'
                )
            "
        );

    $insert->execute(
        [
            ':user_id' =>
            $userId,
        ]
    );


    $cartId =
        (int)
        $pdo->lastInsertId();


    $getCreated =
        $pdo->prepare(
            "
            SELECT
                cart_id,
                user_id,
                status,
                currency,
                created_at,
                updated_at
            FROM carts
            WHERE cart_id = :cart_id
            LIMIT 1
            "
        );

    $getCreated->execute(
        [
            ':cart_id' =>
            $cartId,
        ]
    );


    $created =
        $getCreated->fetch();

    if (
        !$created
    ) {
        cartJsonError(
            500,
            'Không thể tạo giỏ hàng.'
        );
    }


    return $created;
}


/* ============================================================
 * 8. INVENTORY
 * ============================================================ */

/**
 * Lock all inventory rows belonging to a variant
 * and calculate available stock:
 *
 *   quantity - reserved_quantity
 *
 * Only active locations are included.
 *
 * Returns:
 *
 *   [
 *      'total_quantity' => 100,
 *      'reserved_quantity' => 5,
 *      'available_stock' => 95
 *   ]
 */
function cartGetLockedInventory(
    PDO $pdo,
    int $variantId
): array {
    $statement =
        $pdo->prepare(
            "
            SELECT
                vi.inventory_id,
                vi.variant_id,
                vi.location_id,
                vi.quantity,
                vi.reserved_quantity,
                il.location_code,
                il.location_name
            FROM variant_inventories vi
            INNER JOIN inventory_locations il
                ON il.location_id = vi.location_id
            WHERE vi.variant_id = :variant_id
              AND il.is_active = 1
            FOR UPDATE
            "
        );

    $statement->execute(
        [
            ':variant_id' =>
            $variantId,
        ]
    );


    $rows =
        $statement->fetchAll();


    $totalQuantity = 0;
    $totalReserved = 0;


    foreach (
        $rows
        as $row
    ) {
        $totalQuantity +=
            max(
                0,
                (int)
                $row['quantity']
            );

        $totalReserved +=
            max(
                0,
                (int)
                $row['reserved_quantity']
            );
    }


    return [
        'total_quantity' =>
        $totalQuantity,

        'reserved_quantity' =>
        $totalReserved,

        'available_stock' =>
        max(
            0,
            $totalQuantity -
                $totalReserved
        ),

        'locations' =>
        $rows,
    ];
}


/* ============================================================
 * 9. VARIANT
 * ============================================================ */

/**
 * Lock and load a variant.
 *
 * Price is stored in cart_items.unit_price as a snapshot.
 */
function cartGetLockedVariant(
    PDO $pdo,
    int $variantId
): array {
    $statement =
        $pdo->prepare(
            "
            SELECT
                pv.variant_id,
                pv.product_id,
                pv.sku,
                pv.variant_name,
                pv.price AS variant_price,
                p.product_name,
                p.product_slug,
                p.base_price,
                p.status AS product_status
            FROM product_variants pv
            INNER JOIN products p
                ON p.product_id = pv.product_id
            WHERE pv.variant_id = :variant_id
              AND pv.is_active = 1
              AND p.deleted_at IS NULL
            LIMIT 1
            FOR UPDATE
            "
        );

    $statement->execute(
        [
            ':variant_id' =>
            $variantId,
        ]
    );


    $variant =
        $statement->fetch();


    if (
        !$variant
    ) {
        cartJsonError(
            404,
            'Không tìm thấy phiên bản sản phẩm.'
        );
    }


    $productStatus =
        strtolower(
            (string)
            (
                $variant['product_status']
                ??
                ''
            )
        );


    if (
        in_array(
            $productStatus,
            [
                'draft',
                'archived',
                'inactive',
            ],
            true
        )
    ) {
        cartJsonError(
            409,
            'Sản phẩm hiện không khả dụng.'
        );
    }


    $price =
        (float)
        (
            $variant['variant_price']
            ??
            $variant['base_price']
            ??
            0
        );


    if (
        $price < 0
    ) {
        $price = 0;
    }


    $variant['effective_price'] =
        cartMoney(
            $price
        );


    return $variant;
}


/* ============================================================
 * 10. ITEM LOOKUP
 * ============================================================ */

/**
 * Find one cart item belonging to current user's active cart.
 */
function cartFindItem(
    PDO $pdo,
    int $userId,
    int $cartItemId,
    bool $forUpdate = false
): ?array {
    $lock =
        $forUpdate
        ? 'FOR UPDATE'
        : '';

    $statement =
        $pdo->prepare(
            "
            SELECT
                ci.cart_item_id,
                ci.cart_id,
                ci.variant_id,
                ci.quantity,
                ci.unit_price,
                ci.added_at,
                ci.updated_at
            FROM cart_items ci
            INNER JOIN carts c
                ON c.cart_id = ci.cart_id
            WHERE ci.cart_item_id = :cart_item_id
              AND c.user_id = :user_id
              AND c.status = 'active'
            LIMIT 1
            {$lock}
            "
        );

    $statement->execute(
        [
            ':cart_item_id' =>
            $cartItemId,

            ':user_id' =>
            $userId,
        ]
    );


    $item =
        $statement->fetch();


    return $item ?: null;
}


/* ============================================================
 * 11. PRODUCT IMAGE / ITEM SERIALIZATION
 * ============================================================ */

/**
 * Convert a DB cart item into frontend-friendly data.
 */
function cartGetItems(
    PDO $pdo,
    int $userId,
    bool $forUpdate = false
): array {
    $lock =
        $forUpdate
        ? 'FOR UPDATE'
        : '';

    $statement =
        $pdo->prepare(
            "
            SELECT
                ci.cart_item_id,
                ci.cart_id,
                ci.variant_id,
                ci.quantity,
                ci.unit_price,
                ci.added_at,
                ci.updated_at,

                pv.product_id,
                pv.sku,
                pv.variant_name,
                pv.price AS variant_price,
                pv.is_active AS variant_is_active,

                p.product_name,
                p.product_slug,
                p.base_price,
                p.status AS product_status,
                p.deleted_at AS product_deleted_at,

                b.brand_id,
                b.brand_name,
                b.brand_slug,

                c.category_id,
                c.category_name,
                c.category_slug,

                pi.image_url,
                pi.alt_text

            FROM cart_items ci

            INNER JOIN carts cart
                ON cart.cart_id = ci.cart_id

            INNER JOIN product_variants pv
                ON pv.variant_id = ci.variant_id

            INNER JOIN products p
                ON p.product_id = pv.product_id

            LEFT JOIN brands b
                ON b.brand_id = p.brand_id

            LEFT JOIN categories c
                ON c.category_id = p.category_id

            LEFT JOIN product_images pi
                ON pi.image_id = (
                    SELECT
                        pi2.image_id
                    FROM product_images pi2
                    WHERE pi2.product_id = p.product_id
                    ORDER BY
                        pi2.is_primary DESC,
                        pi2.sort_order ASC,
                        pi2.image_id ASC
                    LIMIT 1
                )

            WHERE cart.user_id = :user_id
              AND cart.status = 'active'
              AND cart.cart_id = (
                  SELECT c_latest.cart_id
                  FROM carts c_latest
                  WHERE c_latest.user_id = :user_id_latest
                    AND c_latest.status = 'active'
                  ORDER BY c_latest.cart_id DESC
                  LIMIT 1
              )
              AND pv.is_active = 1
              AND p.deleted_at IS NULL

            ORDER BY
                ci.cart_item_id ASC

            {$lock}
            "
        );

    $statement->execute(
        [
            ':user_id' =>
            $userId,
            ':user_id_latest' =>
            $userId,
        ]
    );


    $rows =
        $statement->fetchAll();


    if (
        !$rows
    ) {
        return [];
    }


    /*
     * Fetch product translations separately.
     *
     * Current cart API does not need to fail when
     * a translation is missing.
     */
    $translationStatement =
        $pdo->prepare(
            "
            SELECT
                product_id,
                language_code,
                product_name,
                short_description
            FROM product_translations
            WHERE product_id = :product_id
            "
        );


    $result = [];


    foreach (
        $rows
        as $row
    ) {
        $productId =
            (int)
            $row['product_id'];


        /*
         * Inventory is queried per variant.
         *
         * This is intentionally separated from the main
         * item query so one inventory row does not multiply
         * cart items.
         */
        $inventory =
            cartGetInventorySnapshot(
                $pdo,
                (int)
                $row['variant_id']
            );


        /*
         * Translations.
         */
        $translationStatement->execute(
            [
                ':product_id' =>
                $productId,
            ]
        );

        $translations = [];

        foreach (
            $translationStatement->fetchAll()
            as $translation
        ) {
            $translations[$translation['language_code']] = [
                'product_name' =>
                $translation['product_name'],

                'short_description' =>
                $translation['short_description'],
            ];
        }


        $quantity =
            max(
                1,
                (int)
                $row['quantity']
            );

        $livePrice =
            ($row['variant_price'] !== null && (float)$row['variant_price'] > 0)
            ? (float)$row['variant_price']
            : (($row['base_price'] !== null && (float)$row['base_price'] > 0)
                ? (float)$row['base_price']
                : (float)$row['unit_price']);

        $unitPrice =
            cartMoney(
                $livePrice
            );

        $lineTotal =
            cartMoney(
                $unitPrice *
                    $quantity
            );


        $availableStock =
            (int)
            $inventory['available_stock'];


        $productStatus =
            strtolower(
                (string)
                (
                    $row['product_status']
                    ??
                    ''
                )
            );


        $statusAvailable =
            !in_array(
                $productStatus,
                [
                    'draft',
                    'archived',
                    'inactive',
                    'out_of_stock',
                ],
                true
            );


        $isAvailable =
            $statusAvailable &&
            $availableStock > 0;


        $result[] = [
            'cart_item_id' =>
            (int)
            $row['cart_item_id'],

            'cart_id' =>
            (int)
            $row['cart_id'],

            'variant_id' =>
            (int)
            $row['variant_id'],

            'product_id' =>
            $productId,

            'quantity' =>
            $quantity,

            'unit_price' =>
            $unitPrice,

            'line_total' =>
            $lineTotal,

            'added_at' =>
            $row['added_at'],

            'updated_at' =>
            $row['updated_at'],

            'available_stock' =>
            $availableStock,

            'inventory' => [
                'total_quantity' =>
                (int)
                $inventory['total_quantity'],

                'reserved_quantity' =>
                (int)
                $inventory['reserved_quantity'],

                'available_stock' =>
                $availableStock,
            ],

            'status' =>
            $isAvailable
                ? 'available'
                : 'out_of_stock',

            'image_url' =>
            $row['image_url'],

            'alt_text' =>
            $row['alt_text']
                ??
                $row['product_name'],

            'sku' =>
            $row['sku'],

            'variant_name' =>
            $row['variant_name'],

            'product' => [
                'product_id' =>
                $productId,

                'product_name' =>
                $row['product_name'],

                'product_slug' =>
                $row['product_slug'],

                'base_price' =>
                cartMoney(
                    $row['base_price']
                ),

                'status' =>
                $productStatus,

                'brand' => [
                    'brand_id' =>
                    $row['brand_id'] !== null
                        ? (int)
                        $row['brand_id']
                        : null,

                    'brand_name' =>
                    $row['brand_name'],

                    'brand_slug' =>
                    $row['brand_slug'],
                ],

                'category' => [
                    'category_id' =>
                    $row['category_id'] !== null
                        ? (int)
                        $row['category_id']
                        : null,

                    'category_name' =>
                    $row['category_name'],

                    'category_slug' =>
                    $row['category_slug'],
                ],

                'primary_image' =>
                $row['image_url'],

                'translations' =>
                $translations,
            ],

            /*
             * Keep a variant object because the React Cart
             * component can consume this shape directly.
             */
            'variant' => [
                'variant_id' =>
                (int)
                $row['variant_id'],

                'product_id' =>
                $productId,

                'sku' =>
                $row['sku'],

                'variant_name' =>
                $row['variant_name'],

                'price' =>
                $unitPrice,

                'available_stock' =>
                $availableStock,
            ],
        ];
    }


    return $result;
}


/**
 * Fast inventory snapshot without locks.
 */
function cartGetInventorySnapshot(
    PDO $pdo,
    int $variantId
): array {
    $statement =
        $pdo->prepare(
            "
            SELECT
                COALESCE(
                    SUM(vi.quantity),
                    0
                ) AS total_quantity,

                COALESCE(
                    SUM(vi.reserved_quantity),
                    0
                ) AS reserved_quantity

            FROM variant_inventories vi

            INNER JOIN inventory_locations il
                ON il.location_id = vi.location_id

            WHERE vi.variant_id = :variant_id
              AND il.is_active = 1
            "
        );

    $statement->execute(
        [
            ':variant_id' =>
            $variantId,
        ]
    );


    $row =
        $statement->fetch()
        ?: [
            'total_quantity' =>
            0,

            'reserved_quantity' =>
            0,
        ];


    $total =
        max(
            0,
            (int)
            $row['total_quantity']
        );

    $reserved =
        max(
            0,
            (int)
            $row['reserved_quantity']
        );


    return [
        'total_quantity' =>
        $total,

        'reserved_quantity' =>
        $reserved,

        'available_stock' =>
        max(
            0,
            $total -
                $reserved
        ),
    ];
}


/* ============================================================
 * 12. SUMMARY
 * ============================================================ */

function cartBuildSummary(
    array $items
): array {
    $itemCount = 0;
    $lineCount = count(
        $items
    );

    $subtotal = 0.0;

    $hasUnavailableItems =
        false;


    foreach (
        $items
        as $item
    ) {
        $quantity =
            max(
                0,
                (int)
                (
                    $item['quantity']
                    ??
                    0
                )
            );

        $itemCount +=
            $quantity;

        $subtotal +=
    (float)
    (
        $item['line_total']
        ??
        (
            (float)
            ($item['unit_price'] ?? 0)
            * $quantity
        )
    );


        $status =
            strtolower(
                (string)
                (
                    $item['status']
                    ??
                    ''
                )
            );


        if (
            $status !==
            'available' ||
            (
                isset(
                    $item['available_stock']
                ) &&
                (int)
                $item['available_stock']
                <
                $quantity
            )
        ) {
            $hasUnavailableItems =
                true;
        }
    }


    /*
     * Shipping / discount / tax are intentionally
     * zero in this stage.
     *
     * Checkout will later calculate the final values.
     */
    $shippingFee = 0.0;
    $discountAmount = 0.0;
    $taxAmount = 0.0;


    $grandTotal =
        $subtotal +
        $shippingFee -
        $discountAmount +
        $taxAmount;


    return [
        'item_count' =>
        $itemCount,

        'line_count' =>
        $lineCount,

        'subtotal' =>
        cartMoney(
            $subtotal
        ),

        'shipping_fee' =>
        cartMoney(
            $shippingFee
        ),

        'discount_amount' =>
        cartMoney(
            $discountAmount
        ),

        'tax_amount' =>
        cartMoney(
            $taxAmount
        ),

        'grand_total' =>
        cartMoney(
            $grandTotal
        ),

        'has_unavailable_items' =>
        $hasUnavailableItems,
    ];
}


/**
 * Return the complete cart payload.
 */
function cartBuildPayload(
    PDO $pdo,
    int $userId
): array {
    $cart =
        cartGetOrCreate(
            $pdo,
            $userId,
            true
        );


    if (
        !$cart
    ) {
        cartJsonError(
            500,
            'Không thể tạo hoặc tải giỏ hàng.'
        );
    }


    $items =
        cartGetItems(
            $pdo,
            $userId
        );


    $summary =
        cartBuildSummary(
            $items
        );


    return [
        'cart' => [
            'cart_id' =>
            (int)
            $cart['cart_id'],

            'user_id' =>
            (int)
            $cart['user_id'],

            'status' =>
            $cart['status'],

            'currency' =>
            $cart['currency'],

            'created_at' =>
            $cart['created_at'],

            'updated_at' =>
            $cart['updated_at'],

            'items' =>
            $items,

            'summary' =>
            $summary,
        ],
    ];
}


/* ============================================================
 * 13. GET CART
 * ============================================================ */

/**
 * GET /api/cart
 */
function handleGetCart(): never
{
    $userId =
        cartRequireUserId();

    $pdo =
        cartDatabase();


    try {
        // cartBuildPayload may create an active cart; serialize with mutations.
        $pdo->beginTransaction();
        $userLock = $pdo->prepare('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE');
        $userLock->execute([$userId]);
        $payload =
            cartBuildPayload(
                $pdo,
                $userId
            );


        $pdo->commit();
        cartJsonResponse(
            true,
            'Lấy giỏ hàng thành công.',
            $payload
        );
    } catch (
        Throwable $error
    ) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log(
            '[ZoSan Cart GET] ' .
                $error->getMessage()
        );

        cartJsonError(
            500,
            'Không thể tải giỏ hàng.',
            [
                'exception' =>
                $error->getMessage(),
            ]
        );
    }
}


/* ============================================================
 * 14. ADD ITEM
 * ============================================================ */

/**
 * POST /api/cart/items
 *
 * Body:
 * {
 *   "variant_id": 1,
 *   "quantity": 2
 * }
 */
function handleAddCartItem(): never
{
    $userId =
        cartRequireUserId();

    $body =
        cartReadJsonBody();


    $variantId =
        cartValidatePositiveInt(
            $body['variant_id']
                ??
                null,
            'variant_id'
        );


    $quantity =
        cartValidatePositiveInt(
            $body['quantity']
                ??
                1,
            'quantity',
            9999
        );


    $pdo =
        cartDatabase();


    try {
        $pdo->beginTransaction();
        $userLock = $pdo->prepare('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE');
        $userLock->execute([$userId]);


        /*
         * Ensure active cart.
         */
        $cart =
            cartGetOrCreate(
                $pdo,
                $userId,
                true
            );


        if (
            !$cart
        ) {
            throw new RuntimeException(
                'Không thể tạo giỏ hàng.'
            );
        }


        /*
         * Lock product variant.
         */
        $variant =
            cartGetLockedVariant(
                $pdo,
                $variantId
            );


        /*
         * Lock inventory rows and calculate
         * real-time available quantity.
         */
        $inventory =
            cartGetLockedInventory(
                $pdo,
                $variantId
            );


        $availableStock =
            (int)
            $inventory['available_stock'];


        if (
            $availableStock <=
            0
        ) {
            $pdo->rollBack();

            cartJsonError(
                409,
                'Sản phẩm đã hết hàng.',
                [
                    'code' =>
                    'INSUFFICIENT_STOCK',

                    'variant_id' =>
                    $variantId,

                    'available_stock' =>
                    0,
                ]
            );
        }


        /*
         * Lock existing item, if any.
         */
        $existing =
            $pdo
            ->prepare(
                "
                    SELECT
                        cart_item_id,
                        quantity,
                        unit_price
                    FROM cart_items
                    WHERE cart_id = :cart_id
                      AND variant_id = :variant_id
                    LIMIT 1
                    FOR UPDATE
                    "
            );


        $existing->execute(
            [
                ':cart_id' =>
                (int)
                $cart['cart_id'],

                ':variant_id' =>
                $variantId,
            ]
        );


        $existingItem =
            $existing->fetch();


        $oldQuantity =
            $existingItem
            ? (int)
            $existingItem['quantity']
            : 0;


        $newQuantity =
            $oldQuantity +
            $quantity;


        if (
            $newQuantity >
            $availableStock
        ) {
            $pdo->rollBack();

            cartJsonError(
                409,
                'Số lượng sản phẩm vượt quá tồn kho hiện tại.',
                [
                    'code' =>
                    'INSUFFICIENT_STOCK',

                    'variant_id' =>
                    $variantId,

                    'requested_quantity' =>
                    $newQuantity,

                    'available_stock' =>
                    $availableStock,
                ]
            );
        }


        $unitPrice =
            (float)
            $variant['effective_price'];


        if (
            $existingItem
        ) {
            /*
             * Update quantity.
             *
             * We intentionally do not recalculate the old
             * unit_price. The existing row stores the price
             * snapshot from when the item was added.
             */
            $update =
                $pdo->prepare(
                    "
                    UPDATE cart_items
                    SET quantity = :quantity
                    WHERE cart_item_id = :cart_item_id
                    "
                );


            $update->execute(
                [
                    ':quantity' =>
                    $newQuantity,

                    ':cart_item_id' =>
                    (int)
                    $existingItem['cart_item_id'],
                ]
            );


            $cartItemId =
                (int)
                $existingItem['cart_item_id'];
        } else {
            /*
             * Insert a new row.
             */
            $insert =
                $pdo->prepare(
                    "
                    INSERT INTO cart_items
                        (
                            cart_id,
                            variant_id,
                            quantity,
                            unit_price
                        )
                    VALUES
                        (
                            :cart_id,
                            :variant_id,
                            :quantity,
                            :unit_price
                        )
                    "
                );


            $insert->execute(
                [
                    ':cart_id' =>
                    (int)
                    $cart['cart_id'],

                    ':variant_id' =>
                    $variantId,

                    ':quantity' =>
                    $quantity,

                    ':unit_price' =>
                    $unitPrice,
                ]
            );


            $cartItemId =
                (int)
                $pdo->lastInsertId();
        }


        /*
         * Touch cart.updated_at.
         */
        $touch =
            $pdo->prepare(
                "
                UPDATE carts
                SET updated_at = CURRENT_TIMESTAMP
                WHERE cart_id = :cart_id
                "
            );

        $touch->execute(
            [
                ':cart_id' =>
                (int)
                $cart['cart_id'],
            ]
        );


        /*
         * Commit before building the response.
         */
        $pdo->commit();


        $payload =
            cartBuildPayload(
                $pdo,
                $userId
            );


        cartJsonResponse(
            true,
            $existingItem
                ? 'Đã cập nhật sản phẩm trong giỏ hàng.'
                : 'Đã thêm sản phẩm vào giỏ hàng.',
            [
                'cart_id' =>
                (int)
                $cart['cart_id'],

                'cart_item_id' =>
                $cartItemId,

                'items' =>
                $payload['cart']['items'],

                'summary' =>
                $payload['cart']['summary'],
            ]
        );
    } catch (
        Throwable $error
    ) {
        if (
            $pdo->inTransaction()
        ) {
            $pdo->rollBack();
        }

        error_log(
            '[ZoSan Cart ADD] ' .
                $error->getMessage()
        );


        /*
         * Preserve duplicate-key / race-condition handling.
         */
        if (
            $error instanceof PDOException &&
            (string)
            $error->getCode() ===
            '23000'
        ) {
            cartJsonError(
                409,
                'Sản phẩm vừa được cập nhật. Vui lòng thử lại.'
            );
        }


        cartJsonError(
            500,
            'Không thể thêm sản phẩm vào giỏ hàng.',
            [
                'exception' =>
                $error->getMessage(),
            ]
        );
    }
}


/* ============================================================
 * 15. UPDATE ITEM
 * ============================================================ */

/**
 * PATCH /api/cart/items/{cart_item_id}
 *
 * Body:
 * {
 *   "quantity": 3
 * }
 */
function handleUpdateCartItem(): never
{
    $userId =
        cartRequireUserId();

    $body =
        cartReadJsonBody();


    $cartItemId =
        cartExtractItemId();


    /*
     * Fallback:
     *
     * PATCH /api/cart/items
     *
     * {
     *   "cart_item_id": 1,
     *   "quantity": 3
     * }
     */
    if (
        $cartItemId === null
    ) {
        $cartItemId =
            cartValidatePositiveInt(
                $body['cart_item_id']
                    ??
                    null,
                'cart_item_id'
            );
    }


    $quantity =
        cartValidatePositiveInt(
            $body['quantity']
                ??
                null,
            'quantity',
            9999
        );


    $pdo =
        cartDatabase();


    try {
        $pdo->beginTransaction();
        $userLock = $pdo->prepare('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE');
        $userLock->execute([$userId]);


        $item =
            cartFindItem(
                $pdo,
                $userId,
                $cartItemId,
                true
            );


        if (
            !$item
        ) {
            $pdo->rollBack();

            cartJsonError(
                404,
                'Không tìm thấy sản phẩm trong giỏ hàng.'
            );
        }


        $variantId =
            (int)
            $item['variant_id'];


        /*
         * Lock variant and inventory.
         */
        $variant =
            cartGetLockedVariant(
                $pdo,
                $variantId
            );


        $inventory =
            cartGetLockedInventory(
                $pdo,
                $variantId
            );


        $availableStock =
            (int)
            $inventory['available_stock'];


        if (
            $quantity >
            $availableStock
        ) {
            $pdo->rollBack();

            cartJsonError(
                409,
                'Số lượng sản phẩm vượt quá tồn kho hiện tại.',
                [
                    'code' =>
                    'INSUFFICIENT_STOCK',

                    'cart_item_id' =>
                    $cartItemId,

                    'requested_quantity' =>
                    $quantity,

                    'available_stock' =>
                    $availableStock,
                ]
            );
        }


        $update =
            $pdo->prepare(
                "
                UPDATE cart_items
                SET quantity = :quantity
                WHERE cart_item_id = :cart_item_id
                "
            );


        $update->execute(
            [
                ':quantity' =>
                $quantity,

                ':cart_item_id' =>
                $cartItemId,
            ]
        );


        /*
         * Touch active cart.
         */
        $touch =
            $pdo->prepare(
                "
                UPDATE carts
                SET updated_at = CURRENT_TIMESTAMP
                WHERE cart_id = :cart_id
                "
            );


        $touch->execute(
            [
                ':cart_id' =>
                (int)
                $item['cart_id'],
            ]
        );


        $pdo->commit();


        $payload =
            cartBuildPayload(
                $pdo,
                $userId
            );


        cartJsonResponse(
            true,
            'Đã cập nhật số lượng sản phẩm.',
            [
                'cart_id' =>
                (int)
                $item['cart_id'],

                'cart_item_id' =>
                $cartItemId,

                'items' =>
                $payload['cart']['items'],

                'summary' =>
                $payload['cart']['summary'],
            ]
        );
    } catch (
        Throwable $error
    ) {
        if (
            $pdo->inTransaction()
        ) {
            $pdo->rollBack();
        }

        error_log(
            '[ZoSan Cart UPDATE] ' .
                $error->getMessage()
        );


        cartJsonError(
            500,
            'Không thể cập nhật số lượng sản phẩm.',
            [
                'exception' =>
                $error->getMessage(),
            ]
        );
    }
}


/* ============================================================
 * 16. DELETE ITEM
 * ============================================================ */

/**
 * DELETE /api/cart/items/{cart_item_id}
 *
 * Also supports:
 *
 * DELETE /api/cart/items?cart_item_id=1
 *
 * Or:
 *
 * DELETE /api/cart/items
 * Body:
 * {
 *   "cart_item_id": 1
 * }
 */
function handleDeleteCartItem(): never
{
    $userId =
        cartRequireUserId();


    $cartItemId =
        cartExtractItemId();


    if (
        $cartItemId === null
    ) {
        /*
         * DELETE request bodies are supported by PHP
         * through php://input.
         */
        $body =
            cartReadJsonBody();

        $cartItemId =
            cartValidatePositiveInt(
                $body['cart_item_id']
                    ??
                    null,
                'cart_item_id'
            );
    }


    $pdo =
        cartDatabase();


    try {
        $pdo->beginTransaction();
        $userLock = $pdo->prepare('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE');
        $userLock->execute([$userId]);


        $item =
            cartFindItem(
                $pdo,
                $userId,
                $cartItemId,
                true
            );


        if (
            !$item
        ) {
            $pdo->rollBack();

            cartJsonError(
                404,
                'Không tìm thấy sản phẩm trong giỏ hàng.'
            );
        }


        $delete =
            $pdo->prepare(
                "
                DELETE FROM cart_items
                WHERE cart_item_id = :cart_item_id
                "
            );


        $delete->execute(
            [
                ':cart_item_id' =>
                $cartItemId,
            ]
        );


        /*
         * Touch active cart.
         */
        $touch =
            $pdo->prepare(
                "
                UPDATE carts
                SET updated_at = CURRENT_TIMESTAMP
                WHERE cart_id = :cart_id
                "
            );


        $touch->execute(
            [
                ':cart_id' =>
                (int)
                $item['cart_id'],
            ]
        );


        $pdo->commit();


        $payload =
            cartBuildPayload(
                $pdo,
                $userId
            );


        cartJsonResponse(
            true,
            'Đã xóa sản phẩm khỏi giỏ hàng.',
            [
                'cart_id' =>
                (int)
                $item['cart_id'],

                'cart_item_id' =>
                $cartItemId,

                'items' =>
                $payload['cart']['items'],

                'summary' =>
                $payload['cart']['summary'],
            ]
        );
    } catch (
        Throwable $error
    ) {
        if (
            $pdo->inTransaction()
        ) {
            $pdo->rollBack();
        }

        error_log(
            '[ZoSan Cart DELETE] ' .
                $error->getMessage()
        );


        cartJsonError(
            500,
            'Không thể xóa sản phẩm khỏi giỏ hàng.',
            [
                'exception' =>
                $error->getMessage(),
            ]
        );
    }
}


/* ============================================================
 * 17. OPTIONAL DISPATCHER
 * ============================================================ */

/**
 * This dispatcher is intentionally included so the controller
 * remains easy to use if you later decide to require this file
 * directly from index.php.
 *
 * IMPORTANT:
 * Your current APIRouter uses exact route matching.
 * For PATCH/DELETE /cart/items/{id}, the router must support
 * a dynamic segment or pass the request to this dispatcher.
 *
 * Therefore this function is NOT automatically executed when
 * the router includes this file. Route registration should call
 * the individual handler functions.
 */
function handleCartController(): never
{
    $method =
        cartRequestMethod();

    $path =
        cartRequestPath();


    if (
        $method === 'GET' &&
        preg_match(
            '#/cart/?$#',
            $path
        )
    ) {
        handleGetCart();
    }


    if (
        $method === 'POST' &&
        preg_match(
            '#/cart/items/?$#',
            $path
        )
    ) {
        handleAddCartItem();
    }


    if (
        $method === 'PATCH' &&
        preg_match(
            '#/cart/items(?:/[0-9]+)?/?$#',
            $path
        )
    ) {
        handleUpdateCartItem();
    }


    if (
        $method === 'DELETE' &&
        preg_match(
            '#/cart/?$#',
            $path
        )
    ) {
        $userId = cartRequireUserId();
        $pdo = cartDatabase();
        try {
            $pdo->beginTransaction();
            $cart = cartGetOrCreate($pdo, $userId);
            $cartId = (int)$cart['cart_id'];
            $pdo->prepare('DELETE FROM cart_items WHERE cart_id = :cart_id')->execute([':cart_id' => $cartId]);
            $pdo->commit();
            cartJsonSuccess('Đã xóa toàn bộ sản phẩm trong giỏ hàng.', cartBuildPayload($pdo, $userId));
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('[ZoSan clearCart] ' . $e->getMessage());
            cartJsonError(500, 'Không thể xóa giỏ hàng lúc này.');
        }
    }


    if (
        $method === 'DELETE' &&
        preg_match(
            '#/cart/items(?:/[0-9]+)?/?$#',
            $path
        )
    ) {
        handleDeleteCartItem();
    }


    cartJsonError(
        404,
        'Cart endpoint không tồn tại.'
    );
}
