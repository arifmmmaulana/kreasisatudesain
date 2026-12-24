CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO categories (name, sort_order) VALUES
  ('Rumah Tinggal', 0),
  ('Komersial', 1),
  ('Interior', 2),
  ('Renovasi', 3);
