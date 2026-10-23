-- Add contact fields to an existing database; safe after schema.sql or a prior run.
DELIMITER $$
DROP PROCEDURE IF EXISTS zosan_migrate_009_booking_customer_details$$
CREATE PROCEDURE zosan_migrate_009_booking_customer_details()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'customer_name') THEN
        ALTER TABLE bookings ADD COLUMN customer_name VARCHAR(150) NULL AFTER expires_at;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'customer_email') THEN
        ALTER TABLE bookings ADD COLUMN customer_email VARCHAR(255) NULL AFTER customer_name;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'customer_phone') THEN
        ALTER TABLE bookings ADD COLUMN customer_phone VARCHAR(30) NULL AFTER customer_email;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'customer_note') THEN
        ALTER TABLE bookings ADD COLUMN customer_note VARCHAR(1000) NULL AFTER customer_phone;
    END IF;
END$$
CALL zosan_migrate_009_booking_customer_details()$$
DROP PROCEDURE zosan_migrate_009_booking_customer_details$$
DELIMITER ;
