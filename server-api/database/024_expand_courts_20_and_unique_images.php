<?php

declare(strict_types=1);

/**
 * Migration 024: Expand sports courts from 10 to 20 and assign unique cover images
 * + clean same-sport galleries (4 images each) for all 20 active courts.
 *
 * Strictly idempotent:
 * - Updates existing 10 courts (matched by court_name) to unique /uploads/courts/*.webp covers
 *   and removes stale sort_order > 4 rows.
 * - Inserts 10 new Vietnamese courts (matched by court_name / iot_device_id) across
 *   Cầu lông, Pickleball, Bóng đá, Tennis (5 courts each = 20 total).
 * - Ensures every court has 7 operating hour rows (06:00-22:00), 4 same-sport court_images rows,
 *   and off-peak + peak court_pricing_rules when none exist.
 */

require_once __DIR__ . '/config.php';

$db = new Database();
$pdo = $db->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$existingCourtsUpdates = [
    [
        'court_name' => 'SportHub Cầu Lông Xuân Hòa',
        'image_url' => '/uploads/courts/badminton-1.webp',
        'gallery' => [
            '/uploads/courts/badminton-1.webp',
            '/uploads/courts/badminton-2.webp',
            '/uploads/courts/badminton-3.webp',
            '/uploads/courts/badminton-4.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Cầu Lông An Phú',
        'image_url' => '/uploads/courts/badminton-2.webp',
        'gallery' => [
            '/uploads/courts/badminton-2.webp',
            '/uploads/courts/badminton-3.webp',
            '/uploads/courts/badminton-4.webp',
            '/uploads/courts/badminton-5.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Cầu Lông Hải Châu',
        'image_url' => '/uploads/courts/badminton-3.webp',
        'gallery' => [
            '/uploads/courts/badminton-3.webp',
            '/uploads/courts/badminton-4.webp',
            '/uploads/courts/badminton-5.webp',
            '/uploads/courts/badminton-1.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Pickleball Tân Sơn Hòa',
        'image_url' => '/uploads/courts/pickleball-1.webp',
        'gallery' => [
            '/uploads/courts/pickleball-1.webp',
            '/uploads/courts/pickleball-2.webp',
            '/uploads/courts/pickleball-3.webp',
            '/uploads/courts/pickleball-4.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Pickleball Mỹ Đình',
        'image_url' => '/uploads/courts/pickleball-2.webp',
        'gallery' => [
            '/uploads/courts/pickleball-2.webp',
            '/uploads/courts/pickleball-3.webp',
            '/uploads/courts/pickleball-4.webp',
            '/uploads/courts/pickleball-5.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Pickleball Bãi Cháy',
        'image_url' => '/uploads/courts/pickleball-3.webp',
        'gallery' => [
            '/uploads/courts/pickleball-3.webp',
            '/uploads/courts/pickleball-4.webp',
            '/uploads/courts/pickleball-5.webp',
            '/uploads/courts/pickleball-1.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Bóng Đá Thủ Đức',
        'image_url' => '/uploads/courts/football-1.webp',
        'gallery' => [
            '/uploads/courts/football-1.webp',
            '/uploads/courts/football-2.webp',
            '/uploads/courts/football-3.webp',
            '/uploads/courts/football-4.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Bóng Đá Hòa Xuân',
        'image_url' => '/uploads/courts/football-2.webp',
        'gallery' => [
            '/uploads/courts/football-2.webp',
            '/uploads/courts/football-3.webp',
            '/uploads/courts/football-4.webp',
            '/uploads/courts/football-5.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Tennis Cầu Giấy',
        'image_url' => '/uploads/courts/tennis-1.webp',
        'gallery' => [
            '/uploads/courts/tennis-1.webp',
            '/uploads/courts/tennis-2.webp',
            '/uploads/courts/tennis-3.webp',
            '/uploads/courts/tennis-4.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Tennis Ninh Kiều',
        'image_url' => '/uploads/courts/tennis-2.webp',
        'gallery' => [
            '/uploads/courts/tennis-2.webp',
            '/uploads/courts/tennis-3.webp',
            '/uploads/courts/tennis-4.webp',
            '/uploads/courts/tennis-5.webp',
        ],
    ],
];

$newCourts = [
    [
        'court_name' => 'SportHub Cầu Lông Đống Đa',
        'court_type' => 'Cầu lông',
        'address_line' => '48 Thái Hà, Đống Đa',
        'district' => 'Đống Đa',
        'province' => 'Hà Nội',
        'latitude' => 21.0119000,
        'longitude' => 105.8224000,
        'price_per_hour' => 190000.00,
        'iot_device_id' => 'IOT-COURT-012',
        'image_url' => '/uploads/courts/badminton-4.webp',
        'description' => 'Nhà thi đấu cầu lông trong nhà tiêu chuẩn thi đấu tại trung tâm Đống Đa, mặt thảm xanh đậm chống trượt, trần cao thoáng với hệ thống đèn LED chống chói, khu vực khán đài kính và quầy nước giải khát tiện nghi.',
        'gallery' => [
            '/uploads/courts/badminton-4.webp',
            '/uploads/courts/badminton-5.webp',
            '/uploads/courts/badminton-1.webp',
            '/uploads/courts/badminton-2.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Cầu Lông Nha Trang',
        'court_type' => 'Cầu lông',
        'address_line' => '112 Trần Phú, Nha Trang',
        'district' => 'Nha Trang',
        'province' => 'Khánh Hòa',
        'latitude' => 12.2388000,
        'longitude' => 109.1967000,
        'price_per_hour' => 165000.00,
        'iot_device_id' => 'IOT-COURT-013',
        'image_url' => '/uploads/courts/badminton-5.webp',
        'description' => 'Cụm sân cầu lông hiện đại gần biển Nha Trang, sử dụng thảm xanh ngọc lục bảo độ đàn hồi cao, kết cấu mái vòm thép thông gió tự nhiên cùng phòng thay đồ sạch sẽ và bãi đỗ xe rộng rãi.',
        'gallery' => [
            '/uploads/courts/badminton-5.webp',
            '/uploads/courts/badminton-1.webp',
            '/uploads/courts/badminton-2.webp',
            '/uploads/courts/badminton-3.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Pickleball Thảo Điền',
        'court_type' => 'Pickleball',
        'address_line' => '25 Xuân Thủy, An Khánh',
        'district' => 'An Khánh',
        'province' => 'Thành phố Hồ Chí Minh',
        'latitude' => 10.8038000,
        'longitude' => 106.7346000,
        'price_per_hour' => 260000.00,
        'iot_device_id' => 'IOT-COURT-014',
        'image_url' => '/uploads/courts/pickleball-4.webp',
        'description' => 'Tổ hợp sân Pickleball ngoài trời phong cách nghỉ dưỡng tại Thảo Điền, mặt sơn acrylic navy – xanh ngọc chuẩn quốc tế, có giàn mái che nghỉ mát, khu lounge thư giãn và hỗ trợ thuê vợt, bóng tại sân.',
        'gallery' => [
            '/uploads/courts/pickleball-4.webp',
            '/uploads/courts/pickleball-5.webp',
            '/uploads/courts/pickleball-1.webp',
            '/uploads/courts/pickleball-2.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Pickleball Sơn Trà',
        'court_type' => 'Pickleball',
        'address_line' => '86 Võ Nguyên Giáp, Sơn Trà',
        'district' => 'Sơn Trà',
        'province' => 'Đà Nẵng',
        'latitude' => 16.0678000,
        'longitude' => 108.2456000,
        'price_per_hour' => 215000.00,
        'iot_device_id' => 'IOT-COURT-015',
        'image_url' => '/uploads/courts/pickleball-5.webp',
        'description' => 'Câu lạc bộ Pickleball ven biển Sơn Trà nổi bật với hệ thống chiếu sáng ban đêm chuẩn thi đấu, mặt sân xanh coban độ bám tốt, vách kính chắn gió hiện đại và bãi gửi xe miễn phí.',
        'gallery' => [
            '/uploads/courts/pickleball-5.webp',
            '/uploads/courts/pickleball-1.webp',
            '/uploads/courts/pickleball-2.webp',
            '/uploads/courts/pickleball-3.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Bóng Đá Thanh Xuân',
        'court_type' => 'Bóng đá',
        'address_line' => '156 Nguyễn Trãi, Thanh Xuân',
        'district' => 'Thanh Xuân',
        'province' => 'Hà Nội',
        'latitude' => 20.9951000,
        'longitude' => 105.8114000,
        'price_per_hour' => 480000.00,
        'iot_device_id' => 'IOT-COURT-016',
        'image_url' => '/uploads/courts/football-3.webp',
        'description' => 'Sân cỏ nhân tạo 7 người tại Thanh Xuân với mặt cỏ êm chân, thoát nước nhanh, dàn đèn pha chiếu sáng đều toàn sân, lưới bao an toàn và khu ghế chờ đội bóng có mái che.',
        'gallery' => [
            '/uploads/courts/football-3.webp',
            '/uploads/courts/football-4.webp',
            '/uploads/courts/football-5.webp',
            '/uploads/courts/football-1.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Bóng Đá Gò Vấp',
        'court_type' => 'Bóng đá',
        'address_line' => '310 Phan Văn Trị, Gò Vấp',
        'district' => 'Gò Vấp',
        'province' => 'Thành phố Hồ Chí Minh',
        'latitude' => 10.8267000,
        'longitude' => 106.6884000,
        'price_per_hour' => 420000.00,
        'iot_device_id' => 'IOT-COURT-017',
        'image_url' => '/uploads/courts/football-4.webp',
        'description' => 'Cụm sân bóng đá mini 5 – 7 người tại trung tâm Gò Vấp, thuận tiện di chuyển, có khu căn tin phục vụ nước uống, tủ giữ đồ cá nhân và dịch vụ cho thuê áo bib, bóng thi đấu.',
        'gallery' => [
            '/uploads/courts/football-4.webp',
            '/uploads/courts/football-5.webp',
            '/uploads/courts/football-1.webp',
            '/uploads/courts/football-2.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Bóng Đá Lê Chân',
        'court_type' => 'Bóng đá',
        'address_line' => '72 Tô Hiệu, Lê Chân',
        'district' => 'Lê Chân',
        'province' => 'Hải Phòng',
        'latitude' => 20.8449000,
        'longitude' => 106.6788000,
        'price_per_hour' => 380000.00,
        'iot_device_id' => 'IOT-COURT-018',
        'image_url' => '/uploads/courts/football-5.webp',
        'description' => 'Sân bóng đá cỏ nhân tạo 7 người thế hệ mới tại Lê Chân, mặt cỏ hai tông màu sắc nét, khung thành tiêu chuẩn chắc chắn, dàn đèn cao áp phục vụ đá tối đến 22:00 cùng bãi đỗ ô tô thoải mái.',
        'gallery' => [
            '/uploads/courts/football-5.webp',
            '/uploads/courts/football-1.webp',
            '/uploads/courts/football-2.webp',
            '/uploads/courts/football-3.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Tennis Phú Mỹ Hưng',
        'court_type' => 'Tennis',
        'address_line' => '18 Nguyễn Lương Bằng, Tân Mỹ',
        'district' => 'Tân Mỹ',
        'province' => 'Thành phố Hồ Chí Minh',
        'latitude' => 10.7295000,
        'longitude' => 106.7219000,
        'price_per_hour' => 340000.00,
        'iot_device_id' => 'IOT-COURT-019',
        'image_url' => '/uploads/courts/tennis-3.webp',
        'description' => 'Câu lạc bộ quần vợt ngoài trời cao cấp khu Phú Mỹ Hưng, mặt sân cứng US Open xanh – xanh lá giảm chấn khớp, khuôn viên nhiều cây xanh yên tĩnh, hỗ trợ nhặt bóng và huấn luyện viên theo giờ.',
        'gallery' => [
            '/uploads/courts/tennis-3.webp',
            '/uploads/courts/tennis-4.webp',
            '/uploads/courts/tennis-5.webp',
            '/uploads/courts/tennis-1.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Tennis Đà Lạt',
        'court_type' => 'Tennis',
        'address_line' => '24 Trần Hưng Đạo, Xuân Hương',
        'district' => 'Xuân Hương',
        'province' => 'Lâm Đồng',
        'latitude' => 11.9404000,
        'longitude' => 108.4583000,
        'price_per_hour' => 270000.00,
        'iot_device_id' => 'IOT-COURT-020',
        'image_url' => '/uploads/courts/tennis-4.webp',
        'description' => 'Sân tennis đất nện đỏ giữa rừng thông Đà Lạt không khí trong lành quanh năm, đường biên sắc nét, ghế trọng tài gỗ cổ điển cùng không gian nghỉ trà ấm cúng sau mỗi set đấu.',
        'gallery' => [
            '/uploads/courts/tennis-4.webp',
            '/uploads/courts/tennis-5.webp',
            '/uploads/courts/tennis-1.webp',
            '/uploads/courts/tennis-2.webp',
        ],
    ],
    [
        'court_name' => 'SportHub Tennis Huế',
        'court_type' => 'Tennis',
        'address_line' => '65 Lê Lợi, Thuận Hóa',
        'district' => 'Thuận Hóa',
        'province' => 'Huế',
        'latitude' => 16.4637000,
        'longitude' => 107.5909000,
        'price_per_hour' => 250000.00,
        'iot_device_id' => 'IOT-COURT-021',
        'image_url' => '/uploads/courts/tennis-5.webp',
        'description' => 'Cụm sân tennis tiêu chuẩn khu vực trung tâm Huế với mặt sân acrylic đệm êm, trụ đèn LED sáng rõ không chói mắt vào buổi tối, nhà chờ có mái che thoáng mát và phòng tắm nóng lạnh.',
        'gallery' => [
            '/uploads/courts/tennis-5.webp',
            '/uploads/courts/tennis-1.webp',
            '/uploads/courts/tennis-2.webp',
            '/uploads/courts/tennis-3.webp',
        ],
    ],
];

$pdo->beginTransaction();

try {
    $findCourtByName = $pdo->prepare('SELECT court_id FROM courts WHERE court_name = ? LIMIT 1');
    $findCourtByIot = $pdo->prepare('SELECT court_id FROM courts WHERE iot_device_id = ? LIMIT 1');
    $updateCover = $pdo->prepare('UPDATE courts SET image_url = ? WHERE court_id = ?');
    $upsertGallery = $pdo->prepare('
        INSERT INTO court_images (court_id, image_url, sort_order)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE image_url = VALUES(image_url)
    ');
    $deleteExtraGallery = $pdo->prepare('DELETE FROM court_images WHERE court_id = ? AND sort_order > ?');
    $upsertHour = $pdo->prepare('
        INSERT IGNORE INTO court_operating_hours (court_id, day_of_week, opens_at, closes_at, is_closed)
        VALUES (?, ?, ?, ?, 0)
    ');
    $countRules = $pdo->prepare('SELECT COUNT(*) FROM court_pricing_rules WHERE court_id = ?');
    $insertRule = $pdo->prepare('
        INSERT INTO court_pricing_rules (court_id, day_of_week, start_time, end_time, price_per_hour, label, is_active, source_type)
        VALUES (?, -1, ?, ?, ?, ?, 1, ?)
    ');
    $insertCourt = $pdo->prepare('
        INSERT INTO courts (
            owner_user_id, court_name, court_type, address_line, district, province,
            latitude, longitude, image_url, description, status, price_per_hour, iot_device_id
        ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ');

    $syncGalleryAndHours = static function (int $courtId, array $gallery, float $basePrice, bool $addPricingRules) use (
        $upsertGallery,
        $deleteExtraGallery,
        $upsertHour,
        $countRules,
        $insertRule
    ): int {
        foreach ($gallery as $idx => $url) {
            $upsertGallery->execute([$courtId, $url, $idx + 1]);
        }
        $deleteExtraGallery->execute([$courtId, count($gallery)]);

        for ($day = 0; $day <= 6; $day++) {
            $upsertHour->execute([$courtId, $day, '06:00:00', '22:00:00']);
        }

        if (!$addPricingRules) {
            return 0;
        }

        $rulesAdded = 0;
        $countRules->execute([$courtId]);
        if ((int)$countRules->fetchColumn() === 0) {
            $peakPrice = round(($basePrice * 1.2) / 10000) * 10000;
            $insertRule->execute([$courtId, '06:00:00', '17:00:00', $basePrice, 'Giờ tiêu chuẩn', 'owner']);
            $insertRule->execute([$courtId, '17:00:00', '22:00:00', $peakPrice, 'Giờ cao điểm', 'owner']);
            $rulesAdded = 2;
        }
        return $rulesAdded;
    };

    // Part A: Update existing 10 courts with unique covers & clean same-sport galleries
    $existingUpdated = 0;
    $findPrice = $pdo->prepare('SELECT price_per_hour FROM courts WHERE court_id = ? LIMIT 1');
    foreach ($existingCourtsUpdates as $item) {
        $findCourtByName->execute([$item['court_name']]);
        $courtId = (int)($findCourtByName->fetchColumn() ?: 0);
        if ($courtId <= 0) {
            continue;
        }
        $updateCover->execute([$item['image_url'], $courtId]);
        $findPrice->execute([$courtId]);
        $basePrice = (float)($findPrice->fetchColumn() ?: 200000);
        $syncGalleryAndHours($courtId, $item['gallery'], $basePrice, false);
        $existingUpdated++;
    }

    // Part B: Insert 10 new courts (idempotent by court_name or iot_device_id)
    $inserted = 0;
    $skippedOrSynced = 0;
    $rulesCreated = 0;
    foreach ($newCourts as $court) {
        $findCourtByName->execute([$court['court_name']]);
        $courtId = (int)($findCourtByName->fetchColumn() ?: 0);
        if ($courtId <= 0) {
            $findCourtByIot->execute([$court['iot_device_id']]);
            $courtId = (int)($findCourtByIot->fetchColumn() ?: 0);
        }

        if ($courtId > 0) {
            $updateCover->execute([$court['image_url'], $courtId]);
            $rulesCreated += $syncGalleryAndHours($courtId, $court['gallery'], (float)$court['price_per_hour'], true);
            $skippedOrSynced++;
            continue;
        }

        $insertCourt->execute([
            $court['court_name'],
            $court['court_type'],
            $court['address_line'],
            $court['district'],
            $court['province'],
            $court['latitude'],
            $court['longitude'],
            $court['image_url'],
            $court['description'],
            'active',
            $court['price_per_hour'],
            $court['iot_device_id'],
        ]);
        $newId = (int)$pdo->lastInsertId();
        $rulesCreated += $syncGalleryAndHours($newId, $court['gallery'], (float)$court['price_per_hour'], true);
        $inserted++;
    }

    $pdo->commit();
    echo sprintf(
        "Migration 024 complete: existing_updated=%d, new_inserted=%d, new_already_present=%d, pricing_rules_created=%d\n",
        $existingUpdated,
        $inserted,
        $skippedOrSynced,
        $rulesCreated
    );
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Migration 024 failed: ' . $e->getMessage() . "\n");
    exit(1);
}
