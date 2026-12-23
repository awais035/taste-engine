#!/usr/bin/env node
// End-to-end test of accounts, roles, MCP links and previews.
// Usage: node test/accounts.mjs <base url> <owner secret>   (use a fresh local database)
const BASE = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const SECRET = process.argv[3] || 'test-secret-1234567890abcdef';
let pass = 0, failCount = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); c ? pass++ : failCount++; };

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body, origin = BASE, raw } = {}) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    if (origin && method !== 'GET') headers.Origin = origin;
    const r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].includes('=;') || /Max-Age=0/.test(sc) ? '' : sc.split(';')[0];
    if (raw) return r;
    let data = null; try { data = await r.json(); } catch {}
    return { status: r.status, data, headers: r.headers };
  };
}
let n = 0;
async function mcp(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) });
  return { status: r.status, body: r.status === 202 ? null : await r.json() };
}
const tool = async (url, name, args) => (await mcp(url, 'tools/call', { name, arguments: args })).body.result;
const textOf = (res) => res.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');

// ---- Public site and robots ----
const home = await fetch(BASE + '/');
ok(home.status === 200 && (await home.text()).includes('Taste, <em>chosen.</em>'), 'product site served at /');
ok((await (await fetch(BASE + '/robots.txt')).text()).includes('Disallow: /p/'), 'robots.txt blocks /p/ previews');
ok((await fetch(BASE + '/app', { redirect: 'manual' })).status === 302, '/app redirects to /login when signed out');
ok((await fetch(BASE + '/sites/anything/')).status === 410, 'old /sites/ links answer 410 Gone');

// ---- Owner mode before setup: legacy link still works, project migrates later ----
const legacy = `${BASE}/s/${SECRET}/mcp`;
const pre = textOf(await tool(legacy, 'start_project', { name: 'Before setup', brief: 'made in owner mode' }));
const prePid = pre.match(/project_id: (\w+)/)[1];
const tl = (await mcp(legacy, 'tools/list', {})).body.result.tools.map((t) => t.name);
ok(!tl.includes('publish') && tl.includes('delete_project'), `tools: no publish, has delete_project (${tl.length} tools)`);

// ---- Setup ----
const owner = client();
ok((await owner('/api/setup')).data.needed === true, 'setup is needed on a fresh install');
ok((await owner('/api/setup', { method: 'POST', body: { owner_secret: 'wrong-secret-xxxxxxxx', email: 'awais@eligo.design', password: 'a-strong-password-1' } })).status === 403, 'setup refuses a wrong owner secret');
const setup = await owner('/api/setup', { method: 'POST', body: { owner_secret: SECRET, name: 'Awais', email: 'awais@eligo.design', password: 'a-strong-password-1' } });
ok(setup.status === 200 && setup.data.mcp_url.includes('/mcp/'), 'setup creates the super admin and returns a personal MCP link');
const ownerMcp = setup.data.mcp_url;
ok((await client()('/api/setup', { method: 'POST', body: { owner_secret: SECRET, email: 'x@y.z', password: 'another-password-1' } })).status === 409, 'setup cannot run twice');
ok(/project_id/.test(textOf(await tool(ownerMcp, 'list_files', {}))) && textOf(await tool(ownerMcp, 'list_files', {})).includes(prePid), 'owner-mode project now belongs to the super admin');

// ---- Login ----
const anon = client();
ok((await anon('/api/login', { method: 'POST', body: { email: 'awais@eligo.design', password: 'nope-nope-nope' } })).status === 401, 'wrong password refused');
const owner2 = client();
ok((await owner2('/api/login', { method: 'POST', body: { email: 'AWAIS@eligo.design', password: 'a-strong-password-1' } })).status === 200, 'login works (email case-insensitive)');
const me = (await owner2('/api/me')).data;
ok(me.user.role === 'superadmin' && me.can.create, 'super admin can create accounts');
ok((await owner2('/api/admin/users', { method: 'POST', body: { email: 'x@y.co' }, origin: 'https://evil.example' })).status === 403, 'requests from another site are blocked');

// ---- Invites ----
const invU = await owner2('/api/admin/users', { method: 'POST', body: { email: 'sara@example.com', name: 'Sara', role: 'user' } });
const invA = await owner2('/api/admin/users', { method: 'POST', body: { email: 'ali@example.com', name: 'Ali', role: 'admin' } });
ok(invU.data.invite_url && invA.data.invite_url, 'super admin creates a user invite and an admin invite');
ok((await owner2('/api/admin/users', { method: 'POST', body: { email: 'sara@example.com' } })).status === 409, 'duplicate email refused');
const tokU = invU.data.invite_url.split('/invite/')[1], tokA = invA.data.invite_url.split('/invite/')[1];
const sara = client(), ali = client();
ok((await sara(`/api/invite/${tokU}`)).data.email === 'sara@example.com', 'invite link shows who it is for');
ok((await sara(`/api/invite/${tokU}`, { method: 'POST', body: { password: 'short' } })).status === 400, 'weak password refused');
const accU = await sara(`/api/invite/${tokU}`, { method: 'POST', body: { password: 'saras-good-password' } });
ok(accU.status === 200 && accU.data.mcp_url, 'user accepts invite, gets signed in and an MCP link');
ok((await client()(`/api/invite/${tokU}`)).status === 404, 'invite link works only once');
const accA = await ali(`/api/invite/${tokA}`, { method: 'POST', body: { password: 'alis-good-password' } });
ok(accA.status === 200, 'admin accepts invite');

// ---- User: own projects via MCP, dashboard, download, delete ----
const saraMcp = accU.data.mcp_url;
const sp = textOf(await tool(saraMcp, 'start_project', { name: 'Sara bakery', brief: 'warm bakery' })).match(/project_id: (\w+)/)[1];
await tool(saraMcp, 'get_recipe', { project_id: sp, feeling: { warmth: 0.8, softness: 0.6 } });
await tool(saraMcp, 'write_files', { project_id: sp, files: [{ path: 'index.html', content: '<!doctype html><title>Bakery</title><h1>Sourdough</h1>' }, { path: 'css/a.css', content: 'body{}' }] });
const sproj = (await sara('/api/projects')).data.projects;
ok(sproj.length === 1 && sproj[0].files === 2, 'user dashboard lists only their project');
ok((await tool(saraMcp, 'read_file', { project_id: prePid, path: 'index.html' })).isError, "user cannot touch the owner's projects over MCP");
ok((await sara(`/api/projects/${prePid}`, { method: 'DELETE' })).status === 404, "user cannot delete someone else's project");
const zip = await sara(`/api/projects/${sp}/download`, { raw: true });
const zbytes = new Uint8Array(await zip.arrayBuffer());
ok(zip.status === 200 && zbytes[0] === 0x50 && zbytes[1] === 0x4b, `download gives a zip (${zbytes.length} bytes)`);
ok((await sara('/api/admin/users')).status === 403, 'user cannot open admin API');
ok((await sara('/admin', { raw: true })).status === 302, 'user is sent away from /admin');

const prev = await fetch(`${BASE}/p/${sp}/`);
ok(prev.status === 200 && /noindex/.test(prev.headers.get('x-robots-tag') || '') && /sandbox/.test(prev.headers.get('content-security-policy') || ''), 'preview is noindex and sandboxed');

ok((await tool(saraMcp, 'delete_project', { project_id: sp, confirm: false })).isError, 'delete_project needs confirm: true');
await tool(saraMcp, 'delete_project', { project_id: sp, confirm: true });
ok((await fetch(`${BASE}/p/${sp}/`)).status === 404, 'deleted project preview is gone');

// ---- Admin (not super) ----
ok((await ali('/api/admin/users')).data.users.length === 3, 'admin sees all users');
ok((await ali('/api/admin/users', { method: 'POST', body: { email: 'z@z.co' } })).status === 403, 'admin cannot create accounts');
const saraId = (await ali('/api/admin/users')).data.users.find((u) => u.email === 'sara@example.com').id;
const aliId = (await owner2('/api/admin/users')).data.users.find((u) => u.email === 'ali@example.com').id;
const saId = me.user.id;
ok((await ali(`/api/admin/users/${saraId}/role`, { method: 'POST', body: { role: 'admin' } })).status === 403, 'admin cannot change roles');
ok((await ali(`/api/admin/users/${saId}/status`, { method: 'POST', body: { status: 'disabled' } })).status === 403, 'nobody can disable the super admin');
ok((await ali(`/api/admin/users/${saraId}/status`, { method: 'POST', body: { status: 'disabled' } })).status === 200, 'admin disables a user');
ok((await sara('/api/me')).status === 401, 'disabled user is signed out');
ok((await mcp(saraMcp, 'tools/list', {})).status === 401, "disabled user's MCP link stops working");
await ali(`/api/admin/users/${saraId}/status`, { method: 'POST', body: { status: 'active' } });

// ---- Super admin powers ----
ok((await owner2(`/api/admin/users/${aliId}/role`, { method: 'POST', body: { role: 'user' } })).status === 200, 'super admin changes a role');
const reset = await owner2(`/api/admin/users/${saraId}/invite`, { method: 'POST' });
ok(!!reset.data.invite_url, 'super admin makes a reset link');
ok((await owner2(`/api/admin/users/${aliId}`, { method: 'DELETE' })).status === 200, 'super admin deletes an account');
ok((await owner2('/api/admin/stats')).data.users.total === 2, 'stats count users');

// ---- MCP link rotation ----
const rot = await owner2('/api/me/mcp-link', { method: 'POST' });
ok((await mcp(ownerMcp, 'tools/list', {})).status === 401 && (await mcp(rot.data.mcp_url, 'tools/list', {})).status === 200, 'new MCP link works and the old one stops');

// ---- Lockout ----
for (let i = 0; i < 5; i++) await anon('/api/login', { method: 'POST', body: { email: 'awais@eligo.design', password: 'wrong-' + i } });
ok((await anon('/api/login', { method: 'POST', body: { email: 'awais@eligo.design', password: 'a-strong-password-1' } })).status === 429, 'account locks for 15 minutes after 5 wrong passwords');

// ---- Pages render ----
ok((await owner2('/login', { raw: true })).status === 302, 'signed-in /login goes straight to the dashboard');
for (const p of ['/app', '/admin']) {
  const r = await owner2(p, { raw: true });
  ok(r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''), `${p} renders (signed in) and is noindex`);
}
console.log(`\n${pass} passed, ${failCount} failed`);
process.exitCode = failCount ? 1 : 0;
