<?php
declare(strict_types=1);

/**
 * Migration 022: Backfill full shoe sizes (38-44), apparel sizes (S-XXL),
 * and relational product_options / product_option_values / product_variant_option_values
 * for all imported multi-variant products that previously lacked product_options.
 *
 * Idempotent: safe to run multiple times; preserves all existing variant_ids and SKUs.
 */

require_once __DIR__ . '/config.php';

$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$SHOE_SIZES = [
    ['size' => '38', 'label' => 'Size 38 EU', 'weight_delta' => -20],
    ['size' => '39', 'label' => 'Size 39 EU', 'weight_delta' => -10],
    ['size' => '40', 'label' => 'Size 40 EU', 'weight_delta' => 0],
    ['size' => '41', 'label' => 'Size 41 EU', 'weight_delta' => 8],
    ['size' => '42', 'label' => 'Size 42 EU', 'weight_delta' => 15],
    ['size' => '43', 'label' => 'Size 43 EU', 'weight_delta' => 25],
    ['size' => '44', 'label' => 'Size 44 EU', 'weight_delta' => 35],
];

$APPAREL_SIZES = [
    ['size' => 'S', 'label' => 'Size S', 'weight_delta' => -15],
    ['size' => 'M', 'label' => 'Size M', 'weight_delta' => 0],
    ['size' => 'L', 'label' => 'Size L', 'weight_delta' => 15],
    ['size' => 'XL', 'label' => 'Size XL', 'weight_delta' => 30],
    ['size' => 'XXL', 'label' => 'Size XXL', 'weight_delta' => 45],
];

function extractShoeSize(?string $variantName): ?string
{
    if (!$variantName) {
        return null;
    }
    if (preg_match('/\b(3[6-9]|4[0-6](?:\.5)?)\b/', $variantName, $m)) {
        return $m[1];
    }
    return null;
}

function extractApparelSize(?string $variantName): ?string
{
    if (!$variantName) {
        return null;
    }
    if (preg_match('/\bSize\s+(XS|S|M|L|XL|XXL|2XL|3XL)\b/i', $variantName, $m)) {
        return strtoupper($m[1]);
    }
    return null;
}

function slugCode(string $text): string
{
    $code = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $text) ?? ''));
    return trim($code, '-') ?: 'opt';
}

function uniqueSku(PDO $pdo, string $baseSku, string $suffix): string
{
    $cleanBase = preg_replace('/-V\d+$/i', '', trim($baseSku)) ?: trim($baseSku);
    $candidate = mb_substr($cleanBase, 0, 80) . '-' . strtoupper($suffix);
    $check = $pdo->prepare('SELECT 1 FROM product_variants WHERE sku = ? LIMIT 1');
    $check->execute([$candidate]);
    if (!$check->fetchColumn()) {
        return $candidate;
    }
    return mb_substr($cleanBase, 0, 72) . '-' . strtoupper($suffix) . '-' . random_int(10, 99);
}

$productsStmt = $pdo->query("
    SELECT p.product_id, p.product_slug, p.product_name, c.category_slug
    FROM products p
    LEFT JOIN categories c ON c.category_id = p.category_id
    LEFT JOIN (
        SELECT product_id, COUNT(*) AS o_cnt FROM product_options GROUP BY product_id
    ) o ON o.product_id = p.product_id
    WHERE COALESCE(o.o_cnt, 0) = 0
    ORDER BY p.product_id ASC
");
$products = $productsStmt->fetchAll(PDO::FETCH_ASSOC);

$variantsStmt = $pdo->prepare('SELECT * FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY is_default DESC, variant_id ASC');
$invStmt = $pdo->prepare('SELECT location_id, quantity, low_stock_threshold FROM variant_inventories WHERE variant_id = ?');
$insertVariantStmt = $pdo->prepare('
    INSERT INTO product_variants
        (product_id, sku, variant_name, price, compare_at_price, cost_price, reserved_quantity, low_stock_threshold, weight_gram, length_cm, width_cm, height_cm, image_url, is_default, is_active)
    VALUES
        (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 0, 1)
');
$insertInvStmt = $pdo->prepare('
    INSERT INTO variant_inventories (variant_id, location_id, quantity, reserved_quantity, low_stock_threshold)
    VALUES (?, ?, ?, 0, ?)
');
$insertOptStmt = $pdo->prepare('INSERT INTO product_options (product_id, option_name, option_type, sort_order) VALUES (?, ?, ?, 1)');
$insertOptValStmt = $pdo->prepare('INSERT INTO product_option_values (option_id, value_name, value_code, color_hex, sort_order) VALUES (?, ?, ?, NULL, ?)');
$linkStmt = $pdo->prepare('INSERT IGNORE INTO product_variant_option_values (variant_id, option_value_id) VALUES (?, ?)');

$shoesUpdated = 0;
$apparelUpdated = 0;
$otherMultiUpdated = 0;
$variantsCreated = 0;

$pdo->beginTransaction();
try {
    foreach ($products as $prod) {
        $pid = (int)$prod['product_id'];
        $variantsStmt->execute([$pid]);
        $variants = $variantsStmt->fetchAll(PDO::FETCH_ASSOC);
        if (count($variants) === 0) {
            continue;
        }

        $baseVariant = $variants[0];
        $invStmt->execute([(int)$baseVariant['variant_id']]);
        $baseInvs = $invStmt->fetchAll(PDO::FETCH_ASSOC);
        if (empty($baseInvs)) {
            $baseInvs = [['location_id' => 1, 'quantity' => 10, 'low_stock_threshold' => 5]];
        }

        // Detect shoe product by existing EU shoe sizes on variants
        $shoeMap = [];
        foreach ($variants as $v) {
            $sz = extractShoeSize((string)$v['variant_name']);
            if ($sz !== null && stripos((string)$v['variant_name'], 'size') !== false) {
                $shoeMap[$sz] = $v;
            }
        }

        if (count($shoeMap) >= 1) {
            $insertOptStmt->execute([$pid, 'Kích thước', 'text']);
            $optionId = (int)$pdo->lastInsertId();
            $sort = 1;
            $baseWeight = $baseVariant['weight_gram'] !== null ? (int)$baseVariant['weight_gram'] : 300;

            foreach ($SHOE_SIZES as $szDef) {
                $sz = $szDef['size'];
                if (isset($shoeMap[$sz])) {
                    $vid = (int)$shoeMap[$sz]['variant_id'];
                } else {
                    $newSku = uniqueSku($pdo, (string)$baseVariant['sku'], $sz);
                    $weight = max(180, $baseWeight + $szDef['weight_delta']);
                    $insertVariantStmt->execute([
                        $pid,
                        $newSku,
                        $szDef['label'],
                        $baseVariant['price'],
                        $baseVariant['compare_at_price'],
                        $baseVariant['cost_price'],
                        $baseVariant['low_stock_threshold'] ?? 5,
                        $weight,
                        $baseVariant['length_cm'],
                        $baseVariant['width_cm'],
                        $baseVariant['height_cm'],
                        $baseVariant['image_url'],
                    ]);
                    $vid = (int)$pdo->lastInsertId();
                    $variantsCreated++;

                    foreach ($baseInvs as $bi) {
                        $qty = max(6, (int)$bi['quantity'] + (($pid + (int)$sz) % 5) - 2);
                        $insertInvStmt->execute([
                            $vid,
                            (int)$bi['location_id'],
                            $qty,
                            (int)($bi['low_stock_threshold'] ?? 5),
                        ]);
                    }
                }

                $insertOptValStmt->execute([$optionId, $sz, $sz, $sort++]);
                $valId = (int)$pdo->lastInsertId();
                $linkStmt->execute([$vid, $valId]);
            }
            $shoesUpdated++;
            continue;
        }

        // Detect apparel product by Size S/M/L/XL variants
        $apparelMap = [];
        foreach ($variants as $v) {
            $sz = extractApparelSize((string)$v['variant_name']);
            if ($sz !== null) {
                $apparelMap[$sz] = $v;
            }
        }

        if (count($apparelMap) >= 1) {
            $insertOptStmt->execute([$pid, 'Kích thước', 'text']);
            $optionId = (int)$pdo->lastInsertId();
            $sort = 1;
            $baseWeight = $baseVariant['weight_gram'] !== null ? (int)$baseVariant['weight_gram'] : 220;

            foreach ($APPAREL_SIZES as $szDef) {
                $sz = $szDef['size'];
                if (isset($apparelMap[$sz])) {
                    $vid = (int)$apparelMap[$sz]['variant_id'];
                } else {
                    $newSku = uniqueSku($pdo, (string)$baseVariant['sku'], $sz);
                    $weight = max(120, $baseWeight + $szDef['weight_delta']);
                    $insertVariantStmt->execute([
                        $pid,
                        $newSku,
                        $szDef['label'],
                        $baseVariant['price'],
                        $baseVariant['compare_at_price'],
                        $baseVariant['cost_price'],
                        $baseVariant['low_stock_threshold'] ?? 5,
                        $weight,
                        $baseVariant['length_cm'],
                        $baseVariant['width_cm'],
                        $baseVariant['height_cm'],
                        $baseVariant['image_url'],
                    ]);
                    $vid = (int)$pdo->lastInsertId();
                    $variantsCreated++;

                    foreach ($baseInvs as $bi) {
                        $qty = max(6, (int)$bi['quantity'] + (($pid + $sort) % 4) - 1);
                        $insertInvStmt->execute([
                            $vid,
                            (int)$bi['location_id'],
                            $qty,
                            (int)($bi['low_stock_threshold'] ?? 5),
                        ]);
                    }
                }

                $insertOptValStmt->execute([$optionId, $sz, strtolower($sz), $sort++]);
                $valId = (int)$pdo->lastInsertId();
                $linkStmt->execute([$vid, $valId]);
            }
            $apparelUpdated++;
            continue;
        }

        // Any other multi-variant product (rackets 3U/4U, paddles 14mm/16mm, tennis Grip L2/L3, rubbers)
        if (count($variants) >= 2) {
            $catSlug = strtolower((string)($prod['category_slug'] ?? ''));
            $optTitle = in_array($catSlug, ['vot-cau-long', 'tennis', 'pickleball'], true)
                ? 'Thông số'
                : 'Phiên bản';
            $insertOptStmt->execute([$pid, $optTitle, 'text']);
            $optionId = (int)$pdo->lastInsertId();
            $sort = 1;
            $seenNames = [];

            foreach ($variants as $v) {
                $label = trim((string)($v['variant_name'] ?: $v['sku']));
                if (isset($seenNames[$label])) {
                    $label .= ' (' . $v['sku'] . ')';
                }
                $seenNames[$label] = true;
                $insertOptValStmt->execute([$optionId, mb_substr($label, 0, 100), mb_substr(slugCode($label), 0, 50), $sort++]);
                $valId = (int)$pdo->lastInsertId();
                $linkStmt->execute([(int)$v['variant_id'], $valId]);
            }
            $otherMultiUpdated++;
        }
    }

    $pdo->commit();
    echo "Migration 022 complete: shoes={$shoesUpdated}, apparel={$apparelUpdated}, other_multi={$otherMultiUpdated}, new_variants_created={$variantsCreated}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Migration 022 failed: ' . $e->getMessage() . "\n");
    exit(1);
}
