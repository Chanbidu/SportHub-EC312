<?php

declare(strict_types=1);

/**
 * ============================================================
 * ZoSan - Product Controller
 * ============================================================
 *
 * PHP:
 *   8.2+
 *
 * Database:
 *   MySQL 8.x
 *
 * Driver:
 *   PDO
 *
 * Endpoints được controller hỗ trợ:
 *
 *   GET /products
 *   GET /products/{slug}
 *   GET /products/{id}
 *
 * Query parameters:
 *
 *   page
 *   limit
 *   search
 *   category
 *   brand
 *   min_price
 *   max_price
 *   sort
 *   language
 *
 * Ví dụ:
 *
 *   GET /api/products
 *
 *   GET /api/products?page=1&limit=12
 *
 *   GET /api/products?search=adidas
 *
 *   GET /api/products?brand=yonex
 *
 *   GET /api/products?category=vot-cau-long
 *
 *   GET /api/products?min_price=1000000&max_price=5000000
 *
 *   GET /api/products?sort=price_asc
 *
 *   GET /api/products/adidas-adizero-adios-pro-4
 *
 * ============================================================
 */


/* ============================================================
   1. ERROR REPORTING
   ============================================================ */

error_reporting(E_ALL);
ini_set('display_errors', '0');


/* ============================================================
   2. JSON HEADERS
   ============================================================ */

header('Content-Type: application/json; charset=utf-8');

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

header('Pragma: no-cache');


/* ============================================================
   3. CORS
   ============================================================ */

if ($_SERVER['REQUEST_METHOD'] !== 'OPTIONS') {
    // Do not force a wildcard origin when credentials are used.
    // Nginx/browser same-origin setup normally does not need CORS.
}


/* ============================================================
   4. OPTIONS / PREFLIGHT
   ============================================================ */

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}


/* ============================================================
   5. LOAD CONFIG
   ============================================================ */

$configFile = dirname(__DIR__) . '/config.php';

if (is_file($configFile)) {
    require_once $configFile;
}


/* ============================================================
   6. DATABASE CONNECTION
   ============================================================ */

/**
 * Return existing PDO connection if config.php already creates it.
 */
function zosan_get_pdo(): PDO
{
    global $pdo;
    global $db;

    /*
     * ----------------------------------------------------------
     * Case 1:
     * config.php created $pdo
     * ----------------------------------------------------------
     */

    if (
        isset($pdo) &&
        $pdo instanceof PDO
    ) {
        return $pdo;
    }

    /*
     * ----------------------------------------------------------
     * Case 2:
     * config.php created $db
     * ----------------------------------------------------------
     */

    if (
        isset($db) &&
        $db instanceof PDO
    ) {
        return $db;
    }

    /*
     * ----------------------------------------------------------
     * Case 3:
     * Environment variables
     * ----------------------------------------------------------
     */

    $host = getenv('DB_HOST') ?: 'db';

    $port = getenv('DB_PORT') ?: '3306';

    $name = getenv('DB_NAME') ?: 'zosan_community';

    $user = getenv('DB_USER') ?: 'root';

    $password = getenv('DB_PASSWORD')
        ?: getenv('DB_PASS')
        ?: 'rootpassword';

    $charset = 'utf8mb4';

    $dsn =
        "mysql:" .
        "host={$host};" .
        "port={$port};" .
        "dbname={$name};" .
        "charset={$charset}";

    try {
        $connection = new PDO(
            $dsn,
            $user,
            $password,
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

        return $connection;
    } catch (Throwable $e) {
        error_log('ZoSan Product DB error: ' . $e->getMessage());

        zosan_json_error(
            'Không thể kết nối cơ sở dữ liệu.',
            500
        );
    }
}


/* ============================================================
   7. JSON RESPONSE HELPERS
   ============================================================ */

function zosan_json_response(
    array $payload,
    int $statusCode = 200
): never {

    http_response_code(
        $statusCode
    );

    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE |
            JSON_UNESCAPED_SLASHES |
            JSON_PRESERVE_ZERO_FRACTION
    );

    exit;
}


function zosan_json_success(
    array $data = [],
    string $message = 'Thành công.',
    int $statusCode = 200
): never {

    zosan_json_response(
        [
            'success' => true,

            'message' => $message,

            'data' => $data,
        ],
        $statusCode
    );
}


function zosan_json_error(
    string $message,
    int $statusCode = 400,
    array $extra = []
): never {

    zosan_json_response(
        array_merge(
            [
                'success' => false,

                'message' => $message,

                'data' => null,
            ],
            $extra
        ),
        $statusCode
    );
}


/* ============================================================
   8. REQUEST HELPERS
   ============================================================ */

function zosan_request_string(
    string $key,
    ?string $default = null
): ?string {

    if (
        !isset($_GET[$key])
    ) {
        return $default;
    }

    $value = trim(
        (string) $_GET[$key]
    );

    return $value === ''
        ? $default
        : $value;
}


function zosan_request_int(
    string $key,
    int $default,
    int $min = 1,
    int $max = 100
): int {

    $value = filter_input(
        INPUT_GET,
        $key,
        FILTER_VALIDATE_INT
    );

    if (
        $value === false ||
        $value === null
    ) {
        return $default;
    }

    return max(
        $min,
        min(
            $max,
            (int) $value
        )
    );
}


function zosan_request_decimal(
    string $key
): ?float {

    if (
        !isset($_GET[$key])
    ) {
        return null;
    }

    $raw = trim(
        (string) $_GET[$key]
    );

    if ($raw === '') {
        return null;
    }

    if (
        !is_numeric($raw)
    ) {
        return null;
    }

    return max(
        0,
        (float) $raw
    );
}


/* ============================================================
   9. LANGUAGE
   ============================================================ */

function zosan_get_language(): string
{
    $language =
        strtolower(
            zosan_request_string(
                'language',
                'vi'
            ) ?? 'vi'
        );

    return in_array(
        $language,
        ['vi', 'en'],
        true
    )
        ? $language
        : 'vi';
}


/* ============================================================
   10. SORT MAPPING
   ============================================================ */

function zosan_get_sort_sql(
    string $sort
): string {

    /*
     * Không bao giờ đưa query param trực tiếp
     * vào ORDER BY.
     */

    return match ($sort) {

        'price_asc' =>
        'p.base_price ASC, p.product_id DESC',

        'price_desc' =>
        'p.base_price DESC, p.product_id DESC',

        'rating' =>
        'p.rating_average DESC, p.review_count DESC, p.product_id DESC',

        'popular' =>
        'p.purchase_count DESC, p.view_count DESC, p.product_id DESC',

        'featured' =>
        'p.is_featured DESC, p.created_at DESC, p.product_id DESC',

        'newest' =>
        'p.created_at DESC, p.product_id DESC',

        default =>
        'p.created_at DESC, p.product_id DESC',
    };
}


/* ============================================================
   11. SLUG HELPER
   ============================================================ */

function zosan_normalize_slug(
    string $slug
): string {

    return trim(
        strtolower(
            preg_replace(
                '/[^a-zA-Z0-9\-]/',
                '',
                $slug
            ) ?? ''
        )
    );
}


/* ============================================================
   12. PRODUCT SERIALIZER
   ============================================================ */

function zosan_serialize_product(
    array $row
): array {

    /*
     * Convert numeric DB values to proper JSON numbers.
     */

    $row['product_id'] =
        isset($row['product_id'])
        ? (int) $row['product_id']
        : null;

    $row['category_id'] =
        isset($row['category_id'])
        ? (int) $row['category_id']
        : null;

    $row['brand_id'] =
        isset($row['brand_id'])
        ? (int) $row['brand_id']
        : null;

    $row['base_price'] =
        isset($row['base_price'])
        ? (float) $row['base_price']
        : 0.0;

    $row['compare_at_price'] =
        isset($row['compare_at_price'])
        ? (float) $row['compare_at_price']
        : null;

    unset($row['cost_price']);

    $row['rating_average'] =
        isset($row['rating_average'])
        ? (float) $row['rating_average']
        : 0.0;

    $row['review_count'] =
        isset($row['review_count'])
        ? (int) $row['review_count']
        : 0;

    $row['view_count'] =
        isset($row['view_count'])
        ? (int) $row['view_count']
        : 0;

    $row['purchase_count'] =
        isset($row['purchase_count'])
        ? (int) $row['purchase_count']
        : 0;

    $row['is_featured'] =
        !empty($row['is_featured']);

    $row['is_new'] =
        !empty($row['is_new']);

    $row['is_on_sale'] =
        !empty($row['is_on_sale']);

    $row['stock_quantity'] =
        isset($row['stock_quantity'])
        ? (int) $row['stock_quantity']
        : null;

    /*
     * Decode ai_tags if present.
     */

    if (
        isset($row['ai_tags']) &&
        is_string($row['ai_tags']) &&
        $row['ai_tags'] !== ''
    ) {
        $decoded =
            json_decode(
                $row['ai_tags'],
                true
            );

        if (
            json_last_error() === JSON_ERROR_NONE
        ) {
            $row['ai_tags'] =
                $decoded;
        }
    }

    return $row;
}


/* ============================================================
   13. PRIMARY IMAGE
   ============================================================ */

function zosan_get_primary_image(
    PDO $pdo,
    int $productId
): ?array {

    $sql = "
        SELECT
            image_id,
            image_url,
            alt_text,
            sort_order,
            is_primary
        FROM product_images
        WHERE product_id = :product_id
        ORDER BY
            is_primary DESC,
            sort_order ASC,
            image_id ASC
        LIMIT 1
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':product_id' =>
        $productId,
    ]);

    $image =
        $stmt->fetch();

    return $image ?: null;
}


/* ============================================================
   14. ALL PRODUCT IMAGES
   ============================================================ */

function zosan_get_product_images(
    PDO $pdo,
    int $productId
): array {

    $sql = "
        SELECT
            image_id,
            product_id,
            image_url,
            alt_text,
            sort_order,
            is_primary
        FROM product_images
        WHERE product_id = :product_id
        ORDER BY
            is_primary DESC,
            sort_order ASC,
            image_id ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':product_id' =>
        $productId,
    ]);

    $images =
        $stmt->fetchAll();

    foreach (
        $images as &$image
    ) {
        $image['image_id'] =
            (int) $image['image_id'];

        $image['product_id'] =
            (int) $image['product_id'];

        $image['sort_order'] =
            (int) $image['sort_order'];

        $image['is_primary'] =
            !empty($image['is_primary']);
    }

    unset($image);

    return $images;
}


/* ============================================================
   15. PRODUCT VARIANTS
   ============================================================ */

function zosan_get_variants(
    PDO $pdo,
    int $productId
): array {

    $sql = "
        SELECT
            pv.variant_id,
            pv.product_id,
            pv.sku,
            pv.barcode,
            pv.variant_name,
            pv.price,
            pv.compare_at_price,
            pv.cost_price,
            pv.reserved_quantity,
            pv.low_stock_threshold,
            pv.weight_gram,
            pv.length_cm,
            pv.width_cm,
            pv.height_cm,
            pv.image_url,
            pv.is_default,
            pv.is_active,

            COALESCE(
                SUM(CASE WHEN il.location_id IS NOT NULL THEN vi.quantity ELSE 0 END),
                0
            ) AS total_stock,

            COALESCE(
                SUM(CASE WHEN il.location_id IS NOT NULL THEN vi.reserved_quantity ELSE 0 END),
                0
            ) AS total_reserved

        FROM product_variants pv

        LEFT JOIN variant_inventories vi
            ON vi.variant_id = pv.variant_id

        LEFT JOIN inventory_locations il
            ON il.location_id = vi.location_id
            AND il.is_active = 1

        WHERE
            pv.product_id = :product_id
            AND pv.is_active = 1

        GROUP BY
            pv.variant_id,
            pv.product_id,
            pv.sku,
            pv.barcode,
            pv.variant_name,
            pv.price,
            pv.compare_at_price,
            pv.cost_price,
            pv.reserved_quantity,
            pv.low_stock_threshold,
            pv.weight_gram,
            pv.length_cm,
            pv.width_cm,
            pv.height_cm,
            pv.image_url,
            pv.is_default,
            pv.is_active

        ORDER BY
            pv.is_default DESC,
            pv.variant_id ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':product_id' =>
        $productId,
    ]);

    $variants =
        $stmt->fetchAll();

    foreach (
        $variants as &$variant
    ) {
        $variant['variant_id'] =
            (int) $variant['variant_id'];

        $variant['product_id'] =
            (int) $variant['product_id'];

        $variant['price'] =
            (float) $variant['price'];

        $variant['compare_at_price'] =
            isset(
                $variant['compare_at_price']
            )
            ? (float) $variant['compare_at_price']
            : null;

        unset($variant['cost_price']);

        $variant['reserved_quantity'] =
            (int)
            $variant['reserved_quantity'];

        $variant['low_stock_threshold'] =
            (int)
            $variant['low_stock_threshold'];

        $variant['weight_gram'] =
            isset(
                $variant['weight_gram']
            )
            ? (int)
            $variant['weight_gram']
            : null;

        $variant['length_cm'] =
            isset(
                $variant['length_cm']
            )
            ? (float)
            $variant['length_cm']
            : null;

        $variant['width_cm'] =
            isset(
                $variant['width_cm']
            )
            ? (float)
            $variant['width_cm']
            : null;

        $variant['height_cm'] =
            isset(
                $variant['height_cm']
            )
            ? (float)
            $variant['height_cm']
            : null;

        $variant['total_stock'] =
            (int)
            $variant['total_stock'];

        $variant['total_reserved'] =
            (int)
            $variant['total_reserved'];

        $variant['available_stock'] =
            max(
                0,
                $variant['total_stock'] -
                    $variant['total_reserved']
            );

        $variant['is_default'] =
            !empty($variant['is_default']);

        $variant['is_active'] =
            !empty($variant['is_active']);
    }

    unset($variant);

    return $variants;
}


/* ============================================================
   16. PRODUCT OPTIONS
   ============================================================ */

function zosan_get_product_options(
    PDO $pdo,
    int $productId
): array {

    $sql = "
        SELECT
            po.option_id,
            po.product_id,
            po.option_name,
            po.option_type,
            po.sort_order,

            pov.option_value_id,
            pov.value_name,
            pov.value_code,
            pov.color_hex,
            pov.sort_order AS value_sort_order

        FROM product_options po

        LEFT JOIN product_option_values pov
            ON pov.option_id = po.option_id

        WHERE
            po.product_id = :product_id

        ORDER BY
            po.sort_order ASC,
            po.option_id ASC,
            pov.sort_order ASC,
            pov.option_value_id ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':product_id' =>
        $productId,
    ]);

    $rows =
        $stmt->fetchAll();

    $options = [];

    foreach (
        $rows as $row
    ) {
        $optionId =
            (int) $row['option_id'];

        if (
            !isset(
                $options[$optionId]
            )
        ) {
            $options[$optionId] = [
                'option_id' =>
                $optionId,

                'product_id' =>
                (int)
                $row['product_id'],

                'option_name' =>
                $row['option_name'],

                'option_type' =>
                $row['option_type'],

                'sort_order' =>
                (int)
                $row['sort_order'],

                'values' =>
                [],
            ];
        }

        if (
            $row['option_value_id']
            !== null
        ) {
            $options[$optionId]['values'][] = [
                'option_value_id' =>
                (int)
                $row['option_value_id'],

                'value_name' =>
                $row['value_name'],

                'value_code' =>
                $row['value_code'],

                'color_hex' =>
                $row['color_hex'],

                'sort_order' =>
                (int)
                $row['value_sort_order'],
            ];
        }
    }

    return array_values(
        $options
    );
}


/* ============================================================
   17. VARIANT OPTION VALUES
   ============================================================ */

function zosan_get_variant_options(
    PDO $pdo,
    int $variantId
): array {

    $sql = "
        SELECT
            pov.option_value_id,
            pov.option_id,
            pov.value_name,
            pov.value_code,
            pov.color_hex,

            po.option_name,
            po.option_type

        FROM product_variant_option_values pvov

        INNER JOIN product_option_values pov
            ON pov.option_value_id =
               pvov.option_value_id

        INNER JOIN product_options po
            ON po.option_id =
               pov.option_id

        WHERE
            pvov.variant_id = :variant_id

        ORDER BY
            po.sort_order ASC,
            pov.sort_order ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':variant_id' =>
        $variantId,
    ]);

    $rows =
        $stmt->fetchAll();

    foreach (
        $rows as &$row
    ) {
        $row['option_value_id'] =
            (int)
            $row['option_value_id'];

        $row['option_id'] =
            (int)
            $row['option_id'];
    }

    unset($row);

    return $rows;
}


/* ============================================================
   18. VARIANT INVENTORY DETAILS
   ============================================================ */

function zosan_get_variant_inventory(
    PDO $pdo,
    int $variantId
): array {

    $sql = "
        SELECT
            vi.inventory_id,
            vi.variant_id,
            vi.location_id,
            vi.quantity,
            vi.reserved_quantity,
            vi.low_stock_threshold,

            il.location_code,
            il.location_name,
            il.address,
            il.is_active AS location_is_active

        FROM variant_inventories vi

        INNER JOIN inventory_locations il
            ON il.location_id =
               vi.location_id

        WHERE
            vi.variant_id = :variant_id

        ORDER BY
            il.location_id ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':variant_id' =>
        $variantId,
    ]);

    $rows =
        $stmt->fetchAll();

    foreach (
        $rows as &$row
    ) {
        $row['inventory_id'] =
            (int)
            $row['inventory_id'];

        $row['variant_id'] =
            (int)
            $row['variant_id'];

        $row['location_id'] =
            (int)
            $row['location_id'];

        $row['quantity'] =
            (int)
            $row['quantity'];

        $row['reserved_quantity'] =
            (int)
            $row['reserved_quantity'];

        $row['low_stock_threshold'] =
            (int)
            $row['low_stock_threshold'];

        $row['available_quantity'] =
            max(
                0,
                $row['quantity'] -
                    $row['reserved_quantity']
            );

        $row['location_is_active'] =
            !empty($row['location_is_active']);
    }

    unset($row);

    return $rows;
}


/* ============================================================
   19. TRANSLATIONS
   ============================================================ */

function zosan_get_product_translations(
    PDO $pdo,
    int $productId
): array {

    $sql = "
        SELECT
            translation_id,
            product_id,
            language_code,
            product_name,
            short_description,
            description,
            seo_title,
            seo_description,
            created_at,
            updated_at
        FROM product_translations
        WHERE
            product_id = :product_id
        ORDER BY
            language_code ASC
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->execute([
        ':product_id' =>
        $productId,
    ]);

    return $stmt->fetchAll();
}


/* ============================================================
   20. VARIANT SERIALIZATION WITH OPTIONS
   ============================================================ */

function zosan_enrich_variants(
    PDO $pdo,
    array $variants
): array {

    foreach (
        $variants as &$variant
    ) {
        $variantId =
            (int)
            $variant['variant_id'];

        $variant['options'] =
            zosan_get_variant_options(
                $pdo,
                $variantId
            );
    }

    unset($variant);

    return $variants;
}


/* ============================================================
   21. BUILD DETAIL PRODUCT
   ============================================================ */

function zosan_build_product_detail(
    PDO $pdo,
    array $product,
    string $language
): array {

    $product =
        zosan_serialize_product(
            $product
        );

    $productId =
        (int)
        $product['product_id'];

    /*
     * ----------------------------------------------------------
     * Images
     * ----------------------------------------------------------
     */

    $images =
        zosan_get_product_images(
            $pdo,
            $productId
        );

    $product['images'] =
        $images;

    $product['product_images'] =
        $images;

    $primaryImage =
        null;

    foreach (
        $images as $image
    ) {
        if (
            !empty($image['is_primary'])
        ) {
            $primaryImage =
                $image;

            break;
        }
    }

    if (
        !$primaryImage &&
        !empty($images)
    ) {
        $primaryImage =
            $images[0];
    }

    $product['primary_image'] =
        $primaryImage
        ? $primaryImage['image_url']
        : null;

    $product['image_url'] =
        $product['primary_image'];

    /*
     * ----------------------------------------------------------
     * Variants
     * ----------------------------------------------------------
     */

    $variants =
        zosan_get_variants(
            $pdo,
            $productId
        );

    $product['variants'] =
        zosan_enrich_variants(
            $pdo,
            $variants
        );

    /*
     * ----------------------------------------------------------
     * Options
     * ----------------------------------------------------------
     */

    $product['options'] =
        zosan_get_product_options(
            $pdo,
            $productId
        );

    /*
     * ----------------------------------------------------------
     * Translations
     * ----------------------------------------------------------
     */

    $translations =
        zosan_get_product_translations(
            $pdo,
            $productId
        );

    $product['translations'] =
        $translations;

    /*
     * ----------------------------------------------------------
     * Requested translation
     * ----------------------------------------------------------
     */

    $selectedTranslation =
        null;

    foreach (
        $translations as $translation
    ) {
        if (
            $translation['language_code'] === $language
        ) {
            $selectedTranslation =
                $translation;

            break;
        }
    }

    /*
     * Fallback to Vietnamese
     * if requested language does not exist.
     */

    if (
        !$selectedTranslation
    ) {
        foreach (
            $translations as $translation
        ) {
            if (
                $translation['language_code'] === 'vi'
            ) {
                $selectedTranslation =
                    $translation;

                break;
            }
        }
    }

    /*
     * Attach translation object.
     */

    $product['translation'] =
        $selectedTranslation;

    if (
        $selectedTranslation
    ) {
        $product['localized_name'] =
            $selectedTranslation['product_name'];

        $product['localized_short_description'] =
            $selectedTranslation['short_description'];

        $product['localized_description'] =
            $selectedTranslation['description'];
    } else {
        $product['localized_name'] =
            $product['product_name'];

        $product['localized_short_description'] =
            $product['short_description'];

        $product['localized_description'] =
            $product['description'];
    }

    /*
     * ----------------------------------------------------------
     * Inventory summary
     * ----------------------------------------------------------
     */

    $totalStock = 0;
    $totalReserved = 0;

    foreach (
        $product['variants'] as $variant
    ) {
        if (
            !empty($variant['is_active'])
        ) {
            $totalStock +=
                (int)
                $variant['total_stock'];

            $totalReserved +=
                (int)
                $variant['total_reserved'];
        }
    }

    $product['stock_quantity'] =
        $totalStock;

    $product['reserved_quantity'] =
        $totalReserved;

    $product['available_quantity'] =
        max(
            0,
            $totalStock -
                $totalReserved
        );

    /*
     * ----------------------------------------------------------
     * Product status helpers
     * ----------------------------------------------------------
     */

    $product['is_available'] =
        $product['status'] ===
        'active' &&
        $product['available_quantity'] >
        0;

    $product['discount_percent'] =
        (
            $product['compare_at_price'] !== null &&
            $product['compare_at_price'] > $product['base_price']
        )
        ? (int)
        round(
            (
                (
                    $product['compare_at_price'] -
                    $product['base_price']
                )
                /
                $product['compare_at_price']
            ) * 100
        )
        : 0;

    return $product;
}


/* ============================================================
   22. LIST PRODUCTS
   ============================================================ */

function zosan_list_products(
    PDO $pdo,
    string $language
): never {

    $page =
        zosan_request_int(
            'page',
            1,
            1,
            100000
        );

    $cutout =
        zosan_request_string(
            'cutout'
        );

    $maxLimit =
        ($cutout === '1' || $cutout === 'true')
        ? 64
        : 48;

    $limit =
        zosan_request_int(
            'limit',
            12,
            1,
            $maxLimit
        );

    $offset =
        ($page - 1) *
        $limit;

    $search =
        zosan_request_string(
            'search'
        );

    $category =
        zosan_request_string(
            'category'
        );

    $brand =
        zosan_request_string(
            'brand'
        );

    $minPrice =
        zosan_request_decimal(
            'min_price'
        );

    $maxPrice =
        zosan_request_decimal(
            'max_price'
        );

    $sort =
        zosan_request_string(
            'sort',
            'newest'
        );

    $onSale =
        zosan_request_string(
            'on_sale'
        );

    $inStock =
        zosan_request_string(
            'in_stock'
        );

    $minRating =
        zosan_request_decimal(
            'min_rating'
        );

    /*
     * ----------------------------------------------------------
     * WHERE
     * ----------------------------------------------------------
     */

    $where = [
        "p.deleted_at IS NULL",
        "p.status = 'active'",
    ];

    $params = [];

    /*
     * ----------------------------------------------------------
     * SEARCH
     * ----------------------------------------------------------
     */

    if (
        $search !== null
    ) {
        $searchLike = '%' . $search . '%';

        $where[] = "
            (
                p.product_name LIKE :search_name
                OR
                p.product_slug LIKE :search_slug
                OR
                p.short_description LIKE :search_short
                OR
                b.brand_name LIKE :search_brand
                OR
                c.category_name LIKE :search_cat
                OR
                pt.product_name LIKE :search_tr_name
                OR
                pt.short_description LIKE :search_tr_short
            )
        ";

        $params[':search_name'] = $searchLike;
        $params[':search_slug'] = $searchLike;
        $params[':search_short'] = $searchLike;
        $params[':search_brand'] = $searchLike;
        $params[':search_cat'] = $searchLike;
        $params[':search_tr_name'] = $searchLike;
        $params[':search_tr_short'] = $searchLike;
    }

    /*
     * ----------------------------------------------------------
     * CATEGORY
     * ----------------------------------------------------------
     *
     * Accept:
     *   category_slug
     *   category_name
     */

    if (
        $category !== null &&
        $category !== ''
    ) {

        $where[] = "
            (
                c.category_slug = :category_slug
                OR
                c.category_name = :category_name
                OR
                c.parent_category_id IN (
                    SELECT parent_cat.category_id
                    FROM categories parent_cat
                    WHERE parent_cat.category_slug = :parent_category_slug
                       OR parent_cat.category_name = :parent_category_name
                )
            )
        ";

        $params[':category_slug'] = $category;
        $params[':category_name'] = $category;
        $params[':parent_category_slug'] = $category;
        $params[':parent_category_name'] = $category;
    }

    /*
     * ----------------------------------------------------------
     * BRAND
     * ----------------------------------------------------------
     */

    if (
        $brand !== null &&
        $brand !== ''
    ) {

        $where[] = "
            (
                b.brand_slug = :brand_slug
                OR
                b.brand_name = :brand_name
            )
        ";

        $params[':brand_slug'] = $brand;
        $params[':brand_name'] = $brand;
    }

    /*
     * ----------------------------------------------------------
     * PRICE
     * ----------------------------------------------------------
     */

    if (
        $minPrice !== null
    ) {

        $where[] =
            "p.base_price >= :min_price";

        $params[':min_price'] =
            $minPrice;
    }

    if (
        $maxPrice !== null
    ) {

        $where[] =
            "p.base_price <= :max_price";

        $params[':max_price'] =
            $maxPrice;
    }

    if ($onSale === '1' || $onSale === 'true') {
        $where[] = "(p.is_on_sale = 1 OR (p.compare_at_price IS NOT NULL AND p.compare_at_price > p.base_price))";
    }

    if ($inStock === '1' || $inStock === 'true') {
        $where[] = "EXISTS (
            SELECT 1
            FROM product_variants pv_stk
            INNER JOIN variant_inventories vi_stk ON vi_stk.variant_id = pv_stk.variant_id
            WHERE pv_stk.product_id = p.product_id
              AND pv_stk.is_active = 1
              AND (vi_stk.quantity - vi_stk.reserved_quantity) > 0
        )";
    }

    if ($minRating !== null && $minRating > 0) {
        $where[] = "p.rating_average >= :min_rating";
        $params[':min_rating'] = $minRating;
    }

    if ($cutout === '1' || $cutout === 'true') {
        $where[] = "EXISTS (
            SELECT 1
            FROM product_images pi_cut
            WHERE pi_cut.product_id = p.product_id
              AND pi_cut.is_primary = 1
              AND pi_cut.image_url LIKE '%/2.png'
              AND pi_cut.image_url NOT LIKE '%bag1399%'
        )";
    }

    /*
     * ----------------------------------------------------------
     * WHERE SQL
     * ----------------------------------------------------------
     */

    $whereSql =
        implode(
            ' AND ',
            $where
        );

    /*
     * ----------------------------------------------------------
     * COUNT
     * ----------------------------------------------------------
     */

    $countSql = "
        SELECT
            COUNT(DISTINCT p.product_id)

        FROM products p

        LEFT JOIN brands b
            ON b.brand_id =
               p.brand_id

        LEFT JOIN categories c
            ON c.category_id =
               p.category_id

        LEFT JOIN product_translations pt
            ON pt.product_id =
               p.product_id
            AND pt.language_code =
               :language_count

        WHERE
            {$whereSql}
    ";

    $countStmt =
        $pdo->prepare(
            $countSql
        );

    $countStmt->bindValue(
        ':language_count',
        $language,
        PDO::PARAM_STR
    );

    foreach (
        $params as $key => $value
    ) {
        $countStmt->bindValue(
            $key,
            $value
        );
    }

    $countStmt->execute();

    $total =
        (int)
        $countStmt->fetchColumn();

    /*
     * ----------------------------------------------------------
     * SORT
     * ----------------------------------------------------------
     */

    $orderBy =
        zosan_get_sort_sql(
            $sort
        );

    /*
     * ----------------------------------------------------------
     * MAIN QUERY
     * ----------------------------------------------------------
     */

    $sql = "
        SELECT

            p.product_id,
            p.category_id,
            p.brand_id,

            p.product_name,
            p.product_slug,
            p.sku_prefix,

            p.short_description,
            p.description,

            p.base_price,
            p.compare_at_price,
            p.cost_price,
            p.currency,

            p.status,

            p.is_featured,
            p.is_new,
            p.is_on_sale,

            p.model_3d_url,
            p.ai_tags,

            p.seo_title,
            p.seo_description,

            p.rating_average,
            p.review_count,
            p.view_count,
            p.purchase_count,

            p.created_at,
            p.updated_at,
            p.deleted_at,

            b.brand_name,
            b.brand_slug,
            b.logo_url AS brand_logo_url,

            c.category_name,
            c.category_slug,

            pt.product_name
                AS translated_product_name,

            pt.short_description
                AS translated_short_description,

            pt.description
                AS translated_description,

            (
                SELECT
                    pi.image_url

                FROM product_images pi

                WHERE
                    pi.product_id =
                        p.product_id

                ORDER BY
                    pi.is_primary DESC,
                    pi.sort_order ASC,
                    pi.image_id ASC

                LIMIT 1
            ) AS primary_image,

            (
                SELECT
                    COALESCE(
                        SUM(vi.quantity),
                        0
                    )

                FROM product_variants pv2

                LEFT JOIN variant_inventories vi
                    ON vi.variant_id =
                       pv2.variant_id

                WHERE
                    pv2.product_id =
                        p.product_id

                    AND pv2.is_active = 1
            ) AS total_stock,

            (
                SELECT
                    COALESCE(
                        SUM(vi.reserved_quantity),
                        0
                    )

                FROM product_variants pv3

                LEFT JOIN variant_inventories vi
                    ON vi.variant_id =
                       pv3.variant_id

                WHERE
                    pv3.product_id =
                        p.product_id

                    AND pv3.is_active = 1
            ) AS total_reserved

        FROM products p

        LEFT JOIN brands b
            ON b.brand_id =
               p.brand_id

        LEFT JOIN categories c
            ON c.category_id =
               p.category_id

        LEFT JOIN product_translations pt
            ON pt.product_id =
               p.product_id

            AND pt.language_code =
               :language

        WHERE
            {$whereSql}

        ORDER BY
            {$orderBy}

        LIMIT :limit
        OFFSET :offset
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    /*
     * Bind language.
     */

    $stmt->bindValue(
        ':language',
        $language,
        PDO::PARAM_STR
    );

    /*
     * Bind regular filters.
     */

    foreach (
        $params as $key => $value
    ) {
        $stmt->bindValue(
            $key,
            $value
        );
    }

    /*
     * LIMIT/OFFSET must be integer.
     */

    $stmt->bindValue(
        ':limit',
        $limit,
        PDO::PARAM_INT
    );

    $stmt->bindValue(
        ':offset',
        $offset,
        PDO::PARAM_INT
    );

    $stmt->execute();

    $rows =
        $stmt->fetchAll();

    /*
     * ----------------------------------------------------------
     * SERIALIZE
     * ----------------------------------------------------------
     */

    $products = [];

    foreach (
        $rows as $row
    ) {

        $row =
            zosan_serialize_product(
                $row
            );

        /*
         * ------------------------------------------------------
         * Translation
         * ------------------------------------------------------
         */

        $row['translation'] = null;

        if (
            !empty($row['translated_product_name'])
        ) {

            $row['translation'] = [
                'language_code' =>
                $language,

                'product_name' =>
                $row['translated_product_name'],

                'short_description' =>
                $row['translated_short_description'],

                'description' =>
                $row['translated_description'],
            ];
        }

        /*
         * ------------------------------------------------------
         * Localized name
         * ------------------------------------------------------
         */

        $row['localized_name'] =
            $row['translated_product_name'] ??
            $row['product_name'];

        $row['localized_short_description'] =
            $row['translated_short_description'] ??
            $row['short_description'];

        /*
         * ------------------------------------------------------
         * Image
         * ------------------------------------------------------
         */

        $row['primary_image'] =
            $row['primary_image']
            ?: null;

        $row['image_url'] =
            $row['primary_image'];

        /*
         * ------------------------------------------------------
         * Stock
         * ------------------------------------------------------
         */

        $row['total_stock'] =
            (int)
            $row['total_stock'];

        $row['total_reserved'] =
            (int)
            $row['total_reserved'];

        $row['available_stock'] =
            max(
                0,
                $row['total_stock'] -
                    $row['total_reserved']
            );

        $row['stock_quantity'] =
            $row['total_stock'];

        /*
         * ------------------------------------------------------
         * Availability
         * ------------------------------------------------------
         */

        $row['is_available'] =
            $row['status'] ===
            'active' &&
            $row['available_stock'] >
            0;

        /*
         * ------------------------------------------------------
         * Discount
         * ------------------------------------------------------
         */

        $row['discount_percent'] =
            get_product_discount_percent(
                $row
            );

        /*
         * ------------------------------------------------------
         * Images
         *
         * List page only needs primary image.
         * Detail endpoint loads all images.
         * ------------------------------------------------------
         */

        $row['images'] = [];

        if (
            !empty($row['primary_image'])
        ) {
            $row['images'][] = [
                'image_url' =>
                $row['primary_image'],

                'is_primary' =>
                true,

                'sort_order' =>
                0,
            ];
        }

        /*
         * ------------------------------------------------------
         * Remove internal alias fields
         * ------------------------------------------------------
         */

        unset(
            $row['translated_product_name'],
            $row['translated_short_description'],
            $row['translated_description']
        );

        $products[] =
            $row;
    }

    /*
     * ----------------------------------------------------------
     * PAGINATION
     * ----------------------------------------------------------
     */

    $totalPages =
        $total > 0
        ? (int)
        ceil(
            $total /
                $limit
        )
        : 1;

    /*
     * Correct page if necessary.
     */

    if (
        $page > $totalPages &&
        $totalPages > 0
    ) {
        $page =
            $totalPages;
    }

    zosan_json_success(
        [
            'products' =>
            $products,

            'pagination' => [
                'page' =>
                $page,

                'limit' =>
                $limit,

                'total' =>
                $total,

                'total_pages' =>
                $totalPages,

                'totalPages' =>
                $totalPages,

                'has_next' =>
                $page <
                    $totalPages,

                'has_previous' =>
                $page > 1,
            ],
        ],
        'Lấy danh sách sản phẩm thành công.'
    );
}


/* ============================================================
   23. DISCOUNT HELPER
   ============================================================ */

function get_product_discount_percent(
    array $product
): int {

    $price =
        isset(
            $product['base_price']
        )
        ? (float)
        $product['base_price']
        : 0;

    $compare =
        isset(
            $product['compare_at_price']
        )
        ? (
            $product['compare_at_price'] !== null
            ? (float)
            $product['compare_at_price']
            : 0
        )
        : 0;

    if (
        $price <= 0 ||
        $compare <= $price
    ) {
        return 0;
    }

    return (int)
    round(
        (
            (
                $compare -
                $price
            )
            /
            $compare
        ) * 100
    );
}


/* ============================================================
   24. FIND PRODUCT BY SLUG / ID
   ============================================================ */

function zosan_find_product(
    PDO $pdo,
    string $identifier,
    string $language
): ?array {

    $identifier =
        trim(
            $identifier
        );

    if ($identifier === '') {
        return null;
    }

    $isNumericId =
        ctype_digit(
            $identifier
        );

    /*
     * ----------------------------------------------------------
     * Query
     * ----------------------------------------------------------
     */

    $sql = "
        SELECT

            p.product_id,
            p.category_id,
            p.brand_id,

            p.product_name,
            p.product_slug,
            p.sku_prefix,

            p.short_description,
            p.description,

            p.base_price,
            p.compare_at_price,
            p.cost_price,
            p.currency,

            p.status,

            p.is_featured,
            p.is_new,
            p.is_on_sale,

            p.model_3d_url,
            p.ai_tags,

            p.seo_title,
            p.seo_description,

            p.rating_average,
            p.review_count,
            p.view_count,
            p.purchase_count,

            p.created_at,
            p.updated_at,
            p.deleted_at,

            b.brand_id AS joined_brand_id,
            b.brand_name,
            b.brand_slug,
            b.description AS brand_description,
            b.logo_url AS brand_logo_url,
            b.website_url AS brand_website_url,

            c.category_id AS joined_category_id,
            c.category_name,
            c.category_slug,
            c.description AS category_description,
            c.image_url AS category_image_url,

            pt.language_code
                AS translation_language,

            pt.product_name
                AS translated_product_name,

            pt.short_description
                AS translated_short_description,

            pt.description
                AS translated_description,

            pt.seo_title
                AS translated_seo_title,

            pt.seo_description
                AS translated_seo_description

        FROM products p

        LEFT JOIN brands b
            ON b.brand_id =
               p.brand_id

        LEFT JOIN categories c
            ON c.category_id =
               p.category_id

        LEFT JOIN product_translations pt
            ON pt.product_id =
               p.product_id

            AND pt.language_code =
               :language

        WHERE
            p.deleted_at IS NULL

            AND p.status <>
                'draft'

            AND (
                " .
        (
            $isNumericId
            ? "p.product_id = :identifier"
            : "p.product_slug = :identifier"
        )
        . "
            )

        LIMIT 1
    ";

    $stmt =
        $pdo->prepare(
            $sql
        );

    $stmt->bindValue(
        ':language',
        $language,
        PDO::PARAM_STR
    );

    if (
        $isNumericId
    ) {

        $stmt->bindValue(
            ':identifier',
            (int)
            $identifier,
            PDO::PARAM_INT
        );
    } else {

        $stmt->bindValue(
            ':identifier',
            $identifier,
            PDO::PARAM_STR
        );
    }

    $stmt->execute();

    $product =
        $stmt->fetch();

    return $product
        ?: null;
}


/* ============================================================
   25. GET PRODUCT DETAIL
   ============================================================ */

function zosan_get_product_detail(
    PDO $pdo,
    string $identifier,
    string $language
): never {

    $product =
        zosan_find_product(
            $pdo,
            $identifier,
            $language
        );

    if (
        !$product
    ) {

        zosan_json_error(
            'Không tìm thấy sản phẩm.',
            404
        );
    }

    /*
     * ----------------------------------------------------------
     * Build full detail
     * ----------------------------------------------------------
     */

    $product =
        zosan_build_product_detail(
            $pdo,
            $product,
            $language
        );

    /*
     * ----------------------------------------------------------
     * Brand object
     * ----------------------------------------------------------
     */

    if (
        !empty($product['brand_id'])
    ) {

        $product['brand'] = [
            'brand_id' =>
            (int)
            $product['brand_id'],

            'brand_name' =>
            $product['brand_name'],

            'brand_slug' =>
            $product['brand_slug'],

            'description' =>
            $product['brand_description'],

            'logo_url' =>
            $product['brand_logo_url'],

            'website_url' =>
            $product['brand_website_url'],
        ];
    } else {

        $product['brand'] =
            null;
    }

    /*
     * ----------------------------------------------------------
     * Category object
     * ----------------------------------------------------------
     */

    if (
        !empty($product['category_id'])
    ) {

        $product['category'] = [
            'category_id' =>
            (int)
            $product['category_id'],

            'category_name' =>
            $product['category_name'],

            'category_slug' =>
            $product['category_slug'],

            'description' =>
            $product['category_description'],

            'image_url' =>
            $product['category_image_url'],
        ];
    } else {

        $product['category'] =
            null;
    }

    /*
     * ----------------------------------------------------------
     * Remove internal joined aliases
     * ----------------------------------------------------------
     */

    unset(
        $product['joined_brand_id'],
        $product['joined_category_id'],
        $product['translation_language'],
        $product['translated_product_name'],
        $product['translated_short_description'],
        $product['translated_description']
    );

    /*
     * ----------------------------------------------------------
     * Optional: attach inventory details per variant
     *
     * We do this on detail endpoint only.
     * ----------------------------------------------------------
     */

    foreach (
        $product['variants']
        as &$variant
    ) {

        $variant['inventory'] =
            zosan_get_variant_inventory(
                $pdo,
                (int)
                $variant['variant_id']
            );
    }

    unset($variant);

    /*
     * ----------------------------------------------------------
     * Return
     * ----------------------------------------------------------
     */

    zosan_json_success(
        [
            'product' =>
            $product,
        ],
        'Lấy chi tiết sản phẩm thành công.'
    );
}


/* ============================================================
   26. API ROUTER
   ============================================================ */

function zosan_handle_product_request(): never
{
    $pdo =
        zosan_get_pdo();

    /*
     * Only GET for now.
     *
     * CRUD admin will later be split into
     * dedicated admin endpoints.
     */

    $method =
        strtoupper(
            $_SERVER['REQUEST_METHOD'] ?? 'GET'
        );

    if (
        $method !== 'GET'
    ) {

        header(
            'Allow: GET, OPTIONS'
        );

        zosan_json_error(
            'Method không được hỗ trợ.',
            405
        );
    }

    $language =
        zosan_get_language();

    /*
     * ----------------------------------------------------------
     * Identify path parameter
     * ----------------------------------------------------------
     *
     * The route layer may set:
     *
     *   $_GET['slug']
     *
     * or:
     *
     *   $_GET['id']
     *
     * or:
     *
     *   $GLOBALS['product_identifier']
     *
     */

    $identifier =
        null;

    if (
        isset(
            $_GET['slug']
        )
    ) {
        $identifier =
            trim(
                (string)
                $_GET['slug']
            );
    }

    if (
        $identifier === null &&
        isset(
            $_GET['id']
        )
    ) {
        $identifier =
            trim(
                (string)
                $_GET['id']
            );
    }

    if (
        $identifier === null &&
        isset(
            $GLOBALS['product_identifier']
        )
    ) {
        $identifier =
            trim(
                (string)
                $GLOBALS['product_identifier']
            );
    }

    /*
     * ----------------------------------------------------------
     * Direct URI fallback
     * ----------------------------------------------------------
     *
     * Supports:
     *
     *   /products/123
     *   /products/adidas-adizero-adios-pro-4
     *
     * only when route layer did not already provide identifier.
     */

    if (
        $identifier === null
    ) {

        $requestUri =
            $_SERVER['REQUEST_URI'] ?? '';

        $path =
            parse_url(
                $requestUri,
                PHP_URL_PATH
            );

        $path =
            is_string($path)
            ? trim(
                $path,
                '/'
            )
            : '';

        $segments =
            $path === ''
            ? []
            : explode(
                '/',
                $path
            );

        /*
         * Find "products" segment.
         */

        $productsIndex =
            array_search(
                'products',
                $segments,
                true
            );

        if (
            $productsIndex !==
            false
        ) {

            $nextIndex =
                $productsIndex +
                1;

            if (
                isset(
                    $segments[$nextIndex]
                ) &&
                $segments[$nextIndex] !== ''
            ) {

                $candidate =
                    trim(
                        $segments[$nextIndex]
                    );

                /*
                 * Skip common endpoint names.
                 */

                if (
                    !in_array(
                        $candidate,
                        [
                            'index.php',
                            'search',
                            'categories',
                        ],
                        true
                    )
                ) {
                    $identifier =
                        $candidate;
                }
            }
        }
    }

    /*
     * ----------------------------------------------------------
     * Detail or List
     * ----------------------------------------------------------
     */

    if (
        $identifier !== null &&
        $identifier !== ''
    ) {

        zosan_get_product_detail(
            $pdo,
            $identifier,
            $language
        );
    }

    zosan_list_products(
        $pdo,
        $language
    );
}


/* ============================================================
   27. RUN
   ============================================================ */

try {

    zosan_handle_product_request();
} catch (
    PDOException $e
) {

    error_log(
        '[ZoSan Product PDO] ' .
            $e->getMessage()
    );

    zosan_json_error(
        'Lỗi cơ sở dữ liệu khi xử lý sản phẩm.',
        500
    );
} catch (
    Throwable $e
) {

    error_log(
        '[ZoSan Product Controller] ' .
            $e->getMessage()
    );

    zosan_json_error(
        'Đã xảy ra lỗi máy chủ khi xử lý sản phẩm.',
        500
    );
}
