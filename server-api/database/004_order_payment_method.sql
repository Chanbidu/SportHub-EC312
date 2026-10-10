-- ZoSan: run in the existing application database before replacing controllers.
-- Requires the corrected payment_transactions schema (transaction_id, paid, etc.).
-- No DROP TABLE and no deletion of existing records. Back up before schema changes.
-- DDL auto-commits in MySQL. This script is safe to rerun.
SET @zosan_has_method = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'orders'
      AND column_name = 'payment_method'
);
SET @zosan_method_sql = IF(@zosan_has_method = 0,
    'ALTER TABLE orders ADD COLUMN payment_method VARCHAR(30) NULL AFTER payment_status',
    'SELECT ''orders.payment_method already exists'' AS migration_status'
);
PREPARE zosan_method_stmt FROM @zosan_method_sql;
EXECUTE zosan_method_stmt;
DEALLOCATE PREPARE zosan_method_stmt;

-- Recover only a single unambiguous supported method from existing transactions.
-- Leave unknown/mixed-method orders NULL for manual reconciliation.
UPDATE orders o
JOIN (
    SELECT order_id,
           MIN(CASE WHEN LOWER(payment_method) = 'qr' THEN 'vietqr'
                    ELSE LOWER(payment_method) END) AS recovered_method
    FROM payment_transactions
    GROUP BY order_id
    HAVING COUNT(DISTINCT CASE WHEN LOWER(payment_method) = 'qr' THEN 'vietqr'
                              ELSE LOWER(payment_method) END) = 1
       AND SUM(payment_method IS NULL) = 0
) t ON t.order_id = o.order_id
SET o.payment_method = t.recovered_method
WHERE o.payment_method IS NULL
  AND t.recovered_method IN ('cod', 'bank_transfer', 'vietqr', 'vnpay');

-- Review these old orders; choose their real method only after checking records.
SELECT order_id, order_number, payment_status, payment_method
FROM orders WHERE payment_method IS NULL;
