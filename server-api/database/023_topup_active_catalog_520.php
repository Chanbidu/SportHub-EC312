<?php

declare(strict_types=1);

/**
 * ZoSan Top-Up Catalog Migration 021:
 * Import 38 additional authentic active products (each with 3-4 unique real images)
 * from real_topup_38_manifest.json so the storefront displays 520 active products
 * (538 total rows in DB, keeping the 9 draft and 9 out_of_stock Admin demo items).
 *
 * Fully idempotent: skips any product_slug that already exists in `products`.
 *
 * Run inside server-api container:
 *   docker exec zosan_server_api php database/021_topup_active_catalog_520.php
 */

require_once __DIR__ . '/config.php';

$manifestFile = __DIR__ . '/real_topup_38_manifest.json';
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

// Load active categories
$categories = [];
foreach ($pdo->query("SELECT category_id, category_slug FROM categories WHERE is_active = 1") as $row) {
    $categories[$row['category_slug']] = (int)$row['category_id'];
}

// Load active O2O warehouse locations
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

function topupVariantsForCategory(string $catSlug, string $slug = ''): array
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

$uploadsBase = dirname(__DIR__) . '/public';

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
    ) VALUES (?, ?, 'purchase', ?, 0, ?, 'real_catalog_topup_021', ?, ?, NULL)
");

$brandCache = [];
$imported = 0;
$skipped = 0;
$totalImages = 0;
$seq = 4000;

$pdo->beginTransaction();
try {
    foreach ($items as $item) {
        $slug = trim((string)($item['product_slug'] ?? ''));
        $name = trim((string)($item['product_name'] ?? ''));
        $catSlug = trim((string)($item['category_slug'] ?? 'vot-cau-long'));
        $imgs = is_array($item['images'] ?? null) ? $item['images'] : [];

        if ($slug === '' || $name === '' || empty($imgs)) {
            $skipped++;
            continue;
        }

        $stmtSlugExists->execute([$slug]);
        if ($stmtSlugExists->fetchColumn()) {
            $skipped++;
            continue;
        }

        // Verify all referenced images exist locally (uploads/ or catalog/)
        $validImgs = [];
        foreach ($imgs as $u) {
            if (!is_string($u) || !str_starts_with($u, '/uploads/')) {
                continue;
            }
            $rel = substr($u, strlen('/uploads/'));
            if (is_file($uploadsBase . '/uploads/' . $rel) || is_file($uploadsBase . '/catalog/' . $rel)) {
                $validImgs[] = $u;
            }
        }
        if (count($validImgs) < 3) {
            echo "SKIP (less than 3 valid images): {$slug}\n";
            $skipped++;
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
            : (($seq % 3 === 0) ? (int)(round(($basePrice * 1.15) / 10000) * 10000) : null);
        $costPrice = (int)(round(($basePrice * 0.68) / 10000) * 10000);
        $isOnSale = $compareAt !== null ? 1 : 0;
        $isFeatured = ($seq % 5 === 0) ? 1 : 0;
        $isNew = 1;

        $rating = round(4.5 + (($seq * 7) % 6) * 0.1, 2);
        $reviewCount = 8 + (($seq * 13) % 68);
        $viewCount = 120 + (($seq * 37) % 1200);
        $purchaseCount = 6 + (($seq * 11) % 85);

        $shortDesc = trim((string)($item['short_description'] ?? "{$name} chính hãng tại SportHub."));
        if ($shortDesc === '') {
            $shortDesc = "{$name} — sản phẩm {$bName} chính hãng phân phối tại SportHub.";
        }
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
                "{$name} — Ảnh " . ($imgIdx + 1),
                $imgIdx,
                $imgIdx === 0 ? 1 : 0,
            ]);
            $totalImages++;
        }

        $variants = topupVariantsForCategory($catSlug, $slug);
        $locCount = min(3, count($activeLocations));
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

            for ($li = 0; $li < $locCount; $li++) {
                $locId = $activeLocations[($seq + $vIdx + $li) % count($activeLocations)];
                $qty = 8 + (($seq + $vIdx * 3 + $li * 5) % 23);
                $stmtInv->execute([$variantId, $locId, $qty]);
                $stmtMove->execute([
                    $variantId,
                    $locId,
                    $qty,
                    $qty,
                    $productId,
                    "Nhập kho bổ sung danh mục ({$vSku})",
                ]);
            }
        }

        $imported++;
    }

    $pdo->commit();

    $totalRows = (int)$pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
    $activeRows = (int)$pdo->query("SELECT COUNT(*) FROM products WHERE status = 'active' AND deleted_at IS NULL")->fetchColumn();
    $draftRows = (int)$pdo->query("SELECT COUNT(*) FROM products WHERE status = 'draft' AND deleted_at IS NULL")->fetchColumn();
    $oosRows = (int)$pdo->query("SELECT COUNT(*) FROM products WHERE status = 'out_of_stock' AND deleted_at IS NULL")->fetchColumn();

    echo "SUCCESS!\n";
    echo "  Imported new active products: {$imported}\n";
    echo "  Skipped (existing/invalid):   {$skipped}\n";
    echo "  Inserted product_images rows: {$totalImages}\n";
    echo "  DB counts -> total={$totalRows}, active={$activeRows}, draft={$draftRows}, out_of_stock={$oosRows}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "ROLLBACK ERROR: " . $e->getMessage() . "\n");
    exit(1);
}
