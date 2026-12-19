-- Manual migration. Back up first; inspect SHOW CREATE TABLE tickets.
-- tickets must use InnoDB. Match ticket_id to tickets.id exactly (including sign)
-- before importing if the deployed ID type differs from INT below.
CREATE TABLE ticket_inclusions (
    ticket_id INT NOT NULL,
    sort_order SMALLINT UNSIGNED NOT NULL,
    title VARCHAR(160) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    PRIMARY KEY (ticket_id, sort_order),
    CONSTRAINT fk_ticket_inclusions_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;