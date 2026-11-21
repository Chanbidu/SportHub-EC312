-- ============================================================
-- ZoSan Migration 014: E-Commerce Reference Expansion (O2O)
-- ============================================================
-- Mở rộng dữ liệu theo Ma trận Tham chiếu Đối thủ (ShopVNB,
-- BongBan.vn, Decathlon, FPT Shop, Tmall/JD, Dewu/Poizon):
--   1. Danh mục đa môn (Bóng bàn, Pickleball, Tennis, Phụ kiện)
--   2. Thương hiệu Bóng bàn & Pickleball (Butterfly, DHS, Yasaka, Joola, Selkirk)
--   3. Điểm nhận hàng O2O (Cửa hàng / Cụm sân ZoSan)
--   4. Sản phẩm & Biến thể mẫu cho Bóng bàn và Pickleball
--   5. Phương thức vận chuyển O2O (Tiêu chuẩn, Nhanh 24H, Hỏa tốc 2H, Click & Collect 0đ)
--   6. Kho mã giảm giá (Coupons) hoạt động cho Checkout & Trang chủ
--
-- Script thiết kế idempotent (chạy lại nhiều lần không lỗi).
-- ============================================================

SET NAMES utf8mb4;

-- ============================================================
-- 1. CATEGORIES (Bổ sung Bóng bàn, Pickleball, Tennis)
-- ============================================================

INSERT INTO categories (category_name, category_slug, description, sort_order, is_active)
VALUES
    ('Bóng bàn', 'bong-ban', 'Cốt vợt, mặt vợt, bóng và phụ kiện bóng bàn chính hãng (tham chiếu BongBan.vn).', 7, TRUE),
    ('Cốt vợt bóng bàn', 'cot-vot-bong-ban', 'Cốt vợt bóng bàn Butterfly, DHS, Yasaka chính hãng.', 8, TRUE),
    ('Mặt vợt bóng bàn', 'mat-vot-bong-ban', 'Mặt vợt bóng bàn tấn công, phòng thủ, hỗ trợ dán mặt miễn phí.', 9, TRUE),
    ('Pickleball', 'pickleball', 'Vợt Pickleball carbon, bóng thi đấu và phụ kiện.', 10, TRUE),
    ('Tennis', 'tennis', 'Vợt Tennis, giày Tennis và phụ kiện sân banh nỉ.', 11, TRUE)
ON DUPLICATE KEY UPDATE
    category_name = VALUES(category_name),
    description = VALUES(description),
    is_active = TRUE;

UPDATE categories c
JOIN categories p ON p.category_slug = 'bong-ban'
SET c.parent_category_id = p.category_id
WHERE c.category_slug IN ('cot-vot-bong-ban', 'mat-vot-bong-ban')
  AND c.parent_category_id IS NULL;

-- ============================================================
-- 2. BRANDS (Bóng bàn & Pickleball)
-- ============================================================

INSERT INTO brands (brand_name, brand_slug, description, is_active)
VALUES
    ('Butterfly', 'butterfly', 'Thương hiệu dụng cụ bóng bàn hàng đầu Nhật Bản.', TRUE),
    ('DHS', 'dhs', 'Double Happiness — Thương hiệu bóng bàn thi đấu quốc tế từ Trung Quốc.', TRUE),
    ('Yasaka', 'yasaka', 'Thương hiệu mặt vợt và cốt vợt bóng bàn danh tiếng Nhật Bản.', TRUE),
    ('Joola', 'joola', 'Thương hiệu vợt Pickleball và bóng bàn chuyên nghiệp.', TRUE),
    ('Selkirk', 'selkirk', 'Thương hiệu vợt Pickleball cao cấp hàng đầu Hoa Kỳ.', TRUE)
ON DUPLICATE KEY UPDATE
    brand_name = VALUES(brand_name),
    description = VALUES(description),
    is_active = TRUE;

-- ============================================================
-- 3. INVENTORY LOCATIONS (Điểm Click & Collect O2O — Cụm sân/Cửa hàng)
-- ============================================================

INSERT INTO inventory_locations (location_code, location_name, address, is_active)
VALUES
    ('ZOSAN-HCM-Q1', 'ZoSan Flagship & Cụm sân Quận 1', '128 Nguyễn Trãi, P. Bến Thành, Quận 1, TP.HCM', TRUE),
    ('ZOSAN-HCM-TD', 'ZoSan Store & Cụm sân Thủ Đức', '45 Võ Văn Ngân, TP. Thủ Đức, TP.HCM', TRUE),
    ('ZOSAN-HCM-GV', 'ZoSan Store & Cụm sân Gò Vấp', '210 Quang Trung, P.10, Q. Gò Vấp, TP.HCM', TRUE),
    ('ZOSAN-HN-CG', 'ZoSan Flagship & Cụm sân Cầu Giấy', '88 Xuân Thủy, Q. Cầu Giấy, Hà Nội', TRUE)
ON DUPLICATE KEY UPDATE
    location_name = VALUES(location_name),
    address = VALUES(address),
    is_active = TRUE;

-- ============================================================
-- 4. SHIPPING METHODS (Chuẩn FPT Shop O2O + Decathlon + GHN/GHTK)
-- ============================================================

INSERT INTO shipping_methods (
    method_code,
    method_name,
    description,
    provider_name,
    base_fee,
    estimated_days_min,
    estimated_days_max,
    is_active
)
VALUES
    (
        'standard',
        'Giao hàng tiêu chuẩn',
        'Giao toàn quốc 2–4 ngày làm việc. Miễn phí vận chuyển cho đơn từ 1.000.000đ.',
        'GHN / GHTK',
        30000.00,
        2,
        4,
        TRUE
    ),
    (
        'express_24h',
        'Giao hàng nhanh 24H',
        'Ưu tiên đóng gói & giao trong 24 giờ tại khu vực nội thành và thành phố lớn.',
        'ZoSan Express',
        45000.00,
        1,
        1,
        TRUE
    ),
    (
        'instant_2h',
        'Giao hỏa tốc 2H nội thành',
        'Nhận hàng siêu tốc trong 2 giờ (hỗ trợ đan vợt / dán mặt vợt trước khi giao).',
        'GrabExpress / Ahamove',
        65000.00,
        0,
        1,
        TRUE
    ),
    (
        'store_pickup',
        'Nhận tại Cửa hàng / Cụm sân ZoSan (O2O)',
        'Click & Collect miễn phí 0đ — Giữ hàng sẵn sau 30 phút – 2 giờ, kiểm tra trực tiếp tại quầy.',
        'ZoSan O2O Store',
        0.00,
        0,
        1,
        TRUE
    )
ON DUPLICATE KEY UPDATE
    method_name = VALUES(method_name),
    description = VALUES(description),
    provider_name = VALUES(provider_name),
    base_fee = VALUES(base_fee),
    estimated_days_min = VALUES(estimated_days_min),
    estimated_days_max = VALUES(estimated_days_max),
    is_active = TRUE;

-- ============================================================
-- 5. COUPONS (Kho Voucher cho Trang chủ & Checkout)
-- ============================================================

INSERT INTO coupons (
    code,
    coupon_name,
    description,
    discount_type,
    discount_value,
    maximum_discount,
    minimum_order_amount,
    usage_limit,
    usage_limit_per_user,
    starts_at,
    expires_at,
    is_active
)
VALUES
    (
        'ZOSAN10',
        'Giảm 10% toàn sàn thể thao',
        'Giảm 10% tối đa 200.000đ cho đơn hàng từ 500.000đ.',
        'percentage',
        10.00,
        200000.00,
        500000.00,
        1000,
        5,
        '2025-01-01 00:00:00',
        '2028-12-31 23:59:59',
        TRUE
    ),
    (
        'GIAM50K',
        'Ưu đãi giảm thẳng 50.000đ',
        'Áp dụng cho mọi đơn hàng dụng cụ thể thao từ 400.000đ.',
        'fixed',
        50000.00,
        50000.00,
        400000.00,
        1000,
        5,
        '2025-01-01 00:00:00',
        '2028-12-31 23:59:59',
        TRUE
    ),
    (
        'FREESHIP30K',
        'Hỗ trợ phí vận chuyển 30.000đ',
        'Giảm ngay 30.000đ phí vận chuyển cho đơn từ 300.000đ.',
        'fixed',
        30000.00,
        30000.00,
        300000.00,
        2000,
        10,
        '2025-01-01 00:00:00',
        '2028-12-31 23:59:59',
        TRUE
    ),
    (
        'CHAOMUNG',
        'Quà chào mừng thành viên mới',
        'Giảm 15% tối đa 150.000đ cho đơn hàng đầu tiên từ 300.000đ.',
        'percentage',
        15.00,
        150000.00,
        300000.00,
        1000,
        2,
        '2025-01-01 00:00:00',
        '2028-12-31 23:59:59',
        TRUE
    )
ON DUPLICATE KEY UPDATE
    coupon_name = VALUES(coupon_name),
    description = VALUES(description),
    discount_type = VALUES(discount_type),
    discount_value = VALUES(discount_value),
    maximum_discount = VALUES(maximum_discount),
    minimum_order_amount = VALUES(minimum_order_amount),
    expires_at = VALUES(expires_at),
    is_active = TRUE;

-- ============================================================
-- 6. SAMPLE PRODUCTS: BÓNG BÀN & PICKLEBALL
-- ============================================================

-- 6.1 Cốt vợt Butterfly Viscaria ALC
INSERT INTO products (
    category_id, brand_id, product_name, product_slug, sku_prefix,
    short_description, description, base_price, compare_at_price,
    currency, status, is_featured, is_new, is_on_sale,
    rating_average, review_count, purchase_count
)
SELECT
    c.category_id, b.brand_id,
    'Cốt vợt bóng bàn Butterfly Viscaria ALC Chính Hãng',
    'cot-vot-bong-ban-butterfly-viscaria-alc',
    'BTF-VIS-ALC',
    'Cốt vợt bóng bàn huyền thoại công nghệ Arylate-Carbon, kiểm soát bóng và tạo xoáy hàng đầu.',
    'Butterfly Viscaria ALC sử dụng cấu trúc 5 lớp gỗ + 2 lớp Arylate-Carbon (ALC), mang lại cảm giác bóng đầm tay, tốc độ tấn công nhanh và độ ổn định cực cao. Hỗ trợ dán mặt vợt và viền bảo vệ miễn phí tại hệ thống ZoSan O2O.',
    3850000.00, 4250000.00,
    'VND', 'active', TRUE, TRUE, TRUE,
    4.90, 42, 128
FROM categories c
JOIN brands b ON b.brand_slug = 'butterfly'
WHERE c.category_slug = 'cot-vot-bong-ban'
ON DUPLICATE KEY UPDATE
    base_price = VALUES(base_price),
    compare_at_price = VALUES(compare_at_price),
    is_on_sale = TRUE,
    status = 'active';

-- 6.2 Mặt vợt Butterfly Tenergy 05
INSERT INTO products (
    category_id, brand_id, product_name, product_slug, sku_prefix,
    short_description, description, base_price, compare_at_price,
    currency, status, is_featured, is_new, is_on_sale,
    rating_average, review_count, purchase_count
)
SELECT
    c.category_id, b.brand_id,
    'Mặt vợt bóng bàn Butterfly Tenergy 05',
    'mat-vot-bong-ban-butterfly-tenergy-05',
    'BTF-TEN-05',
    'Mặt vợt tấn công tạo xoáy đỉnh cao với công nghệ Spring Sponge của Butterfly Nhật Bản.',
    'Tenergy 05 là dòng mặt vợt bóng bàn bán chạy nhất thế giới, nổi tiếng với khả năng giật bóng tạo vòng cung cao và độ xoáy vượt trội. Miễn phí công dán mặt vợt bằng keo sữa chuyên dụng khi mua tại ZoSan.',
    1490000.00, 1690000.00,
    'VND', 'active', TRUE, FALSE, TRUE,
    4.85, 67, 215
FROM categories c
JOIN brands b ON b.brand_slug = 'butterfly'
WHERE c.category_slug = 'mat-vot-bong-ban'
ON DUPLICATE KEY UPDATE
    base_price = VALUES(base_price),
    compare_at_price = VALUES(compare_at_price),
    is_on_sale = TRUE,
    status = 'active';

-- 6.3 Mặt vợt DHS Hurricane 3 Neo
INSERT INTO products (
    category_id, brand_id, product_name, product_slug, sku_prefix,
    short_description, description, base_price, compare_at_price,
    currency, status, is_featured, is_new, is_on_sale,
    rating_average, review_count, purchase_count
)
SELECT
    c.category_id, b.brand_id,
    'Mặt vợt bóng bàn DHS Hurricane 3 Neo',
    'mat-vot-bong-ban-dhs-hurricane-3-neo',
    'DHS-H3-NEO',
    'Mặt vợt Tàu bám dính cao, tạo xoáy cực mạnh cho lối đánh giật xung gần và trung bàn.',
    'DHS Hurricane 3 Neo là lựa chọn tiêu chuẩn của các VĐV phong trào và chuyên nghiệp yêu thích mặt vợt xoáy bám. Kết hợp lớp lót Neo giàu năng lượng giúp bóng đi cắm và hiểm hóc.',
    580000.00, 690000.00,
    'VND', 'active', FALSE, TRUE, TRUE,
    4.75, 53, 310
FROM categories c
JOIN brands b ON b.brand_slug = 'dhs'
WHERE c.category_slug = 'mat-vot-bong-ban'
ON DUPLICATE KEY UPDATE
    base_price = VALUES(base_price),
    compare_at_price = VALUES(compare_at_price),
    is_on_sale = TRUE,
    status = 'active';

-- 6.4 Vợt Pickleball Joola Perseus Pro IV 16mm
INSERT INTO products (
    category_id, brand_id, product_name, product_slug, sku_prefix,
    short_description, description, base_price, compare_at_price,
    currency, status, is_featured, is_new, is_on_sale,
    rating_average, review_count, purchase_count
)
SELECT
    c.category_id, b.brand_id,
    'Vợt Pickleball Joola Ben Johns Perseus Pro 16mm',
    'vot-pickleball-joola-perseus-pro-16mm',
    'JOO-PER-16',
    'Vợt Pickleball mặt Carbon T700 nhám tạo xoáy, lõi 16mm kiểm soát điểm rơi chuẩn xác.',
    'Joola Perseus Pro 16mm thiết kế cùng tay vợt số 1 thế giới Ben Johns, trang bị bề mặt Charged Carbon tạo độ xoáy tối đa và vùng điểm ngọt mở rộng. Có sẵn hàng trải nghiệm và nhận nhanh 2H tại cụm sân Pickleball ZoSan.',
    4690000.00, 5200000.00,
    'VND', 'active', TRUE, TRUE, TRUE,
    4.92, 34, 94
FROM categories c
JOIN brands b ON b.brand_slug = 'joola'
WHERE c.category_slug = 'pickleball'
ON DUPLICATE KEY UPDATE
    base_price = VALUES(base_price),
    compare_at_price = VALUES(compare_at_price),
    is_on_sale = TRUE,
    status = 'active';

-- 6.5 Vợt Pickleball Selkirk Vanguard Control
INSERT INTO products (
    category_id, brand_id, product_name, product_slug, sku_prefix,
    short_description, description, base_price, compare_at_price,
    currency, status, is_featured, is_new, is_on_sale,
    rating_average, review_count, purchase_count
)
SELECT
    c.category_id, b.brand_id,
    'Vợt Pickleball Selkirk Vanguard Control Invikta',
    'vot-pickleball-selkirk-vanguard-control',
    'SLK-VGC-INV',
    'Vợt Pickleball mặt Raw QuadCarbon cao cấp, tối ưu kiểm soát dink và reset bóng.',
    'Selkirk Vanguard Control Invikta sở hữu chiều dài mặt vợt tối ưu tầm với, cảm giác đánh êm tay, phù hợp cho người chơi từ trung cấp đến thi đấu phong trào.',
    3990000.00, 4490000.00,
    'VND', 'active', TRUE, TRUE, TRUE,
    4.80, 19, 62
FROM categories c
JOIN brands b ON b.brand_slug = 'selkirk'
WHERE c.category_slug = 'pickleball'
ON DUPLICATE KEY UPDATE
    base_price = VALUES(base_price),
    compare_at_price = VALUES(compare_at_price),
    is_on_sale = TRUE,
    status = 'active';

-- ============================================================
-- 7. VARIANTS & INVENTORY FOR NEW SAMPLE PRODUCTS
-- ============================================================

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'BTF-VIS-ALC-FL', 'Cán FL (Đuôi cá) - 88g', 3850000.00, 4250000.00, 88, TRUE, TRUE
FROM products p WHERE p.product_slug = 'cot-vot-bong-ban-butterfly-viscaria-alc'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'BTF-TEN-05-RED-21', 'Màu Đỏ - Độ dày 2.1mm', 1490000.00, 1690000.00, 68, TRUE, TRUE
FROM products p WHERE p.product_slug = 'mat-vot-bong-ban-butterfly-tenergy-05'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'BTF-TEN-05-BLK-21', 'Màu Đen - Độ dày 2.1mm', 1490000.00, 1690000.00, 68, FALSE, TRUE
FROM products p WHERE p.product_slug = 'mat-vot-bong-ban-butterfly-tenergy-05'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'DHS-H3-NEO-BLK-39', 'Màu Đen - Độ cứng 39', 580000.00, 690000.00, 65, TRUE, TRUE
FROM products p WHERE p.product_slug = 'mat-vot-bong-ban-dhs-hurricane-3-neo'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'JOO-PER-16-STD', '16mm Carbon T700 - 227g', 4690000.00, 5200000.00, 227, TRUE, TRUE
FROM products p WHERE p.product_slug = 'vot-pickleball-joola-perseus-pro-16mm'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

INSERT INTO product_variants (product_id, sku, variant_name, price, compare_at_price, weight_gram, is_default, is_active)
SELECT p.product_id, 'SLK-VGC-INV-STD', 'Invikta 16mm - 224g', 3990000.00, 4490000.00, 224, TRUE, TRUE
FROM products p WHERE p.product_slug = 'vot-pickleball-selkirk-vanguard-control'
ON DUPLICATE KEY UPDATE price = VALUES(price), is_active = TRUE;

-- Seed tồn kho cho các biến thể mới tại các điểm O2O
INSERT INTO variant_inventories (variant_id, location_id, quantity, reserved_quantity, low_stock_threshold)
SELECT v.variant_id, l.location_id, 18, 0, 5
FROM product_variants v
JOIN inventory_locations l ON l.location_code IN ('ZOSAN-HCM-Q1', 'ZOSAN-HCM-TD', 'ZOSAN-HN-CG')
WHERE v.sku IN (
    'BTF-VIS-ALC-FL',
    'BTF-TEN-05-RED-21',
    'BTF-TEN-05-BLK-21',
    'DHS-H3-NEO-BLK-39',
    'JOO-PER-16-STD',
    'SLK-VGC-INV-STD'
)
ON DUPLICATE KEY UPDATE
    quantity = GREATEST(quantity, 12);
