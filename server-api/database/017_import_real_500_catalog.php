<?php

declare(strict_types=1);

/**
 * ZoSan Real 500-Product Catalog Importer (100% Authentic Products & Unique Images)
 *
 * Đọc manifest real_500_manifest.json (sản phẩm thật + 3-4 ảnh riêng/sản phẩm đã tải
 * về public/uploads/products/<slug>/) và nạp đồng bộ vào:
 *   brands -> products -> product_translations -> product_images ->
 *   product_variants -> variant_inventories -> inventory_movements ('purchase')
 */

require_once __DIR__ . '/config.php';

$manifestFile = __DIR__ . '/real_500_manifest.json';
if (!is_file($manifestFile)) {
    fwrite(STDERR, "Không tìm thấy file manifest: {$manifestFile}\n");
    exit(1);
}

$items = json_decode((string)file_get_contents($manifestFile), true);
if (!is_array($items) || empty($items)) {
    fwrite(STDERR, "Manifest rỗng hoặc không hợp lệ.\n");
    exit(1);
}

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

// Load categories
$categories = [];
foreach ($pdo->query("SELECT category_id, category_slug FROM categories WHERE is_active = 1") as $row) {
    $categories[$row['category_slug']] = (int)$row['category_id'];
}

// Load active O2O locations
$preferredLocs = $pdo->query("
    SELECT location_id FROM inventory_locations
    WHERE is_active = 1 AND location_code IN ('ZOSAN-HCM-Q1', 'ZOSAN-HCM-TD', 'ZOSAN-HCM-GV', 'ZOSAN-HN-CG', 'HCM', 'HN')
    ORDER BY location_id ASC
")->fetchAll(PDO::FETCH_COLUMN);
$activeLocations = !empty($preferredLocs)
    ? array_map('intval', $preferredLocs)
    : array_map('intval', $pdo->query("SELECT location_id FROM inventory_locations WHERE is_active = 1")->fetchAll(PDO::FETCH_COLUMN));

$stmtBrandFind = $pdo->prepare("SELECT brand_id FROM brands WHERE brand_slug = ? LIMIT 1");
$stmtBrandIns = $pdo->prepare("INSERT INTO brands (brand_name, brand_slug, description, is_active) VALUES (?, ?, ?, 1)");
$stmtSlugExists = $pdo->prepare("SELECT product_id FROM products WHERE product_slug = ? LIMIT 1");

$stmtProd = $pdo->prepare("
    INSERT INTO products (
        category_id, brand_id, product_name, product_slug, sku_prefix,
        short_description, description, base_price, compare_at_price, cost_price,
        currency, status, is_featured, is_new, is_on_sale,
        rating_average, review_count, view_count, purchase_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VND', ?, ?, ?, ?, ?, ?, ?, ?)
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
    ) VALUES (?, ?, 'purchase', ?, 0, ?, 'real_catalog_import', ?, ?, NULL)
");

function variantsForCategory(string $catSlug): array
{
    return match ($catSlug) {
        'vot-cau-long'     => [['4U-G5 (Tiêu chuẩn)', 84], ['3U-G5 (Đầm tay)', 88]],
        'giay-cau-long',
        'giay-the-thao',
        'chay-bo'          => [['Size 40 EU', 300], ['Size 42 EU', 315]],
        'pickleball'       => [['Bản 16mm (Kiểm soát)', 225], ['Bản 14mm (Tấn công)', 220]],
        'tennis'           => [['Grip L2 (4 1/4)', 300], ['Grip L3 (4 3/8)', 305]],
        'training'         => [['Size M', 220], ['Size L', 240]],
        default            => [['Phiên bản Tiêu chuẩn', 180]],
    };
}

$brandCache = [];
$imported = 0;
$totalImages = 0;
$seq = 2000;

$pdo->beginTransaction();
try {
    foreach ($items as $idx => $item) {
        $slug = trim((string)($item['product_slug'] ?? ''));
        $name = trim((string)($item['product_name'] ?? ''));
        $catSlug = trim((string)($item['category_slug'] ?? 'vot-cau-long'));
        $imgs = is_array($item['images'] ?? null) ? $item['images'] : [];

        if ($slug === '' || $name === '' || count($imgs) < 3) {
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
        $basePrice = max(30000, (int)($item['base_price'] ?? 500000));
        $compareAt = !empty($item['compare_at_price']) && (int)$item['compare_at_price'] > $basePrice
            ? (int)$item['compare_at_price']
            : (($seq % 3 === 0) ? (int)(round(($basePrice * 1.15) / 10000) * 10000) : null);
        $costPrice = (int)(round(($basePrice * 0.70) / 10000) * 10000);
        $isOnSale = $compareAt !== null ? 1 : 0;

        // ~96% active, ~2% draft, ~2% out_of_stock for realistic Admin lifecycle management
        $status = 'active';
        if ($imported % 45 === 43) {
            $status = 'draft';
        } elseif ($imported % 45 === 44) {
            $status = 'out_of_stock';
        }

        $shortDesc = trim((string)($item['short_description'] ?? "{$name} chính hãng tại SportHub."));
        $fullDesc = $shortDesc . " Sản phẩm được kiểm định chính hãng trước khi giao, hỗ trợ nhận nhanh 2H tại hệ thống Cụm sân & Cửa hàng SportHub O2O.";

        $stmtProd->execute([
            $catId, $brandId, $name, $slug, $skuPrefix,
            $shortDesc, $fullDesc,
            $basePrice, $compareAt, $costPrice,
            $status,
            ($seq % 5 === 0) ? 1 : 0,
            ($seq % 4 === 0) ? 1 : 0,
            $isOnSale,
            round(4.4 + (($seq % 6) * 0.1), 2),
            6 + ($seq % 75),
            90 + ($seq % 800),
            5 + ($seq % 140),
        ]);
        $productId = (int)$pdo->lastInsertId();

        $stmtTrans->execute([$productId, 'vi', $name, $shortDesc, $fullDesc]);
        $stmtTrans->execute([$productId, 'en', $name, $shortDesc, $fullDesc]);

        // Insert ALL unique real downloaded images (3-4 per product)
        foreach ($imgs as $imgIdx => $imgUrl) {
            $stmtImg->execute([
                $productId,
                $imgUrl,
                "{$name} — Ảnh " . ($imgIdx + 1),
                $imgIdx,
                $imgIdx === 0 ? 1 : 0,
            ]);
            $totalImages++;
        }

        // Variants + O2O Inventory + Initial Purchase Movement Ledger
        $varDefs = variantsForCategory($catSlug);
        foreach ($varDefs as $vIdx => $vDef) {
            $sku = "{$skuPrefix}-V" . ($vIdx + 1);
            $stmtVar->execute([
                $productId, $sku, $vDef[0],
                $basePrice, $compareAt, $costPrice,
                $vDef[1], $vIdx === 0 ? 1 : 0,
            ]);
            $variantId = (int)$pdo->lastInsertId();

            $locCount = min(3, count($activeLocations));
            for ($li = 0; $li < $locCount; $li++) {
                $locId = $activeLocations[($seq + $li) % count($activeLocations)];
                if ($status === 'out_of_stock') {
                    $qty = 0;
                } elseif ($imported % 18 === 0 && $li === 0) {
                    $qty = 3; // Low stock sample for Admin alert
                } else {
                    $qty = 8 + (($seq + $li * 4) % 22);
                }

                $stmtInv->execute([$variantId, $locId, $qty]);
                if ($qty > 0) {
                    $stmtMove->execute([
                        $variantId, $locId, $qty, $qty,
                        $productId, "Nhập kho sản phẩm chính hãng ({$sku})",
                    ]);
                }
            }
        }

        $imported++;
    }

    $pdo->commit();
    $finalTotal = (int)$pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
    $invTotal = (int)$pdo->query("SELECT COUNT(*) FROM variant_inventories")->fetchColumn();
    $moveTotal = (int)$pdo->query("SELECT COUNT(*) FROM inventory_movements")->fetchColumn();
    echo "NHẬP THÀNH CÔNG {$imported} SẢN PHẨM THẬT VỚI {$totalImages} ẢNH RIÊNG!\n";
    echo "Tổng sản phẩm toàn hệ thống: {$finalTotal} | Tồn kho: {$invTotal} | Phiếu nhập kho: {$moveTotal}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, "LỖI IMPORT: " . $e->getMessage() . "\n");
    exit(1);
}
