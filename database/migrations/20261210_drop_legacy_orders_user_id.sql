-- MANUAL ONLY. Apply after the account security migration. Pause order writers
-- and back up the database. MySQL/MariaDB DDL commits separately from any data repair.
-- Inspect SHOW CREATE TABLE orders. Proceed only if customer_user_id and its
-- index exist, user_id has no non-NULL values, and nothing else depends on it.
-- If user_id is already absent, skip this migration. If the foreign key/index
-- names differ, review the deployed schema instead of running this verbatim.
-- This migration does not link historical orders or change any other table.
ALTER TABLE orders
    DROP FOREIGN KEY fk_order_user,
    DROP INDEX fk_order_user,
    DROP COLUMN user_id;