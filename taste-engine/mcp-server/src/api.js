// JSON API behind the dashboard and admin panel.
import { zipSync, strToU8 } from 'fflate';
import {
  hashPassword, verifyPassword, passwordProblem, createSession, sessionCookie, clearCookie, currentUser, endSession,
  createInvite, findInvite, issueMcpToken, newId, can,
} from './auth.js';

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const err = (message, status = 400) => json({ error: message }, status);
const emailOk = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
const clean = (s, n = 80) => String(s ?? '').trim().slice(0, n);
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, created_at: u.created_at, last_login_at: u.last_login_at, last_seen_at: u.last_seen_at, has_mcp_link: !!u.mcp_token_hash });

export function mcpUrl(origin, token) { return `${origin}/mcp/${token}`; }

export async function handleApi(request, env, url, origin) {
  const db = env.DB;
  const pepper = env.OWNER_SECRET || '';
  const secure = url.protocol === 'https:';
  const method = request.method;
  const path = url.pathname.replace(/^\/api/, '').replace(/\/$/, '') || '/';

  // Requests that change something must come from our own pages
  if (method !== 'GET') {
    const o = request.headers.get('Origin');
    if (!o || o !== url.origin) return err('Request blocked: wrong origin.', 403);
  }
  const body = method === 'POST' ? await request.json().catch(() => ({})) : {};

  // ---------- Public ----------
  if (path === '/setup' && method === 'GET') {
    const sa = await db.prepare("SELECT id FROM users WHERE role = 'superadmin'").first();
    return json({ needed: !sa });
  }
  if (path === '/setup' && method === 'POST') {
    const sa = await db.prepare("SELECT id FROM users WHERE role = 'superadmin'").first();
    if (sa) return err('Setup is already complete.', 409);
    if (!pepper || pepper.length < 16 || body.owner_secret !== pepper) return err('The owner secret is not correct.', 403);
    if (!emailOk(body.email)) return err('Enter a valid email.');
    const problem = passwordProblem(body.password); if (problem) return err(problem);
    const id = newId(); const now = Date.now();
    await db.prepare("INSERT INTO users (id, email, name, role, status, password_hash, created_at, last_login_at) VALUES (?, ?, ?, 'superadmin', 'active', ?, ?, ?)").bind(id, body.email.toLowerCase(), clean(body.name), await hashPassword(body.password, pepper), now, now).run();
    // Projects made in owner mode now belong to the super admin
    await db.batch([db.prepare("UPDATE projects SET owner_id = ? WHERE owner_id = 'owner'").bind(id), db.prepare("UPDATE memory SET owner_id = ? WHERE owner_id = 'owner'").bind(id)]);
    const token = await issueMcpToken(db, id);
    return json({ ok: true, mcp_url: mcpUrl(origin, token) }, 200, { 'Set-Cookie': sessionCookie(await createSession(db, id), secure) });
  }
  if (path === '/login' && method === 'POST') {
    const email = String(body.email || '').toLowerCase().trim();
    const u = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    const generic = err('Email or password is not correct.', 401);
    if (!u || !u.password_hash) { await verifyPassword('x', 'pbkdf2$1000$AAAA$AAAA', pepper); return generic; }
    if (u.locked_until && u.locked_until > Date.now()) return err('Too many attempts. Try again in a few minutes.', 429);
    const v = await verifyPassword(String(body.password || ''), u.password_hash, pepper);
    if (!v.ok) {
      const fails = u.failed_logins + 1;
      await db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').bind(fails >= 5 ? 0 : fails, fails >= 5 ? Date.now() + 15 * 60e3 : null, u.id).run();
      return generic;
    }
    if (u.status !== 'active') return err(u.status === 'disabled' ? 'This account is disabled.' : 'Finish your invite first.', 403);
    await db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?').bind(Date.now(), u.id).run();
    if (v.needsRehash) await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(String(body.password), pepper), u.id).run();
    return json({ ok: true, role: u.role }, 200, { 'Set-Cookie': sessionCookie(await createSession(db, u.id), secure) });
  }
  if (path === '/logout' && method === 'POST') {
    await endSession(db, request);
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie(secure) });
  }
  let m = path.match(/^\/invite\/([A-Za-z0-9_-]{20,64})$/);
  if (m && method === 'GET') {
    const inv = await findInvite(db, m[1]);
    return inv ? json({ email: inv.email, name: inv.name, role: inv.role }) : err('This invite link has expired or was already used.', 404);
  }
  if (m && method === 'POST') {
    const inv = await findInvite(db, m[1]);
    if (!inv) return err('This invite link has expired or was already used.', 404);
    if (inv.status === 'disabled') return err('This account is disabled.', 403);
    const problem = passwordProblem(body.password); if (problem) return err(problem);
    const now = Date.now();
    await db.batch([
      db.prepare("UPDATE users SET password_hash = ?, status = 'active', name = COALESCE(NULLIF(?, ''), name), failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?").bind(await hashPassword(body.password, pepper), clean(body.name), now, inv.user_id),
      db.prepare('UPDATE invites SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(now, inv.user_id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(inv.user_id), // a reset logs out old sessions
    ]);
    const token = await issueMcpToken(db, inv.user_id);
    return json({ ok: true, mcp_url: mcpUrl(origin, token) }, 200, { 'Set-Cookie': sessionCookie(await createSession(db, inv.user_id), secure) });
  }

  // ---------- Signed in ----------
  const me = await currentUser(db, request);
  if (!me) return err('Please sign in.', 401);

  if (path === '/me' && method === 'GET') {
    const c = await db.prepare('SELECT COUNT(*) AS n FROM projects WHERE owner_id = ?').bind(me.id).first();
    return json({ user: publicUser(me), projects: c.n, can: { admin: can.manageUsers(me), create: can.createAccounts(me) }, mcp_base: `${origin}/mcp/` });
  }
  if (path === '/me/password' && method === 'POST') {
    const v = await verifyPassword(String(body.current || ''), me.password_hash, pepper);
    if (!v.ok) return err('Your current password is not correct.', 403);
    const problem = passwordProblem(body.next); if (problem) return err(problem);
    await db.batch([
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(body.next, pepper), me.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND id_hash != ?').bind(me.id, me.session_hash),
    ]);
    return json({ ok: true });
  }
  if (path === '/me/mcp-link' && method === 'POST') {
    const token = await issueMcpToken(db, me.id);
    return json({ ok: true, mcp_url: mcpUrl(origin, token) });
  }
  if (path === '/projects' && method === 'GET') {
    const rows = (await db.prepare('SELECT p.id, p.name, p.created_at, p.updated_at, p.last_check_score, p.last_check_passed, (SELECT COUNT(*) FROM files f WHERE f.project_id = p.id) AS files FROM projects p WHERE owner_id = ? ORDER BY updated_at DESC').bind(me.id).all()).results;
    return json({ projects: rows.map((r) => ({ ...r, preview_url: `${origin}/p/${r.id}/` })) });
  }
  m = path.match(/^\/projects\/([a-z0-9]{6,16})(\/download)?$/);
  if (m) {
    const p = await db.prepare('SELECT id, name, owner_id FROM projects WHERE id = ?').bind(m[1]).first();
    if (!p || (p.owner_id !== me.id && !can.manageUsers(me))) return err('Project not found.', 404);
    if (m[2] && method === 'GET') return downloadZip(db, p);
    if (!m[2] && method === 'DELETE') { await deleteProjects(db, [p.id]); return json({ ok: true }); }
  }

  // ---------- Admin ----------
  if (!path.startsWith('/admin/')) return err('Not found.', 404);
  if (!can.manageUsers(me)) return err('Admins only.', 403);

  if (path === '/admin/stats' && method === 'GET') {
    const [u, p, f, a] = await db.batch([
      db.prepare("SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status = 'invited') AS invited, SUM(status = 'disabled') AS disabled FROM users"),
      db.prepare('SELECT COUNT(*) AS n FROM projects'),
      db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM files'),
      db.prepare('SELECT COUNT(*) AS n FROM users WHERE last_seen_at > ?').bind(Date.now() - 7 * 864e5),
    ]);
    return json({ users: u.results[0], projects: p.results[0].n, files: f.results[0].n, bytes: f.results[0].bytes, active_7d: a.results[0].n });
  }
  if (path === '/admin/users' && method === 'GET') {
    const rows = (await db.prepare('SELECT u.*, (SELECT COUNT(*) FROM projects p WHERE p.owner_id = u.id) AS projects FROM users u ORDER BY (role = \'superadmin\') DESC, created_at DESC').all()).results;
    return json({ users: rows.map((r) => ({ ...publicUser(r), projects: r.projects })) });
  }
  if (path === '/admin/users' && method === 'POST') {
    if (!can.createAccounts(me)) return err('Only the super admin can create accounts.', 403);
    const email = String(body.email || '').toLowerCase().trim();
    if (!emailOk(email)) return err('Enter a valid email.');
    const role = body.role === 'admin' ? 'admin' : 'user';
    if (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()) return err('There is already an account with this email.', 409);
    const id = newId();
    await db.prepare("INSERT INTO users (id, email, name, role, status, created_by, created_at) VALUES (?, ?, ?, ?, 'invited', ?, ?)").bind(id, email, clean(body.name), role, me.id, Date.now()).run();
    const token = await createInvite(db, id);
    return json({ ok: true, invite_url: `${origin}/invite/${token}`, expires_days: 7 });
  }
  m = path.match(/^\/admin\/users\/([a-z0-9x]{6,20})(?:\/(invite|status|role))?$/);
  if (m) {
    const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(m[1]).first();
    if (!target) return err('User not found.', 404);
    const action = m[2];
    if (target.role === 'superadmin' && (action || method === 'DELETE')) return err('The super admin account cannot be changed here.', 403);
    if (action === 'invite' && method === 'POST') {
      if (!can.createAccounts(me)) return err('Only the super admin can send invite or reset links.', 403);
      const token = await createInvite(db, target.id);
      return json({ ok: true, invite_url: `${origin}/invite/${token}`, expires_days: 7 });
    }
    if (action === 'status' && method === 'POST') {
      if (target.role === 'admin' && !can.createAccounts(me)) return err('Only the super admin can change admins.', 403);
      const status = body.status === 'disabled' ? 'disabled' : 'active';
      if (status === 'active' && !target.password_hash) return err('This person has not accepted their invite yet.');
      await db.batch([
        db.prepare('UPDATE users SET status = ? WHERE id = ?').bind(status, target.id),
        ...(status === 'disabled' ? [db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id)] : []),
      ]);
      return json({ ok: true });
    }
    if (action === 'role' && method === 'POST') {
      if (!can.createAccounts(me)) return err('Only the super admin can change roles.', 403);
      const role = body.role === 'admin' ? 'admin' : 'user';
      await db.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, target.id).run();
      return json({ ok: true });
    }
    if (!action && method === 'DELETE') {
      if (!can.createAccounts(me)) return err('Only the super admin can delete accounts.', 403);
      const ids = (await db.prepare('SELECT id FROM projects WHERE owner_id = ?').bind(target.id).all()).results.map((r) => r.id);
      await deleteProjects(db, ids);
      await db.batch([
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
        db.prepare('DELETE FROM invites WHERE user_id = ?').bind(target.id),
        db.prepare('DELETE FROM memory WHERE owner_id = ?').bind(target.id),
        db.prepare('DELETE FROM users WHERE id = ?').bind(target.id),
      ]);
      return json({ ok: true, deleted_projects: ids.length });
    }
  }
  if (path === '/admin/projects' && method === 'GET') {
    const rows = (await db.prepare('SELECT p.id, p.name, p.updated_at, p.last_check_score, u.email AS owner, (SELECT COUNT(*) FROM files f WHERE f.project_id = p.id) AS files FROM projects p LEFT JOIN users u ON u.id = p.owner_id ORDER BY p.updated_at DESC LIMIT 300').all()).results;
    return json({ projects: rows.map((r) => ({ ...r, preview_url: `${origin}/p/${r.id}/` })) });
  }
  return err('Not found.', 404);
}

export async function deleteProjects(db, ids) {
  if (!ids.length) return;
  const stmts = [];
  for (const id of ids) stmts.push(db.prepare('DELETE FROM files WHERE project_id = ?').bind(id), db.prepare('DELETE FROM projects WHERE id = ?').bind(id));
  await db.batch(stmts);
}

async function downloadZip(db, p) {
  const files = (await db.prepare('SELECT path, content FROM files WHERE project_id = ?').bind(p.id).all()).results;
  const tree = {};
  for (const f of files) tree[f.path] = strToU8(f.content);
  const zip = zipSync(tree, { level: 6 });
  const name = (p.name || p.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || p.id;
  return new Response(zip, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${name}.zip"`, 'Cache-Control': 'no-store' } });
}
