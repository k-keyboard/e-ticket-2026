-- MANUAL ONLY: back up first, pause old ticket writers, and verify tickets and
-- order_tickets use InnoDB. Check order_tickets.ticket_id has a leading index.
-- Apply once before deploying the catalog archive code.
ALTER TABLE tickets ADD COLUMN stripe_missing_at DATETIME NULL;

-- Older versions used deleted_at for both sync and manual removal. Keep the
-- original markers; the admin list will surface historical packages with issued
-- tickets, and the next successful sync will reconcile the Stripe status.
UPDATE tickets SET stripe_missing_at = deleted_at WHERE deleted_at IS NOT NULL;