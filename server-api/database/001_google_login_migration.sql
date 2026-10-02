-- ==========================================================
-- ZoSan - Google Login migration
-- Use this ONLY when the current users table already exists.
-- If you are rebuilding the empty dev database, use schema.sql
-- instead and do not run this file.
-- ==========================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS first_name VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS last_name VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS email VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS auth_provider ENUM('local', 'google') NOT NULL DEFAULT 'local',
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS role ENUM('member', 'admin', 'staff', 'coach') NOT NULL DEFAULT 'member',
    ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS account_activation_hash VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS reset_token_expires_at DATETIME NULL;

-- Existing dev database is currently empty, so this migration is mainly
-- for future environments where users already exists.