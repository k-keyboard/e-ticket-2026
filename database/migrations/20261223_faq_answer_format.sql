-- Apply after 20261128_create_faqs.sql and before deploying formatted FAQ answers.
ALTER TABLE faqs
  ADD COLUMN answer_format ENUM('text', 'markdown') NOT NULL DEFAULT 'text' AFTER answer;