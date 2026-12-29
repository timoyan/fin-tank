-- 008: Drop legacy flat tanks after gate passes.
-- See specs/008-drop-legacy-tanks/contracts/drop-tanks-gate.md
-- Idempotent: safe to re-run.
DROP TABLE IF EXISTS tanks;
