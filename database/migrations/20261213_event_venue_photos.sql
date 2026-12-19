-- MANUAL ONLY. Back up and inspect SHOW CREATE TABLE gallery and event_venues.
-- Apply once after the gallery year/caption and event_venues migrations.
-- Match the installed gallery primary key's exact integer type and signedness.
SET @gallery_id_type = (
    SELECT COLUMN_TYPE FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gallery' AND COLUMN_NAME = 'id'
        AND DATA_TYPE IN ('tinyint', 'smallint', 'mediumint', 'int', 'bigint')
);
SET @venue_photos_ddl = CONCAT('CREATE TABLE event_venue_photos (
    event_edition_id INT UNSIGNED NOT NULL,
    gallery_id ', @gallery_id_type, ' NOT NULL,
    sort_order SMALLINT UNSIGNED NOT NULL,
    label VARCHAR(255) NOT NULL DEFAULT '''',
    PRIMARY KEY (event_edition_id, gallery_id),
    INDEX idx_venue_photo_order (event_edition_id, sort_order),
    INDEX idx_venue_photo_gallery (gallery_id),
    CONSTRAINT fk_venue_photo_venue FOREIGN KEY (event_edition_id) REFERENCES event_venues(event_edition_id) ON DELETE CASCADE,
    CONSTRAINT fk_venue_photo_gallery FOREIGN KEY (gallery_id) REFERENCES gallery(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
PREPARE create_venue_photos FROM @venue_photos_ddl;
EXECUTE create_venue_photos;
DEALLOCATE PREPARE create_venue_photos;