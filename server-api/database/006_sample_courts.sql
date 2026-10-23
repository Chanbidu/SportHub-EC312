-- Add repeatable demo courts for the SportHub booking page.
-- The rows have no owner so they do not grant management access to any account.
-- Safe to run more than once; existing courts and bookings are left untouched.

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Cầu Lông Xuân Hòa', 'Cầu lông',
       '36 Trần Quang Diệu, Phường Xuân Hòa', 'Xuân Hòa',
       'Thành phố Hồ Chí Minh', 10.7867000, 106.6829000, '/courts/badminton.png',
       'Cụm sân cầu lông trong nhà, sàn chống trượt, có khu vực gửi xe và nước uống.',
       180000, 'active'
WHERE NOT EXISTS (
    SELECT 1 FROM courts WHERE court_name = 'SportHub Cầu Lông Xuân Hòa'
);

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Pickleball Tân Sơn Hòa', 'Pickleball',
       '12 Cộng Hòa, Phường Tân Sơn Hòa', 'Tân Sơn Hòa',
       'Thành phố Hồ Chí Minh', 10.8010000, 106.6520000, '/courts/pickleball.png',
       'Sân ngoài trời có đèn buổi tối, phù hợp chơi đơn và đôi; có thể thuê vợt tại quầy.',
       220000, 'active'
WHERE NOT EXISTS (
    SELECT 1 FROM courts WHERE court_name = 'SportHub Pickleball Tân Sơn Hòa'
);

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Bóng Đá Thủ Đức', 'Bóng đá',
       'Đường số 16, Phường Thủ Đức', 'Thủ Đức',
       'Thành phố Hồ Chí Minh', 10.8420000, 106.7340000, NULL,
       'Sân bóng mini cỏ nhân tạo, có phòng thay đồ, nước uống và bãi giữ xe.',
       450000, 'active'
WHERE NOT EXISTS (
    SELECT 1 FROM courts WHERE court_name = 'SportHub Bóng Đá Thủ Đức'
);

INSERT INTO courts
    (owner_user_id, court_name, court_type, address_line, district, province,
     latitude, longitude, image_url, description, price_per_hour, status)
SELECT NULL, 'SportHub Tennis Cầu Giấy', 'Tennis',
       '68 Trần Thái Tông, Phường Cầu Giấy', 'Cầu Giấy', 'Hà Nội',
       21.0295000, 105.7894000, '/courts/tennis.png',
       'Sân tennis ngoài trời có đèn chiếu sáng, khu vực nghỉ và chỗ gửi xe.',
       300000, 'active'
WHERE NOT EXISTS (
    SELECT 1 FROM courts WHERE court_name = 'SportHub Tennis Cầu Giấy'
);

UPDATE courts SET image_url = '/courts/badminton.png'
WHERE court_name = 'SportHub Cầu Lông Xuân Hòa' AND image_url IS NULL;
UPDATE courts SET image_url = '/courts/pickleball.png'
WHERE court_name = 'SportHub Pickleball Tân Sơn Hòa' AND image_url IS NULL;
UPDATE courts SET image_url = '/courts/tennis.png'
WHERE court_name = 'SportHub Tennis Cầu Giấy' AND image_url IS NULL;

INSERT INTO court_operating_hours
    (court_id, day_of_week, opens_at, closes_at, is_closed)
SELECT c.court_id, d.day_of_week, '06:00:00', '22:00:00', FALSE
FROM courts c
CROSS JOIN (
    SELECT 0 AS day_of_week UNION ALL SELECT 1 UNION ALL SELECT 2
    UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
) AS d
WHERE c.court_name IN (
    'SportHub Cầu Lông Xuân Hòa',
    'SportHub Pickleball Tân Sơn Hòa',
    'SportHub Bóng Đá Thủ Đức',
    'SportHub Tennis Cầu Giấy'
)
ON DUPLICATE KEY UPDATE
    opens_at = VALUES(opens_at),
    closes_at = VALUES(closes_at),
    is_closed = VALUES(is_closed);
