-- MANUAL migration: back up first, stop ALL app workers/Stripe fulfillment writes.
-- Import ONCE. MySQL DDL is not atomic. Do not deploy new code before this succeeds.
-- Preflight: inspect SHOW CREATE TABLE for tickets, orders and order_tickets.
-- ALL four tables below must use InnoDB. Existing stock must be a non-negative integer.
-- Resolve duplicate non-NULL session IDs before adding the unique key; do NOT delete
-- financial records blindly. Review associated tickets/stock and payments manually.
-- SELECT stripe_session_id, COUNT(*) FROM orders WHERE stripe_session_id IS NOT NULL
-- GROUP BY stripe_session_id HAVING COUNT(*) > 1;
-- Check existing indexes: omit ADD UNIQUE KEY if an equivalent constraint already exists.

ALTER TABLE tickets
    ADD COLUMN event_code VARCHAR(100) NULL,
    ADD COLUMN event_year SMALLINT UNSIGNED NULL,
    ADD COLUMN ticket_type VARCHAR(100) NULL;

ALTER TABLE orders
    ADD COLUMN customer_phone VARCHAR(50) NULL,
    ADD UNIQUE KEY uq_orders_checkout_session (stripe_session_id);

-- Snapshots apply ONLY to newly fulfilled purchases. No inferred year backfill.
ALTER TABLE order_tickets
    ADD COLUMN event_code VARCHAR(100) NULL,
    ADD COLUMN event_year SMALLINT UNSIGNED NULL,
    ADD COLUMN ticket_type VARCHAR(100) NULL,
    ADD COLUMN ticket_name_snapshot VARCHAR(255) NULL;

-- Session PK serializes webhook/landing-page fulfillment. No guessed FK ID type.
CREATE TABLE checkout_fulfillments (
    session_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    order_id BIGINT UNSIGNED NULL,
    email_status VARCHAR(16) NOT NULL DEFAULT 'pending',
    email_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;