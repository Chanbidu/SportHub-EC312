-- Apply once to an existing ZoSan database. Existing courts/bookings are preserved.
ALTER TABLE courts
    ADD COLUMN owner_user_id INT UNSIGNED NULL AFTER court_id,
    ADD COLUMN court_name VARCHAR(150) NOT NULL DEFAULT 'Sân thể thao' AFTER owner_user_id,
    ADD COLUMN address_line VARCHAR(255) NOT NULL DEFAULT '' AFTER court_type,
    ADD COLUMN district VARCHAR(150) NULL AFTER address_line,
    ADD COLUMN province VARCHAR(150) NULL AFTER district,
    ADD COLUMN latitude DECIMAL(10,7) NULL AFTER province,
    ADD COLUMN longitude DECIMAL(10,7) NULL AFTER latitude,
    ADD COLUMN image_url VARCHAR(500) NULL AFTER longitude,
    ADD COLUMN description TEXT NULL AFTER image_url,
    ADD COLUMN status ENUM('active', 'inactive') NOT NULL DEFAULT 'active' AFTER description,
    ADD KEY idx_court_owner (owner_user_id),
    ADD KEY idx_court_area (province, district),
    ADD CONSTRAINT fk_court_owner FOREIGN KEY (owner_user_id)
        REFERENCES users (user_id) ON DELETE SET NULL;

CREATE TABLE court_operating_hours (
    operating_hour_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    court_id INT UNSIGNED NOT NULL,
    day_of_week TINYINT UNSIGNED NOT NULL COMMENT '0 Sunday through 6 Saturday',
    opens_at TIME NULL,
    closes_at TIME NULL,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (operating_hour_id),
    UNIQUE KEY uq_court_operating_day (court_id, day_of_week),
    CONSTRAINT fk_operating_hours_court FOREIGN KEY (court_id)
        REFERENCES courts (court_id) ON DELETE CASCADE,
    CONSTRAINT chk_court_operating_day CHECK (day_of_week BETWEEN 0 AND 6),
    CONSTRAINT chk_court_operating_time CHECK (
        is_closed = TRUE OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at)
    )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

ALTER TABLE bookings
    MODIFY COLUMN status ENUM(
        'pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show', 'expired'
    ) NOT NULL DEFAULT 'pending',
    ADD COLUMN expires_at DATETIME NULL AFTER qr_code_hash,
    ADD KEY idx_booking_expiry (status, expires_at);

CREATE TABLE booking_payments (
    payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    booking_id INT UNSIGNED NOT NULL,
    transfer_code VARCHAR(40) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    status ENUM('pending', 'paid', 'expired', 'needs_review') NOT NULL DEFAULT 'pending',
    sepay_transaction_id VARCHAR(100) NULL,
    transfer_reference VARCHAR(150) NULL,
    paid_at DATETIME NULL,
    email_status ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
    email_error TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (payment_id),
    UNIQUE KEY uq_booking_payment (booking_id),
    UNIQUE KEY uq_booking_transfer_code (transfer_code),
    UNIQUE KEY uq_sepay_transaction (sepay_transaction_id),
    KEY idx_booking_payment_status (status, created_at),
    KEY idx_booking_payment_email (email_status),
    CONSTRAINT fk_booking_payment_booking FOREIGN KEY (booking_id)
        REFERENCES bookings (booking_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
