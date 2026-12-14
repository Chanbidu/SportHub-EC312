<?php

declare(strict_types=1);

/**
 * ZoSan Gallery Enrichment Script
 * Chỉ bổ sung ảnh góc phụ từ chính thư mục riêng của sản phẩm
 * (/uploads/products/<product_slug>/), loại bỏ trùng lặp theo SHA1.
 * Tuyệt đối không chèn ảnh từ sản phẩm khác hoặc ảnh studio mặc định dùng chung.
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$uploadsRoot = dirname(__DIR__) . '/public/uploads/products';

$sql = "
    SELECT p.product_id, p.product_name, p.product_slug
    FROM products p
    WHERE p.deleted_at IS NULL
    ORDER BY p.product_id ASC
";
$products = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);

$stmtGetImgs = $pdo->prepare("
    SELECT image_url
    FROM product_images
    WHERE product_id = ?
    ORDER BY is_primary DESC, sort_order ASC, image_id ASC
");
$stmtInsert = $pdo->prepare("
    INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
    VALUES (?, ?, ?, ?, 0)
");

$addedCount = 0;
$pdo->beginTransaction();
try {
    foreach ($products as $p) {
        $pid = (int)$p['product_id'];
        $slug = (string)$p['product_slug'];
        $ownDir = $uploadsRoot . '/' . $slug;
        if (!is_dir($ownDir)) {
            continue;
        }

        $stmtGetImgs->execute([$pid]);
        $existing = $stmtGetImgs->fetchAll(PDO::FETCH_COLUMN);
        $count = count($existing);
        if ($count >= 4) {
            continue;
        }

        $existingSet = array_flip($existing);
        $existingHashes = [];
        foreach ($existing as $url) {
            $rel = preg_replace('#^/uploads/products/#', '', (string)$url);
            $path = $uploadsRoot . '/' . $rel;
            if (is_file($path)) {
                $hash = sha1_file($path);
                if ($hash !== false) {
                    $existingHashes[$hash] = true;
                }
            }
        }

        $candidates = [];
        foreach (['1.webp', '1.jpg', '1.png', '2.webp', '2.jpg', '2.png', '3.webp', '3.jpg', '3.png', '4.webp', '4.jpg', '4.png', '5.webp', '5.jpg', '5.png'] as $fn) {
            $filePath = $ownDir . '/' . $fn;
            if (!is_file($filePath)) {
                continue;
            }
            $url = "/uploads/products/{$slug}/{$fn}";
            if (isset($existingSet[$url])) {
                continue;
            }
            $hash = sha1_file($filePath);
            if ($hash !== false && isset($existingHashes[$hash])) {
                continue;
            }
            $candidates[] = ['url' => $url, 'hash' => $hash];
        }

        $sort = $count;
        foreach ($candidates as $cand) {
            if ($count >= 4) {
                break;
            }
            $url = $cand['url'];
            $hash = $cand['hash'];
            if (isset($existingSet[$url]) || ($hash !== false && isset($existingHashes[$hash]))) {
                continue;
            }
            $alt = $p['product_name'] . ' — Ảnh ' . ($count + 1);
            $stmtInsert->execute([$pid, $url, $alt, $sort]);
            $existingSet[$url] = true;
            if ($hash !== false) {
                $existingHashes[$hash] = true;
            }
            $count++;
            $sort++;
            $addedCount++;
        }
    }
    $pdo->commit();
    $minImgs = (int)$pdo->query("
        SELECT MIN(cnt) FROM (
            SELECT COUNT(pi.image_id) AS cnt
            FROM products p
            LEFT JOIN product_images pi ON pi.product_id = p.product_id
            WHERE p.deleted_at IS NULL
            GROUP BY p.product_id
        ) t
    ")->fetchColumn();
    $totalImgs = (int)$pdo->query("SELECT COUNT(*) FROM product_images")->fetchColumn();
    echo "HOÀN TẤT! Đã bổ sung {$addedCount} ảnh hợp lệ từ thư mục riêng của sản phẩm.\n";
    echo "Tổng ảnh gallery trong DB: {$totalImgs} | Số ảnh tối thiểu mỗi SP: {$minImgs}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "LỖI: " . $e->getMessage() . "\n");
    exit(1);
}
