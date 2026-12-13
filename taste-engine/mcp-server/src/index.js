// Taste Engine MCP server (owner mode) on Cloudflare Workers.
//   POST /s/<OWNER_SECRET>/mcp   MCP endpoint (Streamable HTTP, JSON responses)
//   POST /mcp                    same, with "Authorization: Bearer <OWNER_SECRET>"
//   GET  /p/<project>/<path>     live preview of a project
//   GET  /sites/<slug>/<path>    published site
import { TOOLS, INSTRUCTIONS, callTool, UserError } from './tools.js';
import { serveFile } from './store.js';
import { librarySummary } from './recipe.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version', 'Access-Control-Expose-Headers': 'Mcp-Session-Id' };
const TYPES = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', json: 'application/json', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', xml: 'application/xml', webmanifest: 'application/manifest+json' };

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

function authorized(request, url, env) {
  const secret = env.OWNER_SECRET;
  if (!secret || secret.length < 16) return false;
  const m = url.pathname.match(/^\/s\/([^/]+)\/mcp\/?$/);
  if (m) return timingSafeEqual(m[1], secret);
  const auth = request.headers.get('Authorization') || '';
  return url.pathname.replace(/\/$/, '') === '/mcp' && timingSafeEqual(auth.replace(/^Bearer\s+/i, ''), secret);
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function handleRpc(msg, env, origin) {
  const { id, method, params = {} } = msg;
  const isNotification = id === undefined || id === null;
  const reply = (result) => (isNotification ? null : { jsonrpc: '2.0', id, result });
  const error = (code, message) => (isNotification ? null : { jsonrpc: '2.0', id, error: { code, message } });
  try {
    switch (method) {
      case 'initialize': {
        const v = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0];
        return reply({ protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'taste-engine', title: 'Taste Engine', version: '0.1.0' }, instructions: INSTRUCTIONS });
      }
      case 'ping': return reply({});
      case 'tools/list': return reply({ tools: TOOLS });
      case 'tools/call': {
        const tool = TOOLS.find((t) => t.name === params.name);
        if (!tool) return error(-32602, `Unknown tool: ${params.name}`);
        try {
          return reply(await callTool(params.name, params.arguments || {}, env, origin));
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

async function handleMcp(request, env, origin) {
  if (request.method === 'GET') return new Response('This MCP server answers POST requests (no SSE stream).', { status: 405, headers: { Allow: 'POST', ...CORS } });
  if (request.method === 'DELETE') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  const batch = Array.isArray(body);
  const results = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, env, origin)))).filter(Boolean);
  if (!results.length) return new Response(null, { status: 202, headers: CORS });
  return jsonResponse(batch ? results : results[0]);
}

async function handleSite(env, key, rest) {
  const file = await serveFile(env.DB, key, decodeURIComponent(rest || ''));
  if (!file) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  const ext = (file.path.split('.').pop() || '').toLowerCase();
  return new Response(file.content, { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': key.pid ? 'no-store' : 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = env.PUBLIC_ORIGIN || url.origin;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (/^\/(s\/[^/]+\/)?mcp\/?$/.test(url.pathname)) {
      if (!authorized(request, url, env)) return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized' } }, 401);
      return handleMcp(request, env, origin);
    }

    let m = url.pathname.match(/^\/p\/([a-z0-9]{6,16})(?:\/(.*))?$/);
    if (m) {
      if (url.pathname === `/p/${m[1]}`) return Response.redirect(`${url.origin}/p/${m[1]}/`, 301);
      return handleSite(env, { pid: m[1] }, m[2]);
    }
    m = url.pathname.match(/^\/sites\/([a-z0-9-]{1,48})(?:\/(.*))?$/);
    if (m) {
      if (url.pathname === `/sites/${m[1]}`) return Response.redirect(`${url.origin}/sites/${m[1]}/`, 301);
      return handleSite(env, { slug: m[1] }, m[2]);
    }

    if (url.pathname === '/' || url.pathname === '/health') {
      const lib = librarySummary();
      return new Response(`Taste Engine is running.\nTaste library: ${lib.sites} sites, ${lib.pieces} pieces.\nOwner secret set: ${env.OWNER_SECRET && env.OWNER_SECRET.length >= 16 ? 'yes' : 'NO (set OWNER_SECRET)'}\nScreenshots: ${env.BROWSER ? 'connected' : 'not connected'}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
