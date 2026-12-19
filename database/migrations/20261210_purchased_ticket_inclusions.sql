-- Apply once before deploying checkout, fulfillment and purchased details.
-- Requires 20261210_ticket_inclusions.sql. Back up before running DDL.
-- NULL is historical data not recorded; [] is a recorded empty package.
CREATE TABLE checkout_ticket_inclusion_snapshots (
    snapshot_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    ticket_id BIGINT UNSIGNED NOT NULL,
    inclusions JSON NOT NULL
) ENGINE=InnoDB;

ALTER TABLE order_tickets ADD COLUMN inclusions_snapshot JSON NULL;