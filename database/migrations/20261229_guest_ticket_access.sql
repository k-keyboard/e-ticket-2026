-- Apply before deploying guest checkout / direct ticket access links.
-- Stores SHA-256 hashes of per-ticket access tokens sent via confirmation email.
-- Safe to run once on InnoDB databases.
CREATE TABLE ticket_access_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT UNSIGNED NOT NULL,
    issued_ticket_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ticket_access_token_hash (token_hash),
    UNIQUE KEY uq_ticket_access_issued_ticket (issued_ticket_id),
    KEY ix_ticket_access_order_id (order_id)
) ENGINE=InnoDB;
