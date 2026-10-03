# VNPAY Sandbox Integration

## Environment Variables (`.env`)
```
VNPAY_TMN_CODE=BS4D5MFW               # Your VNPAY terminal code (sandbox)
VNPAY_HASH_SECRET=MBNEEAELMBEXMHJUSNKYULUFJATMDUCI   # Secret key for HMAC SHA512
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html   # VNPAY payment endpoint
VNPAY_RETURN_URL=https://your-domain.com/api/vnpay/ipn   # URL VNPAY will call after payment (IPN)
```
> Replace `https://your-domain.com` with the actual domain where the API is reachable.

## Database Migration
The `payment_transactions` table is added in `server-api/database/schema.sql`. Run the migration script (or re‑import the schema) so the table exists:
```powershell
php server-api/database/migrate.php   # or the project's migration command
```
The table definition:
```sql
CREATE TABLE payment_transactions (
    transaction_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id BIGINT UNSIGNED NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'VND',
    payment_method VARCHAR(30) NOT NULL DEFAULT 'VNPAY',
    status ENUM('unpaid','pending','paid','failed','refunded') NOT NULL DEFAULT 'unpaid',
    vnp_txn_ref VARCHAR(50) NULL,
    vnp_secure_hash VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (transaction_id),
    INDEX idx_order_id (order_id),
    INDEX idx_status (status),
    CONSTRAINT fk_pt_order FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/checkout` | Create a VNPAY payment URL for an existing order. Body JSON: `{ "order_id": int, "return_url": "optional" }`. Returns `{ "payment_url": "...", "transaction_id": int, "vnp_TxnRef": "..." }`.
| `GET`  | `/api/vnpay/ipn` | VNPAY Instant Payment Notification (IPN) callback. VNPAY will call this URL with query parameters. The endpoint validates the HMAC signature, updates `payment_transactions` and the related `orders.payment_status`, and returns a JSON status.

## How It Works
1. **Checkout** – The client sends an order ID. The controller fetches the order, builds the VNPAY request parameters, signs them with `hash_hmac('sha512')`, stores a new row in `payment_transactions` (status `pending`), and returns the payment URL.
2. **Payment** – The user is redirected to the VNPAY sandbox page, completes the transaction, and VNPAY redirects to the `VNPAY_RETURN_URL` (our IPN endpoint).
3. **IPN** – The endpoint recomputes the HMAC using the secret, verifies the signature, updates the transaction status (`paid` if `vnp_ResponseCode == "00"`, otherwise `failed`), and mirrors the status on the related order.

## Testing with Sandbox
1. Ensure the `.env` values above are set.
2. Create a test order in the `orders` table with `status='pending'` and a realistic `total_amount`.
3. Call the checkout endpoint:
```bash
curl -X POST http://localhost/api/checkout \
    -H "Content-Type: application/json" \
    -d '{"order_id": 123}'
```
4. Open the returned `payment_url` in a browser – it should display the VNPAY sandbox UI.
5. Complete the payment (use sandbox test card data). VNPAY will redirect to the `VNPAY_RETURN_URL`.
6. Verify the `payment_transactions` row status changed to `paid` and the related `orders.payment_status` reflects the same.

## Notes & Gotchas
- Amount is multiplied by **100** because VNPAY expects the amount in the smallest currency unit (cents). Ensure your `orders.total_amount` is stored as a normal VND value (e.g., `150000` for 150 000 VND).
- The controller stores `vnp_txn_ref` (a unique reference) so the IPN can locate the correct transaction.
- If you change the domain or path, update `VNPAY_RETURN_URL` accordingly and clear any cached config.
- All responses follow the project‑wide JSON format used elsewhere:
  ```json
  {"success":true,"message":"…","data":{…}}
  ```

---
*Created for the weekly task – VNPAY sandbox integration is now ready for testing.*
