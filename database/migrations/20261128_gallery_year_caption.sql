-- Back up the database, then import ONCE before deploying the gallery update.
-- Existing images intentionally retain NULL: upload dates do not identify event years.
ALTER TABLE gallery
    ADD COLUMN event_year SMALLINT UNSIGNED NULL,
    ADD COLUMN caption VARCHAR(1000) NULL,
    ADD INDEX idx_gallery_year_id (event_year, id);