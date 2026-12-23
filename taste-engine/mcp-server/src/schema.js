// Creates the account tables on first use, so no manual SQL step is needed after an upgrade.
// Runs once per Worker instance; every statement is IF NOT EXISTS, so repeating it is harmless.
const STATEMENTS = [
  "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin', 'user')), status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'disabled')), password_hash TEXT, mcp_token_hash TEXT UNIQUE, failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER, created_by TEXT, created_at INTEGER NOT NULL, last_login_at INTEGER, last_seen_at INTEGER)",
  'CREATE TABLE IF NOT EXISTS sessions (id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)',
  'CREATE TABLE IF NOT EXISTS invites (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)',
];
let ready = null;
export function ensureSchema(db) {
  if (!ready) ready = db.batch(STATEMENTS.map((s) => db.prepare(s))).catch((e) => { ready = null; throw e; });
  return ready;
}
