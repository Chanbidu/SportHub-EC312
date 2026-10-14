-- ZoSan 006: run BEFORE deploying the new controllers. MySQL 8.0.
-- Existing database only: no DROP TABLE, no deletion of business records.
-- Back up first. DDL auto-commits; stop on errors; rerunning is supported.
-- Applies after existing 004 and 005 migrations. Run with mysql SOURCE.
DELIMITER $$
DROP PROCEDURE IF EXISTS zosan_migrate_006$$
CREATE PROCEDURE zosan_migrate_006()
BEGIN
    IF EXISTS (SELECT 1 FROM payment_transactions WHERE LOWER(status) NOT IN
        ('unpaid','pending','processing','paid','success','failed','cancelled','refunded')) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown payment status: reconcile before migration';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='transaction_id') THEN
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='payment_id') THEN
            ALTER TABLE payment_transactions CHANGE COLUMN payment_id transaction_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT;
        ELSE
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment primary key missing';
        END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='transaction_code') THEN
        ALTER TABLE payment_transactions ADD COLUMN transaction_code VARCHAR(150) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='provider_transaction_id') THEN
        ALTER TABLE payment_transactions ADD COLUMN provider_transaction_id VARCHAR(255) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='vnp_txn_ref') THEN
        ALTER TABLE payment_transactions ADD COLUMN vnp_txn_ref VARCHAR(150) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='vnp_secure_hash') THEN
        ALTER TABLE payment_transactions ADD COLUMN vnp_secure_hash VARCHAR(255) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='gateway_response') THEN
        ALTER TABLE payment_transactions ADD COLUMN gateway_response JSON NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='notes') THEN
        ALTER TABLE payment_transactions ADD COLUMN notes TEXT NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND column_name='paid_at') THEN
        ALTER TABLE payment_transactions ADD COLUMN paid_at DATETIME NULL;
    END IF;
    IF EXISTS (SELECT vnp_txn_ref FROM payment_transactions WHERE vnp_txn_ref IS NOT NULL AND TRIM(vnp_txn_ref) <> '' GROUP BY vnp_txn_ref HAVING COUNT(*) > 1) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Duplicate vnp_txn_ref: reconcile; do not delete payments blindly';
    END IF;
    ALTER TABLE payment_transactions
        MODIFY COLUMN payment_method VARCHAR(30) NOT NULL,
        MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'pending',
        MODIFY COLUMN vnp_txn_ref VARCHAR(150) NULL;
    UPDATE payment_transactions SET payment_method = LOWER(payment_method),
        status = CASE LOWER(status) WHEN 'success' THEN 'paid' WHEN 'unpaid' THEN 'pending' ELSE LOWER(status) END;
    UPDATE payment_transactions SET vnp_txn_ref = NULL WHERE TRIM(vnp_txn_ref) = '';
    ALTER TABLE payment_transactions MODIFY COLUMN status
        ENUM('pending','processing','paid','failed','cancelled','refunded') NOT NULL DEFAULT 'pending';
    IF NOT EXISTS (SELECT 1 FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='payment_transactions' AND index_name='uq_payment_vnp_ref') THEN
        ALTER TABLE payment_transactions ADD UNIQUE KEY uq_payment_vnp_ref(vnp_txn_ref);
    END IF;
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
    SELECT 'Migration 006 complete' AS migration_status;
END$$
CALL zosan_migrate_006()$$
DROP PROCEDURE zosan_migrate_006$$
DELIMITER ;

