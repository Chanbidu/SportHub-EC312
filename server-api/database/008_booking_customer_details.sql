-- Apply once to preserve contact details entered on the court booking page.
ALTER TABLE bookings
    ADD COLUMN customer_name VARCHAR(150) NULL AFTER expires_at,
    ADD COLUMN customer_email VARCHAR(255) NULL AFTER customer_name,
    ADD COLUMN customer_phone VARCHAR(30) NULL AFTER customer_email,
    ADD COLUMN customer_note VARCHAR(1000) NULL AFTER customer_phone;
