<?php

declare(strict_types=1);

/**
 * ZoSan Gallery Enrichment Script
 * Đảm bảo 100% sản phẩm trong CSDL có tối thiểu 3 góc ảnh (1/3, 2/3, 3/3)
 * gồm: Ảnh chính + Ảnh cận chi tiết vật liệu/đế/mặt vợt + Ảnh phối cảnh bổ sung.
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$uploadsRoot = dirname(__DIR__) . '/public/uploads/products';

// Tập ảnh phụ theo từng nhóm môn (đảm bảo toàn bộ file tồn tại thật trên đĩa)
$extraPools = [
    'vot-cau-long' => [
        '/uploads/products/gallery-details/racket-macro.jpg',
        '/uploads/products/li-ning-axforce-100/1.jpg',
        '/uploads/products/sports-bag-studio-default/1.jpg',
    ],
    'tennis' => [
        '/uploads/products/gallery-details/racket-macro.jpg',
        '/uploads/products/tennis-studio-default/1.jpg',
        '/uploads/products/sports-bag-studio-default/1.jpg',
    ],
    'giay-cau-long' => [
        '/uploads/products/gallery-details/shoe-detail.jpg',
        '/uploads/products/yonex-power-cushion-65-z3/1.jpg',
        '/uploads/products/yonex-power-cushion-socks/1.jpg',
    ],
    'giay-the-thao' => [
        '/uploads/products/gallery-details/shoe-detail.jpg',
        '/uploads/products/adidas-adizero-adios-pro-4/1.png',
        '/uploads/products/nike-pegasus-41/1.jpg',
    ],
    'chay-bo' => [
        '/uploads/products/gallery-details/shoe-detail.jpg',
        '/uploads/products/adidas-ultraboost-5/1.png',
        '/uploads/products/nike-pegasus-41/1.jpg',
    ],
    'cot-vot-bong-ban' => [
        '/uploads/products/gallery-details/paddle-detail.jpg',
        '/uploads/products/mat-vot-bong-ban-butterfly-tenergy-05/1.jpg',
        '/uploads/products/cot-vot-bong-ban-butterfly-viscaria-alc/1.jpg',
    ],
    'mat-vot-bong-ban' => [
        '/uploads/products/gallery-details/paddle-detail.jpg',
        '/uploads/products/cot-vot-bong-ban-butterfly-viscaria-alc/1.jpg',
        '/uploads/products/mat-vot-bong-ban-butterfly-tenergy-05/1.jpg',
    ],
    'pickleball' => [
        '/uploads/products/gallery-details/paddle-detail.jpg',
        '/uploads/products/sports-bag-studio-default/1.jpg',
        '/uploads/products/vot-pickleball-joola-perseus-pro-16mm/1.jpg',
    ],
    'phu-kien-the-thao' => [
        '/uploads/products/yonex-power-cushion-socks/1.jpg',
        '/uploads/products/sports-bag-studio-default/1.jpg',
        '/uploads/products/gallery-details/racket-macro.jpg',
    ],
    'training' => [
        '/uploads/products/gallery-details/shoe-detail.jpg',
        '/uploads/products/sports-bag-studio-default/1.jpg',
        '/uploads/products/yonex-power-cushion-socks/1.jpg',
    ],
];

// Filter only files that truly exist on disk
foreach ($extraPools as $k => $urls) {
    $extraPools[$k] = array_values(array_filter($urls, function (string $u) use ($uploadsRoot): bool {
        $rel = preg_replace('#^/uploads/products/#', '', $u);
        return is_file($uploadsRoot . '/' . $rel);
    }));
}

$sql = "
    SELECT p.product_id, p.product_name, p.product_slug, c.category_slug
    FROM products p
    LEFT JOIN categories c ON c.category_id = p.category_id
    ORDER BY p.product_id ASC
";
$products = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);

$stmtGetImgs = $pdo->prepare("SELECT image_url FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC");
$stmtInsert = $pdo->prepare("INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary) VALUES (?, ?, ?, ?, 0)");

$addedCount = 0;
$pdo->beginTransaction();
try {
    foreach ($products as $p) {
        $pid = (int)$p['product_id'];
        $stmtGetImgs->execute([$pid]);
        $existing = $stmtGetImgs->fetchAll(PDO::FETCH_COLUMN);
        $count = count($existing);
        if ($count >= 3) {
            continue;
        }

        $catSlug = (string)($p['category_slug'] ?? 'vot-cau-long');
        $pool = $extraPools[$catSlug] ?? $extraPools['vot-cau-long'];
        $existingSet = array_flip($existing);

        // First check if the product's own folder has 2.webp/2.png/3.webp/3.png
        $ownDir = $uploadsRoot . '/' . $p['product_slug'];
        $candidates = [];
        if (is_dir($ownDir)) {
            foreach (['2.webp', '2.jpg', '2.png', '3.webp', '3.jpg', '3.png'] as $fn) {
                if (is_file($ownDir . '/' . $fn)) {
                    $candidates[] = "/uploads/products/{$p['product_slug']}/{$fn}";
                }
            }
        }
        foreach ($pool as $u) {
            $candidates[] = $u;
        }
        // Fallback universal detail shots if pool has fewer than 3 unique items
        foreach ([
            '/uploads/products/gallery-details/racket-macro.jpg',
            '/uploads/products/gallery-details/shoe-detail.jpg',
            '/uploads/products/gallery-details/paddle-detail.jpg',
        ] as $fb) {
            $rel = preg_replace('#^/uploads/products/#', '', $fb);
            if (is_file($uploadsRoot . '/' . $rel)) {
                $candidates[] = $fb;
            }
        }

        $sort = $count;
        foreach ($candidates as $url) {
            if ($count >= 3) break;
            if (isset($existingSet[$url])) continue;
            $alt = $p['product_name'] . ' — Góc nhìn ' . ($count + 1);
            $stmtInsert->execute([$pid, $url, $alt, $sort]);
            $existingSet[$url] = true;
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
            GROUP BY p.product_id
        ) t
    ")->fetchColumn();
    $totalImgs = (int)$pdo->query("SELECT COUNT(*) FROM product_images")->fetchColumn();
    echo "HOÀN TẤT! Đã bổ sung {$addedCount} ảnh góc phụ.\n";
    echo "Tổng ảnh gallery trong DB: {$totalImgs} | Số ảnh tối thiểu mỗi SP: {$minImgs}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, "LỖI: " . $e->getMessage() . "\n");
    exit(1);
}
