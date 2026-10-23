-- Add six repeatable sample listings and a five-photo gallery for each sample court.
-- Apply after 007_sample_courts.sql. All text is UTF-8 / utf8mb4.
CREATE TABLE IF NOT EXISTS court_images (
    image_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    court_id INT UNSIGNED NOT NULL,
    image_url VARCHAR(700) NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (image_id),
    UNIQUE KEY uq_court_image_order (court_id, sort_order),
    CONSTRAINT fk_court_images_court FOREIGN KEY (court_id)
        REFERENCES courts (court_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Cầu Lông An Phú', 'Cầu lông',
       'Đường Song Hành, Phường An Phú', 'An Phú', 'Thành phố Hồ Chí Minh',
       10.8012000, 106.7416000, '/courts/badminton.png',
       'Cụm sân cầu lông trong nhà, thảm tiêu chuẩn, có phòng tắm và chỗ gửi xe.', 200000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Cầu Lông An Phú');

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Pickleball Mỹ Đình', 'Pickleball',
       'Đường Lê Đức Thọ, Phường Từ Liêm', 'Từ Liêm', 'Hà Nội',
       21.0288000, 105.7659000, '/courts/pickleball.png',
       'Sân pickleball ngoài trời có mái che một phần, đèn buổi tối và khu vực nghỉ.', 240000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Pickleball Mỹ Đình');

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Bóng Đá Hòa Xuân', 'Bóng đá',
       'Đường Võ Chí Công, Phường Hòa Xuân', 'Hòa Xuân', 'Đà Nẵng',
       16.0234000, 108.2205000, '/courts/football.png',
       'Sân bóng mini cỏ nhân tạo, lưới chắn bóng, có đèn chiếu sáng và phòng thay đồ.', 400000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Bóng Đá Hòa Xuân');

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Tennis Ninh Kiều', 'Tennis',
       'Đường 30 Tháng 4, Phường Ninh Kiều', 'Ninh Kiều', 'Cần Thơ',
       10.0258000, 105.7689000, '/courts/tennis.png',
       'Sân tennis ngoài trời mặt sân acrylic, có ghế nghỉ, đèn và dịch vụ thuê vợt.', 280000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Tennis Ninh Kiều');

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Cầu Lông Hải Châu', 'Cầu lông',
       'Đường Nguyễn Văn Linh, Phường Hải Châu', 'Hải Châu', 'Đà Nẵng',
       16.0612000, 108.2201000, '/courts/badminton.png',
       'Nhà thi đấu cầu lông thoáng mát, sàn thảm êm, có quầy nước và chỗ đỗ xe.', 170000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Cầu Lông Hải Châu');

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Pickleball Bãi Cháy', 'Pickleball',
       'Đường Hạ Long, Phường Bãi Cháy', 'Bãi Cháy', 'Quảng Ninh',
       20.9571000, 107.0454000, '/courts/pickleball.png',
       'Cụm sân pickleball ngoài trời gần khu vui chơi, có đèn tối và cho thuê dụng cụ.', 210000, 'active'
WHERE NOT EXISTS (SELECT 1 FROM courts WHERE court_name = 'SportHub Pickleball Bãi Cháy');

INSERT INTO court_operating_hours
    (court_id, day_of_week, opens_at, closes_at, is_closed)
SELECT c.court_id, d.day_of_week, '06:00:00', '22:00:00', FALSE
FROM courts c
CROSS JOIN (
    SELECT 0 AS day_of_week UNION ALL SELECT 1 UNION ALL SELECT 2
    UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
) AS d
WHERE c.court_name IN (
    'SportHub Cầu Lông An Phú', 'SportHub Pickleball Mỹ Đình',
    'SportHub Bóng Đá Hòa Xuân', 'SportHub Tennis Ninh Kiều',
    'SportHub Cầu Lông Hải Châu', 'SportHub Pickleball Bãi Cháy'
)
ON DUPLICATE KEY UPDATE opens_at = VALUES(opens_at), closes_at = VALUES(closes_at), is_closed = VALUES(is_closed);

-- Each venue gets five images in its gallery. Remote Unsplash photo URLs are illustrative demo assets.
INSERT INTO court_images (court_id, image_url, sort_order)
SELECT c.court_id, i.image_url, i.sort_order
FROM courts c
JOIN (
    SELECT 'badminton' AS sport, 1 AS sort_order, '/courts/badminton.png' AS image_url UNION ALL
    SELECT 'badminton', 2, 'https://images.unsplash.com/photo-1775993167393-f2add1f8eec2?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'badminton', 3, 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'badminton', 4, 'https://images.unsplash.com/photo-1599474924187-334a4ae5bd3c?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'badminton', 5, 'https://images.unsplash.com/photo-1613918431703-aa50889e3be8?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'pickleball', 1, '/courts/pickleball.png' UNION ALL
    SELECT 'pickleball', 2, 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'pickleball', 3, 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'pickleball', 4, 'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'pickleball', 5, 'https://images.unsplash.com/photo-1622279457486-62dcc4a431d6?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'football', 1, 'https://images.unsplash.com/photo-1589473912320-53d690064e06?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'football', 2, 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'football', 3, 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'football', 4, 'https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'football', 5, 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'tennis', 1, '/courts/tennis.png' UNION ALL
    SELECT 'tennis', 2, 'https://images.unsplash.com/photo-1622279457486-62dcc4a431d6?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'tennis', 3, 'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'tennis', 4, 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1200&q=80' UNION ALL
    SELECT 'tennis', 5, 'https://images.unsplash.com/photo-1599474924187-334a4ae5bd3c?auto=format&fit=crop&w=1200&q=80'
) i ON i.sport = CASE
    WHEN c.court_type = 'Cầu lông' THEN 'badminton'
    WHEN c.court_type = 'Pickleball' THEN 'pickleball'
    WHEN c.court_type = 'Bóng đá' THEN 'football'
    WHEN c.court_type = 'Tennis' THEN 'tennis'
END
WHERE c.court_name LIKE 'SportHub %'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

UPDATE courts c
JOIN court_images i ON i.court_id = c.court_id AND i.sort_order = 1
SET c.image_url = i.image_url
WHERE c.court_name LIKE 'SportHub %';
