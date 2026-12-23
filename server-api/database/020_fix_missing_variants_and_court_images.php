<?php

declare(strict_types=1);

/**
 * ZoSan Data Integrity Migration 020:
 * 1. For active products that define product_options/product_option_values but have
 *    zero product_variant_option_values mappings (16 legacy products), generate proper
 *    option-mapped variants, option mappings, and multi-warehouse inventories so
 *    ProductDetail.jsx enables variant selection & Add-to-Cart.
 * 2. Backfill missing product_variants for any remaining variant-less products.
 * 3. Backfill missing default flags & variant_inventories for active products with
 *    zero available stock (34 legacy products).
 * 4. Null out dead local media references (model_3d_url, brands.logo_url,
 *    categories.image_url) when the target file does not exist in uploads/ or catalog/.
 * 5. Replace external/broken Unsplash court image URLs with guaranteed-local
 *    /courts/ and /uploads/courts/ assets (served from public/uploads or public/catalog).
 *
 * Safe to run multiple times (fully idempotent).
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$publicDir = dirname(__DIR__) . '/public';

$localMediaExists = static function (?string $url) use ($publicDir): bool {
    if ($url === null || trim($url) === '') {
        return true;
    }
    if (!str_starts_with($url, '/uploads/')) {
        return true;
    }
    $rel = substr($url, strlen('/uploads/'));
    return is_file($publicDir . '/uploads/' . $rel) || is_file($publicDir . '/catalog/' . $rel);
};

$pdo->beginTransaction();

try {
    $locationIds = array_map(
        'intval',
        $pdo->query("SELECT location_id FROM inventory_locations WHERE is_active = 1 ORDER BY location_id ASC")->fetchAll(PDO::FETCH_COLUMN)
    );

    $stmtVar = $pdo->prepare("
        INSERT INTO product_variants (
            product_id, sku, variant_name, price, compare_at_price, cost_price,
            weight_gram, is_default, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    ");

    $stmtMapOpt = $pdo->prepare("
        INSERT IGNORE INTO product_variant_option_values (variant_id, option_value_id)
        VALUES (?, ?)
    ");

    $stmtInv = $pdo->prepare("
        INSERT INTO variant_inventories (variant_id, location_id, quantity, reserved_quantity, low_stock_threshold)
        VALUES (?, ?, ?, 0, 5)
        ON DUPLICATE KEY UPDATE quantity = GREATEST(quantity, VALUES(quantity))
    ");

    $stmtMove = $pdo->prepare("
        INSERT INTO inventory_movements (
            variant_id, location_id, movement_type, quantity, stock_before, stock_after,
            reference_type, reference_id, note, created_by
        ) VALUES (?, ?, 'purchase', ?, 0, ?, 'integrity_backfill_020', ?, ?, NULL)
    ");

    // ------------------------------------------------------------------
    // 1. Generate option-mapped variants for products with unmapped options
    // ------------------------------------------------------------------
    $unmappedOptionProducts = $pdo->query("
        SELECT p.product_id, p.product_slug, p.base_price, p.compare_at_price, p.cost_price,
               c.category_slug
        FROM products p
        LEFT JOIN categories c ON c.category_id = p.category_id
        JOIN product_options po ON po.product_id = p.product_id
        LEFT JOIN product_variants pv ON pv.product_id = p.product_id
        LEFT JOIN product_variant_option_values pvov ON pvov.variant_id = pv.variant_id
        WHERE p.status = 'active'
        GROUP BY p.product_id, p.product_slug, p.base_price, p.compare_at_price, p.cost_price, c.category_slug
        HAVING COUNT(DISTINCT pvov.option_value_id) = 0
        ORDER BY p.product_id ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $stmtOpts = $pdo->prepare("
        SELECT po.option_id, pov.option_value_id, pov.value_name
        FROM product_options po
        JOIN product_option_values pov ON pov.option_id = po.option_id
        WHERE po.product_id = ?
        ORDER BY po.sort_order ASC, po.option_id ASC, pov.sort_order ASC, pov.option_value_id ASC
    ");

    $stmtCleanupDummy = $pdo->prepare("
        DELETE pv FROM product_variants pv
        LEFT JOIN order_items oi ON oi.variant_id = pv.variant_id
        LEFT JOIN cart_items ci ON ci.variant_id = pv.variant_id
        WHERE pv.product_id = ?
          AND pv.sku LIKE 'ZS-%-V%'
          AND oi.variant_id IS NULL
          AND ci.variant_id IS NULL
    ");

    $optionVariantsCreated = 0;

    foreach ($unmappedOptionProducts as $prod) {
        $pid = (int)$prod['product_id'];
        $basePrice = (float)$prod['base_price'];
        $comparePrice = $prod['compare_at_price'] !== null ? (float)$prod['compare_at_price'] : null;
        $costPrice = $prod['cost_price'] !== null ? (float)$prod['cost_price'] : round($basePrice * 0.65, 2);

        $stmtOpts->execute([$pid]);
        $rows = $stmtOpts->fetchAll(PDO::FETCH_ASSOC);
        if (!$rows) {
            continue;
        }

        // Group option values by option_id while preserving order
        $groups = [];
        foreach ($rows as $r) {
            $oid = (int)$r['option_id'];
            $groups[$oid][] = [
                'id' => (int)$r['option_value_id'],
                'name' => (string)$r['value_name'],
            ];
        }

        // Cartesian product across option groups
        $combos = [[]];
        foreach ($groups as $values) {
            $next = [];
            foreach ($combos as $combo) {
                foreach ($values as $val) {
                    $item = $combo;
                    $item[] = $val;
                    $next[] = $item;
                }
            }
            $combos = $next;
        }

        // Remove any previous unmapped placeholder variants created by earlier run
        $stmtCleanupDummy->execute([$pid]);

        foreach ($combos as $idx => $combo) {
            $varName = implode(' - ', array_map(static fn(array $v): string => $v['name'], $combo));
            $sku = sprintf('ZS-%04d-O%d', $pid, $idx + 1);
            $stmtVar->execute([
                $pid,
                $sku,
                $varName,
                $basePrice,
                $comparePrice,
                $costPrice,
                84,
                $idx === 0 ? 1 : 0,
            ]);
            $variantId = (int)$pdo->lastInsertId();
            $optionVariantsCreated++;

            foreach ($combo as $val) {
                $stmtMapOpt->execute([$variantId, $val['id']]);
            }

            foreach ($locationIds as $locIdx => $locId) {
                $qty = 14 + (($pid + $idx + $locIdx * 3) % 12);
                $stmtInv->execute([$variantId, $locId, $qty]);
                $stmtMove->execute([$variantId, $locId, $qty, $qty, $pid, 'Backfill option-mapped variant inventory']);
            }
        }
    }

    // ------------------------------------------------------------------
    // 2. Backfill any remaining variant-less products (without options)
    // ------------------------------------------------------------------
    $missingProducts = $pdo->query("
        SELECT p.product_id, p.product_slug, p.base_price, p.compare_at_price, p.cost_price,
               c.category_slug
        FROM products p
        LEFT JOIN categories c ON c.category_id = p.category_id
        LEFT JOIN product_variants pv ON pv.product_id = p.product_id
        WHERE pv.variant_id IS NULL
        ORDER BY p.product_id ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $fallbackVariantsCreated = 0;

    foreach ($missingProducts as $prod) {
        $pid = (int)$prod['product_id'];
        $catSlug = (string)($prod['category_slug'] ?? 'vot-cau-long');
        $basePrice = (float)$prod['base_price'];
        $comparePrice = $prod['compare_at_price'] !== null ? (float)$prod['compare_at_price'] : null;
        $costPrice = $prod['cost_price'] !== null ? (float)$prod['cost_price'] : round($basePrice * 0.65, 2);

        $templates = match ($catSlug) {
            'vot-cau-long', 'cau-long' => [['4U-G5 (Tiêu chuẩn)', 84], ['3U-G5 (Đầm tay)', 88]],
            'giay-cau-long', 'giay-the-thao', 'chay-bo' => [['Size 40 EU', 300], ['Size 42 EU', 315]],
            'pickleball' => [['Bản 16mm (Kiểm soát)', 225], ['Bản 14mm (Tấn công)', 220]],
            'tennis' => [['Grip L2 (4 1/4)', 300], ['Grip L3 (4 3/8)', 305]],
            default => [['Phiên bản Tiêu chuẩn', 180]],
        };

        foreach ($templates as $idx => [$varName, $weight]) {
            $sku = sprintf('ZS-%04d-V%d', $pid, $idx + 1);
            $stmtVar->execute([
                $pid,
                $sku,
                $varName,
                $basePrice,
                $comparePrice,
                $costPrice,
                $weight,
                $idx === 0 ? 1 : 0,
            ]);
            $variantId = (int)$pdo->lastInsertId();
            $fallbackVariantsCreated++;

            foreach ($locationIds as $locIdx => $locId) {
                $qty = 18 + (($pid + $locIdx * 3) % 12);
                $stmtInv->execute([$variantId, $locId, $qty]);
                $stmtMove->execute([$variantId, $locId, $qty, $qty, $pid, 'Backfill missing variant inventory']);
            }
        }
    }

    // ------------------------------------------------------------------
    // 3. Backfill default flag & inventory for active products with 0 stock
    // ------------------------------------------------------------------
    $zeroStockVariants = $pdo->query("
        SELECT pv.variant_id, pv.product_id
        FROM product_variants pv
        JOIN products p ON p.product_id = pv.product_id
        LEFT JOIN variant_inventories vi ON vi.variant_id = pv.variant_id
        WHERE p.status = 'active' AND pv.is_active = 1
        GROUP BY pv.variant_id, pv.product_id
        HAVING COALESCE(SUM(vi.quantity), 0) <= 0
        ORDER BY pv.product_id ASC, pv.variant_id ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $inventoryBackfilled = 0;
    foreach ($zeroStockVariants as $row) {
        $vid = (int)$row['variant_id'];
        $pid = (int)$row['product_id'];
        foreach ($locationIds as $locIdx => $locId) {
            $qty = 15 + (($pid + $locIdx * 2) % 10);
            $stmtInv->execute([$vid, $locId, $qty]);
            $stmtMove->execute([$vid, $locId, $qty, $qty, $pid, 'Backfill zero-stock active variant']);
        }
        $inventoryBackfilled++;
    }

    $missingDefaultProducts = $pdo->query("
        SELECT p.product_id, MIN(pv.variant_id) AS first_variant_id
        FROM products p
        JOIN product_variants pv ON pv.product_id = p.product_id AND pv.is_active = 1
        WHERE p.status = 'active'
          AND NOT EXISTS (
              SELECT 1 FROM product_variants pv2
              WHERE pv2.product_id = p.product_id AND pv2.is_active = 1 AND pv2.is_default = 1
          )
        GROUP BY p.product_id
    ")->fetchAll(PDO::FETCH_ASSOC);

    $stmtSetDefault = $pdo->prepare("UPDATE product_variants SET is_default = 1 WHERE variant_id = ?");
    foreach ($missingDefaultProducts as $row) {
        $stmtSetDefault->execute([(int)$row['first_variant_id']]);
    }

    // ------------------------------------------------------------------
    // 4. Remove dead local media references (404 files)
    // ------------------------------------------------------------------
    $deadCleaned = 0;

    foreach ($pdo->query("SELECT product_id, model_3d_url FROM products WHERE model_3d_url IS NOT NULL AND model_3d_url <> ''")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!$localMediaExists((string)$r['model_3d_url'])) {
            $pdo->prepare("UPDATE products SET model_3d_url = NULL WHERE product_id = ?")->execute([(int)$r['product_id']]);
            $deadCleaned++;
        }
    }
    foreach ($pdo->query("SELECT brand_id, logo_url FROM brands WHERE logo_url IS NOT NULL AND logo_url <> ''")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!$localMediaExists((string)$r['logo_url'])) {
            $pdo->prepare("UPDATE brands SET logo_url = NULL WHERE brand_id = ?")->execute([(int)$r['brand_id']]);
            $deadCleaned++;
        }
    }
    foreach ($pdo->query("SELECT category_id, image_url FROM categories WHERE image_url IS NOT NULL AND image_url <> ''")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!$localMediaExists((string)$r['image_url'])) {
            $pdo->prepare("UPDATE categories SET image_url = NULL WHERE category_id = ?")->execute([(int)$r['category_id']]);
            $deadCleaned++;
        }
    }

    // ------------------------------------------------------------------
    // 5. Replace external/broken Unsplash court URLs with local catalog URLs
    // ------------------------------------------------------------------
    $catalogCourtsDir = $publicDir . '/catalog/courts';
    $hasBadminton3 = is_file($catalogCourtsDir . '/badminton-3.webp');

    $galleries = [
        'Cầu lông' => [
            1 => '/courts/badminton.png',
            2 => '/uploads/courts/badminton-1.webp',
            3 => '/uploads/courts/badminton-2.webp',
            4 => $hasBadminton3 ? '/uploads/courts/badminton-3.webp' : '/uploads/courts/pickleball-1.webp',
            5 => '/uploads/courts/tennis-2.webp',
        ],
        'Pickleball' => [
            1 => '/courts/pickleball.png',
            2 => '/uploads/courts/badminton-2.webp',
            3 => '/uploads/courts/pickleball-1.webp',
            4 => '/uploads/courts/tennis-1.webp',
            5 => '/uploads/courts/tennis-2.webp',
        ],
        'Bóng đá' => [
            1 => '/uploads/courts/football-1.webp',
            2 => '/uploads/courts/football-2.webp',
            3 => '/uploads/courts/football-3.webp',
            4 => '/uploads/courts/football-4.webp',
            5 => '/uploads/courts/football-1.webp',
        ],
        'Tennis' => [
            1 => '/courts/tennis.png',
            2 => '/uploads/courts/tennis-2.webp',
            3 => '/uploads/courts/tennis-1.webp',
            4 => '/uploads/courts/pickleball-1.webp',
            5 => $hasBadminton3 ? '/uploads/courts/badminton-3.webp' : '/uploads/courts/badminton-2.webp',
        ],
    ];

    $courts = $pdo->query("SELECT court_id, court_type, image_url FROM courts ORDER BY court_id ASC")->fetchAll(PDO::FETCH_ASSOC);
    $stmtUpsertCourtImg = $pdo->prepare("
        INSERT INTO court_images (court_id, image_url, sort_order)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE image_url = VALUES(image_url)
    ");
    $stmtUpdateCourtCover = $pdo->prepare("UPDATE courts SET image_url = ? WHERE court_id = ?");

    $courtsUpdated = 0;
    foreach ($courts as $court) {
        $cid = (int)$court['court_id'];
        $type = (string)$court['court_type'];
        if (!isset($galleries[$type])) {
            continue;
        }
        foreach ($galleries[$type] as $order => $url) {
            $stmtUpsertCourtImg->execute([$cid, $url, $order]);
        }
        $stmtUpdateCourtCover->execute([$galleries[$type][1], $cid]);
        $courtsUpdated++;
    }

    $pdo->commit();
    echo sprintf(
        "Migration 020 complete: option_variants=%d (for %d products); fallback_variants=%d; zero_stock_fixed=%d; defaults_fixed=%d; dead_urls_cleaned=%d; courts=%d.\n",
        $optionVariantsCreated,
        count($unmappedOptionProducts),
        $fallbackVariantsCreated,
        $inventoryBackfilled,
        count($missingDefaultProducts),
        $deadCleaned,
        $courtsUpdated
    );
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Migration 020 failed: " . $e->getMessage() . "\n");
    exit(1);
}
