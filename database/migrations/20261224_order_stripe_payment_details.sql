-- Apply before deploying the Stripe reporting dashboard. Existing orders are not changed.
CREATE TABLE IF NOT EXISTS order_stripe_payment_details (
    order_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    payment_method_type VARCHAR(64) NULL,
    balance_transaction_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
    fee_minor BIGINT NULL,
    net_minor BIGINT NULL,
    checked_at DATETIME(6) NOT NULL,
    UNIQUE KEY uq_order_stripe_balance_transaction (balance_transaction_id)
) ENGINE=InnoDB;