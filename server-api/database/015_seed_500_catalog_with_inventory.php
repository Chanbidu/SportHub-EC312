<?php

declare(strict_types=1);

/**
 * ZoSan Catalog Expansion Script — 500 Products with Full Inventory & Movement Ledger
 *
 * Chạy trong container PHP:
 *   docker exec zosan_server_api php database/015_seed_500_catalog_with_inventory.php
 *
 * Bảo đảm:
 *  - Đạt đúng 500 sản phẩm đa dạng toàn bộ danh mục (Cầu lông, Giày cầu lông,
 *    Bóng bàn cốt/mặt, Pickleball, Tennis, Giày thể thao/Chạy bộ, Phụ kiện, Training).
 *  - Liên kết đầy đủ: products -> product_translations -> product_images ->
 *    product_variants -> variant_inventories (theo từng Cụm sân/Kho) ->
 *    inventory_movements (phiếu nhập kho 'purchase' chuẩn kiểm toán Admin).
 *  - Có phân bổ trạng thái (active / draft / out_of_stock) và mức tồn kho
 *    (bình thường / sắp hết / hết hàng) để Admin quản lý vòng đời kho thực tế.
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$TARGET_TOTAL = 500;

/* ============================================================
   1. ENSURE EXTRA BRANDS EXIST
   ============================================================ */

$extraBrands = [
    ['Wilson', 'wilson', 'Thương hiệu vợt Tennis và dụng cụ thể thao hàng đầu Hoa Kỳ.'],
    ['Babolat', 'babolat', 'Thương hiệu Tennis & Cầu lông danh tiếng từ Pháp.'],
    ['Head', 'head', 'Thương hiệu vợt Tennis và Pickleball chuyên nghiệp từ Áo.'],
    ['Kumpoo', 'kumpoo', 'Thương hiệu vợt và phụ kiện cầu lông phổ biến cho người chơi phong trào.'],
    ['Felet', 'felet', 'Thương hiệu cầu lông Malaysia với thiết kế nổi bật và độ bền cao.'],
    ['Apacs', 'apacs', 'Thương hiệu cầu lông nổi tiếng với hiệu năng vượt trội trong tầm giá.'],
];

$stmtBrandIns = $pdo->prepare("
    INSERT INTO brands (brand_name, brand_slug, description, is_active)
    VALUES (?, ?, ?, 1)
    ON DUPLICATE KEY UPDATE is_active = 1
");
foreach ($extraBrands as $b) {
    $stmtBrandIns->execute($b);
}

/* ============================================================
   2. LOAD LOOKUP MAPS
   ============================================================ */

$categories = [];
foreach ($pdo->query("SELECT category_id, category_slug, category_name FROM categories WHERE is_active = 1") as $row) {
    $categories[$row['category_slug']] = (int)$row['category_id'];
}

$brands = [];
foreach ($pdo->query("SELECT brand_id, brand_slug, brand_name FROM brands WHERE is_active = 1") as $row) {
    $brands[$row['brand_slug']] = [
        'id'   => (int)$row['brand_id'],
        'name' => $row['brand_name'],
    ];
}

$locations = [];
foreach ($pdo->query("SELECT location_id, location_code, location_name FROM inventory_locations WHERE is_active = 1 ORDER BY location_id ASC") as $row) {
    $locations[] = (int)$row['location_id'];
}
if (empty($locations)) {
    throw new RuntimeException('Không tìm thấy inventory_locations nào đang hoạt động.');
}

// Prefer O2O flagship locations if available
$preferredLocs = $pdo->query("
    SELECT location_id FROM inventory_locations
    WHERE is_active = 1 AND location_code IN ('ZOSAN-HCM-Q1', 'ZOSAN-HCM-TD', 'ZOSAN-HCM-GV', 'ZOSAN-HN-CG', 'HCM', 'HN')
    ORDER BY location_id ASC
")->fetchAll(PDO::FETCH_COLUMN);
$activeLocations = !empty($preferredLocs) ? array_map('intval', $preferredLocs) : $locations;

/* ============================================================
   3. COLLECT REAL EXISTING PRODUCT IMAGES BY CATEGORY
   ============================================================ */

$uploadsRoot = dirname(__DIR__) . '/public/uploads/products';
$badmintonImages = [];
if (is_dir($uploadsRoot)) {
    foreach (scandir($uploadsRoot) as $dir) {
        if ($dir === '.' || $dir === '..') continue;
        if (!str_contains($dir, 'vot-cau-long') && $dir !== 'li-ning-axforce-100' && $dir !== 'victor-thruster-ryuga-ii-pro') {
            continue;
        }
        $fullDir = $uploadsRoot . '/' . $dir;
        if (!is_dir($fullDir)) continue;
        foreach (['1.webp', '1.jpg', '1.png'] as $fname) {
            if (is_file($fullDir . '/' . $fname)) {
                $badmintonImages[] = "/uploads/products/{$dir}/{$fname}";
                break;
            }
        }
    }
}
if (empty($badmintonImages)) {
    $badmintonImages[] = '/uploads/products/li-ning-axforce-100/1.jpg';
}

$shoeImages = [];
foreach (['adidas-adizero-adios-pro-4', 'adidas-ultraboost-5', 'nike-pegasus-41', 'yonex-power-cushion-65-z3', 'victor-a970-nitro-lite'] as $sdir) {
    foreach (['1.jpg', '1.png', '1.webp'] as $fname) {
        if (is_file($uploadsRoot . '/' . $sdir . '/' . $fname)) {
            $shoeImages[] = "/uploads/products/{$sdir}/{$fname}";
            break;
        }
    }
}
if (empty($shoeImages)) {
    $shoeImages[] = '/uploads/products/nike-pegasus-41/1.jpg';
}

$imagePools = [
    'vot-cau-long'      => $badmintonImages,
    'giay-cau-long'     => ['/uploads/products/yonex-power-cushion-65-z3/1.jpg', '/uploads/products/victor-a970-nitro-lite/1.jpg'],
    'giay-the-thao'     => $shoeImages,
    'chay-bo'           => $shoeImages,
    'cot-vot-bong-ban'  => ['/uploads/products/cot-vot-bong-ban-butterfly-viscaria-alc/1.jpg'],
    'mat-vot-bong-ban'  => ['/uploads/products/mat-vot-bong-ban-butterfly-tenergy-05/1.jpg'],
    'pickleball'        => ['/uploads/products/vot-pickleball-joola-perseus-pro-16mm/1.jpg'],
    'tennis'            => is_file($uploadsRoot . '/tennis-studio-default/1.jpg')
        ? ['/uploads/products/tennis-studio-default/1.jpg']
        : ['/uploads/products/vot-pickleball-joola-perseus-pro-16mm/1.jpg'],
    'phu-kien-the-thao' => is_file($uploadsRoot . '/sports-bag-studio-default/1.jpg')
        ? ['/uploads/products/sports-bag-studio-default/1.jpg', '/uploads/products/yonex-power-cushion-socks/1.jpg']
        : ['/uploads/products/yonex-power-cushion-socks/1.jpg'],
    'training'          => is_file($uploadsRoot . '/sports-bag-studio-default/1.jpg')
        ? ['/uploads/products/sports-bag-studio-default/1.jpg', '/uploads/products/nike-pegasus-41/1.jpg']
        : $shoeImages,
];

/* ============================================================
   4. CATALOG BLUEPRINTS (REALISTIC SPORTS LINES)
   ============================================================ */

$blueprints = [
    [
        'category' => 'vot-cau-long',
        'count'    => 95,
        'brands'   => ['yonex', 'victor', 'li-ning', 'kumpoo', 'felet', 'apacs'],
        'series'   => [
            'yonex'   => ['Astrox 88D Pro', 'Astrox 99 Tour', 'Astrox 77 Play', 'Nanoflare 1000Z', 'Nanoflare 800 Pro', 'Arcsaber 11 Pro', 'Arcsaber 7 Tour', 'Duora Z-Strike'],
            'victor'  => ['Thruster Ryuga Metallic', 'Thruster K Falcon', 'Auraspeed 100X', 'Auraspeed 90K II', 'DriveX 10 Metallic', 'Jetspeed S12 II'],
            'li-ning' => ['Axforce 90 Tiger', 'Axforce 80', 'Halbertec 9000', 'Halbertec 8000', 'Bladex 900 Sun Max', 'Tectonic 7 Drive', 'Windstorm 72'],
            'kumpoo'  => ['Power Control K520 Pro', 'Balanced 11', 'Kirin Speed', 'Challenge 77', 'E58LS Light'],
            'felet'   => ['Woven TJ 1000', 'TJ Power V2', 'Aero Carbon', 'Evolution Pro', 'Nano Plus'],
            'apacs'   => ['Z-Ziggler Force', 'Nano Fusion Speed 722', 'Imperial Pro', 'Assailant Pro', 'Virtuoso Performance'],
        ],
        'editions' => ['2025 Edition', '2026 Pro', 'Limited Gold', 'Tour Version', 'Lite 5U', 'Power 4U', 'Control Edition', 'Master Series'],
        'priceMin' => 650000,
        'priceMax' => 4950000,
        'variants' => [['4U-G5 (83g)', 83], ['3U-G5 (88g)', 88]],
        'descVi'   => 'Vợt cầu lông khung carbon đàn hồi cao, tối ưu tốc độ vung vợt và độ ổn định mặt vợt. Miễn phí công đan cước & tặng quấn cán tại SportHub.',
        'descEn'   => 'High-modulus carbon badminton racket engineered for swing speed and frame stability. Complimentary stringing service at SportHub.',
    ],
    [
        'category' => 'giay-cau-long',
        'count'    => 52,
        'brands'   => ['yonex', 'victor', 'li-ning', 'mizuno'],
        'series'   => [
            'yonex'   => ['Power Cushion 65 Z4', 'Power Cushion Aerus Z2', 'Power Cushion Eclipsion Z3', 'Power Cushion Comfort Z3', 'Power Cushion Cascade Drive'],
            'victor'  => ['A970 Ace', 'P9200 III', 'S82 III NitroLite', 'VG2 Ace', 'A362 II'],
            'li-ning' => ['Blade Pro', 'Ranger VI Lite', 'Ultra IV', 'Saga Lite 6', 'Shadow Tour'],
            'mizuno'  => ['Wave Claw 3', 'Wave Fang 2 Fit', 'Wave Fang Pro', 'Gate Sky Plus 3'],
        ],
        'editions' => ['Trắng Xanh', 'Đen Vàng', 'Navy Đỏ', 'Bạc Neon', 'Wide 4E', 'Pro Indoor'],
        'priceMin' => 1150000,
        'priceMax' => 3650000,
        'variants' => [['Size 40 EU', 310], ['Size 42 EU', 325]],
        'descVi'   => 'Giày cầu lông chuyên dụng đế cao su non bám sân tuyệt đối, đệm giảm chấn bảo vệ cổ chân khi bật nhảy liên tục.',
        'descEn'   => 'Dedicated indoor court badminton shoes with non-marking gum outsole and responsive shock-absorbing midsole.',
    ],
    [
        'category' => 'giay-the-thao',
        'count'    => 45,
        'brands'   => ['adidas', 'nike', 'asics', 'mizuno', 'li-ning'],
        'series'   => [
            'adidas'  => ['Ultraboost 5X', 'Supernova Rise', 'Duramo Speed', 'SL20.3', 'Dropset 3'],
            'nike'    => ['Air Zoom Pegasus 41', 'Vomero 17', 'InfinityRN 4', 'Metcon 9', 'Winflo 11'],
            'asics'   => ['Gel-Kayano 31', 'Novablast 4', 'Gel-Nimbus 26', 'GT-2000 12'],
            'mizuno'  => ['Wave Rider 28', 'Wave Inspire 20', 'Neo Vista'],
            'li-ning' => ['Red Hare 7 Pro', 'Feidian 4 Challenger', 'Yueying 4'],
        ],
        'editions' => ['Core Black', 'Cloud White', 'Electric Blue', 'Solar Red', 'Carbon Gray'],
        'priceMin' => 1490000,
        'priceMax' => 5490000,
        'variants' => [['Size 41 EU', 265], ['Size 43 EU', 280]],
        'descVi'   => 'Giày thể thao chính hãng công nghệ đệm bọt siêu nhẹ, thân lưới thoáng khí hỗ trợ tập luyện và vận động cả ngày dài.',
        'descEn'   => 'Authentic athletic footwear with ultra-lightweight responsive foam and breathable engineered mesh upper.',
    ],
    [
        'category' => 'chay-bo',
        'count'    => 35,
        'brands'   => ['adidas', 'nike', 'asics', 'mizuno'],
        'series'   => [
            'adidas' => ['Adizero Boston 12', 'Adizero Takumi Sen 10', 'Adizero SL2', 'Adizero Prime X2 Strung'],
            'nike'   => ['Vaporfly Next% 3', 'Alphafly 3', 'Zoom Fly 6', 'Structure 25'],
            'asics'  => ['Metaspeed Sky Paris', 'Magic Speed 4', 'Superblast 2', 'Gel-Cumulus 26'],
            'mizuno' => ['Wave Rebellion Pro 2', 'Wave Rebellion Flash 2', 'Wave Sky 8'],
        ],
        'editions' => ['Marathon Race', 'Carbon Plate', 'Tempo Run', 'Night Pack', '2026 Colorway'],
        'priceMin' => 1950000,
        'priceMax' => 6450000,
        'variants' => [['Size 41 EU', 215], ['Size 42.5 EU', 228]],
        'descVi'   => 'Giày chạy bộ hiệu suất cao tối ưu hoàn trả năng lượng cho cự ly 10K, Half Marathon và Full Marathon.',
        'descEn'   => 'Performance running shoe engineered for high energy return across tempo runs and marathon race day.',
    ],
    [
        'category' => 'cot-vot-bong-ban',
        'count'    => 40,
        'brands'   => ['butterfly', 'dhs', 'yasaka', 'joola'],
        'series'   => [
            'butterfly' => ['Timo Boll ALC', 'Harimoto Innerforce ALC', 'Lin Yun-Ju Super ZLC', 'Fan Zhendong ALC', 'Sardius Tamca 5000', 'Primorac Off-'],
            'dhs'       => ['Hurricane Long 5X', 'Hurricane 301', 'Power G7', 'Fang Bo B2X', 'W968 National'],
            'yasaka'    => ['Ma Lin Extra Offensive', 'Ma Lin Carbon', 'Sweden Extra', 'Falck Carbon'],
            'joola'     => ['Vyzaryz Freeze HRD', 'Tezzo Paladin', 'Rosskopf Emotion'],
        ],
        'editions' => ['Cán FL (Đuôi cá)', 'Cán ST (Thẳng)', 'Cán CS (Vợt dọc)', 'Pro Select'],
        'priceMin' => 890000,
        'priceMax' => 6850000,
        'variants' => [['Cán FL - 86g', 86], ['Cán ST - 88g', 88]],
        'descVi'   => 'Cốt vợt bóng bàn chính hãng cấu trúc gỗ tuyển chọn kết hợp sợi Carbon/ALC cho cảm giác bóng đầm tay và tốc độ tấn công ổn định.',
        'descEn'   => 'Authentic table tennis blade crafted with selected wood plies and carbon reinforcement for crisp feel and speed.',
    ],
    [
        'category' => 'mat-vot-bong-ban',
        'count'    => 38,
        'brands'   => ['butterfly', 'dhs', 'yasaka', 'joola'],
        'series'   => [
            'butterfly' => ['Dignics 09C', 'Dignics 05', 'Tenergy 64', 'Tenergy 80', 'Glayzer 09C', 'Rozena'],
            'dhs'       => ['Hurricane 3 Provincial', 'Hurricane 8-80', 'Skyline 3 Neo', 'Gold Arc 8'],
            'yasaka'    => ['Rakza 7', 'Rakza X', 'Rakza Z Extra Hard', 'Mark V Classic'],
            'joola'     => ['Dynaryz AGR', 'Rhyzen CMD', 'Tronix ACC'],
        ],
        'editions' => ['Đỏ 2.1mm', 'Đen 2.1mm', 'Đỏ 1.9mm', 'Đen Max'],
        'priceMin' => 490000,
        'priceMax' => 1950000,
        'variants' => [['Màu Đỏ - 2.1mm', 66], ['Màu Đen - 2.1mm', 66]],
        'descVi'   => 'Mặt vợt bóng bàn tạo xoáy cao, độ bám tốt cho giật xung và giao bóng hiểm. Miễn phí công dán mặt bằng keo sữa tại SportHub.',
        'descEn'   => 'High-spin table tennis rubber sheet with responsive sponge. Complimentary professional gluing at SportHub.',
    ],
    [
        'category' => 'pickleball',
        'count'    => 45,
        'brands'   => ['joola', 'selkirk', 'head', 'yonex'],
        'series'   => [
            'joola'   => ['Ben Johns Hyperion C2 16mm', 'Scorpeus CFS 16mm', 'Magnus 3S 14mm', 'Perseus Mod TA-15', 'Radius CGS 16mm'],
            'selkirk' => ['LUXX Control Air Invikta', 'Vanguard Power Air S2', 'SLK Halo Control XL', 'SLK Evo Power Max', 'Amped Pro Air'],
            'head'    => ['Radical Tour Raw 15mm', 'Extreme Tour Max', 'Gravity Tour Lite'],
            'yonex'   => ['VCORE Pickleball Carbon', 'EZONE Pickleball 16mm'],
        ],
        'editions' => ['16mm Control', '14mm Power', 'Raw Carbon T700', 'Pro Tour', 'Elongated'],
        'priceMin' => 1650000,
        'priceMax' => 6490000,
        'variants' => [['16mm - 225g', 225], ['14mm - 220g', 220]],
        'descVi'   => 'Vợt Pickleball mặt Raw Carbon nhám tạo xoáy tối đa, lõi tổ ong giảm rung giúp kiểm soát dink và drop bóng chính xác.',
        'descEn'   => 'Raw carbon fiber Pickleball paddle with honeycomb polymer core for maximum spin and soft touch control.',
    ],
    [
        'category' => 'tennis',
        'count'    => 35,
        'brands'   => ['wilson', 'babolat', 'head', 'yonex'],
        'series'   => [
            'wilson'  => ['Blade 98 v9 16x19', 'Pro Staff 97 v14', 'Clash 100 v2', 'Ultra 100 v4', 'Shift 99 Pro'],
            'babolat' => ['Pure Aero 98', 'Pure Drive 100', 'Pure Strike 16x19', 'Evo Drive Lite'],
            'head'    => ['Speed MP 2024', 'Radical MP', 'Gravity Pro', 'Boom MP'],
            'yonex'   => ['EZONE 98', 'VCORE 100', 'Percept 97'],
        ],
        'editions' => ['300g Tour', '285g Lite', '305g Pro', 'Roland Garros', 'Night Session'],
        'priceMin' => 2890000,
        'priceMax' => 6250000,
        'variants' => [['Grip L2 (4 1/4)', 300], ['Grip L3 (4 3/8)', 305]],
        'descVi'   => 'Vợt Tennis khung Graphite cao cấp tối ưu lực đánh, độ xoáy topspin và cảm giác chạm bóng ổn định trên mọi mặt sân.',
        'descEn'   => 'Pro graphite tennis racquet engineered for effortless spin, stability, and precision across all court surfaces.',
    ],
    [
        'category' => 'phu-kien-the-thao',
        'count'    => 32,
        'brands'   => ['yonex', 'victor', 'li-ning', 'butterfly', 'joola', 'wilson'],
        'series'   => [
            'yonex'     => ['Cước đan vợt BG65 Titanium', 'Cước đan vợt BG80 Power', 'Cước Exbolt 65', 'Quấn cán AC102EX (Hộp 3 cái)', 'Balo cầu lông Pro Backpack', 'Ống cầu lông Aerosensa 30'],
            'victor'    => ['Cước VBS-66 Nano', 'Quấn cán GR262', 'Túi vợt 6 ngăn Rectangular', 'Băng cổ tay thấm mồ hôi'],
            'li-ning'   => ['Cước No.1 Boost', 'Balo thể thao ABDS', 'Quấn cán GP1000', 'Túi đựng giày chống nước'],
            'butterfly' => ['Bóng bàn 3 sao R40+ (Hộp 6 quả)', 'Keo dán mặt vợt Free Chack II', 'Bao đựng vợt bóng bàn Hard Case'],
            'joola'     => ['Bóng Pickleball Primo Outdoor (Hộp 4 quả)', 'Balo Pickleball Vision II', 'Băng chì cân chỉnh vợt'],
            'wilson'    => ['Quấn cán Pro Overgrip', 'Bóng Tennis US Open (Hộp 3 quả)', 'Giảm rung mặt vợt Pro Feel'],
        ],
        'editions' => ['Tiêu chuẩn', 'Combo Tiết kiệm', 'Chính hãng Pro'],
        'priceMin' => 65000,
        'priceMax' => 1450000,
        'variants' => [['Phiên bản Tiêu chuẩn', 120]],
        'descVi'   => 'Phụ kiện thể thao chính hãng thiết yếu cho thi đấu và tập luyện hàng ngày, luôn có sẵn tại các cụm sân SportHub.',
        'descEn'   => 'Essential authentic sports accessories for daily training and match play, available for 2H pickup at SportHub.',
    ],
    [
        'category' => 'training',
        'count'    => 28,
        'brands'   => ['adidas', 'nike', 'li-ning', 'asics'],
        'series'   => [
            'adidas'  => ['Dây nhảy tốc độ Speed Rope', 'Thảm tập Yoga/Core 8mm', 'Băng bảo vệ gối Performance', 'Bình nước thể thao 750ml', 'Găng tay tập Gym Essential'],
            'nike'    => ['Băng đô thấm mồ hôi Swoosh', 'Túi trống tập luyện Brasilia M', 'Bóng lăn massage phục hồi cơ', 'Dây kháng lực Resistance Band Set'],
            'li-ning' => ['Áo tập khô nhanh AT Dry', 'Quần short thể thao thoáng khí', 'Băng bảo vệ cổ chân Pro', 'Tạ tay cao su 5kg (Cặp)'],
            'asics'   => ['Vớ chạy bộ chống phồng rộp', 'Túi đeo hông chạy bộ Waistpack', 'Nón lưỡi trai chạy bộ Lightweight'],
        ],
        'editions' => ['Pro Series', 'Active Fit', '2026 Edition'],
        'priceMin' => 145000,
        'priceMax' => 1290000,
        'variants' => [['Size Tiêu chuẩn', 350]],
        'descVi'   => 'Dụng cụ hỗ trợ tập bổ trợ thể lực, phục hồi cơ bắp và bảo vệ khớp cho VĐV cầu lông, bóng bàn, pickleball và chạy bộ.',
        'descEn'   => 'Strength, conditioning, and recovery training gear designed for racquet sports and endurance athletes.',
    ],
];

/* ============================================================
   5. EXECUTE SEED UP TO EXACTLY 500 PRODUCTS
   ============================================================ */

$currentTotal = (int)$pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
echo "Hiện có {$currentTotal} sản phẩm trong CSDL.\n";

if ($currentTotal >= $TARGET_TOTAL) {
    echo "CSDL đã đạt >= {$TARGET_TOTAL} sản phẩm. Không cần thêm mới.\n";
    exit(0);
}

$needed = $TARGET_TOTAL - $currentTotal;
echo "Cần bổ sung thêm {$needed} sản phẩm để đạt đúng {$TARGET_TOTAL} sản phẩm...\n";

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
    VALUES (?, ?, ?, 0, 1)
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
    ) VALUES (?, ?, 'purchase', ?, 0, ?, 'initial_import', ?, ?, NULL)
");

$stmtSlugExists = $pdo->prepare("SELECT 1 FROM products WHERE product_slug = ? LIMIT 1");

function slugify(string $text): string
{
    $map = [
        'à'=>'a','á'=>'a','ạ'=>'a','ả'=>'a','ã'=>'a','â'=>'a','ầ'=>'a','ấ'=>'a','ậ'=>'a','ẩ'=>'a','ẫ'=>'a','ă'=>'a','ằ'=>'a','ắ'=>'a','ặ'=>'a','ẳ'=>'a','ẵ'=>'a',
        'è'=>'e','é'=>'e','ẹ'=>'e','ẻ'=>'e','ẽ'=>'e','ê'=>'e','ề'=>'e','ế'=>'e','ệ'=>'e','ể'=>'e','ễ'=>'e',
        'ì'=>'i','í'=>'i','ị'=>'i','ỉ'=>'i','ĩ'=>'i',
        'ò'=>'o','ó'=>'o','ọ'=>'o','ỏ'=>'o','õ'=>'o','ô'=>'o','ồ'=>'o','ố'=>'o','ộ'=>'o','ổ'=>'o','ỗ'=>'o','ơ'=>'o','ờ'=>'o','ớ'=>'o','ợ'=>'o','ở'=>'o','ỡ'=>'o',
        'ù'=>'u','ú'=>'u','ụ'=>'u','ủ'=>'u','ũ'=>'u','ư'=>'u','ừ'=>'u','ứ'=>'u','ự'=>'u','ử'=>'u','ữ'=>'u',
        'ỳ'=>'y','ý'=>'y','ỵ'=>'y','ỷ'=>'y','ỹ'=>'y','đ'=>'d',
        'À'=>'a','Á'=>'a','Ạ'=>'a','Ả'=>'a','Ã'=>'a','Â'=>'a','Ầ'=>'a','Ấ'=>'a','Ậ'=>'a','Ẩ'=>'a','Ẫ'=>'a','Ă'=>'a','Ằ'=>'a','Ắ'=>'a','Ặ'=>'a','Ẳ'=>'a','Ẵ'=>'a',
        'È'=>'e','É'=>'e','Ẹ'=>'e','Ẻ'=>'e','Ẽ'=>'e','Ê'=>'e','Ề'=>'e','Ế'=>'e','Ệ'=>'e','Ể'=>'e','Ễ'=>'e',
        'Ì'=>'i','Í'=>'i','Ị'=>'i','Ỉ'=>'i','Ĩ'=>'i',
        'Ò'=>'o','Ó'=>'o','Ọ'=>'o','Ỏ'=>'o','Õ'=>'o','Ô'=>'o','Ồ'=>'o','Ố'=>'o','Ộ'=>'o','Ổ'=>'o','Ỗ'=>'o','Ơ'=>'o','Ờ'=>'o','Ớ'=>'o','Ợ'=>'o','Ở'=>'o','Ỡ'=>'o',
        'Ù'=>'u','Ú'=>'u','Ụ'=>'u','Ủ'=>'u','Ũ'=>'u','Ư'=>'u','Ừ'=>'u','Ứ'=>'u','Ự'=>'u','Ử'=>'u','Ữ'=>'u',
        'Ỳ'=>'y','Ý'=>'y','Ỵ'=>'y','Ỷ'=>'y','Ỹ'=>'y','Đ'=>'d',
    ];
    $s = strtr($text, $map);
    $s = strtolower($s);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim((string)$s, '-');
}

$created = 0;
$seq = 1000;

$pdo->beginTransaction();
try {
    foreach ($blueprints as $bp) {
        if ($created >= $needed) break;

        $catSlug = $bp['category'];
        if (!isset($categories[$catSlug])) continue;
        $catId = $categories[$catSlug];
        $pool = $imagePools[$catSlug] ?? $badmintonImages;

        $catPrefix = [
            'vot-cau-long'      => 'Vợt cầu lông',
            'giay-cau-long'     => 'Giày cầu lông',
            'giay-the-thao'     => 'Giày thể thao',
            'chay-bo'           => 'Giày chạy bộ',
            'cot-vot-bong-ban'  => 'Cốt vợt bóng bàn',
            'mat-vot-bong-ban'  => 'Mặt vợt bóng bàn',
            'pickleball'        => 'Vợt Pickleball',
            'tennis'            => 'Vợt Tennis',
            'phu-kien-the-thao' => 'Phụ kiện',
            'training'          => 'Dụng cụ Training',
        ][$catSlug] ?? 'Sản phẩm';

        $bpCreated = 0;
        $attempts = 0;
        while ($bpCreated < $bp['count'] && $created < $needed && $attempts < $bp['count'] * 6) {
            $attempts++;
            $brandSlug = $bp['brands'][($attempts - 1) % count($bp['brands'])];
            if (!isset($brands[$brandSlug])) continue;
            $brandId = $brands[$brandSlug]['id'];
            $brandName = $brands[$brandSlug]['name'];

            $seriesList = $bp['series'][$brandSlug] ?? ['Pro Series'];
            $seriesName = $seriesList[(int)(($attempts - 1) / count($bp['brands'])) % count($seriesList)];
            $edition = $bp['editions'][($attempts + $seq) % count($bp['editions'])];

            // Avoid duplicating category prefix if series already contains Vietnamese type word
            $hasPrefix = preg_match('/^(Cước|Quấn|Balo|Túi|Ống|Băng|Bóng|Keo|Bao|Dây|Thảm|Bình|Găng|Áo|Quần|Tạ|Vớ|Nón|Giảm)/u', $seriesName);
            $productName = $hasPrefix
                ? "{$seriesName} {$brandName} {$edition}"
                : "{$catPrefix} {$brandName} {$seriesName} {$edition}";

            $slug = slugify($productName);
            $stmtSlugExists->execute([$slug]);
            if ($stmtSlugExists->fetchColumn()) {
                $slug .= '-' . $seq;
                $productName .= " #{$seq}";
            }

            $seq++;
            $skuPrefix = strtoupper(substr(preg_replace('/[^a-zA-Z0-9]/', '', $brandSlug), 0, 3)) . '-' . $seq;

            // Realistic rounded price (multiple of 10,000 VND)
            $stepCount = max(1, (int)(($bp['priceMax'] - $bp['priceMin']) / 50000));
            $basePrice = $bp['priceMin'] + (($seq * 7 + $attempts * 3) % ($stepCount + 1)) * 50000;
            $isOnSale = ($seq % 3 !== 0) ? 1 : 0;
            $compareAt = $isOnSale ? (int)(round(($basePrice * (1.10 + (($seq % 4) * 0.04))) / 10000) * 10000) : null;
            $costPrice = (int)(round(($basePrice * 0.68) / 10000) * 10000);

            // Realistic status lifecycle for Admin demo: ~2% draft, ~2% out_of_stock, 96% active
            $status = 'active';
            if ($created % 47 === 45) {
                $status = 'draft';
            } elseif ($created % 47 === 46) {
                $status = 'out_of_stock';
            }

            $isFeatured = ($seq % 5 === 0) ? 1 : 0;
            $isNew = ($seq % 4 === 0) ? 1 : 0;
            $ratingAvg = round(4.3 + (($seq % 7) * 0.1), 2);
            $reviewCount = 5 + ($seq % 85);
            $viewCount = 80 + ($seq % 900);
            $purchaseCount = 8 + ($seq % 160);

            $stmtProd->execute([
                $catId, $brandId, $productName, $slug, $skuPrefix,
                $bp['descVi'],
                $bp['descVi'] . " Sản phẩm phân phối chính hãng bởi SportHub O2O, bảo hành điện tử theo mã đơn hàng.",
                $basePrice, $compareAt, $costPrice,
                $status, $isFeatured, $isNew, $isOnSale,
                $ratingAvg, $reviewCount, $viewCount, $purchaseCount,
            ]);
            $productId = (int)$pdo->lastInsertId();

            // Translations (VI & EN)
            $stmtTrans->execute([$productId, 'vi', $productName, $bp['descVi'], $bp['descVi']]);
            $stmtTrans->execute([$productId, 'en', "{$brandName} {$seriesName} {$edition}", $bp['descEn'], $bp['descEn']]);

            // Image from verified category pool
            $imgUrl = $pool[$seq % count($pool)];
            $stmtImg->execute([$productId, $imgUrl, $productName]);

            // Variants + Inventory per O2O location + Initial Import Movement Ledger
            foreach ($bp['variants'] as $vIdx => $vDef) {
                $vName = $vDef[0];
                $vWeight = $vDef[1];
                $sku = "{$skuPrefix}-V" . ($vIdx + 1);
                $vPrice = $basePrice + ($vIdx * 30000);
                $vCompare = $compareAt ? ($compareAt + ($vIdx * 30000)) : null;

                $stmtVar->execute([
                    $productId, $sku, $vName, $vPrice, $vCompare, $costPrice,
                    $vWeight, $vIdx === 0 ? 1 : 0,
                ]);
                $variantId = (int)$pdo->lastInsertId();

                // Assign stock across 3 O2O locations
                $locCount = min(3, count($activeLocations));
                for ($li = 0; $li < $locCount; $li++) {
                    $locId = $activeLocations[($seq + $li) % count($activeLocations)];
                    if ($status === 'out_of_stock') {
                        $qty = 0;
                    } elseif ($created % 19 === 0 && $li === 0) {
                        $qty = 3; // Low stock alert sample for Admin
                    } else {
                        $qty = 8 + (($seq + $li * 5) % 24);
                    }

                    $stmtInv->execute([$variantId, $locId, $qty]);
                    if ($qty > 0) {
                        $stmtMove->execute([
                            $variantId,
                            $locId,
                            $qty,
                            $qty,
                            $productId,
                            "Nhập kho khởi tạo hệ thống ({$sku})",
                        ]);
                    }
                }
            }

            $created++;
            $bpCreated++;
        }
    }

    // If still short of 500 due to blueprint sum, top up in vot-cau-long
    $topUpIdx = 1;
    while ($created < $needed) {
        $catId = $categories['vot-cau-long'] ?? reset($categories);
        $brandSlug = ['yonex', 'victor', 'li-ning', 'butterfly', 'joola'][$topUpIdx % 5];
        $brandId = $brands[$brandSlug]['id'];
        $brandName = $brands[$brandSlug]['name'];
        $seq++;
        $productName = "Phiên bản Đặc biệt {$brandName} Pro Sport #{$seq}";
        $slug = slugify($productName);
        $skuPrefix = 'ZSN-' . $seq;
        $basePrice = 1290000 + (($seq % 12) * 200000);
        $compareAt = $basePrice + 250000;
        $costPrice = (int)($basePrice * 0.68);

        $stmtProd->execute([
            $catId, $brandId, $productName, $slug, $skuPrefix,
            'Phiên bản thể thao hiệu suất cao chính hãng SportHub.',
            'Phiên bản thể thao hiệu suất cao chính hãng SportHub, bảo hành & hỗ trợ kỹ thuật O2O.',
            $basePrice, $compareAt, $costPrice,
            'active', 0, 1, 1, 4.75, 18, 240, 35,
        ]);
        $productId = (int)$pdo->lastInsertId();
        $stmtTrans->execute([$productId, 'vi', $productName, 'Phiên bản thể thao chính hãng.', 'Phiên bản thể thao chính hãng.']);
        $stmtImg->execute([$productId, $badmintonImages[$seq % count($badmintonImages)], $productName]);
        $stmtVar->execute([$productId, "{$skuPrefix}-V1", '4U-G5 Tiêu chuẩn', $basePrice, $compareAt, $costPrice, 84, 1]);
        $variantId = (int)$pdo->lastInsertId();
        $locId = $activeLocations[$seq % count($activeLocations)];
        $stmtInv->execute([$variantId, $locId, 15]);
        $stmtMove->execute([$variantId, $locId, 15, 15, $productId, "Nhập kho khởi tạo hệ thống ({$skuPrefix}-V1)"]);

        $created++;
        $topUpIdx++;
    }

    $pdo->commit();
    $finalTotal = (int)$pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
    $invTotal = (int)$pdo->query("SELECT COUNT(*) FROM variant_inventories")->fetchColumn();
    $moveTotal = (int)$pdo->query("SELECT COUNT(*) FROM inventory_movements")->fetchColumn();
    echo "HOÀN TẤT! Đã thêm {$created} sản phẩm.\n";
    echo "Tổng sản phẩm: {$finalTotal} | Bản ghi tồn kho: {$invTotal} | Phiếu nhập/xuất kho: {$moveTotal}\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "LỖI SEED 500 SP: " . $e->getMessage() . "\n");
    exit(1);
}
