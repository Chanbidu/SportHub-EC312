
-- ZoSan E-Commerce - PRODUCT SEED DATA
-- File: server-api/database/product-seed.sql
-- MySQL 8.x
--
-- Mục đích:
--   Seed dữ liệu giả lập hoàn chỉnh cho module sản phẩm:
--   brands
--   categories
--   products
--   product_translations
--   product_images
--   product_options
--   product_option_values
--   product_variants
--   product_variant_option_values
--   inventory_locations
--   variant_inventories
--   inventory_movements
--
-- Hình ảnh:
--   /uploads/products/<product-slug>/1.png
--   /uploads/products/<product-slug>/2.png
--   /uploads/products/<product-slug>/3.png
--
-- Quy ước:
--   1.png = ảnh chính / góc trước
--   2.png = ảnh bên / góc sau
--   3.png = ảnh đế / góc khác
--
-- LƯU Ý:
--   Script này RESET CATALOG + INVENTORY của môi trường seed.
--   Không chạy trên production.
--   Các bảng cart/order/wishlist/review có thể chứa FK tới product/variant,
--   vì vậy script xóa dữ liệu phụ thuộc trước khi xóa catalog.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

START TRANSACTION;

-- ============================================================
-- 0. RESET DỮ LIỆU CATALOG CŨ
-- ============================================================

DELETE FROM inventory_movements;
DELETE FROM variant_inventories;
DELETE FROM product_variant_option_values;
DELETE FROM product_option_values;
DELETE FROM product_options;
DELETE FROM product_images;
DELETE FROM product_translations;

-- Các bảng nghiệp vụ có FK tới product/variant.
-- Xóa dữ liệu seed cũ để tránh orphan records.
DELETE FROM coupon_products;
DELETE FROM wishlist_items;
DELETE FROM cart_items;
DELETE FROM order_items;
DELETE FROM product_reviews;

DELETE FROM product_variants;
DELETE FROM products;

DELETE FROM inventory_locations;
DELETE FROM categories;
DELETE FROM brands;

-- ============================================================
-- 1. BRANDS
-- ============================================================

INSERT INTO brands
(
    brand_id,
    brand_name,
    brand_slug,
    description,
    logo_url,
    website_url,
    is_active
)
VALUES
(
    1,
    'Adidas',
    'adidas',
    'Thương hiệu thể thao toàn cầu, nổi bật với giày chạy bộ, giày training và phụ kiện thể thao.',
    '/uploads/brands/adidas.png',
    'https://www.adidas.com',
    1
),
(
    2,
    'Nike',
    'nike',
    'Thương hiệu thể thao quốc tế với các dòng giày chạy bộ và lifestyle.',
    '/uploads/brands/nike.png',
    'https://www.nike.com',
    1
),
(
    3,
    'Yonex',
    'yonex',
    'Thương hiệu chuyên dụng cho cầu lông, nổi tiếng với vợt, giày và phụ kiện.',
    '/uploads/brands/yonex.png',
    'https://www.yonex.com',
    1
),
(
    4,
    'Victor',
    'victor',
    'Thương hiệu thể thao chuyên về cầu lông và các sản phẩm thi đấu.',
    '/uploads/brands/victor.png',
    'https://www.victorsport.com',
    1
),
(
    5,
    'Li-Ning',
    'li-ning',
    'Thương hiệu thể thao Trung Quốc với nhiều sản phẩm cầu lông và training.',
    '/uploads/brands/li-ning.png',
    'https://www.li-ning.com',
    1
);

-- ============================================================
-- 2. CATEGORIES
-- ============================================================

INSERT INTO categories
(
    category_id,
    parent_category_id,
    category_name,
    category_slug,
    description,
    image_url,
    sort_order,
    is_active
)
VALUES
(1, NULL, 'Giày thể thao', 'giay-the-thao',
 'Các dòng giày chạy bộ, training và thể thao đa năng.',
 '/uploads/categories/giay-the-thao.jpg', 1, 1),

(2, NULL, 'Cầu lông', 'cau-long',
 'Dụng cụ và phụ kiện dành cho người chơi cầu lông.',
 '/uploads/categories/cau-long.jpg', 2, 1),

(3, NULL, 'Vợt cầu lông', 'vot-cau-long',
 'Vợt cầu lông chính hãng dành cho người mới đến vận động viên.',
 '/uploads/categories/vot-cau-long.jpg', 1, 1),

(4, NULL, 'Giày cầu lông', 'giay-cau-long',
 'Giày cầu lông hỗ trợ độ bám, ổn định và di chuyển.',
 '/uploads/categories/giay-cau-long.jpg', 2, 1),

(5, NULL, 'Phụ kiện thể thao', 'phu-kien-the-thao',
 'Tất, băng cổ tay, túi và các phụ kiện thể thao.',
 '/uploads/categories/phu-kien-the-thao.jpg', 3, 1),

(6, NULL, 'Chạy bộ', 'chay-bo',
 'Giày và phụ kiện dành cho chạy bộ.',
 '/uploads/categories/chay-bo.jpg', 4, 1),

(7, NULL, 'Training', 'training',
 'Trang phục và dụng cụ phục vụ tập luyện.',
 '/uploads/categories/training.jpg', 5, 1);

-- ============================================================
-- 3. PRODUCTS
-- ============================================================

INSERT INTO products
(
    product_id,
    category_id,
    brand_id,
    product_name,
    product_slug,
    sku_prefix,
    short_description,
    description,
    base_price,
    compare_at_price,
    cost_price,
    currency,
    status,
    is_featured,
    is_new,
    is_on_sale,
    model_3d_url,
    ai_tags,
    seo_title,
    seo_description,
    rating_average,
    review_count,
    view_count,
    purchase_count,
    created_at,
    updated_at,
    deleted_at
)
VALUES

(
    1,
    1,
    1,
    'Adidas Adizero Adios Pro 4',
    'adidas-adizero-adios-pro-4',
    'ADP4',
    'Giày chạy bộ hiệu năng cao dành cho các buổi chạy tốc độ và thi đấu.',
    'Adidas Adizero Adios Pro 4 là mẫu giày chạy bộ hiệu năng cao trong hệ sinh thái ZoSan. Thiết kế tập trung vào trọng lượng nhẹ, độ hoàn trả năng lượng và khả năng chuyển tiếp mượt mà. Sản phẩm phù hợp cho chạy tempo, interval, race day và các cự ly đường trường.',
    4990000,
    5490000,
    3250000,
    'VND',
    'active',
    1,
    1,
    1,
    '/uploads/products/adidas-adizero-adios-pro-4/model.glb',
    JSON_ARRAY('running','race-day','carbon','lightweight','adidas','road-running'),
    'Adidas Adizero Adios Pro 4 chính hãng | ZoSan',
    'Adidas Adizero Adios Pro 4 - giày chạy bộ hiệu năng cao, thiết kế nhẹ và hoàn trả năng lượng tốt.',
    4.80,
    126,
    5820,
    214,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    2,
    1,
    1,
    'Adidas Ultraboost 5',
    'adidas-ultraboost-5',
    'UB5',
    'Giày chạy bộ hàng ngày với đệm êm và thiết kế hiện đại.',
    'Adidas Ultraboost 5 hướng đến nhu cầu chạy bộ hàng ngày, đi bộ và tập luyện nhẹ. Thiết kế ưu tiên sự thoải mái, độ êm và khả năng sử dụng linh hoạt.',
    4290000,
    4790000,
    2800000,
    'VND',
    'active',
    1,
    1,
    1,
    NULL,
    JSON_ARRAY('running','daily-running','comfort','boost','adidas'),
    'Adidas Ultraboost 5 chính hãng | ZoSan',
    'Adidas Ultraboost 5 - giày chạy bộ hàng ngày với thiết kế êm ái và hiện đại.',
    4.70,
    98,
    4210,
    163,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    3,
    1,
    2,
    'Nike Pegasus 41',
    'nike-pegasus-41',
    'PEG41',
    'Giày chạy bộ đa dụng cho luyện tập hàng ngày.',
    'Nike Pegasus 41 là lựa chọn phù hợp cho người chạy muốn một đôi giày linh hoạt để luyện tập thường xuyên. Thiết kế cân bằng giữa độ êm, độ ổn định và phản hồi khi chạy.',
    3290000,
    3690000,
    2100000,
    'VND',
    'active',
    0,
    1,
    1,
    NULL,
    JSON_ARRAY('running','daily-running','nike','training','road'),
    'Nike Pegasus 41 chính hãng | ZoSan',
    'Nike Pegasus 41 - giày chạy bộ đa dụng cho luyện tập hàng ngày.',
    4.60,
    84,
    3690,
    142,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    4,
    3,
    3,
    'Yonex Astrox 100 ZZ',
    'yonex-astrox-100-zz',
    'YON-AX100ZZ',
    'Vợt cầu lông thiên công dành cho người chơi nâng cao.',
    'Yonex Astrox 100 ZZ là mẫu vợt hướng đến người chơi có kỹ thuật tốt, yêu thích lối đánh tấn công và cần khả năng xử lý cầu nhanh.',
    5190000,
    5790000,
    3500000,
    'VND',
    'active',
    1,
    0,
    1,
    NULL,
    JSON_ARRAY('badminton','racket','attack','yonex','advanced'),
    'Yonex Astrox 100 ZZ chính hãng | ZoSan',
    'Yonex Astrox 100 ZZ - vợt cầu lông thiên công dành cho người chơi nâng cao.',
    4.90,
    152,
    6380,
    245,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    5,
    3,
    3,
    'Yonex Nanoflare 1000 Z',
    'yonex-nanoflare-1000-z',
    'YON-NF1000Z',
    'Vợt cầu lông thiên tốc độ, phản tạt nhanh và linh hoạt.',
    'Yonex Nanoflare 1000 Z được thiết kế cho người chơi yêu thích tốc độ vung vợt và khả năng phản tạt. Phù hợp với đánh đôi và lối chơi nhanh.',
    4990000,
    5490000,
    3300000,
    'VND',
    'active',
    1,
    0,
    0,
    NULL,
    JSON_ARRAY('badminton','racket','speed','yonex','doubles'),
    'Yonex Nanoflare 1000 Z chính hãng | ZoSan',
    'Yonex Nanoflare 1000 Z - vợt cầu lông thiên tốc độ và phản tạt.',
    4.80,
    119,
    4970,
    188,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    6,
    3,
    4,
    'Victor Thruster Ryuga II Pro',
    'victor-thruster-ryuga-ii-pro',
    'VIC-RYUGA2',
    'Vợt cầu lông thiên công với cảm giác đầm tay.',
    'Victor Thruster Ryuga II Pro là mẫu vợt thiên công dành cho người chơi nâng cao. Sản phẩm phù hợp với người cần lực đập và cảm giác chắc chắn khi xử lý cầu.',
    4590000,
    5190000,
    3000000,
    'VND',
    'active',
    0,
    0,
    1,
    NULL,
    JSON_ARRAY('badminton','racket','power','victor','attack'),
    'Victor Thruster Ryuga II Pro chính hãng | ZoSan',
    'Victor Thruster Ryuga II Pro - vợt cầu lông thiên công, chắc tay.',
    4.70,
    76,
    3150,
    121,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    7,
    4,
    3,
    'Yonex Power Cushion 65 Z3',
    'yonex-power-cushion-65-z3',
    'YON-65Z3',
    'Giày cầu lông hỗ trợ ổn định và bám sân.',
    'Yonex Power Cushion 65 Z3 là giày cầu lông dành cho người chơi cần độ ổn định trong các pha di chuyển ngang và đổi hướng nhanh.',
    2890000,
    3290000,
    1850000,
    'VND',
    'active',
    1,
    1,
    1,
    NULL,
    JSON_ARRAY('badminton','shoes','court','yonex','stability'),
    'Yonex Power Cushion 65 Z3 chính hãng | ZoSan',
    'Yonex Power Cushion 65 Z3 - giày cầu lông hỗ trợ ổn định và bám sân.',
    4.80,
    91,
    4030,
    157,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    8,
    4,
    4,
    'Victor A970 Nitro Lite',
    'victor-a970-nitro-lite',
    'VIC-A970',
    'Giày cầu lông nhẹ, linh hoạt cho di chuyển tốc độ cao.',
    'Victor A970 Nitro Lite tập trung vào cảm giác nhẹ chân và linh hoạt. Sản phẩm phù hợp cho người chơi phong trào và bán chuyên.',
    2390000,
    2790000,
    1500000,
    'VND',
    'active',
    0,
    1,
    1,
    NULL,
    JSON_ARRAY('badminton','shoes','lightweight','victor','speed'),
    'Victor A970 Nitro Lite chính hãng | ZoSan',
    'Victor A970 Nitro Lite - giày cầu lông nhẹ và linh hoạt.',
    4.60,
    54,
    2780,
    103,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    9,
    5,
    3,
    'Yonex Power Cushion Socks',
    'yonex-power-cushion-socks',
    'YON-PCS',
    'Tất thể thao hỗ trợ vận động và chơi cầu lông.',
    'Tất thể thao Yonex phù hợp cho cầu lông, chạy bộ và tập luyện hàng ngày. Thiết kế ưu tiên sự thoải mái và khả năng sử dụng lâu dài.',
    189000,
    229000,
    95000,
    'VND',
    'active',
    0,
    1,
    1,
    NULL,
    JSON_ARRAY('badminton','accessories','socks','yonex','training'),
    'Yonex Power Cushion Socks | ZoSan',
    'Tất thể thao Yonex Power Cushion dành cho cầu lông và luyện tập.',
    4.50,
    31,
    1680,
    87,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
),

(
    10,
    3,
    5,
    'Li-Ning Axforce 100',
    'li-ning-axforce-100',
    'LN-AX100',
    'Vợt cầu lông thiên công dành cho người chơi nâng cao.',
    'Li-Ning Axforce 100 hướng đến lối đánh mạnh, phù hợp với người chơi có kỹ thuật tốt và ưu tiên khả năng tấn công.',
    4290000,
    4790000,
    2750000,
    'VND',
    'active',
    0,
    0,
    1,
    NULL,
    JSON_ARRAY('badminton','racket','attack','li-ning','advanced'),
    'Li-Ning Axforce 100 chính hãng | ZoSan',
    'Li-Ning Axforce 100 - vợt cầu lông thiên công cho người chơi nâng cao.',
    4.70,
    68,
    2940,
    112,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    NULL
);

-- ============================================================
-- 4. PRODUCT TRANSLATIONS
-- ============================================================

INSERT INTO product_translations
(
    translation_id,
    product_id,
    language_code,
    product_name,
    short_description,
    description,
    seo_title,
    seo_description
)
VALUES
(1,1,'vi','Adidas Adizero Adios Pro 4',
 'Giày chạy bộ hiệu năng cao dành cho các buổi chạy tốc độ và thi đấu.',
 'Adidas Adizero Adios Pro 4 là mẫu giày chạy bộ hiệu năng cao dành cho người chạy nghiêm túc.',
 'Adidas Adizero Adios Pro 4 | ZoSan',
 'Giày chạy bộ Adidas Adizero Adios Pro 4 chính hãng.'),

(2,1,'en','Adidas Adizero Adios Pro 4',
 'High-performance running shoe for speed sessions and race day.',
 'Adidas Adizero Adios Pro 4 is a high-performance road running shoe designed for speed and race day.',
 'Adidas Adizero Adios Pro 4 | ZoSan',
 'Official Adidas Adizero Adios Pro 4 running shoe.'),

(3,2,'vi','Adidas Ultraboost 5',
 'Giày chạy bộ hàng ngày với đệm êm và thiết kế hiện đại.',
 'Mẫu giày chạy bộ hàng ngày ưu tiên sự thoải mái và độ êm.',
 'Adidas Ultraboost 5 | ZoSan',
 'Adidas Ultraboost 5 chính hãng.'),

(4,2,'en','Adidas Ultraboost 5',
 'Daily running shoe with responsive cushioning.',
 'A comfortable daily running shoe designed for everyday training.',
 'Adidas Ultraboost 5 | ZoSan',
 'Official Adidas Ultraboost 5.'),

(5,3,'vi','Nike Pegasus 41',
 'Giày chạy bộ đa dụng cho luyện tập hàng ngày.',
 'Giày chạy bộ linh hoạt cho luyện tập thường xuyên.',
 'Nike Pegasus 41 | ZoSan',
 'Nike Pegasus 41 chính hãng.'),

(6,3,'en','Nike Pegasus 41',
 'Versatile daily running shoe.',
 'A versatile road running shoe for regular training.',
 'Nike Pegasus 41 | ZoSan',
 'Official Nike Pegasus 41.'),

(7,4,'vi','Yonex Astrox 100 ZZ',
 'Vợt cầu lông thiên công dành cho người chơi nâng cao.',
 'Vợt cầu lông thiên công với khả năng xử lý nhanh và mạnh.',
 'Yonex Astrox 100 ZZ | ZoSan',
 'Yonex Astrox 100 ZZ chính hãng.'),

(8,4,'en','Yonex Astrox 100 ZZ',
 'Attacking badminton racket for advanced players.',
 'An attacking badminton racket designed for advanced players.',
 'Yonex Astrox 100 ZZ | ZoSan',
 'Official Yonex Astrox 100 ZZ.'),

(9,5,'vi','Yonex Nanoflare 1000 Z',
 'Vợt cầu lông thiên tốc độ và phản tạt.',
 'Vợt cầu lông dành cho lối chơi nhanh và phản tạt.',
 'Yonex Nanoflare 1000 Z | ZoSan',
 'Yonex Nanoflare 1000 Z chính hãng.'),

(10,5,'en','Yonex Nanoflare 1000 Z',
 'Speed-oriented badminton racket.',
 'A speed-oriented badminton racket designed for quick handling.',
 'Yonex Nanoflare 1000 Z | ZoSan',
 'Official Yonex Nanoflare 1000 Z.'),

(11,6,'vi','Victor Thruster Ryuga II Pro',
 'Vợt cầu lông thiên công với cảm giác đầm tay.',
 'Mẫu vợt thiên công dành cho người chơi nâng cao.',
 'Victor Thruster Ryuga II Pro | ZoSan',
 'Victor Thruster Ryuga II Pro chính hãng.'),

(12,6,'en','Victor Thruster Ryuga II Pro',
 'Power-oriented badminton racket.',
 'A power-oriented racket for advanced badminton players.',
 'Victor Thruster Ryuga II Pro | ZoSan',
 'Official Victor Thruster Ryuga II Pro.'),

(13,7,'vi','Yonex Power Cushion 65 Z3',
 'Giày cầu lông hỗ trợ ổn định và bám sân.',
 'Giày cầu lông cho khả năng ổn định và di chuyển nhanh.',
 'Yonex Power Cushion 65 Z3 | ZoSan',
 'Yonex Power Cushion 65 Z3 chính hãng.'),

(14,7,'en','Yonex Power Cushion 65 Z3',
 'Badminton shoe with stability and court grip.',
 'A badminton shoe designed for stability and quick court movement.',
 'Yonex Power Cushion 65 Z3 | ZoSan',
 'Official Yonex Power Cushion 65 Z3.'),

(15,8,'vi','Victor A970 Nitro Lite',
 'Giày cầu lông nhẹ và linh hoạt.',
 'Giày cầu lông dành cho di chuyển tốc độ cao.',
 'Victor A970 Nitro Lite | ZoSan',
 'Victor A970 Nitro Lite chính hãng.'),

(16,8,'en','Victor A970 Nitro Lite',
 'Lightweight and flexible badminton shoe.',
 'A lightweight badminton shoe for fast movement.',
 'Victor A970 Nitro Lite | ZoSan',
 'Official Victor A970 Nitro Lite.'),

(17,9,'vi','Yonex Power Cushion Socks',
 'Tất thể thao hỗ trợ vận động và chơi cầu lông.',
 'Tất thể thao đa dụng cho cầu lông và tập luyện.',
 'Yonex Power Cushion Socks | ZoSan',
 'Tất thể thao Yonex chính hãng.'),

(18,9,'en','Yonex Power Cushion Socks',
 'Sports socks for badminton and training.',
 'Comfortable sports socks for badminton and everyday training.',
 'Yonex Power Cushion Socks | ZoSan',
 'Official Yonex sports socks.'),

(19,10,'vi','Li-Ning Axforce 100',
 'Vợt cầu lông thiên công dành cho người chơi nâng cao.',
 'Vợt cầu lông thiên công phù hợp cho lối đánh mạnh.',
 'Li-Ning Axforce 100 | ZoSan',
 'Li-Ning Axforce 100 chính hãng.'),

(20,10,'en','Li-Ning Axforce 100',
 'Power-oriented badminton racket.',
 'A powerful attacking badminton racket for advanced players.',
 'Li-Ning Axforce 100 | ZoSan',
 'Official Li-Ning Axforce 100.');

-- ============================================================
-- 5. PRODUCT IMAGES
-- ============================================================

INSERT INTO product_images
(
    image_id,
    product_id,
    image_url,
    alt_text,
    sort_order,
    is_primary
)
VALUES
(1,1,'/uploads/products/adidas-adizero-adios-pro-4/1.png','Adidas Adizero Adios Pro 4 - góc trước',1,1),
(2,1,'/uploads/products/adidas-adizero-adios-pro-4/2.png','Adidas Adizero Adios Pro 4 - góc bên',2,0),
(3,1,'/uploads/products/adidas-adizero-adios-pro-4/3.png','Adidas Adizero Adios Pro 4 - mặt đế',3,0),

(4,2,'/uploads/products/adidas-ultraboost-5/1.png','Adidas Ultraboost 5 - góc trước',1,1),
(5,2,'/uploads/products/adidas-ultraboost-5/2.png','Adidas Ultraboost 5 - góc bên',2,0),
(6,2,'/uploads/products/adidas-ultraboost-5/3.png','Adidas Ultraboost 5 - mặt đế',3,0),

(7,3,'/uploads/products/nike-pegasus-41/1.png','Nike Pegasus 41 - góc trước',1,1),
(8,3,'/uploads/products/nike-pegasus-41/2.png','Nike Pegasus 41 - góc bên',2,0),
(9,3,'/uploads/products/nike-pegasus-41/3.png','Nike Pegasus 41 - mặt đế',3,0),

(10,4,'/uploads/products/yonex-astrox-100-zz/1.png','Yonex Astrox 100 ZZ - ảnh sản phẩm',1,1),
(11,4,'/uploads/products/yonex-astrox-100-zz/2.png','Yonex Astrox 100 ZZ - góc khác',2,0),
(12,4,'/uploads/products/yonex-astrox-100-zz/3.png','Yonex Astrox 100 ZZ - chi tiết',3,0),

(13,5,'/uploads/products/yonex-nanoflare-1000-z/1.png','Yonex Nanoflare 1000 Z - ảnh sản phẩm',1,1),
(14,5,'/uploads/products/yonex-nanoflare-1000-z/2.png','Yonex Nanoflare 1000 Z - góc khác',2,0),
(15,5,'/uploads/products/yonex-nanoflare-1000-z/3.png','Yonex Nanoflare 1000 Z - chi tiết',3,0),

(16,6,'/uploads/products/victor-thruster-ryuga-ii-pro/1.png','Victor Thruster Ryuga II Pro - ảnh sản phẩm',1,1),
(17,6,'/uploads/products/victor-thruster-ryuga-ii-pro/2.png','Victor Thruster Ryuga II Pro - góc khác',2,0),
(18,6,'/uploads/products/victor-thruster-ryuga-ii-pro/3.png','Victor Thruster Ryuga II Pro - chi tiết',3,0),

(19,7,'/uploads/products/yonex-power-cushion-65-z3/1.png','Yonex Power Cushion 65 Z3 - góc trước',1,1),
(20,7,'/uploads/products/yonex-power-cushion-65-z3/2.png','Yonex Power Cushion 65 Z3 - góc bên',2,0),
(21,7,'/uploads/products/yonex-power-cushion-65-z3/3.png','Yonex Power Cushion 65 Z3 - mặt đế',3,0),

(22,8,'/uploads/products/victor-a970-nitro-lite/1.png','Victor A970 Nitro Lite - góc trước',1,1),
(23,8,'/uploads/products/victor-a970-nitro-lite/2.png','Victor A970 Nitro Lite - góc bên',2,0),
(24,8,'/uploads/products/victor-a970-nitro-lite/3.png','Victor A970 Nitro Lite - mặt đế',3,0),

(25,9,'/uploads/products/yonex-power-cushion-socks/1.png','Yonex Power Cushion Socks - ảnh sản phẩm',1,1),
(26,9,'/uploads/products/yonex-power-cushion-socks/2.png','Yonex Power Cushion Socks - góc khác',2,0),
(27,9,'/uploads/products/yonex-power-cushion-socks/3.png','Yonex Power Cushion Socks - chi tiết',3,0),

(28,10,'/uploads/products/li-ning-axforce-100/1.png','Li-Ning Axforce 100 - ảnh sản phẩm',1,1),
(29,10,'/uploads/products/li-ning-axforce-100/2.png','Li-Ning Axforce 100 - góc khác',2,0),
(30,10,'/uploads/products/li-ning-axforce-100/3.png','Li-Ning Axforce 100 - chi tiết',3,0);

-- ============================================================
-- 6. PRODUCT OPTIONS
-- ============================================================
-- Shoes:
--   Color + Size
-- Rackets:
--   Weight + Grip
-- Socks:
--   Size

INSERT INTO product_options
(
    option_id,
    product_id,
    option_name,
    option_type,
    sort_order
)
VALUES
(1,1,'Màu sắc','color',1),
(2,1,'Kích thước','text',2),

(3,2,'Màu sắc','color',1),
(4,2,'Kích thước','text',2),

(5,3,'Màu sắc','color',1),
(6,3,'Kích thước','text',2),

(7,4,'Trọng lượng','text',1),
(8,4,'Cán vợt','text',2),

(9,5,'Trọng lượng','text',1),
(10,5,'Cán vợt','text',2),

(11,6,'Trọng lượng','text',1),
(12,6,'Cán vợt','text',2),

(13,7,'Màu sắc','color',1),
(14,7,'Kích thước','text',2),

(15,8,'Màu sắc','color',1),
(16,8,'Kích thước','text',2),

(17,9,'Màu sắc','color',1),
(18,9,'Kích thước','text',2),

(19,10,'Trọng lượng','text',1),
(20,10,'Cán vợt','text',2);

-- ============================================================
-- 7. PRODUCT OPTION VALUES
-- ============================================================

INSERT INTO product_option_values
(
    option_value_id,
    option_id,
    value_name,
    value_code,
    color_hex,
    sort_order
)
VALUES
-- Product 1
(1,1,'White / Black','white-black','#F7F7F5',1),
(2,1,'White / Red','white-red','#F7F7F5',2),
(3,2,'40','40',NULL,1),
(4,2,'41','41',NULL,2),
(5,2,'42','42',NULL,3),
(6,2,'43','43',NULL,4),

-- Product 2
(7,3,'White','white','#F5F5F5',1),
(8,3,'Black','black','#111111',2),
(9,4,'40','40',NULL,1),
(10,4,'41','41',NULL,2),
(11,4,'42','42',NULL,3),
(12,4,'43','43',NULL,4),

-- Product 3
(13,5,'White / Black','white-black','#F7F7F7',1),
(14,5,'Black / White','black-white','#151515',2),
(15,6,'40','40',NULL,1),
(16,6,'41','41',NULL,2),
(17,6,'42','42',NULL,3),
(18,6,'43','43',NULL,4),

-- Product 4
(19,7,'4U','4U',NULL,1),
(20,7,'3U','3U',NULL,2),
(21,8,'G5','G5',NULL,1),
(22,8,'G4','G4',NULL,2),

-- Product 5
(23,9,'4U','4U',NULL,1),
(24,9,'5U','5U',NULL,2),
(25,10,'G5','G5',NULL,1),
(26,10,'G4','G4',NULL,2),

-- Product 6
(27,11,'4U','4U',NULL,1),
(28,11,'3U','3U',NULL,2),
(29,12,'G5','G5',NULL,1),
(30,12,'G4','G4',NULL,2),

-- Product 7
(31,13,'White / Red','white-red','#F4F2ED',1),
(32,13,'White / Navy','white-navy','#F4F2ED',2),
(33,14,'39','39',NULL,1),
(34,14,'40','40',NULL,2),
(35,14,'41','41',NULL,3),
(36,14,'42','42',NULL,4),
(37,14,'43','43',NULL,5),

-- Product 8
(38,15,'White / Black','white-black','#F5F5F5',1),
(39,15,'Black / Red','black-red','#111111',2),
(40,16,'39','39',NULL,1),
(41,16,'40','40',NULL,2),
(42,16,'41','41',NULL,3),
(43,16,'42','42',NULL,4),

-- Product 9
(44,17,'White','white','#F5F5F5',1),
(45,17,'Black','black','#111111',2),
(46,18,'M','M',NULL,1),
(47,18,'L','L',NULL,2),
(48,18,'XL','XL',NULL,3),

-- Product 10
(49,19,'4U','4U',NULL,1),
(50,19,'3U','3U',NULL,2),
(51,20,'S1','S1',NULL,1),
(52,20,'S2','S2',NULL,2);

-- ============================================================
-- 8. PRODUCT VARIANTS
-- ============================================================

INSERT INTO product_variants
(
    variant_id,
    product_id,
    sku,
    barcode,
    variant_name,
    price,
    compare_at_price,
    cost_price,
    reserved_quantity,
    low_stock_threshold,
    weight_gram,
    length_cm,
    width_cm,
    height_cm,
    image_url,
    is_default,
    is_active
)
VALUES

-- Product 1: Adidas Adizero Adios Pro 4
(1,1,'ADP4-WB-40','893000000001','White / Black - 40',4990000,5490000,3250000,0,5,540,35,22,13,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1),
(2,1,'ADP4-WB-41','893000000002','White / Black - 41',4990000,5490000,3250000,0,5,550,35,22,13,'/uploads/products/adidas-adizero-adios-pro-4/1.png',1,1),
(3,1,'ADP4-WB-42','893000000003','White / Black - 42',4990000,5490000,3250000,1,5,560,35,22,13,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1),
(4,1,'ADP4-WB-43','893000000004','White / Black - 43',4990000,5490000,3250000,0,5,570,35,22,13,'/uploads/products/adidas-adizero-adios-pro-4/1.png',0,1),
(5,1,'ADP4-WR-41','893000000005','White / Red - 41',4990000,5490000,3250000,0,5,550,35,22,13,'/uploads/products/adidas-adizero-adios-pro-4/2.png',0,1),

-- Product 2
(6,2,'UB5-W-40','893000000006','White - 40',4290000,4790000,2800000,0,5,650,35,22,13,'/uploads/products/adidas-ultraboost-5/1.png',0,1),
(7,2,'UB5-W-41','893000000007','White - 41',4290000,4790000,2800000,0,5,660,35,22,13,'/uploads/products/adidas-ultraboost-5/1.png',1,1),
(8,2,'UB5-W-42','893000000008','White - 42',4290000,4790000,2800000,0,5,670,35,22,13,'/uploads/products/adidas-ultraboost-5/1.png',0,1),
(9,2,'UB5-B-41','893000000009','Black - 41',4290000,4790000,2800000,0,5,660,35,22,13,'/uploads/products/adidas-ultraboost-5/2.png',0,1),

-- Product 3
(10,3,'PEG41-WB-40','893000000010','White / Black - 40',3290000,3690000,2100000,0,5,610,35,22,13,'/uploads/products/nike-pegasus-41/1.png',0,1),
(11,3,'PEG41-WB-41','893000000011','White / Black - 41',3290000,3690000,2100000,0,5,620,35,22,13,'/uploads/products/nike-pegasus-41/1.png',1,1),
(12,3,'PEG41-WB-42','893000000012','White / Black - 42',3290000,3690000,2100000,0,5,630,35,22,13,'/uploads/products/nike-pegasus-41/1.png',0,1),
(13,3,'PEG41-BW-41','893000000013','Black / White - 41',3290000,3690000,2100000,0,5,620,35,22,13,'/uploads/products/nike-pegasus-41/2.png',0,1),

-- Product 4
(14,4,'YON-AX100ZZ-4UG5','893000000014','4U / G5',5190000,5790000,3500000,0,3,88,68,23,3,'/uploads/products/yonex-astrox-100-zz/1.png',1,1),
(15,4,'YON-AX100ZZ-3UG5','893000000015','3U / G5',5190000,5790000,3500000,0,3,93,68,23,3,'/uploads/products/yonex-astrox-100-zz/1.png',0,1),
(16,4,'YON-AX100ZZ-4UG4','893000000016','4U / G4',5190000,5790000,3500000,0,3,88,68,23,3,'/uploads/products/yonex-astrox-100-zz/2.png',0,1),

-- Product 5
(17,5,'YON-NF1000Z-4UG5','893000000017','4U / G5',4990000,5490000,3300000,0,3,88,68,23,3,'/uploads/products/yonex-nanoflare-1000-z/1.png',1,1),
(18,5,'YON-NF1000Z-5UG5','893000000018','5U / G5',4990000,5490000,3300000,0,3,83,68,23,3,'/uploads/products/yonex-nanoflare-1000-z/1.png',0,1),
(19,5,'YON-NF1000Z-4UG4','893000000019','4U / G4',4990000,5490000,3300000,0,3,88,68,23,3,'/uploads/products/yonex-nanoflare-1000-z/2.png',0,1),

-- Product 6
(20,6,'VIC-RYUGA2-4UG5','893000000020','4U / G5',4590000,5190000,3000000,0,3,89,68,23,3,'/uploads/products/victor-thruster-ryuga-ii-pro/1.png',1,1),
(21,6,'VIC-RYUGA2-3UG5','893000000021','3U / G5',4590000,5190000,3000000,0,3,94,68,23,3,'/uploads/products/victor-thruster-ryuga-ii-pro/1.png',0,1),
(22,6,'VIC-RYUGA2-4UG4','893000000022','4U / G4',4590000,5190000,3000000,0,3,89,68,23,3,'/uploads/products/victor-thruster-ryuga-ii-pro/2.png',0,1),

-- Product 7
(23,7,'YON-65Z3-WR-39','893000000023','White / Red - 39',2890000,3290000,1850000,0,5,650,35,22,13,'/uploads/products/yonex-power-cushion-65-z3/1.png',0,1),
(24,7,'YON-65Z3-WR-40','893000000024','White / Red - 40',2890000,3290000,1850000,0,5,660,35,22,13,'/uploads/products/yonex-power-cushion-65-z3/1.png',1,1),
(25,7,'YON-65Z3-WR-41','893000000025','White / Red - 41',2890000,3290000,1850000,0,5,670,35,22,13,'/uploads/products/yonex-power-cushion-65-z3/1.png',0,1),
(26,7,'YON-65Z3-WN-42','893000000026','White / Navy - 42',2890000,3290000,1850000,0,5,680,35,22,13,'/uploads/products/yonex-power-cushion-65-z3/2.png',0,1),

-- Product 8
(27,8,'VIC-A970-WB-39','893000000027','White / Black - 39',2390000,2790000,1500000,0,5,610,35,22,13,'/uploads/products/victor-a970-nitro-lite/1.png',0,1),
(28,8,'VIC-A970-WB-40','893000000028','White / Black - 40',2390000,2790000,1500000,0,5,620,35,22,13,'/uploads/products/victor-a970-nitro-lite/1.png',1,1),
(29,8,'VIC-A970-WB-41','893000000029','White / Black - 41',2390000,2790000,1500000,0,5,630,35,22,13,'/uploads/products/victor-a970-nitro-lite/1.png',0,1),
(30,8,'VIC-A970-BR-42','893000000030','Black / Red - 42',2390000,2790000,1500000,0,5,640,35,22,13,'/uploads/products/victor-a970-nitro-lite/2.png',0,1),

-- Product 9
(31,9,'YON-PCS-W-M','893000000031','White - M',189000,229000,95000,0,5,70,20,10,3,'/uploads/products/yonex-power-cushion-socks/1.png',1,1),
(32,9,'YON-PCS-W-L','893000000032','White - L',189000,229000,95000,0,5,75,20,10,3,'/uploads/products/yonex-power-cushion-socks/1.png',0,1),
(33,9,'YON-PCS-B-L','893000000033','Black - L',189000,229000,95000,0,5,75,20,10,3,'/uploads/products/yonex-power-cushion-socks/2.png',0,1),
(34,9,'YON-PCS-B-XL','893000000034','Black - XL',189000,229000,95000,0,5,80,20,10,3,'/uploads/products/yonex-power-cushion-socks/2.png',0,1),

-- Product 10
(35,10,'LN-AX100-4US1','893000000035','4U / S1',4290000,4790000,2750000,0,3,88,68,23,3,'/uploads/products/li-ning-axforce-100/1.png',1,1),
(36,10,'LN-AX100-3US1','893000000036','3U / S1',4290000,4790000,2750000,0,3,93,68,23,3,'/uploads/products/li-ning-axforce-100/1.png',0,1),
(37,10,'LN-AX100-4US2','893000000037','4U / S2',4290000,4790000,2750000,0,3,88,68,23,3,'/uploads/products/li-ning-axforce-100/2.png',0,1);

-- ============================================================
-- 9. VARIANT -> OPTION VALUES
-- ============================================================

INSERT INTO product_variant_option_values
(
    variant_id,
    option_value_id
)
VALUES
-- Product 1
(1,1),(1,3),
(2,1),(2,4),
(3,1),(3,5),
(4,1),(4,6),
(5,2),(5,4),

-- Product 2
(6,7),(6,9),
(7,7),(7,10),
(8,7),(8,11),
(9,8),(9,10),

-- Product 3
(10,13),(10,15),
(11,13),(11,16),
(12,13),(12,17),
(13,14),(13,16),

-- Product 4
(14,19),(14,21),
(15,20),(15,21),
(16,19),(16,22),

-- Product 5
(17,23),(17,25),
(18,24),(18,25),
(19,23),(19,26),

-- Product 6
(20,27),(20,29),
(21,28),(21,29),
(22,27),(22,30),

-- Product 7
(23,31),(23,33),
(24,31),(24,34),
(25,31),(25,35),
(26,32),(26,36),

-- Product 8
(27,38),(27,40),
(28,38),(28,41),
(29,38),(29,42),
(30,39),(30,43),

-- Product 9
(31,44),(31,46),
(32,44),(32,47),
(33,45),(33,47),
(34,45),(34,48),

-- Product 10
(35,49),(35,51),
(36,50),(36,51),
(37,49),(37,52);

-- ============================================================
-- 10. INVENTORY LOCATIONS
-- ============================================================

INSERT INTO inventory_locations
(
    location_id,
    location_code,
    location_name,
    address,
    is_active
)
VALUES
(
    1,
    'CM',
    'Kho Cà Mau',
    'Cà Mau, Việt Nam',
    1
),
(
    2,
    'HCM',
    'Kho TP. Hồ Chí Minh',
    'TP. Hồ Chí Minh, Việt Nam',
    1
),
(
    3,
    'HN',
    'Kho Hà Nội',
    'Hà Nội, Việt Nam',
    1
);

-- ============================================================
-- 11. VARIANT INVENTORIES
-- ============================================================

INSERT INTO variant_inventories
(
    inventory_id,
    variant_id,
    location_id,
    quantity,
    reserved_quantity,
    low_stock_threshold
)
VALUES
-- Product 1
(1,1,1,15,0,5),
(2,1,2,10,0,5),
(3,2,1,20,1,5),
(4,2,2,15,0,5),
(5,3,1,18,1,5),
(6,3,2,12,0,5),
(7,4,1,8,0,5),
(8,4,2,6,0,5),
(9,5,1,10,0,5),

-- Product 2
(10,6,1,12,0,5),
(11,6,2,8,0,5),
(12,7,1,16,0,5),
(13,7,2,11,0,5),
(14,8,1,14,0,5),
(15,8,2,9,0,5),
(16,9,1,7,0,5),

-- Product 3
(17,10,1,10,0,5),
(18,10,2,8,0,5),
(19,11,1,18,0,5),
(20,11,2,10,0,5),
(21,12,1,15,0,5),
(22,12,2,9,0,5),
(23,13,1,8,0,5),

-- Product 4
(24,14,1,6,0,3),
(25,14,2,5,0,3),
(26,15,1,9,0,3),
(27,15,2,6,0,3),
(28,16,1,7,0,3),

-- Product 5
(29,17,1,8,0,3),
(30,17,2,6,0,3),
(31,18,1,10,0,3),
(32,18,2,7,0,3),
(33,19,1,6,0,3),

-- Product 6
(34,20,1,7,0,3),
(35,20,2,5,0,3),
(36,21,1,8,0,3),
(37,21,2,6,0,3),
(38,22,1,5,0,3),

-- Product 7
(39,23,1,12,0,5),
(40,23,2,8,0,5),
(41,24,1,18,0,5),
(42,24,2,12,0,5),
(43,25,1,15,0,5),
(44,25,2,10,0,5),
(45,26,1,9,0,5),

-- Product 8
(46,27,1,10,0,5),
(47,27,2,7,0,5),
(48,28,1,15,0,5),
(49,28,2,9,0,5),
(50,29,1,12,0,5),
(51,29,2,8,0,5),
(52,30,1,6,0,5),

-- Product 9
(53,31,1,30,0,5),
(54,31,2,20,0,5),
(55,32,1,25,0,5),
(56,32,2,18,0,5),
(57,33,1,22,0,5),
(58,33,2,15,0,5),
(59,34,1,15,0,5),

-- Product 10
(60,35,1,7,0,3),
(61,35,2,5,0,3),
(62,36,1,9,0,3),
(63,36,2,6,0,3),
(64,37,1,6,0,3);

-- ============================================================
-- 12. INVENTORY MOVEMENTS
-- ============================================================
-- created_by để NULL để không phụ thuộc users seed.
-- purchase: nhập hàng ban đầu.
-- stock_before = 0, stock_after = quantity.

INSERT INTO inventory_movements
(
    movement_id,
    variant_id,
    location_id,
    movement_type,
    quantity,
    stock_before,
    stock_after,
    reference_type,
    reference_id,
    note,
    created_by
)
VALUES
(1,1,1,'purchase',15,0,15,'seed',1,'Seed tồn kho ban đầu',NULL),
(2,1,2,'purchase',10,0,10,'seed',1,'Seed tồn kho ban đầu',NULL),
(3,2,1,'purchase',20,0,20,'seed',1,'Seed tồn kho ban đầu',NULL),
(4,2,2,'purchase',15,0,15,'seed',1,'Seed tồn kho ban đầu',NULL),
(5,3,1,'purchase',18,0,18,'seed',1,'Seed tồn kho ban đầu',NULL),
(6,3,2,'purchase',12,0,12,'seed',1,'Seed tồn kho ban đầu',NULL),
(7,4,1,'purchase',8,0,8,'seed',1,'Seed tồn kho ban đầu',NULL),
(8,4,2,'purchase',6,0,6,'seed',1,'Seed tồn kho ban đầu',NULL),
(9,5,1,'purchase',10,0,10,'seed',1,'Seed tồn kho ban đầu',NULL),

(10,6,1,'purchase',12,0,12,'seed',2,'Seed tồn kho ban đầu',NULL),
(11,6,2,'purchase',8,0,8,'seed',2,'Seed tồn kho ban đầu',NULL),
(12,7,1,'purchase',16,0,16,'seed',2,'Seed tồn kho ban đầu',NULL),
(13,7,2,'purchase',11,0,11,'seed',2,'Seed tồn kho ban đầu',NULL),
(14,8,1,'purchase',14,0,14,'seed',2,'Seed tồn kho ban đầu',NULL),
(15,8,2,'purchase',9,0,9,'seed',2,'Seed tồn kho ban đầu',NULL),
(16,9,1,'purchase',7,0,7,'seed',2,'Seed tồn kho ban đầu',NULL),

(17,10,1,'purchase',10,0,10,'seed',3,'Seed tồn kho ban đầu',NULL),
(18,10,2,'purchase',8,0,8,'seed',3,'Seed tồn kho ban đầu',NULL),
(19,11,1,'purchase',18,0,18,'seed',3,'Seed tồn kho ban đầu',NULL),
(20,11,2,'purchase',10,0,10,'seed',3,'Seed tồn kho ban đầu',NULL),
(21,12,1,'purchase',15,0,15,'seed',3,'Seed tồn kho ban đầu',NULL),
(22,12,2,'purchase',9,0,9,'seed',3,'Seed tồn kho ban đầu',NULL),
(23,13,1,'purchase',8,0,8,'seed',3,'Seed tồn kho ban đầu',NULL),

(24,14,1,'purchase',6,0,6,'seed',4,'Seed tồn kho ban đầu',NULL),
(25,14,2,'purchase',5,0,5,'seed',4,'Seed tồn kho ban đầu',NULL),
(26,15,1,'purchase',9,0,9,'seed',4,'Seed tồn kho ban đầu',NULL),
(27,15,2,'purchase',6,0,6,'seed',4,'Seed tồn kho ban đầu',NULL),
(28,16,1,'purchase',7,0,7,'seed',4,'Seed tồn kho ban đầu',NULL),

(29,17,1,'purchase',8,0,8,'seed',5,'Seed tồn kho ban đầu',NULL),
(30,17,2,'purchase',6,0,6,'seed',5,'Seed tồn kho ban đầu',NULL),
(31,18,1,'purchase',10,0,10,'seed',5,'Seed tồn kho ban đầu',NULL),
(32,18,2,'purchase',7,0,7,'seed',5,'Seed tồn kho ban đầu',NULL),
(33,19,1,'purchase',6,0,6,'seed',5,'Seed tồn kho ban đầu',NULL),

(34,20,1,'purchase',7,0,7,'seed',6,'Seed tồn kho ban đầu',NULL),
(35,20,2,'purchase',5,0,5,'seed',6,'Seed tồn kho ban đầu',NULL),
(36,21,1,'purchase',8,0,8,'seed',6,'Seed tồn kho ban đầu',NULL),
(37,21,2,'purchase',6,0,6,'seed',6,'Seed tồn kho ban đầu',NULL),
(38,22,1,'purchase',5,0,5,'seed',6,'Seed tồn kho ban đầu',NULL),

(39,23,1,'purchase',12,0,12,'seed',7,'Seed tồn kho ban đầu',NULL),
(40,23,2,'purchase',8,0,8,'seed',7,'Seed tồn kho ban đầu',NULL),
(41,24,1,'purchase',18,0,18,'seed',7,'Seed tồn kho ban đầu',NULL),
(42,24,2,'purchase',12,0,12,'seed',7,'Seed tồn kho ban đầu',NULL),
(43,25,1,'purchase',15,0,15,'seed',7,'Seed tồn kho ban đầu',NULL),
(44,25,2,'purchase',10,0,10,'seed',7,'Seed tồn kho ban đầu',NULL),
(45,26,1,'purchase',9,0,9,'seed',7,'Seed tồn kho ban đầu',NULL),

(46,27,1,'purchase',10,0,10,'seed',8,'Seed tồn kho ban đầu',NULL),
(47,27,2,'purchase',7,0,7,'seed',8,'Seed tồn kho ban đầu',NULL),
(48,28,1,'purchase',15,0,15,'seed',8,'Seed tồn kho ban đầu',NULL),
(49,28,2,'purchase',9,0,9,'seed',8,'Seed tồn kho ban đầu',NULL),
(50,29,1,'purchase',12,0,12,'seed',8,'Seed tồn kho ban đầu',NULL),
(51,29,2,'purchase',8,0,8,'seed',8,'Seed tồn kho ban đầu',NULL),
(52,30,1,'purchase',6,0,6,'seed',8,'Seed tồn kho ban đầu',NULL),

(53,31,1,'purchase',30,0,30,'seed',9,'Seed tồn kho ban đầu',NULL),
(54,31,2,'purchase',20,0,20,'seed',9,'Seed tồn kho ban đầu',NULL),
(55,32,1,'purchase',25,0,25,'seed',9,'Seed tồn kho ban đầu',NULL),
(56,32,2,'purchase',18,0,18,'seed',9,'Seed tồn kho ban đầu',NULL),
(57,33,1,'purchase',22,0,22,'seed',9,'Seed tồn kho ban đầu',NULL),
(58,33,2,'purchase',15,0,15,'seed',9,'Seed tồn kho ban đầu',NULL),
(59,34,1,'purchase',15,0,15,'seed',9,'Seed tồn kho ban đầu',NULL),

(60,35,1,'purchase',7,0,7,'seed',10,'Seed tồn kho ban đầu',NULL),
(61,35,2,'purchase',5,0,5,'seed',10,'Seed tồn kho ban đầu',NULL),
(62,36,1,'purchase',9,0,9,'seed',10,'Seed tồn kho ban đầu',NULL),
(63,36,2,'purchase',6,0,6,'seed',10,'Seed tồn kho ban đầu',NULL),
(64,37,1,'purchase',6,0,6,'seed',10,'Seed tồn kho ban đầu',NULL);

-- ============================================================
-- 13. ĐỒNG BỘ AUTO_INCREMENT
-- ============================================================

ALTER TABLE brands AUTO_INCREMENT = 100;
ALTER TABLE categories AUTO_INCREMENT = 100;
ALTER TABLE products AUTO_INCREMENT = 100;
ALTER TABLE product_translations AUTO_INCREMENT = 1000;
ALTER TABLE product_images AUTO_INCREMENT = 1000;
ALTER TABLE product_options AUTO_INCREMENT = 100;
ALTER TABLE product_option_values AUTO_INCREMENT = 500;
ALTER TABLE product_variants AUTO_INCREMENT = 100;
ALTER TABLE inventory_locations AUTO_INCREMENT = 20;
ALTER TABLE variant_inventories AUTO_INCREMENT = 500;
ALTER TABLE inventory_movements AUTO_INCREMENT = 1000;

COMMIT;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- 14. KIỂM TRA SAU KHI SEED
-- ============================================================

SELECT
    p.product_id,
    p.product_name,
    b.brand_name,
    c.category_name,
    p.base_price,
    p.status,
    p.rating_average,
    p.review_count
FROM products p
LEFT JOIN brands b
    ON b.brand_id = p.brand_id
LEFT JOIN categories c
    ON c.category_id = p.category_id
ORDER BY p.product_id;

SELECT
    p.product_id,
    p.product_name,
    COUNT(DISTINCT pi.image_id) AS image_count,
    COUNT(DISTINCT pv.variant_id) AS variant_count
FROM products p
LEFT JOIN product_images pi
    ON pi.product_id = p.product_id
LEFT JOIN product_variants pv
    ON pv.product_id = p.product_id
GROUP BY
    p.product_id,
    p.product_name
ORDER BY p.product_id;

SELECT
    pv.variant_id,
    p.product_name,
    pv.sku,
    COALESCE(SUM(vi.quantity),0) AS total_stock,
    COALESCE(SUM(vi.reserved_quantity),0) AS total_reserved,
    COALESCE(SUM(vi.quantity - vi.reserved_quantity),0) AS available_stock
FROM product_variants pv
JOIN products p
    ON p.product_id = pv.product_id
LEFT JOIN variant_inventories vi
    ON vi.variant_id = pv.variant_id
GROUP BY
    pv.variant_id,
    p.product_name,
    pv.sku
ORDER BY
    p.product_name,
    pv.sku;

-- ============================================================
-- 15. CẤU TRÚC THƯ MỤC ẢNH CẦN CHUẨN BỊ
-- ============================================================
--
-- server-api/
-- └── public/
--     └── uploads/
--         └── products/
--             ├── adidas-adizero-adios-pro-4/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── adidas-ultraboost-5/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── nike-pegasus-41/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── yonex-astrox-100-zz/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── yonex-nanoflare-1000-z/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── victor-thruster-ryuga-ii-pro/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── yonex-power-cushion-65-z3/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── victor-a970-nitro-lite/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             ├── yonex-power-cushion-socks/
--             │   ├── 1.png
--             │   ├── 2.png
--             │   └── 3.png
--             └── li-ning-axforce-100/
--                 ├── 1.png
--                 ├── 2.png
--                 └── 3.png
--
-- Nếu chưa có ảnh thật, SQL vẫn chạy được.
-- Frontend chỉ hiển thị ảnh khi file tồn tại.
--
-- ============================================================
-- END OF PRODUCT SEED
-- ============================================================
