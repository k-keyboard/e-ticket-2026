-- Back up MySQL. Import ONCE, AFTER 20261128_gallery_year_caption.sql.
-- gallery must use InnoDB; stop Gallery writes while importing this migration.
CREATE TABLE gallery_years (
    year SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO gallery_years (year)
SELECT DISTINCT event_year FROM gallery WHERE event_year IS NOT NULL;

-- RESTRICT prevents deletion during concurrent uploads/metadata changes.
ALTER TABLE gallery
    ADD CONSTRAINT fk_gallery_event_year FOREIGN KEY (event_year)
    REFERENCES gallery_years (year) ON DELETE RESTRICT ON UPDATE RESTRICT;