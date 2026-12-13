-- Projects, their files and the engine's memory of recently used reference sites.
-- owner_id is 'owner' in owner mode; real user ids slot in later without a rewrite.
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'owner',
  name TEXT NOT NULL,
  brief TEXT,
  recipe TEXT,
  slug TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_write_at INTEGER,
  last_check_at INTEGER,
  last_check_score INTEGER,
  last_check_passed INTEGER,
  published_at INTEGER
);
CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner_id, updated_at);

CREATE TABLE IF NOT EXISTS files (
  project_id TEXT NOT NULL,
  path TEXT NOT NULL,
  content TEXT NOT NULL,
  size INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, path)
);

CREATE TABLE IF NOT EXISTS memory (
  owner_id TEXT NOT NULL,
  site TEXT NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0,
  last_used INTEGER NOT NULL,
  PRIMARY KEY (owner_id, site)
);
