-- ZOSAN SCHEMA - CORRECTED 2026-10-08
-- IMPORTANT: FULL RESET / FRESH INSTALL, NOT AN IN-PLACE MIGRATION.
-- Select the intended database first. This script DROPS existing application
-- tables and their data. Back up first; use an empty test database initially.
-- MySQL 8.0.16+ required for enforced CHECK constraints.
--
-- Fixes: one payment table created after orders; missing reset entries for
-- product_reviews/shipping_methods; payment columns/statuses compatible with
-- the reviewed dev PHP controllers; booking FK; invalid numeric/time values;
-- restoration of caller SQL mode and foreign-key-check setting on success.
-- Preserves all original application tables and default seed records.
--
-- Payment compatibility is transitional: transaction_id is the canonical PK.
-- Consumers of the old payment_id name must be updated to transaction_id.
-- SQL does NOT fix authentication, callback signatures, payment verification,
-- cancellation concurrency, coupon limits, or session revocation in PHP.
-- No trigger marks orders as paid or completed.
--
-- ============================================================
-- ZOSAN ECOSYSTEM - COMPLETE DATABASE SCHEMA
-- ============================================================
--
-- Compatible with:
--   - MySQL 8.0.16+
--   - PHP 8.2+
--   - PDO
--   - Native PHP Session
--   - Google Identity Services
--   - React / Vite frontend
--
-- Architecture:
--
-- USER / AUTHENTICATION
--   users
--      ├── user_settings
--      ├── user_sessions
--      ├── user_data_requests
--      ├── user_activity_logs
--      └── user_addresses
--
-- E-COMMERCE
--   categories
--   brands
--   products
--      ├── product_translations
--      ├── product_images
--      ├── product_options
--      └── product_variants
--            └── inventory
--
--   carts
--      └── cart_items
--
--   wishlists
--      └── wishlist_items
--
--   coupons
--      └── coupon_products
--
--   orders
--      ├── order_items
--      ├── payment_transactions
--      ├── shipments
--      │      └── shipment_tracking_events
--      ├── order_coupon_usages
--      └── return_requests
--
-- SPORTS
--   courts
--   bookings
--   coach_profiles
--   courses
--   course_enrollments
--   session_schedules
--
-- ============================================================


/* ============================================================
   0. DATABASE CONFIGURATION
   ============================================================ */

SET @zosan_previous_sql_mode = @@SESSION.sql_mode;
SET @zosan_previous_fk_checks = @@SESSION.foreign_key_checks;

SET NAMES utf8mb4;

SET SQL_MODE = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

SET FOREIGN_KEY_CHECKS = 0;


/* ============================================================
   1. RESET EXISTING TABLES
   ============================================================ */


/* ------------------------------------------------------------
   E-Commerce child tables
   ------------------------------------------------------------ */

DROP TABLE IF EXISTS order_checkout_requests;

DROP TABLE IF EXISTS notifications;

DROP TABLE IF EXISTS
    product_reviews;

DROP TABLE IF EXISTS
    shipment_tracking_events;

DROP TABLE IF EXISTS
    shipments;

DROP TABLE IF EXISTS
    shipping_methods;

DROP TABLE IF EXISTS
    payment_transactions;

DROP TABLE IF EXISTS
    order_coupon_usages;

DROP TABLE IF EXISTS
    return_items;

DROP TABLE IF EXISTS
    return_requests;

DROP TABLE IF EXISTS
    order_items;

DROP TABLE IF EXISTS
    orders;

DROP TABLE IF EXISTS
    coupon_products;

DROP TABLE IF EXISTS
    coupons;

DROP TABLE IF EXISTS
    wishlist_items;

DROP TABLE IF EXISTS
    wishlists;

DROP TABLE IF EXISTS
    cart_items;

DROP TABLE IF EXISTS
    carts;

DROP TABLE IF EXISTS
    user_addresses;

DROP TABLE IF EXISTS
    inventory_movements;

DROP TABLE IF EXISTS
    variant_inventories;

DROP TABLE IF EXISTS
    inventory_locations;

DROP TABLE IF EXISTS
    product_variant_option_values;

DROP TABLE IF EXISTS
    product_option_values;

DROP TABLE IF EXISTS
    product_options;

DROP TABLE IF EXISTS
    product_images;

DROP TABLE IF EXISTS
    product_translations;

DROP TABLE IF EXISTS
    product_variants;

DROP TABLE IF EXISTS
    products;

DROP TABLE IF EXISTS
    brands;

DROP TABLE IF EXISTS
    categories;


/* ------------------------------------------------------------
   Existing user / sports tables
   ------------------------------------------------------------ */

DROP TABLE IF EXISTS
    user_activity_logs;

DROP TABLE IF EXISTS
    user_data_requests;

DROP TABLE IF EXISTS
    user_sessions;

DROP TABLE IF EXISTS
    user_settings;

DROP TABLE IF EXISTS
    session_schedules;

DROP TABLE IF EXISTS
    course_enrollments;

DROP TABLE IF EXISTS
    courses;

DROP TABLE IF EXISTS
    coach_profiles;

DROP TABLE IF EXISTS
    bookings;

DROP TABLE IF EXISTS
    courts;

DROP TABLE IF EXISTS
    users;


SET FOREIGN_KEY_CHECKS = 1;


/* ============================================================
   2. USERS
   ============================================================ */

CREATE TABLE users (
    session_version INT UNSIGNED NOT NULL DEFAULT 1,

    /* --------------------------------------------------------
       Primary Key
       -------------------------------------------------------- */

    user_id INT UNSIGNED NOT NULL AUTO_INCREMENT,


    /* --------------------------------------------------------
       Profile
       -------------------------------------------------------- */

    first_name VARCHAR(100) NULL,

    last_name VARCHAR(100) NULL,

    email VARCHAR(255) NOT NULL,

    phone_number VARCHAR(20) NULL,

    avatar_url VARCHAR(500) NULL,


    /* --------------------------------------------------------
       Local authentication
       -------------------------------------------------------- */

    password_hash VARCHAR(255) NULL,

    account_activation_hash VARCHAR(255) NULL,

    account_activated_at DATETIME NULL,


    /* --------------------------------------------------------
       Google Authentication
       -------------------------------------------------------- */

    google_id VARCHAR(255) NULL,

    auth_provider ENUM(
        'local',
        'google'
    ) NOT NULL DEFAULT 'local',


    /* --------------------------------------------------------
       Authorization
       -------------------------------------------------------- */

    role ENUM(
        'member',
        'admin',
        'staff',
        'coach'
    ) NOT NULL DEFAULT 'member',


    /* --------------------------------------------------------
       Account state
       -------------------------------------------------------- */

    is_banned BOOLEAN NOT NULL DEFAULT FALSE,

    banned_at DATETIME NULL,

    banned_reason VARCHAR(500) NULL,


    /* --------------------------------------------------------
       Password reset
       -------------------------------------------------------- */

    reset_token_hash VARCHAR(255) NULL,

    reset_token_expires_at DATETIME NULL,


    /* --------------------------------------------------------
       Membership
       -------------------------------------------------------- */

    loyalty_coin INT NOT NULL DEFAULT 0,

    membership_tier VARCHAR(50)
        NOT NULL DEFAULT 'Bronze',


    /* --------------------------------------------------------
       Login / activity
       -------------------------------------------------------- */

    last_login_at DATETIME NULL,

    last_login_ip VARCHAR(45) NULL,


    /* --------------------------------------------------------
       Timestamps
       -------------------------------------------------------- */

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        user_id
    ),


    UNIQUE KEY uq_users_email (
        email
    ),


    UNIQUE KEY uq_users_phone (
        phone_number
    ),


    UNIQUE KEY uq_users_google_id (
        google_id
    ),


    KEY idx_users_role (
        role
    ),


    KEY idx_users_banned (
        is_banned
    ),


    KEY idx_users_auth_provider (
        auth_provider
    ),


    KEY idx_users_created (
        created_at
    ),

    CONSTRAINT chk_users_1 CHECK (loyalty_coin >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   3. USER SETTINGS
   ============================================================ */

CREATE TABLE user_settings (

    setting_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,

    setting_key VARCHAR(100)
        NOT NULL,

    setting_value TEXT NULL,

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        setting_id
    ),


    UNIQUE KEY uq_user_setting (
        user_id,
        setting_key
    ),


    KEY idx_user_settings_user (
        user_id
    ),


    KEY idx_user_settings_key (
        setting_key
    ),


    CONSTRAINT fk_user_settings_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   4. USER SESSIONS
   ============================================================ */

CREATE TABLE user_sessions (

    session_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,


    /*
     * Hash của session identifier.
     * Không lưu session ID thô nếu không cần thiết.
     */

    session_token_hash VARCHAR(255)
        NOT NULL,


    device_name VARCHAR(255)
        NULL,

    browser_name VARCHAR(100)
        NULL,

    operating_system VARCHAR(100)
        NULL,

    device_type ENUM(
        'desktop',
        'mobile',
        'tablet',
        'unknown'
    )
    NOT NULL DEFAULT 'unknown',

    ip_address VARCHAR(45)
        NULL,

    user_agent TEXT
        NULL,

    last_activity_at DATETIME
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    expires_at DATETIME
        NULL,

    revoked_at DATETIME
        NULL,


    PRIMARY KEY (
        session_id
    ),


    UNIQUE KEY uq_session_token (
        session_token_hash
    ),


    KEY idx_sessions_user (
        user_id
    ),


    KEY idx_sessions_activity (
        last_activity_at
    ),


    KEY idx_sessions_revoked (
        revoked_at
    ),


    KEY idx_sessions_expiry (
        expires_at
    ),


    CONSTRAINT fk_sessions_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   5. USER DATA REQUESTS
   ============================================================ */

CREATE TABLE user_data_requests (

    request_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,

    request_type ENUM(
        'export',
        'delete_history',
        'delete_account'
    )
    NOT NULL,

    status ENUM(
        'pending',
        'processing',
        'completed',
        'failed',
        'cancelled'
    )
    NOT NULL DEFAULT 'pending',

    request_payload JSON NULL,

    result_path VARCHAR(500)
        NULL,

    error_message TEXT NULL,

    requested_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    processed_at TIMESTAMP NULL,

    expires_at TIMESTAMP NULL,


    PRIMARY KEY (
        request_id
    ),


    KEY idx_data_request_user (
        user_id
    ),


    KEY idx_data_request_type (
        request_type
    ),


    KEY idx_data_request_status (
        status
    ),


    KEY idx_data_request_time (
        requested_at
    ),


    CONSTRAINT fk_data_request_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   6. USER ACTIVITY LOGS
   ============================================================ */

CREATE TABLE user_activity_logs (

    activity_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,

    activity_type VARCHAR(100)
        NOT NULL,

    entity_type VARCHAR(100)
        NULL,

    entity_id BIGINT UNSIGNED
        NULL,

    description TEXT
        NULL,

    metadata JSON
        NULL,

    ip_address VARCHAR(45)
        NULL,

    user_agent TEXT
        NULL,

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        activity_id
    ),


    KEY idx_activity_user (
        user_id
    ),


    KEY idx_activity_type (
        activity_type
    ),


    KEY idx_activity_entity (
        entity_type,
        entity_id
    ),


    KEY idx_activity_created (
        created_at
    ),


    CONSTRAINT fk_activity_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   7. USER ADDRESSES
   ============================================================ */

CREATE TABLE user_addresses (

    address_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,


    recipient_name VARCHAR(150)
        NOT NULL,

    phone_number VARCHAR(20)
        NOT NULL,

    address_line VARCHAR(255)
        NOT NULL,

    ward VARCHAR(150)
        NULL,

    district VARCHAR(150)
        NULL,

    province VARCHAR(150)
        NOT NULL,

    postal_code VARCHAR(20)
        NULL,

    country VARCHAR(100)
        NOT NULL DEFAULT 'Vietnam',

    address_label VARCHAR(50)
        NULL,

    is_default BOOLEAN
        NOT NULL DEFAULT FALSE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        address_id
    ),


    KEY idx_addresses_user (
        user_id
    ),


    KEY idx_addresses_default (
        user_id,
        is_default
    ),


    CONSTRAINT fk_addresses_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   8. PRODUCT CATEGORIES
   ============================================================ */

CREATE TABLE categories (

    category_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    parent_category_id INT UNSIGNED
        NULL,

    category_name VARCHAR(150)
        NOT NULL,

    category_slug VARCHAR(180)
        NOT NULL,

    description TEXT
        NULL,

    image_url VARCHAR(500)
        NULL,

    sort_order INT
        NOT NULL DEFAULT 0,

    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        category_id
    ),


    UNIQUE KEY uq_category_slug (
        category_slug
    ),


    KEY idx_category_parent (
        parent_category_id
    ),


    KEY idx_category_active (
        is_active
    ),


    CONSTRAINT fk_category_parent
        FOREIGN KEY (
            parent_category_id
        )
        REFERENCES categories (
            category_id
        )
        ON DELETE SET NULL

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   9. BRANDS
   ============================================================ */

CREATE TABLE brands (

    brand_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    brand_name VARCHAR(150)
        NOT NULL,

    brand_slug VARCHAR(180)
        NOT NULL,

    description TEXT
        NULL,

    logo_url VARCHAR(500)
        NULL,

    website_url VARCHAR(500)
        NULL,

    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        brand_id
    ),


    UNIQUE KEY uq_brand_name (
        brand_name
    ),


    UNIQUE KEY uq_brand_slug (
        brand_slug
    ),


    KEY idx_brand_active (
        is_active
    )

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   10. PRODUCTS
   ============================================================ */

CREATE TABLE products (

    product_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    category_id INT UNSIGNED
        NOT NULL,

    brand_id INT UNSIGNED
        NULL,


    /* --------------------------------------------------------
       Basic information
       -------------------------------------------------------- */

    product_name VARCHAR(255)
        NOT NULL,

    product_slug VARCHAR(300)
        NOT NULL,

    sku_prefix VARCHAR(100)
        NULL,

    short_description VARCHAR(500)
        NULL,

    description LONGTEXT
        NULL,


    /* --------------------------------------------------------
       Pricing
       -------------------------------------------------------- */

    base_price DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    compare_at_price DECIMAL(12,2)
        NULL,

    cost_price DECIMAL(12,2)
        NULL,

    currency CHAR(3)
        NOT NULL DEFAULT 'VND',


    /* --------------------------------------------------------
       Status
       -------------------------------------------------------- */

    status ENUM(
        'draft',
        'active',
        'out_of_stock',
        'archived'
    )
    NOT NULL DEFAULT 'draft',


    is_featured BOOLEAN
        NOT NULL DEFAULT FALSE,

    is_new BOOLEAN
        NOT NULL DEFAULT FALSE,

    is_on_sale BOOLEAN
        NOT NULL DEFAULT FALSE,


    /* --------------------------------------------------------
       AI / 3D
       -------------------------------------------------------- */

    model_3d_url VARCHAR(500)
        NULL,

    ai_tags JSON
        NULL,


    /* --------------------------------------------------------
       SEO
       -------------------------------------------------------- */

    seo_title VARCHAR(255)
        NULL,

    seo_description VARCHAR(500)
        NULL,


    /* --------------------------------------------------------
       Statistics
       -------------------------------------------------------- */

    rating_average DECIMAL(3,2)
        NOT NULL DEFAULT 0.00,

    review_count INT
        NOT NULL DEFAULT 0,

    view_count BIGINT
        NOT NULL DEFAULT 0,

    purchase_count BIGINT
        NOT NULL DEFAULT 0,


    /* --------------------------------------------------------
       Timestamps
       -------------------------------------------------------- */

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    deleted_at TIMESTAMP
        NULL,


    PRIMARY KEY (
        product_id
    ),


    UNIQUE KEY uq_product_slug (
        product_slug
    ),


    KEY idx_product_category (
        category_id
    ),


    KEY idx_product_brand (
        brand_id
    ),


    KEY idx_product_status (
        status
    ),


    KEY idx_product_featured (
        is_featured
    ),


    KEY idx_product_new (
        is_new
    ),


    KEY idx_product_sale (
        is_on_sale
    ),


    KEY idx_product_created (
        created_at
    ),


    CONSTRAINT fk_product_category
        FOREIGN KEY (
            category_id
        )
        REFERENCES categories (
            category_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT fk_product_brand
        FOREIGN KEY (
            brand_id
        )
        REFERENCES brands (
            brand_id
        )
        ON DELETE SET NULL,

    CONSTRAINT chk_products_1 CHECK (base_price >= 0),

    CONSTRAINT chk_products_2 CHECK (compare_at_price IS NULL OR compare_at_price >= 0),

    CONSTRAINT chk_products_3 CHECK (cost_price IS NULL OR cost_price >= 0),

    CONSTRAINT chk_products_4 CHECK (rating_average BETWEEN 0 AND 5),

    CONSTRAINT chk_products_5 CHECK (review_count >= 0 AND view_count >= 0 AND purchase_count >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   11. PRODUCT TRANSLATIONS
   ============================================================

   Hỗ trợ:
   - Vietnamese
   - English

   Ví dụ:

   product_id = 1
   language = vi
   name = Giày Adidas...

   product_id = 1
   language = en
   name = Adidas Shoes...

   ============================================================ */

CREATE TABLE product_translations (

    translation_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    product_id INT UNSIGNED
        NOT NULL,

    language_code ENUM(
        'vi',
        'en'
    )
    NOT NULL,

    product_name VARCHAR(255)
        NOT NULL,

    short_description VARCHAR(500)
        NULL,

    description LONGTEXT
        NULL,

    seo_title VARCHAR(255)
        NULL,

    seo_description VARCHAR(500)
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        translation_id
    ),


    UNIQUE KEY uq_product_language (
        product_id,
        language_code
    ),


    KEY idx_translation_product (
        product_id
    ),


    CONSTRAINT fk_product_translation_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   12. PRODUCT IMAGES
   ============================================================ */

CREATE TABLE product_images (

    image_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    product_id INT UNSIGNED
        NOT NULL,

    image_url VARCHAR(500)
        NOT NULL,

    alt_text VARCHAR(255)
        NULL,

    sort_order INT
        NOT NULL DEFAULT 0,

    is_primary BOOLEAN
        NOT NULL DEFAULT FALSE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        image_id
    ),


    KEY idx_image_product (
        product_id
    ),


    KEY idx_image_primary (
        product_id,
        is_primary
    ),


    CONSTRAINT fk_product_image_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   13. PRODUCT VARIANTS
   ============================================================

   Ví dụ:

   Product:
       Adidas Adizero Adios Pro 4

   Variants:

       ADI-AP4-WHT-40
       ADI-AP4-WHT-41
       ADI-AP4-WHT-42

       ADI-AP4-BLK-40
       ADI-AP4-BLK-41
       ADI-AP4-BLK-42

   ============================================================ */

CREATE TABLE product_variants (

    variant_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    product_id INT UNSIGNED
        NOT NULL,

    sku VARCHAR(100)
        NOT NULL,

    barcode VARCHAR(100)
        NULL,

    variant_name VARCHAR(255)
        NULL,


    price DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    compare_at_price DECIMAL(12,2)
        NULL,

    cost_price DECIMAL(12,2)
        NULL,


    reserved_quantity INT
        NOT NULL DEFAULT 0,


    low_stock_threshold INT
        NOT NULL DEFAULT 5,


    weight_gram INT
        NULL,

    length_cm DECIMAL(8,2)
        NULL,

    width_cm DECIMAL(8,2)
        NULL,

    height_cm DECIMAL(8,2)
        NULL,


    image_url VARCHAR(500)
        NULL,


    is_default BOOLEAN
        NOT NULL DEFAULT FALSE,

    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        variant_id
    ),


    UNIQUE KEY uq_variant_sku (
        sku
    ),


    UNIQUE KEY uq_variant_barcode (
        barcode
    ),


    KEY idx_variant_product (
        product_id
    ),


    KEY idx_variant_active (
        is_active
    ),


    CONSTRAINT fk_variant_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE,


    CONSTRAINT chk_variant_price
        CHECK (
            price >= 0
        ),

    CONSTRAINT chk_product_variants_1 CHECK (reserved_quantity >= 0 AND low_stock_threshold >= 0),

    CONSTRAINT chk_product_variants_2 CHECK (compare_at_price IS NULL OR compare_at_price >= 0),

    CONSTRAINT chk_product_variants_3 CHECK (cost_price IS NULL OR cost_price >= 0),

    CONSTRAINT chk_product_variants_4 CHECK (weight_gram IS NULL OR weight_gram >= 0),

    CONSTRAINT chk_product_variants_5 CHECK ((length_cm IS NULL OR length_cm >= 0) AND (width_cm IS NULL OR width_cm >= 0) AND (height_cm IS NULL OR height_cm >= 0))

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   14. PRODUCT OPTIONS
   ============================================================ */

CREATE TABLE product_options (

    option_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    product_id INT UNSIGNED
        NOT NULL,

    option_name VARCHAR(100)
        NOT NULL,

    option_type ENUM(
        'text',
        'color'
    )
    NOT NULL DEFAULT 'text',

    sort_order INT
        NOT NULL DEFAULT 0,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        option_id
    ),


    UNIQUE KEY uq_product_option (
        product_id,
        option_name
    ),


    KEY idx_option_product (
        product_id
    ),


    CONSTRAINT fk_product_option_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   15. PRODUCT OPTION VALUES
   ============================================================ */

CREATE TABLE product_option_values (

    option_value_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    option_id INT UNSIGNED
        NOT NULL,

    value_name VARCHAR(100)
        NOT NULL,

    value_code VARCHAR(50)
        NULL,

    color_hex VARCHAR(20)
        NULL,

    sort_order INT
        NOT NULL DEFAULT 0,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        option_value_id
    ),


    UNIQUE KEY uq_option_value (
        option_id,
        value_name
    ),


    KEY idx_option_value_option (
        option_id
    ),


    CONSTRAINT fk_option_value_option
        FOREIGN KEY (
            option_id
        )
        REFERENCES product_options (
            option_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   16. VARIANT OPTION VALUES
   ============================================================ */

CREATE TABLE product_variant_option_values (

    variant_id INT UNSIGNED
        NOT NULL,

    option_value_id INT UNSIGNED
        NOT NULL,


    PRIMARY KEY (
        variant_id,
        option_value_id
    ),


    KEY idx_variant_option_value (
        option_value_id
    ),


    CONSTRAINT fk_variant_option_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_variant_option_value
        FOREIGN KEY (
            option_value_id
        )
        REFERENCES product_option_values (
            option_value_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   17. INVENTORY LOCATIONS
   ============================================================

   Hỗ trợ nhiều kho:

   - Cà Mau
   - TP.HCM
   - Kho tương lai
   ============================================================ */

CREATE TABLE inventory_locations (

    location_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    location_code VARCHAR(50)
        NOT NULL,

    location_name VARCHAR(150)
        NOT NULL,

    address VARCHAR(500)
        NULL,

    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        location_id
    ),


    UNIQUE KEY uq_location_code (
        location_code
    ),


    KEY idx_location_active (
        is_active
    )

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   18. VARIANT INVENTORY
   ============================================================ */

CREATE TABLE variant_inventories (

    inventory_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    variant_id INT UNSIGNED
        NOT NULL,

    location_id INT UNSIGNED
        NOT NULL,

    quantity INT
        NOT NULL DEFAULT 0,

    reserved_quantity INT
        NOT NULL DEFAULT 0,

    low_stock_threshold INT
        NOT NULL DEFAULT 5,


    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        inventory_id
    ),


    UNIQUE KEY uq_variant_location (
        variant_id,
        location_id
    ),


    KEY idx_inventory_variant (
        variant_id
    ),


    KEY idx_inventory_location (
        location_id
    ),


    CONSTRAINT fk_inventory_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_inventory_location
        FOREIGN KEY (
            location_id
        )
        REFERENCES inventory_locations (
            location_id
        )
        ON DELETE CASCADE,


    CONSTRAINT chk_inventory_quantity
        CHECK (
            quantity >= 0
        ),

    CONSTRAINT chk_variant_inventories_1 CHECK (reserved_quantity >= 0 AND reserved_quantity <= quantity),

    CONSTRAINT chk_variant_inventories_2 CHECK (low_stock_threshold >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   19. INVENTORY MOVEMENTS
   ============================================================ */

CREATE TABLE inventory_movements (

    movement_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    variant_id INT UNSIGNED
        NOT NULL,

    location_id INT UNSIGNED
        NOT NULL,

    movement_type ENUM(
        'purchase',
        'sale',
        'return',
        'adjustment',
        'reservation',
        'release',
        'cancel'
    )
    NOT NULL,


    quantity INT
        NOT NULL,

    stock_before INT
        NOT NULL,

    stock_after INT
        NOT NULL,


    reference_type VARCHAR(50)
        NULL,

    reference_id BIGINT UNSIGNED
        NULL,

    note VARCHAR(500)
        NULL,

    created_by INT UNSIGNED
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        movement_id
    ),


    KEY idx_movement_variant (
        variant_id
    ),


    KEY idx_movement_location (
        location_id
    ),


    KEY idx_movement_reference (
        reference_type,
        reference_id
    ),


    KEY idx_movement_created (
        created_at
    ),


    CONSTRAINT fk_movement_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_movement_location
        FOREIGN KEY (
            location_id
        )
        REFERENCES inventory_locations (
            location_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT fk_movement_created_by
        FOREIGN KEY (
            created_by
        )
        REFERENCES users (
            user_id
        )
        ON DELETE SET NULL,

    CONSTRAINT chk_inventory_movements_1 CHECK (stock_before >= 0 AND stock_after >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   20. CARTS
   ============================================================ */

CREATE TABLE carts (

    cart_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,

    status ENUM(
        'active',
        'converted',
        'abandoned'
    )
    NOT NULL DEFAULT 'active',

    currency CHAR(3)
        NOT NULL DEFAULT 'VND',


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        cart_id
    ),


    KEY idx_cart_user (
        user_id
    ),


    KEY idx_cart_status (
        status
    ),


    KEY idx_cart_user_status (
        user_id,
        status
    ),


    CONSTRAINT fk_cart_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   21. CART ITEMS
   ============================================================ */

CREATE TABLE cart_items (

    cart_item_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    cart_id BIGINT UNSIGNED
        NOT NULL,

    variant_id INT UNSIGNED
        NOT NULL,

    quantity INT
        NOT NULL DEFAULT 1,

    unit_price DECIMAL(12,2)
        NOT NULL,


    added_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        cart_item_id
    ),


    UNIQUE KEY uq_cart_variant (
        cart_id,
        variant_id
    ),


    KEY idx_cart_item_cart (
        cart_id
    ),


    KEY idx_cart_item_variant (
        variant_id
    ),


    CONSTRAINT fk_cart_item_cart
        FOREIGN KEY (
            cart_id
        )
        REFERENCES carts (
            cart_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_cart_item_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT chk_cart_item_quantity
        CHECK (
            quantity > 0
        ),

    CONSTRAINT chk_cart_items_1 CHECK (unit_price >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   22. WISHLISTS
   ============================================================ */

CREATE TABLE wishlists (

    wishlist_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,

    wishlist_name VARCHAR(150)
        NOT NULL DEFAULT 'Yêu thích',


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        wishlist_id
    ),


    UNIQUE KEY uq_user_wishlist (
        user_id,
        wishlist_name
    ),


    CONSTRAINT fk_wishlist_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   23. WISHLIST ITEMS
   ============================================================ */

CREATE TABLE wishlist_items (

    wishlist_item_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    wishlist_id BIGINT UNSIGNED
        NOT NULL,

    product_id INT UNSIGNED
        NOT NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        wishlist_item_id
    ),


    UNIQUE KEY uq_wishlist_product (
        wishlist_id,
        product_id
    ),


    KEY idx_wishlist_product (
        product_id
    ),


    CONSTRAINT fk_wishlist_item_list
        FOREIGN KEY (
            wishlist_id
        )
        REFERENCES wishlists (
            wishlist_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_wishlist_item_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   24. COUPONS
   ============================================================ */

CREATE TABLE coupons (

    coupon_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    code VARCHAR(50)
        NOT NULL,

    coupon_name VARCHAR(150)
        NOT NULL,

    description VARCHAR(500)
        NULL,


    discount_type ENUM(
        'percentage',
        'fixed'
    )
    NOT NULL,


    discount_value DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    maximum_discount DECIMAL(12,2)
        NULL,

    minimum_order_amount DECIMAL(12,2)
        NULL,


    usage_limit INT
        NULL,

    usage_limit_per_user INT
        NULL,

    used_count INT
        NOT NULL DEFAULT 0,


    starts_at DATETIME
        NULL,

    expires_at DATETIME
        NULL,


    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        coupon_id
    ),


    UNIQUE KEY uq_coupon_code (
        code
    ),


    KEY idx_coupon_active (
        is_active
    ),


    KEY idx_coupon_dates (
        starts_at,
        expires_at
    ),


    CONSTRAINT chk_coupon_discount
        CHECK (
            discount_value >= 0
        ),

    CONSTRAINT chk_coupons_1 CHECK (discount_type <> 'percentage' OR discount_value <= 100),

    CONSTRAINT chk_coupons_2 CHECK (maximum_discount IS NULL OR maximum_discount >= 0),

    CONSTRAINT chk_coupons_3 CHECK (minimum_order_amount IS NULL OR minimum_order_amount >= 0),

    CONSTRAINT chk_coupons_4 CHECK (used_count >= 0),

    CONSTRAINT chk_coupons_5 CHECK (usage_limit IS NULL OR usage_limit >= 0),

    CONSTRAINT chk_coupons_6 CHECK (usage_limit_per_user IS NULL OR usage_limit_per_user >= 0),

    CONSTRAINT chk_coupons_7 CHECK (starts_at IS NULL OR expires_at IS NULL OR expires_at > starts_at)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   25. COUPON PRODUCTS
   ============================================================ */

CREATE TABLE coupon_products (

    coupon_id INT UNSIGNED
        NOT NULL,

    product_id INT UNSIGNED
        NOT NULL,


    PRIMARY KEY (
        coupon_id,
        product_id
    ),


    CONSTRAINT fk_coupon_product_coupon
        FOREIGN KEY (
            coupon_id
        )
        REFERENCES coupons (
            coupon_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_coupon_product_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   26. ORDERS
   ============================================================

   Hỗ trợ:
   - mua sản phẩm
   - đặt sân
   - đơn hỗn hợp

   order_type:
   - product
   - booking
   - mixed

   ============================================================ */

CREATE TABLE orders (
    payment_method VARCHAR(30) NULL,

    order_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    order_number VARCHAR(50)
        NOT NULL,


    user_id INT UNSIGNED
        NOT NULL,

    address_id INT UNSIGNED
        NULL,


    order_type ENUM(
        'product',
        'booking',
        'mixed'
    )
    NOT NULL DEFAULT 'product',


    status ENUM(
        'pending',
        'confirmed',
        'processing',
        'packing',
        'shipping',
        'delivered',
        'completed',
        'cancelled',
        'refunded',
        'failed'
    )
    NOT NULL DEFAULT 'pending',


    payment_status ENUM(
        'unpaid',
        'pending',
        'paid',
        'partially_refunded',
        'refunded',
        'failed'
    )
    NOT NULL DEFAULT 'unpaid',


    fulfillment_status ENUM(
        'unfulfilled',
        'processing',
        'packed',
        'shipped',
        'delivered',
        'returned'
    )
    NOT NULL DEFAULT 'unfulfilled',


    currency CHAR(3)
        NOT NULL DEFAULT 'VND',


    subtotal_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    discount_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    shipping_fee DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    tax_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    total_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    paid_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    refund_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,


    coupon_code VARCHAR(50)
        NULL,


    /* --------------------------------------------------------
       Existing ZoSan booking integration
       -------------------------------------------------------- */

    linked_booking_id INT UNSIGNED
        NULL,


    notes TEXT
        NULL,


    /* --------------------------------------------------------
       Shipping snapshot
       -------------------------------------------------------- */

    shipping_recipient_name VARCHAR(150)
        NOT NULL,

    shipping_phone VARCHAR(20)
        NOT NULL,

    shipping_address_line VARCHAR(255)
        NOT NULL,

    shipping_ward VARCHAR(150)
        NULL,

    shipping_district VARCHAR(150)
        NULL,

    shipping_province VARCHAR(150)
        NOT NULL,

    shipping_postal_code VARCHAR(20)
        NULL,

    shipping_country VARCHAR(100)
        NOT NULL DEFAULT 'Vietnam',


    /* --------------------------------------------------------
       Timestamps
       -------------------------------------------------------- */

    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    confirmed_at DATETIME
        NULL,

    shipped_at DATETIME
        NULL,

    delivered_at DATETIME
        NULL,

    completed_at DATETIME
        NULL,

    cancelled_at DATETIME
        NULL,


    PRIMARY KEY (
        order_id
    ),


    UNIQUE KEY uq_order_number (
        order_number
    ),


    KEY idx_order_user (
        user_id
    ),


    KEY idx_order_address (
        address_id
    ),


    KEY idx_order_booking (
        linked_booking_id
    ),


    KEY idx_order_type (
        order_type
    ),


    KEY idx_order_status (
        status
    ),


    KEY idx_order_payment_status (
        payment_status
    ),


    KEY idx_order_created (
        created_at
    ),


    CONSTRAINT fk_order_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT fk_order_address
        FOREIGN KEY (
            address_id
        )
        REFERENCES user_addresses (
            address_id
        )
        ON DELETE SET NULL,

    CONSTRAINT chk_orders_1 CHECK (subtotal_amount >= 0 AND discount_amount >= 0 AND shipping_fee >= 0 AND tax_amount >= 0 AND total_amount >= 0 AND paid_amount >= 0 AND refund_amount >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   27. ORDER ITEMS
   ============================================================

   Lưu snapshot tại thời điểm mua.

   Nếu sau này:
       tên sản phẩm đổi
       ảnh đổi
       giá đổi

   đơn hàng cũ vẫn giữ nguyên dữ liệu lịch sử.

   ============================================================ */

CREATE TABLE order_items (

    order_item_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,


    order_id BIGINT UNSIGNED
        NOT NULL,

    product_id INT UNSIGNED
        NOT NULL,

    variant_id INT UNSIGNED
        NOT NULL,


    product_name VARCHAR(255)
        NOT NULL,

    variant_name VARCHAR(255)
        NULL,

    sku VARCHAR(100)
        NOT NULL,

    image_url VARCHAR(500)
        NULL,


    unit_price DECIMAL(12,2)
        NOT NULL,

    quantity INT
        NOT NULL,


    discount_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    subtotal_amount DECIMAL(12,2)
        NOT NULL,

    total_amount DECIMAL(12,2)
        NOT NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        order_item_id
    ),


    KEY idx_order_item_order (
        order_id
    ),


    KEY idx_order_item_product (
        product_id
    ),


    KEY idx_order_item_variant (
        variant_id
    ),


    CONSTRAINT fk_order_item_order
        FOREIGN KEY (
            order_id
        )
        REFERENCES orders (
            order_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_order_item_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT fk_order_item_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT chk_order_item_quantity
        CHECK (
            quantity > 0
        ),

    CONSTRAINT chk_order_items_1 CHECK (unit_price >= 0 AND discount_amount >= 0 AND subtotal_amount >= 0 AND total_amount >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   28. ORDER COUPON USAGES
   ============================================================ */

CREATE TABLE order_coupon_usages (

    usage_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    coupon_id INT UNSIGNED
        NOT NULL,

    order_id BIGINT UNSIGNED
        NOT NULL,

    user_id INT UNSIGNED
        NOT NULL,

    discount_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,


    used_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        usage_id
    ),


    UNIQUE KEY uq_coupon_order (
        coupon_id,
        order_id
    ),


    KEY idx_coupon_usage_user (
        user_id
    ),


    KEY idx_coupon_usage_coupon (
        coupon_id
    ),


    CONSTRAINT fk_coupon_usage_coupon
        FOREIGN KEY (
            coupon_id
        )
        REFERENCES coupons (
            coupon_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT fk_coupon_usage_order
        FOREIGN KEY (
            order_id
        )
        REFERENCES orders (
            order_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_coupon_usage_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_order_coupon_usages_1 CHECK (discount_amount >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   29. PAYMENT TRANSACTIONS
   ============================================================ */

CREATE TABLE payment_transactions (
    -- Canonical ID used by PaymentController.php.
    transaction_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id BIGINT UNSIGNED NOT NULL,
    payment_method ENUM(
        'cod', 'bank_transfer', 'vietqr', 'qr', 'vnpay',
        'momo', 'zalopay', 'apple_pay', 'other'
    ) NOT NULL,
    transaction_code VARCHAR(150) NULL,
    provider_transaction_id VARCHAR(255) NULL,
    vnp_txn_ref VARCHAR(150) NULL,
    vnp_secure_hash VARCHAR(255) NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'VND',
    -- Canonical successful transaction status: paid.
    status ENUM(
        'pending', 'processing', 'paid',
        'failed', 'cancelled', 'refunded'
    ) NOT NULL DEFAULT 'pending',
    gateway_response JSON NULL,
    notes TEXT NULL,
    paid_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (transaction_id),
    KEY idx_payment_order (order_id),
    KEY idx_payment_transaction (transaction_code),
    KEY idx_payment_provider (provider_transaction_id),
    UNIQUE KEY uq_payment_vnp_ref (vnp_txn_ref),
    KEY idx_payment_status (status),
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id)
        REFERENCES orders (order_id) ON DELETE CASCADE,
    CONSTRAINT chk_payment_amount CHECK (amount >= 0)
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   30. SHIPPING METHODS
   ============================================================ */

CREATE TABLE shipping_methods (

    shipping_method_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    method_code VARCHAR(50)
        NOT NULL,

    method_name VARCHAR(150)
        NOT NULL,

    description VARCHAR(500)
        NULL,

    provider_name VARCHAR(100)
        NULL,

    base_fee DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,

    estimated_days_min INT
        NULL,

    estimated_days_max INT
        NULL,

    is_active BOOLEAN
        NOT NULL DEFAULT TRUE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        shipping_method_id
    ),


    UNIQUE KEY uq_shipping_method_code (
        method_code
    ),


    KEY idx_shipping_active (
        is_active
    ),

    CONSTRAINT chk_shipping_methods_1 CHECK (base_fee >= 0),

    CONSTRAINT chk_shipping_methods_2 CHECK (estimated_days_min IS NULL OR estimated_days_min >= 0),

    CONSTRAINT chk_shipping_methods_3 CHECK (estimated_days_max IS NULL OR estimated_days_max >= 0),

    CONSTRAINT chk_shipping_methods_4 CHECK (estimated_days_min IS NULL OR estimated_days_max IS NULL OR estimated_days_max >= estimated_days_min)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   31. SHIPMENTS
   ============================================================ */

CREATE TABLE shipments (

    shipment_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    order_id BIGINT UNSIGNED
        NOT NULL,

    shipping_method_id INT UNSIGNED
        NOT NULL,


    tracking_number VARCHAR(150)
        NULL,

    carrier_name VARCHAR(100)
        NULL,


    shipping_fee DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,


    status ENUM(
        'pending',
        'picked_up',
        'in_transit',
        'out_for_delivery',
        'delivered',
        'failed',
        'returned'
    )
    NOT NULL DEFAULT 'pending',


    shipped_at DATETIME
        NULL,

    delivered_at DATETIME
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        shipment_id
    ),


    UNIQUE KEY uq_tracking_number (
        tracking_number
    ),


    KEY idx_shipment_order (
        order_id
    ),


    KEY idx_shipment_method (
        shipping_method_id
    ),


    KEY idx_shipment_status (
        status
    ),


    CONSTRAINT fk_shipment_order
        FOREIGN KEY (
            order_id
        )
        REFERENCES orders (
            order_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_shipment_method
        FOREIGN KEY (
            shipping_method_id
        )
        REFERENCES shipping_methods (
            shipping_method_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_shipments_1 CHECK (shipping_fee >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   32. SHIPMENT TRACKING EVENTS
   ============================================================ */

CREATE TABLE shipment_tracking_events (

    tracking_event_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    shipment_id BIGINT UNSIGNED
        NOT NULL,

    status VARCHAR(100)
        NOT NULL,

    description VARCHAR(500)
        NULL,

    location VARCHAR(255)
        NULL,

    event_time DATETIME
        NOT NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        tracking_event_id
    ),


    KEY idx_tracking_shipment (
        shipment_id
    ),


    KEY idx_tracking_event_time (
        event_time
    ),


    CONSTRAINT fk_tracking_shipment
        FOREIGN KEY (
            shipment_id
        )
        REFERENCES shipments (
            shipment_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   33. RETURN REQUESTS
   ============================================================ */

CREATE TABLE return_requests (

    return_request_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    order_id BIGINT UNSIGNED
        NOT NULL,

    user_id INT UNSIGNED
        NOT NULL,


    request_type ENUM(
        'return',
        'exchange',
        'refund'
    )
    NOT NULL,


    reason_code VARCHAR(100)
        NULL,

    reason_description TEXT
        NULL,


    status ENUM(
        'pending',
        'approved',
        'rejected',
        'shipping_back',
        'received',
        'processing',
        'completed',
        'cancelled'
    )
    NOT NULL DEFAULT 'pending',


    refund_amount DECIMAL(12,2)
        NOT NULL DEFAULT 0.00,


    requested_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    processed_at DATETIME
        NULL,


    processed_by INT UNSIGNED
        NULL,


    admin_note TEXT
        NULL,


    PRIMARY KEY (
        return_request_id
    ),


    KEY idx_return_order (
        order_id
    ),


    KEY idx_return_user (
        user_id
    ),


    KEY idx_return_status (
        status
    ),


    CONSTRAINT fk_return_order
        FOREIGN KEY (
            order_id
        )
        REFERENCES orders (
            order_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_return_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_return_processed_by
        FOREIGN KEY (
            processed_by
        )
        REFERENCES users (
            user_id
        )
        ON DELETE SET NULL,

    CONSTRAINT chk_return_requests_1 CHECK (refund_amount >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   34. RETURN ITEMS
   ============================================================ */

CREATE TABLE return_items (

    return_item_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    return_request_id BIGINT UNSIGNED
        NOT NULL,

    order_item_id BIGINT UNSIGNED
        NOT NULL,

    quantity INT
        NOT NULL DEFAULT 1,


    reason VARCHAR(500)
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,


    PRIMARY KEY (
        return_item_id
    ),


    KEY idx_return_item_request (
        return_request_id
    ),


    KEY idx_return_item_order_item (
        order_item_id
    ),


    CONSTRAINT fk_return_item_request
        FOREIGN KEY (
            return_request_id
        )
        REFERENCES return_requests (
            return_request_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_return_item_order_item
        FOREIGN KEY (
            order_item_id
        )
        REFERENCES order_items (
            order_item_id
        )
        ON DELETE RESTRICT,


    CONSTRAINT chk_return_quantity
        CHECK (
            quantity > 0
        )

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   35. PRODUCT REVIEWS
   ============================================================ */

CREATE TABLE product_reviews (

    review_id BIGINT UNSIGNED
        NOT NULL AUTO_INCREMENT,


    product_id INT UNSIGNED
        NOT NULL,

    variant_id INT UNSIGNED
        NULL,

    user_id INT UNSIGNED
        NOT NULL,

    order_item_id BIGINT UNSIGNED
        NULL,


    rating TINYINT
        NOT NULL,


    review_title VARCHAR(255)
        NULL,

    review_content TEXT
        NULL,


    review_status ENUM(
        'pending',
        'approved',
        'rejected'
    )
    NOT NULL DEFAULT 'pending',


    is_verified_purchase BOOLEAN
        NOT NULL DEFAULT FALSE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        review_id
    ),


    UNIQUE KEY uq_review_order_item (
        order_item_id
    ),


    KEY idx_review_product (
        product_id
    ),


    KEY idx_review_variant (
        variant_id
    ),


    KEY idx_review_user (
        user_id
    ),


    KEY idx_review_rating (
        rating
    ),


    KEY idx_review_status (
        review_status
    ),


    CONSTRAINT fk_review_product
        FOREIGN KEY (
            product_id
        )
        REFERENCES products (
            product_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_review_variant
        FOREIGN KEY (
            variant_id
        )
        REFERENCES product_variants (
            variant_id
        )
        ON DELETE SET NULL,


    CONSTRAINT fk_review_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_review_order_item
        FOREIGN KEY (
            order_item_id
        )
        REFERENCES order_items (
            order_item_id
        )
        ON DELETE SET NULL,


    CONSTRAINT chk_review_rating
        CHECK (
            rating BETWEEN 1 AND 5
        )

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   36. COURTS
   ============================================================ */

CREATE TABLE courts (

    court_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    owner_user_id INT UNSIGNED NULL,

    court_name VARCHAR(150) NOT NULL DEFAULT 'Sân thể thao',

    court_type VARCHAR(100)
        NOT NULL,

    address_line VARCHAR(255) NOT NULL DEFAULT '',

    district VARCHAR(150) NULL,

    province VARCHAR(150) NULL,

    latitude DECIMAL(10,7) NULL,

    longitude DECIMAL(10,7) NULL,

    image_url VARCHAR(500) NULL,

    description TEXT NULL,

    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',

    price_per_hour DECIMAL(10,2)
        NOT NULL,


    iot_device_id VARCHAR(100)
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        court_id
    ),

    KEY idx_court_owner (owner_user_id),

    KEY idx_court_area (province, district),

    CONSTRAINT fk_court_owner
        FOREIGN KEY (owner_user_id)
        REFERENCES users (user_id)
        ON DELETE SET NULL,


    UNIQUE KEY uq_court_iot_device (
        iot_device_id
    ),


    KEY idx_court_type (
        court_type
    ),


    KEY idx_court_price (
        price_per_hour
    ),

    CONSTRAINT chk_courts_1 CHECK (price_per_hour >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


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

CREATE TABLE court_images (
    image_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    court_id INT UNSIGNED NOT NULL,
    image_url VARCHAR(700) NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (image_id),
    UNIQUE KEY uq_court_image_order (court_id, sort_order),
    CONSTRAINT fk_court_images_court FOREIGN KEY (court_id)
        REFERENCES courts (court_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   37. COACH PROFILES
   ============================================================ */

CREATE TABLE coach_profiles (

    coach_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    user_id INT UNSIGNED
        NOT NULL,


    specialty VARCHAR(100)
        NULL,

    bio_description TEXT
        NULL,


    rating_score DECIMAL(2,1)
        NOT NULL DEFAULT 0.0,

    is_verified BOOLEAN
        NOT NULL DEFAULT FALSE,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        coach_id
    ),


    UNIQUE KEY uq_coach_user (
        user_id
    ),


    KEY idx_coach_specialty (
        specialty
    ),


    KEY idx_coach_rating (
        rating_score
    ),


    KEY idx_coach_verified (
        is_verified
    ),


    CONSTRAINT fk_coach_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE,

    CONSTRAINT chk_coach_profiles_1 CHECK (rating_score BETWEEN 0 AND 5)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   38. COURSES
   ============================================================ */

CREATE TABLE courses (

    course_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,

    coach_id INT UNSIGNED
        NOT NULL,


    course_name VARCHAR(150)
        NOT NULL,

    total_sessions INT
        NOT NULL,

    price DECIMAL(10,2)
        NOT NULL,


    status ENUM(
        'draft',
        'active',
        'inactive',
        'completed'
    )
    NOT NULL DEFAULT 'active',


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        course_id
    ),


    KEY idx_course_coach (
        coach_id
    ),


    KEY idx_course_status (
        status
    ),


    CONSTRAINT fk_course_coach
        FOREIGN KEY (
            coach_id
        )
        REFERENCES coach_profiles (
            coach_id
        )
        ON DELETE CASCADE,

    CONSTRAINT chk_courses_1 CHECK (price >= 0 AND total_sessions > 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   39. BOOKINGS
   ============================================================ */

CREATE TABLE bookings (

    booking_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,


    user_id INT UNSIGNED
        NOT NULL,

    court_id INT UNSIGNED
        NOT NULL,


    start_time DATETIME
        NOT NULL,

    end_time DATETIME
        NOT NULL,


    status ENUM(
        'pending',
        'confirmed',
        'checked_in',
        'completed',
        'cancelled',
        'no_show',
        'expired'
    )
    NOT NULL DEFAULT 'pending',


    qr_code_hash VARCHAR(255)
        NULL,

    expires_at DATETIME NULL,

    customer_name VARCHAR(150) NULL,

    customer_email VARCHAR(255) NULL,

    customer_phone VARCHAR(30) NULL,

    customer_note VARCHAR(1000) NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        booking_id
    ),


    KEY idx_booking_user (
        user_id
    ),


    KEY idx_booking_court_time (
        court_id,
        start_time,
        end_time
    ),


    KEY idx_booking_status (
        status
    ),


    KEY idx_booking_start (
        start_time
    ),

    KEY idx_booking_expiry (status, expires_at),


    CONSTRAINT fk_booking_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_booking_court
        FOREIGN KEY (
            court_id
        )
        REFERENCES courts (
            court_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_bookings_1 CHECK (end_time > start_time)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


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


/* ============================================================
   40. COURSE ENROLLMENTS
   ============================================================ */

CREATE TABLE course_enrollments (

    enrollment_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,


    user_id INT UNSIGNED
        NOT NULL,

    course_id INT UNSIGNED
        NOT NULL,


    remaining_sessions INT
        NOT NULL,


    linked_order_id BIGINT UNSIGNED
        NULL,


    status ENUM(
        'active',
        'completed',
        'cancelled'
    )
    NOT NULL DEFAULT 'active',


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        enrollment_id
    ),


    KEY idx_enrollment_user (
        user_id
    ),


    KEY idx_enrollment_course (
        course_id
    ),


    KEY idx_enrollment_order (
        linked_order_id
    ),


    KEY idx_enrollment_status (
        status
    ),


    CONSTRAINT fk_enrollment_user
        FOREIGN KEY (
            user_id
        )
        REFERENCES users (
            user_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_enrollment_course
        FOREIGN KEY (
            course_id
        )
        REFERENCES courses (
            course_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_enrollment_order
        FOREIGN KEY (
            linked_order_id
        )
        REFERENCES orders (
            order_id
        )
        ON DELETE SET NULL,

    CONSTRAINT chk_course_enrollments_1 CHECK (remaining_sessions >= 0)

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


/* ============================================================
   41. SESSION SCHEDULES
   ============================================================ */

CREATE TABLE session_schedules (

    session_id INT UNSIGNED
        NOT NULL AUTO_INCREMENT,


    enrollment_id INT UNSIGNED
        NOT NULL,

    booking_id INT UNSIGNED
        NOT NULL,


    attendance_status ENUM(
        'scheduled',
        'attended',
        'absent',
        'cancelled'
    )
    NOT NULL DEFAULT 'scheduled',


    coach_notes TEXT
        NULL,


    created_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,


    PRIMARY KEY (
        session_id
    ),


    KEY idx_session_enrollment (
        enrollment_id
    ),


    KEY idx_session_booking (
        booking_id
    ),


    KEY idx_session_attendance (
        attendance_status
    ),


    CONSTRAINT fk_session_enrollment
        FOREIGN KEY (
            enrollment_id
        )
        REFERENCES course_enrollments (
            enrollment_id
        )
        ON DELETE CASCADE,


    CONSTRAINT fk_session_booking
        FOREIGN KEY (
            booking_id
        )
        REFERENCES bookings (
            booking_id
        )
        ON DELETE CASCADE

)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


-- Complete the forward reference after bookings has been created.
ALTER TABLE orders
    ADD CONSTRAINT fk_order_booking
    FOREIGN KEY (linked_booking_id) REFERENCES bookings (booking_id)
    ON DELETE SET NULL;


/* ============================================================
   42. DEFAULT SHIPPING METHODS
   ============================================================ */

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
    'STANDARD',
    'Giao hàng tiêu chuẩn',
    'Giao hàng tiêu chuẩn toàn quốc.',
    NULL,
    25000,
    2,
    5,
    TRUE
),

(
    'EXPRESS',
    'Giao hàng nhanh',
    'Giao hàng nhanh cho các khu vực hỗ trợ.',
    NULL,
    40000,
    1,
    3,
    TRUE
);


/* ============================================================
   43. DEFAULT INVENTORY LOCATIONS
   ============================================================ */

INSERT INTO inventory_locations (
    location_code,
    location_name,
    address,
    is_active
)
VALUES

(
    'CM',
    'Kho ZoSan Cà Mau',
    'Thành phố Cà Mau, tỉnh Cà Mau',
    TRUE
),

(
    'HCM',
    'Kho ZoSan TP. Hồ Chí Minh',
    'Thành phố Hồ Chí Minh',
    TRUE
);


/* ============================================================
   44. DEFAULT COUPONS
   ============================================================ */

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
    used_count,
    starts_at,
    expires_at,
    is_active
)
VALUES
(
    'ZOSAN10',
    'Giảm giá 10%',
    'Giảm 10% giá trị đơn hàng, tối đa 100.000đ cho đơn từ 200.000đ',
    'percentage',
    10.00,
    100000.00,
    200000.00,
    500,
    1,
    0,
    NOW(),
    DATE_ADD(NOW(), INTERVAL 1 YEAR),
    TRUE
),
(
    'GIAM50K',
    'Giảm trực tiếp 50.000đ',
    'Giảm ngay 50.000đ cho đơn hàng thể thao từ 300.000đ',
    'fixed',
    50000.00,
    50000.00,
    300000.00,
    200,
    1,
    0,
    NOW(),
    DATE_ADD(NOW(), INTERVAL 1 YEAR),
    TRUE
),
(
    'CHAOMUNG',
    'Ưu đãi thành viên mới 20%',
    'Giảm 20% tối đa 150.000đ cho thành viên mới của SportHub/ZoSan',
    'percentage',
    20.00,
    150000.00,
    150000.00,
    1000,
    1,
    0,
    NOW(),
    DATE_ADD(NOW(), INTERVAL 1 YEAR),
    TRUE
);



/* ============================================================
   45. RESTORE SESSION SETTINGS
   ============================================================ */

SET SESSION FOREIGN_KEY_CHECKS = @zosan_previous_fk_checks;
SET SESSION SQL_MODE = @zosan_previous_sql_mode;


/* ============================================================
   46. BASIC VERIFICATION
   ============================================================ */

CREATE TABLE IF NOT EXISTS order_checkout_requests (
    user_id INT UNSIGNED NOT NULL,
    request_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    order_id BIGINT UNSIGNED NOT NULL,
    response_json JSON NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, request_key),
    KEY idx_checkout_order (order_id),
    CONSTRAINT fk_checkout_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_checkout_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    category ENUM('booking', 'order', 'payment', 'return', 'system') NOT NULL DEFAULT 'system',
    title VARCHAR(180) NOT NULL,
    message VARCHAR(600) NOT NULL,
    link_url VARCHAR(255) NULL,
    reference_type VARCHAR(50) NULL,
    reference_id BIGINT UNSIGNED NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    read_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_user_read_created (user_id, is_read, created_at),
    INDEX idx_notifications_user_category (user_id, category, created_at),
    INDEX idx_notifications_reference (reference_type, reference_id),
    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SHOW TABLES;
