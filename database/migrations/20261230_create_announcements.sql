-- Apply before deploying the site announcement modal & admin manager.
-- Stores scheduled announcements with Dragon Editor markdown body and optional banner image.
CREATE TABLE announcements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    body_format ENUM('text', 'markdown') NOT NULL DEFAULT 'markdown',
    image_filename VARCHAR(255) NULL,
    cta_label VARCHAR(80) NULL,
    cta_url VARCHAR(500) NULL,
    priority ENUM('normal', 'urgent') NOT NULL DEFAULT 'normal',
    is_active TINYINT(1) NOT NULL DEFAULT 0,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY ix_announcements_active_window (is_active, starts_at, ends_at)
) ENGINE=InnoDB;
