// Passwords, sessions, invites and MCP tokens.
const enc = new TextEncoder();
// Free plan allows ~10 ms of CPU per request, so iterations are kept modest and combined with a
// server-side pepper (derived from OWNER_SECRET). The count is stored in each hash, so it can be
// raised later (paid plan) and old hashes upgrade on the next login.
export const PBKDF2_ITERATIONS = 30000;
export const SESSION_DAYS = 30;
export const INVITE_DAYS = 7;
export const COOKIE = 'eligo_session';

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const randomToken = (bytes = 24) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
export const newId = () => randomToken(9).replace(/[-_]/g, 'x').toLowerCase();
export async function sha256(text) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(text))); }

function equal(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function derive(password, salt, iterations, pepper) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password + '\u0000' + pepper), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}
export async function hashPassword(password, pepper) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64u(salt)}$${await derive(password, salt, PBKDF2_ITERATIONS, pepper)}`;
}
export async function verifyPassword(password, stored, pepper) {
  const [kind, it, salt, hash] = String(stored || '').split('$');
  if (kind !== 'pbkdf2' || !hash) return { ok: false };
  const ok = equal(await derive(password, fromB64u(salt), Number(it), pepper), hash);
  return { ok, needsRehash: ok && Number(it) < PBKDF2_ITERATIONS };
}
export function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (/^(.)\1+$/.test(pw) || /^(password|1234567890|qwertyuiop)/i.test(pw)) return 'Choose a less guessable password.';
  return null;
}

// ---- Sessions (cookie holds a random token; the database stores only its hash) ----
export async function createSession(db, userId) {
  const token = randomToken(32); const now = Date.now();
  await db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), userId, now, now + SESSION_DAYS * 864e5).run();
  return token;
}
export function sessionCookie(token, secure) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}
export const clearCookie = (secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
export function readCookie(request) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}
export async function currentUser(db, request) {
  const token = readCookie(request);
  if (!token) return null;
  const row = await db.prepare(`SELECT u.*, s.id_hash AS session_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ? AND s.expires_at > ?`).bind(await sha256(token), Date.now()).first();
  if (!row || row.status !== 'active') return null;
  return row;
}
export async function endSession(db, request) {
  const token = readCookie(request);
  if (token) await db.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(token)).run();
}

// ---- Invites: one-time links the super admin sends; the person sets their own password ----
export async function createInvite(db, userId) {
  const token = randomToken(24); const now = Date.now();
  await db.prepare('UPDATE invites SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(now, userId).run(); // older links stop working
  await db.prepare('INSERT INTO invites (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), userId, now, now + INVITE_DAYS * 864e5).run();
  return token;
}
export async function findInvite(db, token) {
  return db.prepare('SELECT i.*, u.email, u.name, u.role, u.status FROM invites i JOIN users u ON u.id = i.user_id WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ?').bind(await sha256(token), Date.now()).first();
}

// ---- Personal MCP links: shown once, stored as a hash ----
export async function issueMcpToken(db, userId) {
  const token = randomToken(24);
  await db.prepare('UPDATE users SET mcp_token_hash = ? WHERE id = ?').bind(await sha256(token), userId).run();
  return token;
}
export async function userByMcpToken(db, token) {
  if (!token || token.length < 20) return null;
  return db.prepare("SELECT * FROM users WHERE mcp_token_hash = ? AND status = 'active'").bind(await sha256(token)).first();
}

export const can = {
  manageUsers: (u) => u.role === 'superadmin' || u.role === 'admin',
  createAccounts: (u) => u.role === 'superadmin',
};
