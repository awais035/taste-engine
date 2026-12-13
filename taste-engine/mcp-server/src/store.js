// D1 storage helpers. Every query is scoped by owner, so accounts can be added later.
const now = () => Date.now();
const id = (n = 10) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => a[x % a.length]).join(''); };

export const MAX_FILE = 400_000;
export const MAX_PROJECT = 3_000_000;

export function createStore(db, owner = 'owner') {
  return {
    async createProject(name, brief) {
      const pid = id(); const t = now();
      await db.prepare('INSERT INTO projects (id, owner_id, name, brief, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(pid, owner, name, brief || '', t, t).run();
      return pid;
    },
    async getProject(pid) {
      return db.prepare('SELECT * FROM projects WHERE id = ? AND owner_id = ?').bind(pid, owner).first();
    },
    async listProjects() {
      return (await db.prepare('SELECT id, name, slug, updated_at, published_at, last_check_score FROM projects WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 50').bind(owner).all()).results;
    },
    async setRecipe(pid, recipe) {
      await db.prepare('UPDATE projects SET recipe = ?, updated_at = ? WHERE id = ? AND owner_id = ?').bind(JSON.stringify(recipe), now(), pid, owner).run();
    },
    async updateBrief(pid, brief) {
      await db.prepare('UPDATE projects SET brief = ?, updated_at = ? WHERE id = ? AND owner_id = ?').bind(brief, now(), pid, owner).run();
    },
    async writeFiles(pid, files, deletes = []) {
      const t = now();
      const stmts = files.map((f) => db.prepare('INSERT INTO files (project_id, path, content, size, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(project_id, path) DO UPDATE SET content = excluded.content, size = excluded.size, updated_at = excluded.updated_at').bind(pid, f.path, f.content, f.content.length, t));
      for (const p of deletes) stmts.push(db.prepare('DELETE FROM files WHERE project_id = ? AND path = ?').bind(pid, p));
      stmts.push(db.prepare('UPDATE projects SET last_write_at = ?, updated_at = ? WHERE id = ?').bind(t, t, pid));
      await db.batch(stmts);
    },
    async projectSize(pid) {
      return (await db.prepare('SELECT COALESCE(SUM(size), 0) AS s FROM files WHERE project_id = ?').bind(pid).first()).s;
    },
    async listFiles(pid) {
      return (await db.prepare('SELECT path, size, updated_at FROM files WHERE project_id = ? ORDER BY path').bind(pid).all()).results;
    },
    async readFile(pid, path) {
      return db.prepare('SELECT path, content, updated_at FROM files WHERE project_id = ? AND path = ?').bind(pid, path).first();
    },
    async allFiles(pid) {
      return (await db.prepare('SELECT path, content FROM files WHERE project_id = ?').bind(pid).all()).results;
    },
    async saveCheck(pid, result) {
      await db.prepare('UPDATE projects SET last_check_at = ?, last_check_score = ?, last_check_passed = ? WHERE id = ?').bind(now(), result.score, result.passed ? 1 : 0, pid).run();
    },
    async publish(pid, slug) {
      await db.prepare('UPDATE projects SET slug = ?, published_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?').bind(slug, now(), now(), pid, owner).run();
    },
    async slugTaken(slug, pid) {
      return !!(await db.prepare('SELECT id FROM projects WHERE slug = ? AND id != ?').bind(slug, pid).first());
    },
    async memory() {
      const rows = (await db.prepare('SELECT site, uses, last_used FROM memory WHERE owner_id = ? AND last_used > ?').bind(owner, now() - 30 * 864e5).all()).results;
      return Object.fromEntries(rows.map((r) => [r.site, Math.min(5, r.uses)]));
    },
    async remember(sites) {
      const t = now();
      await db.batch([...new Set(sites)].map((s) => db.prepare('INSERT INTO memory (owner_id, site, uses, last_used) VALUES (?, ?, 1, ?) ON CONFLICT(owner_id, site) DO UPDATE SET uses = uses + 1, last_used = excluded.last_used').bind(owner, s, t)));
    },
  };
}

// Public serving (no owner check): preview by project id, published by slug
export async function serveFile(db, { pid, slug }, path) {
  const project = pid
    ? await db.prepare('SELECT id FROM projects WHERE id = ?').bind(pid).first()
    : await db.prepare('SELECT id FROM projects WHERE slug = ? AND published_at IS NOT NULL').bind(slug).first();
  if (!project) return null;
  const clean = (path || '').replace(/^\/+/, '') || 'index.html';
  const tries = [clean, clean.endsWith('/') ? clean + 'index.html' : clean + '/index.html', clean + '.html'];
  for (const t of tries) {
    const f = await db.prepare('SELECT content FROM files WHERE project_id = ? AND path = ?').bind(project.id, t).first();
    if (f) return { path: t, content: f.content };
  }
  return null;
}
