// Eligo (eligo.design) on Cloudflare Workers.
//   /                     product site (static files in public/)
//   /login /setup /invite/<token> /app /admin   accounts, dashboard, admin panel
//   /api/*                JSON API for those pages
//   /mcp/<token>          personal MCP endpoint (Streamable HTTP, JSON responses)
//   /s/<OWNER_SECRET>/mcp legacy owner endpoint (maps to the super admin)
//   /p/<project>/<path>   private preview: sandboxed, never indexed
import { TOOLS, INSTRUCTIONS, callTool, UserError } from './tools.js';
import { serveFile } from './store.js';
import { librarySummary } from './recipe.js';
import { handleApi } from './api.js';
import { currentUser, userByMcpToken } from './auth.js';
import { loginPage, setupPage, invitePage, appPage, adminPage } from './pages.js';
import { ensureSchema } from './schema.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version', 'Access-Control-Expose-Headers': 'Mcp-Session-Id' };
const TYPES = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', json: 'application/json', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', xml: 'application/xml', webmanifest: 'application/manifest+json' };
const NOINDEX = { 'X-Robots-Tag': 'noindex, nofollow, noarchive' };
const ROBOTS = 'User-agent: *\nDisallow: /p/\nDisallow: /app\nDisallow: /admin\nDisallow: /api/\nDisallow: /mcp\nDisallow: /s/\nDisallow: /login\nDisallow: /setup\nDisallow: /invite/\n';
// App pages: strict, same-origin only
const APP_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
// Previews hold AI-written code, so they run sandboxed (an opaque origin): they cannot read
// sessions or call the API as the signed-in person, even though they share this domain.
const PREVIEW_CSP = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals';

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': APP_CSP, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', ...NOINDEX } });
const redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });

function safeEqual(a, b) { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

// Who is this MCP request for? Returns the owner id used for their projects, or null.
async function mcpOwner(request, url, env) {
  const db = env.DB;
  let m = url.pathname.match(/^\/mcp\/([A-Za-z0-9_-]{20,64})\/?$/);
  let token = m ? m[1] : null;
  if (!token && url.pathname.replace(/\/$/, '') === '/mcp') token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '') || null;
  if (token) {
    const u = await userByMcpToken(db, token);
    if (u) {
      if (!u.last_seen_at || Date.now() - u.last_seen_at > 5 * 60e3) await db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(Date.now(), u.id).run();
      return u.id;
    }
    if (safeEqual(token, env.OWNER_SECRET || '')) return ownerFallback(db);
    return null;
  }
  m = url.pathname.match(/^\/s\/([^/]+)\/mcp\/?$/);
  if (m && env.OWNER_SECRET && env.OWNER_SECRET.length >= 16 && safeEqual(m[1], env.OWNER_SECRET)) return ownerFallback(db);
  return null;
}
async function ownerFallback(db) {
  const sa = await db.prepare("SELECT id FROM users WHERE role = 'superadmin'").first().catch(() => null);
  return sa ? sa.id : 'owner';
}

async function handleRpc(msg, env, origin, ownerId) {
  const { id, method, params = {} } = msg;
  const isNotification = id === undefined || id === null;
  const reply = (result) => (isNotification ? null : { jsonrpc: '2.0', id, result });
  const error = (code, message) => (isNotification ? null : { jsonrpc: '2.0', id, error: { code, message } });
  try {
    switch (method) {
      case 'initialize': {
        const v = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0];
        return reply({ protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'eligo', title: 'Eligo', version: '0.2.0' }, instructions: INSTRUCTIONS });
      }
      case 'ping': return reply({});
      case 'tools/list': return reply({ tools: TOOLS });
      case 'tools/call': {
        if (!TOOLS.find((t) => t.name === params.name)) return error(-32602, `Unknown tool: ${params.name}`);
        try {
          return reply(await callTool(params.name, params.arguments || {}, env, origin, ownerId));
        } catch (e) {
          if (e instanceof UserError) return reply({ content: [{ type: 'text', text: e.message }], isError: true });
          console.error(e);
          return reply({ content: [{ type: 'text', text: `Server error: ${String(e.message || e).slice(0, 300)}` }], isError: true });
        }
      }
      case 'resources/list': return reply({ resources: [] });
      case 'prompts/list': return reply({ prompts: [] });
      default:
        if (method?.startsWith('notifications/')) return null;
        return error(-32601, `Method not found: ${method}`);
    }
  } catch (e) {
    console.error(e);
    return error(-32603, 'Internal error');
  }
}

async function handleMcp(request, env, origin, ownerId) {
  if (request.method === 'GET') return new Response('This MCP server answers POST requests (no SSE stream).', { status: 405, headers: { Allow: 'POST', ...CORS } });
  if (request.method === 'DELETE') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  const batch = Array.isArray(body);
  const results = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, env, origin, ownerId)))).filter(Boolean);
  if (!results.length) return new Response(null, { status: 202, headers: CORS });
  return jsonResponse(batch ? results : results[0]);
}

async function handlePreview(env, pid, rest) {
  const file = await serveFile(env.DB, pid, decodeURIComponent(rest || ''));
  if (!file) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...NOINDEX } });
  const ext = (file.path.split('.').pop() || '').toLowerCase();
  return new Response(file.content, { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': PREVIEW_CSP, 'Referrer-Policy': 'no-referrer', ...NOINDEX } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = env.PUBLIC_ORIGIN || url.origin;
    const path = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    await ensureSchema(env.DB);

    if (path === '/robots.txt') return new Response(ROBOTS, { headers: { 'Content-Type': 'text/plain' } });

    if (/^\/(mcp(\/[^/]+)?|s\/[^/]+\/mcp)\/?$/.test(path)) {
      const ownerId = await mcpOwner(request, url, env);
      if (!ownerId) return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: this Eligo link is not valid. Make a new one in your dashboard.' } }, 401);
      return handleMcp(request, env, origin, ownerId);
    }

    if (path.startsWith('/api/')) {
      try { return await handleApi(request, env, url, origin); }
      catch (e) { console.error(e); return new Response(JSON.stringify({ error: 'Server error.' }), { status: 500, headers: { 'Content-Type': 'application/json' } }); }
    }

    let m = path.match(/^\/p\/([a-z0-9]{6,16})(?:\/(.*))?$/);
    if (m) {
      if (path === `/p/${m[1]}`) return redirect(`/p/${m[1]}/`);
      return handlePreview(env, m[1], m[2]);
    }
    if (path.startsWith('/sites/')) return new Response('This page has been removed.', { status: 410, headers: { 'Content-Type': 'text/plain', ...NOINDEX } }); // old published links: tells search engines to drop them

    if (request.method === 'GET') {
      if (path === '/login') return (await currentUser(env.DB, request)) ? redirect('/app') : html(loginPage());
      if (path === '/setup') {
        const sa = await env.DB.prepare("SELECT id FROM users WHERE role = 'superadmin'").first();
        return sa ? redirect('/login') : html(setupPage());
      }
      m = path.match(/^\/invite\/([A-Za-z0-9_-]{20,64})$/);
      if (m) return html(invitePage(m[1]));
      if (path === '/app' || path === '/admin') {
        const me = await currentUser(env.DB, request);
        if (!me) return redirect('/login');
        if (path === '/admin') return me.role === 'user' ? redirect('/app') : html(adminPage());
        return html(appPage());
      }
      if (path === '/health') {
        const lib = librarySummary();
        const sa = await env.DB.prepare("SELECT id FROM users WHERE role = 'superadmin'").first().catch(() => null);
        return new Response(`Eligo is running.\nTaste library: ${lib.sites} sites, ${lib.pieces} pieces.\nOwner secret set: ${env.OWNER_SECRET && env.OWNER_SECRET.length >= 16 ? 'yes' : 'NO (set OWNER_SECRET)'}\nAccounts: ${sa ? 'set up' : 'not set up yet (open /setup)'}\nScreenshots: ${env.BROWSER ? 'connected' : 'not connected'}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...NOINDEX } });
      }
    }

    // Everything else: the product site
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(request);
      if (res.status !== 404) return res;
    }
    return new Response('Not found', { status: 404 });
  },
};
