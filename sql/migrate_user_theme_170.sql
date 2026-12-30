-- 170-theme-presets: add account-level appearance preset preference to users
ALTER TABLE users
  ADD COLUMN theme TEXT NOT NULL DEFAULT 'water-drop'
  CHECK (theme IN ('water-drop', 'deep-reservoir', 'warm-paper'));
