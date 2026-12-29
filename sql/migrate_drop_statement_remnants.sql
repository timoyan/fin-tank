-- 045: drop leftover bank-statement parse table and bank columns.
-- Run only AFTER the product that no longer reads/writes these fields is deployed.
-- DROP TABLE is idempotent. DROP COLUMN errors if the column is already gone —
-- skip that statement and continue (schema is already clean).

DROP TABLE IF EXISTS bank_statement_profiles;

ALTER TABLE banks DROP COLUMN statement_rules_text;
ALTER TABLE banks DROP COLUMN statement_hints_json;
