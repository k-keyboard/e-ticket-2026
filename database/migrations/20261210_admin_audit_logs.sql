-- MANUAL ONLY. Back up and apply before deploying the audit-enabled routes.
-- tickets, articles and article_images must use InnoDB for atomic audit writes.
CREATE TABLE admin_audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    actor_id BIGINT UNSIGNED NOT NULL,
    actor_email VARCHAR(255) NOT NULL,
    actor_role VARCHAR(16) NOT NULL,
    action VARCHAR(32) NOT NULL,
    target_id BIGINT UNSIGNED NULL,
    details JSON NULL,
    editor_open_seconds INT UNSIGNED NULL,
    occurred_at DATETIME(3) NOT NULL,
    INDEX idx_audit_time (occurred_at, id),
    INDEX idx_audit_actor (actor_id, occurred_at, id),
    INDEX idx_audit_action (action, occurred_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;