-- MANUAL ONLY: back up and inspect SHOW CREATE TABLE users/orders first.
-- Run once after the existing checkout/event migrations. No automatic backfill.
ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0;
-- Match orders.customer_user_id to the ACTUAL users.id type if not INT.
-- Deliberately no FK until the deployment's existing users.id DDL is verified.
ALTER TABLE orders ADD COLUMN customer_user_id INT NULL,
    ADD INDEX idx_orders_customer_user (customer_user_id);
CREATE TABLE account_email_changes (
    user_id INT NOT NULL PRIMARY KEY,
    token_hash CHAR(64) NOT NULL UNIQUE,
    new_email VARCHAR(255) NOT NULL,
    session_version INT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE account_security_limits (
    bucket CHAR(64) NOT NULL PRIMARY KEY,
    attempts INT UNSIGNED NOT NULL,
    resets_at DATETIME NOT NULL
) ENGINE=InnoDB;
-- Ensure users.email has a UNIQUE index and users, orders, verification_tokens
-- use InnoDB BEFORE enabling these endpoints. Resolve duplicate emails manually.
-- Old JWTs intentionally require a fresh login (new JWTs include session_version).
-- Legacy orders remain unassigned. After verifying ownership using purchase evidence,
-- assign specific orders to specific users by ID, e.g. in a reviewed transaction:
-- UPDATE orders SET customer_user_id = <verified user ID>
-- WHERE id IN (<verified order IDs>) AND customer_user_id IS NULL;
-- Never bulk claim historical orders simply because an email matches.
-- Cleanup expired account_email_changes and account_security_limits periodically.