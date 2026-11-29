-- MANUAL, run ONCE AFTER 20261129_checkout_fulfillment.sql has been reviewed/imported.
-- Back up DB and inspect actual DDL first. No automatic backfill of legacy records.
CREATE TABLE event_editions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    event_code VARCHAR(100) NOT NULL,
    event_year SMALLINT UNSIGNED NOT NULL,
    starts_on DATE NULL,
    ends_on DATE NULL,
    status ENUM('draft', 'published', 'closed') NOT NULL DEFAULT 'draft',
    UNIQUE KEY uq_event_edition (event_code, event_year)
) ENGINE=InnoDB;

-- One explicit selection, never the current year or MAX(event_year).
CREATE TABLE event_sales_settings (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    event_edition_id INT UNSIGNED NULL,
    CONSTRAINT fk_sales_edition FOREIGN KEY (event_edition_id) REFERENCES event_editions(id)
) ENGINE=InnoDB;
INSERT INTO event_sales_settings (id, event_edition_id) VALUES (1, NULL);

ALTER TABLE tickets
    ADD COLUMN event_edition_id INT UNSIGNED NULL,
    ADD INDEX idx_ticket_edition (event_edition_id),
    ADD CONSTRAINT fk_ticket_edition FOREIGN KEY (event_edition_id) REFERENCES event_editions(id);

ALTER TABLE order_tickets
    ADD COLUMN event_edition_id INT UNSIGNED NULL,
    ADD COLUMN event_name_snapshot VARCHAR(255) NULL,
    ADD COLUMN event_starts_on DATE NULL,
    ADD COLUMN event_ends_on DATE NULL;
-- Historical order snapshots intentionally have no FK and remain NULL until verified.
-- After import: create an edition, set its dates, publish, select it, then bind and
-- activate its ticket in Admin. Existing tickets are NOT automatically assigned.