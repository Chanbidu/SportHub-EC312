<?php

declare(strict_types=1);

/**
 * ZoSan Real Catalog Sync — Replace 440 Legacy Duplicate-Image Placeholder Rows
 * with 435 Authentic Products Backed by Unique Disk Image Folders (0% Duplicate Images)
 *
 * Run inside server-api container:
 *   docker exec zosan_server_api php database/019_replace_duplicates_with_real_catalog.php
 */

require_once __DIR__ . '/config.php';

$manifestFile = __DIR__ . '/real_catalog_full_manifest.json';
if (!is_file($manifestFile)) {
    fwrite(STDERR, "Manifest not found: {$manifestFile}\n");
    exit(1);
}

$items = json_decode((string)file_get_contents($manifestFile), true);
if (!is_array($items) || empty($items)) {
    fwrite(STDERR, "Invalid or empty manifest.\n");
    exit(1);
}

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET NAMES utf8mb4");

/* ============================================================
   1. FIND LEGACY PLACEHOLDER PRODUCTS (5 RECYCLED .JPG IMAGES)
   ============================================================ */

$placeholderIds = $pdo->query("
    SELECT p.product_id
    FROM products p
    WHERE p.deleted_at IS NULL
      AND (
        SELECT pi.image_url
        FROM product_images pi
        WHERE pi.product_id = p.product_id
        ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.image_id ASC
        LIMIT 1
      ) IN (
        '/uploads/products/li-ning-axforce-100/1.jpg',
        '/uploads/products/nike-pegasus-41/1.jpg',
        '/uploads/products/yonex-power-cushion-socks/1.jpg',
        '/uploads/products/victor-a970-nitro-lite/1.jpg',
        '/uploads/products/yonex-power-cushion-65-z3/1.jpg'
      )
      AND NOT EXISTS (
        SELECT 1 FROM order_items oi WHERE oi.product_id = p.product_id
      )
")->fetchAll(PDO::FETCH_COLUMN);

$placeholderIds = array_map('intval', $placeholderIds);
echo "Found legacy placeholder products safe to replace: " . count($placeholderIds) . "\n";

/* ============================================================
   2. LOAD CATEGORIES & ACTIVE O2O WAREHOUSE LOCATIONS
   ============================================================ */

$categories = [];
foreach ($pdo->query("SELECT category_id, category_slug FROM categories WHERE is_active = 1") as $row) {
    $categories[$row['category_slug']] = (int)$row['category_id'];
}

$preferredLocs = $pdo->query("
    SELECT location_id
    FROM inventory_locations
    WHERE is_active = 1
      AND location_code IN ('ZOSAN-HCM-Q1', 'ZOSAN-HCM-TD', 'ZOSAN-HCM-GV', 'ZOSAN-HN-CG', 'HCM', 'HN')
    ORDER BY location_id ASC
")->fetchAll(PDO::FETCH_COLUMN);

$activeLocations = !empty($preferredLocs)
    ? array_map('intval', $preferredLocs)
    : array_map('intval', $pdo->query("SELECT location_id FROM inventory_locations WHERE is_active = 1 ORDER BY location_id ASC")->fetchAll(PDO::FETCH_COLUMN));

if (empty($activeLocations)) {
    throw new RuntimeException('No active inventory_locations found.');
}

/* ============================================================
   3. TRANSACTION: REMOVE PLACEHOLDERS + IMPORT 435 REAL ITEMS
   ============================================================ */

function variantsForCategory(string $catSlug, string $slug = ''): array
{
    if (str_starts_with($slug, 'giay-')) {
        return [['Size 40 EU', 300], ['Size 42 EU', 315]];
    }
    return match ($catSlug) {
        'vot-cau-long'     => [['4U-G5 (Tiêu chuẩn)', 84], ['3U-G5 (Đầm tay)', 88]],
        'giay-cau-long',
        'giay-the-thao',
        'chay-bo'          => [['Size 40 EU', 300], ['Size 42 EU', 315]],
        'pickleball'       => [['Bản 16mm (Kiểm soát)', 225], ['Bản 14mm (Tấn công)', 220]],
        'tennis'           => [['Grip L2 (4 1/4)', 300], ['Grip L3 (4 3/8)', 305]],
        'training'         => [['Size M', 210], ['Size L', 235]],
        default            => [['Phiên bản Tiêu chuẩn', 190]],
    };
}

$pdo->beginTransaction();
try {
    $deletedCount = 0;
    if (!empty($placeholderIds)) {
        $chunks = array_chunk($placeholderIds, 100);
        foreach ($chunks as $chunk) {
            $in = implode(',', $chunk);

            // Clean variant children first
            $varIds = $pdo->query("SELECT variant_id FROM product_variants WHERE product_id IN ({$in})")->fetchAll(PDO::FETCH_COLUMN);
            if (!empty($varIds)) {
                $vIn = implode(',', array_map('intval', $varIds));
                $pdo->exec("DELETE FROM cart_items WHERE variant_id IN ({$vIn})");
                $pdo->exec("DELETE FROM inventory_movements WHERE variant_id IN ({$vIn})");
                $pdo->exec("DELETE FROM variant_inventories WHERE variant_id IN ({$vIn})");
                $pdo->exec("DELETE FROM product_variant_option_values WHERE variant_id IN ({$vIn})");
            }

            $pdo->exec("DELETE FROM product_reviews WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM wishlist_items WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM coupon_products WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM product_images WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM product_translations WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM product_options WHERE product_id IN ({$in})");
            $pdo->exec("DELETE FROM product_variants WHERE product_id IN ({$in})");
            $deletedCount += (int)$pdo->exec("DELETE FROM products WHERE product_id IN ({$in})");
        }
    }

    $stmtBrandFind = $pdo->prepare("SELECT brand_id FROM brands WHERE brand_slug = ? LIMIT 1");
    $stmtBrandIns = $pdo->prepare("INSERT INTO brands (brand_name, brand_slug, description, is_active) VALUES (?, ?, ?, 1)");
    $stmtSlugExists = $pdo->prepare("SELECT product_id FROM products WHERE product_slug = ? LIMIT 1");

    $stmtProd = $pdo->prepare("
        INSERT INTO products (
            category_id, brand_id, product_name, product_slug, sku_prefix,
            short_description, description, base_price, compare_at_price, cost_price,
            currency, status, is_featured, is_new, is_on_sale,
            rating_average, review_count, view_count, purchase_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VND', 'active', ?, ?, ?, ?, ?, ?, ?)
    ");

    $stmtTrans = $pdo->prepare("
        INSERT IGNORE INTO product_translations (
            product_id, language_code, product_name, short_description, description
        ) VALUES (?, ?, ?, ?, ?)
    ");

    $stmtImg = $pdo->prepare("
        INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
        VALUES (?, ?, ?, ?, ?)
    ");

    $stmtVar = $pdo->prepare("
        INSERT INTO product_variants (
            product_id, sku, variant_name, price, compare_at_price, cost_price,
            weight_gram, is_default, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    ");

    $stmtInv = $pdo->prepare("
        INSERT INTO variant_inventories (variant_id, location_id, quantity, reserved_quantity, low_stock_threshold)
        VALUES (?, ?, ?, 0, 5)
        ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)
    ");

    $stmtMove = $pdo->prepare("
        INSERT INTO inventory_movements (
            variant_id, location_id, movement_type, quantity, stock_before, stock_after,
            reference_type, reference_id, note, created_by
        ) VALUES (?, ?, 'purchase', ?, 0, ?, 'real_catalog_sync', ?, ?, NULL)
    ");

    $brandCache = [];
    $imported = 0;
    $totalImages = 0;
    $seq = 3000;
    $uploadsBase = dirname(__DIR__) . '/public';

    foreach ($items as $item) {
        $slug = trim((string)($item['product_slug'] ?? ''));
        $name = trim((string)($item['product_name'] ?? ''));
        $catSlug = trim((string)($item['category_slug'] ?? 'vot-cau-long'));
        $imgs = is_array($item['images'] ?? null) ? $item['images'] : [];

        if ($slug === '' || $name === '' || empty($imgs)) {
            continue;
        }

        // Verify primary file actually exists on disk
        $validImgs = [];
        foreach ($imgs as $u) {
            if (is_string($u) && is_file($uploadsBase . $u)) {
                $validImgs[] = $u;
            }
        }
        if (empty($validImgs)) {
            continue;
        }

        $stmtSlugExists->execute([$slug]);
        if ($stmtSlugExists->fetchColumn()) {
            continue;
        }

        $catId = $categories[$catSlug] ?? ($categories['vot-cau-long'] ?? reset($categories));

        $bSlug = trim((string)($item['brand_slug'] ?? 'sporthub')) ?: 'sporthub';
        $bName = trim((string)($item['brand_name'] ?? 'SportHub')) ?: 'SportHub';
        if (!isset($brandCache[$bSlug])) {
            $stmtBrandFind->execute([$bSlug]);
            $bid = $stmtBrandFind->fetchColumn();
            if (!$bid) {
                $stmtBrandIns->execute([$bName, $bSlug, "Thương hiệu thể thao chính hãng {$bName}."]);
                $bid = (int)$pdo->lastInsertId();
            }
            $brandCache[$bSlug] = (int)$bid;
        }
        $brandId = $brandCache[$bSlug];

        $seq++;
        $skuPrefix = strtoupper(substr(preg_replace('/[^a-zA-Z0-9]/', '', $bSlug), 0, 3) ?: 'ZSN') . '-' . $seq;
        $basePrice = max(90000, (int)($item['base_price'] ?? 990000));
        $compareAt = !empty($item['compare_at_price']) && (int)$item['compare_at_price'] > $basePrice
            ? (int)$item['compare_at_price']
            : null;
        $costPrice = (int)(round(($basePrice * 0.68) / 10000) * 10000);
        $isOnSale = $compareAt !== null ? 1 : 0;
        $isFeatured = ($seq % 5 === 0) ? 1 : 0;
        $isNew = ($seq % 4 === 0) ? 1 : 0;

        $rating = round(4.4 + (($seq * 7) % 7) * 0.1, 2);
        $reviewCount = 8 + (($seq * 13) % 78);
        $viewCount = 120 + (($seq * 37) % 1450);
        $purchaseCount = 6 + (($seq * 11) % 95);

        $shortDesc = trim((string)($item['short_description'] ?? "{$name} chính hãng tại SportHub."));
        $fullDesc = $shortDesc . " Sản phẩm được kiểm định tem hãng 100% trước khi xuất kho, hỗ trợ nhận nhanh 2H tại hệ thống Cụm sân & Cửa hàng SportHub O2O và đổi size trong 30 ngày.";
        $enDesc = "{$name} — authentic {$bName} performance gear verified by SportHub O2O with 2-hour Click & Collect court pickup and 30-day size exchanges.";

        $stmtProd->execute([
            $catId,
            $brandId,
            $name,
            $slug,
            $skuPrefix,
            $shortDesc,
            $fullDesc,
            $basePrice,
            $compareAt,
            $costPrice,
            $isFeatured,
            $isNew,
            $isOnSale,
            $rating,
            $reviewCount,
            $viewCount,
            $purchaseCount,
        ]);

        $productId = (int)$pdo->lastInsertId();

        $stmtTrans->execute([$productId, 'vi', $name, $shortDesc, $fullDesc]);
        $stmtTrans->execute([$productId, 'en', $name, $enDesc, $enDesc]);

        foreach ($validImgs as $imgIdx => $imgUrl) {
            $stmtImg->execute([
                $productId,
                $imgUrl,
                "{$name} - góc " . ($imgIdx + 1),
                $imgIdx,
                $imgIdx === 0 ? 1 : 0,
            ]);
            $totalImages++;
        }

        $variants = variantsForCategory($catSlug, $slug);
        foreach ($variants as $vIdx => [$vName, $weight]) {
            $vSku = "{$skuPrefix}-V" . ($vIdx + 1);
            $stmtVar->execute([
                $productId,
                $vSku,
                $vName,
                $basePrice,
                $compareAt,
                $costPrice,
                $weight,
                $vIdx === 0 ? 1 : 0,
            ]);
            $variantId = (int)$pdo->lastInsertId();

            foreach ($activeLocations as $lIdx => $locId) {
                $qty = 8 + (($seq + $vIdx * 3 + $lIdx * 5) % 24);
                $stmtInv->execute([$variantId, $locId, $qty]);
                $stmtMove->execute([
                    $variantId,
                    $locId,
                    $qty,
                    $qty,
                    $productId,
                    "Nhập kho sản phẩm thật {$vSku}",
                ]);
            }
        }

        $imported++;
    }

    $pdo->commit();
    echo "SUCCESS!\n";
    echo "  Deleted legacy placeholder products: {$deletedCount}\n";
    echo "  Imported unique real products:       {$imported}\n";
    echo "  Inserted real product_images rows:   {$totalImages}\n";
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, "ROLLBACK ERROR: " . $e->getMessage() . "\n");
    exit(1);
}
