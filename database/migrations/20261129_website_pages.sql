-- Manual migration only. Review against the target database before importing.
-- No default content is published. Run after the account-security migration.
CREATE TABLE IF NOT EXISTS website_pages (
    slug VARCHAR(40) NOT NULL PRIMARY KEY,
    revision INT UNSIGNED NOT NULL DEFAULT 0,
    draft_content JSON NULL,
    published_content JSON NULL,
    published_version INT UNSIGNED NOT NULL DEFAULT 0,
    published_at DATETIME NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS website_page_versions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(40) NOT NULL,
    version INT UNSIGNED NOT NULL,
    content JSON NOT NULL,
    published_by VARCHAR(64) NOT NULL,
    published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY website_page_version (slug, version),
    CONSTRAINT website_version_page FOREIGN KEY (slug) REFERENCES website_pages(slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO website_pages (slug) VALUES ('support'), ('privacy-policy'), ('terms-of-service');