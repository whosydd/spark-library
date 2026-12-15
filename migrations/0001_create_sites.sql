-- Site table backing the curated SparkDot Catalog.
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  use_case TEXT NOT NULL,
  tags TEXT NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))
);

CREATE INDEX IF NOT EXISTS sites_category_idx ON sites (category);
