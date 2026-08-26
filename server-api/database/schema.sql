-- ==========================================================
-- HỆ SINH THÁI ZOSAN - DATABASE SCHEMA
-- Compatible with:
-- React/Vite frontend
-- PHP 8.2 + PDO backend
-- Native PHP Session authentication
-- Google Identity Services
-- ==========================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS session_schedules;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS course_enrollments;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS coach_profiles;
DROP TABLE IF EXISTS courts;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- ==========================================================
-- 1. USERS
-- Local login + Google Login + membership
-- ==========================================================
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,

    -- Profile
    first_name VARCHAR(100) NULL,
    last_name VARCHAR(100) NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone_number VARCHAR(20) NULL UNIQUE,

    -- Local authentication
    -- NULL is allowed for Google-only accounts.
    password_hash VARCHAR(255) NULL,

    -- Google Identity Services
    -- Google 'sub' is stored here as the stable Google identifier.
    google_id VARCHAR(255) NULL UNIQUE,
    auth_provider ENUM('local', 'google') NOT NULL DEFAULT 'local',
    avatar_url TEXT NULL,

    -- Authorization / account state
    role ENUM('member', 'admin', 'staff', 'coach') NOT NULL DEFAULT 'member',
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,

    -- Email verification for local accounts
    account_activation_hash VARCHAR(255) NULL,

    -- Password reset
    reset_token_hash VARCHAR(255) NULL,
    reset_token_expires_at DATETIME NULL,

    -- ZoSan membership
    loyalty_coin INT NOT NULL DEFAULT 0,
    membership_tier VARCHAR(50) NOT NULL DEFAULT 'Bronze',

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_users_email (email),
    INDEX idx_users_google_id (google_id),
    INDEX idx_users_phone (phone_number),
    INDEX idx_users_role (role),
    INDEX idx_users_banned (is_banned)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 2. PRODUCTS
-- ==========================================================
CREATE TABLE products (
    product_id INT AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(100) NOT NULL,
    stock_quantity INT NOT NULL DEFAULT 0,
    model_3d_url VARCHAR(255) NULL,
    ai_tags JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 3. COURTS
-- ==========================================================
CREATE TABLE courts (
    court_id INT AUTO_INCREMENT PRIMARY KEY,
    court_type VARCHAR(100) NOT NULL,
    price_per_hour DECIMAL(10, 2) NOT NULL,
    iot_device_id VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 4. COACH_PROFILES
-- ==========================================================
CREATE TABLE coach_profiles (
    coach_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    specialty VARCHAR(100) NULL,
    bio_description TEXT NULL,
    rating_score DECIMAL(2, 1) NOT NULL DEFAULT 0.0,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    INDEX idx_coach_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 5. COURSES
-- ==========================================================
CREATE TABLE courses (
    course_id INT AUTO_INCREMENT PRIMARY KEY,
    coach_id INT NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    total_sessions INT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active',

    FOREIGN KEY (coach_id)
        REFERENCES coach_profiles(coach_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 6. BOOKINGS
-- ==========================================================
CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    court_id INT NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    qr_code_hash VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (court_id)
        REFERENCES courts(court_id)
        ON DELETE CASCADE,

    INDEX idx_bookings_user_id (user_id),
    INDEX idx_bookings_court_time (court_id, start_time, end_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 7. ORDERS
-- ==========================================================
CREATE TABLE orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    shipping_method VARCHAR(100) NULL,
    linked_booking_id INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (linked_booking_id)
        REFERENCES bookings(booking_id)
        ON DELETE SET NULL,

    INDEX idx_orders_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 8. COURSE_ENROLLMENTS
-- ==========================================================
CREATE TABLE course_enrollments (
    enrollment_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NOT NULL,
    remaining_sessions INT NOT NULL,
    linked_order_id INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (course_id)
        REFERENCES courses(course_id)
        ON DELETE CASCADE,

    FOREIGN KEY (linked_order_id)
        REFERENCES orders(order_id)
        ON DELETE SET NULL,

    INDEX idx_enrollment_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================
-- 9. SESSION_SCHEDULES
-- ==========================================================
CREATE TABLE session_schedules (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT NOT NULL,
    booking_id INT NOT NULL,
    attendance_status VARCHAR(50) NOT NULL DEFAULT 'scheduled',
    coach_notes TEXT NULL,

    FOREIGN KEY (enrollment_id)
        REFERENCES course_enrollments(enrollment_id)
        ON DELETE CASCADE,

    FOREIGN KEY (booking_id)
        REFERENCES bookings(booking_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;