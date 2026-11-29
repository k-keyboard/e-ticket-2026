-- MANUAL ONLY. Back up first; inspect actual DDL and run ONCE after event_editions.
-- Existing event_editions.id must be INT UNSIGNED and its table must use InnoDB.
-- MySQL DDL is not transactional. No automatic venue seed/backfill is provided.
CREATE TABLE event_venues (
    event_edition_id INT UNSIGNED NOT NULL PRIMARY KEY,
    name VARCHAR(255) NOT NULL DEFAULT '',
    address TEXT NOT NULL,
    atmosphere TEXT NOT NULL,
    map_embed_url TEXT NOT NULL,
    is_published TINYINT(1) NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_venue_event_edition FOREIGN KEY (event_edition_id) REFERENCES event_editions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Configure each year's confirmed venue through /admin/venues after import.
-- Do not copy last year's coordinates to a new year unless the organizer confirms.