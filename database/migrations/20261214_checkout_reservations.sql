-- Apply before deploying the reservation-aware workers. Requires InnoDB tickets.
-- Do not allow old checkout/fulfillment workers to run alongside new ones.
CREATE TABLE checkout_reservations (
    reservation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    ticket_id BIGINT UNSIGNED NOT NULL,
    session_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
    status ENUM('held', 'consumed', 'released') NOT NULL DEFAULT 'held',
    expires_at INT UNSIGNED NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_checkout_reservations_session (session_id),
    KEY ix_checkout_reservations_status_session_expiry (status, session_id, expires_at)
) ENGINE=InnoDB;