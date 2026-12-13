#!/usr/bin/env node
// End-to-end check of the MCP server, acting like an AI client.
// Usage: node test/smoke.mjs <base url> <owner secret>
const BASE = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const SECRET = process.argv[3] || 'test-secret-1234567890abcdef';
const MCP = `${BASE}/s/${SECRET}/mcp`;
let n = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; };

async function rpc(method, params, url = MCP) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) });
  return { status: r.status, body: r.status === 202 ? null : await r.json() };
}
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).body.result;
const textOf = (res) => res.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');

const bad = await rpc('tools/list', {}, `${BASE}/s/wrong-secret-000000000000/mcp`);
ok(bad.status === 401, 'wrong secret is refused');

const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } });
ok(init.body.result?.protocolVersion === '2025-06-18' && init.body.result.instructions.includes('get_recipe'), 'initialize returns version and workflow instructions');
ok((await rpc('notifications/initialized')).status === 202, 'notification accepted with 202');
const tools = (await rpc('tools/list', {})).body.result.tools.map((t) => t.name);
ok(tools.length === 10, `tools/list: ${tools.join(', ')}`);
if (process.argv[4] === 'quick') { const h = await fetch(BASE + '/'); ok(h.status === 200, 'health page: ' + (await h.text()).split('\n')[1]); process.exit(); }

const start = await call('start_project', { name: 'Kinjo ramen bar', brief: 'Late-night ramen bar in Lahore, open till 3am, loud, warm, playful. 18-hour pork broth.' });
const pid = textOf(start).match(/project_id: (\w+)/)[1];
ok(!!pid, `start_project → ${pid}`);

const early = await call('write_files', { project_id: pid, files: [{ path: 'index.html', content: '<h1>x</h1>' }] });
ok(early.isError && /get_recipe/.test(textOf(early)), 'write_files is refused before a recipe exists');

const rec = await call('get_recipe', { project_id: pid, feeling: { darkness: 0.85, warmth: 0.85, scale: 0.85, contrast: 0.85, playfulness: 0.6, motion: 0.55 }, keywords: ['late-night', 'smoky'] });
const recipe = JSON.parse(textOf(rec).split('```json\n')[1].split('\n```')[0]);
ok(recipe.typography?.display?.family && recipe.color?.tokens?.bg, `get_recipe → ${recipe.typography.display.family} + ${recipe.typography.text.family}, bg ${recipe.color.tokens.bg}, hero ${recipe.layout.hero.kind}`);
const reroll = JSON.parse(textOf(await call('get_recipe', { project_id: pid, feeling: { darkness: 0.85, warmth: 0.85, scale: 0.85 }, reroll: true })).split('```json\n')[1].split('\n```')[0]);
ok(reroll.recipe_id !== recipe.recipe_id, `reroll gives a new direction → ${reroll.typography.display.family}, bg ${reroll.color.tokens.bg}`);

ok(/type-statement/.test(textOf(await call('get_pattern', {}))), 'get_pattern lists moves');
ok(/SplitText/.test(textOf(await call('get_motion', { name: 'reveal-lines' }))), 'get_motion returns reveal-lines code');

// A deliberately generic page: the checker must catch it
const slop = `<!doctype html><html><head><title>Ramen</title><style>body{font-family:Inter}.hero{text-align:center;background:linear-gradient(135deg,#6366f1,#a855f7)}.card{border-radius:12px;box-shadow:0 2px 8px #0002}</style></head><body><section class="hero"><h1>🍜 Welcome to Kinjo</h1><p>Elevate your dining experience with seamless flavor.</p></section><div class="card">A</div><div class="card">B</div><div class="card">C</div><img src="a.jpg"></body></html>`;
await call('write_files', { project_id: pid, files: [{ path: 'index.html', content: slop }] });
const slopCheck = textOf(await call('check_design', { project_id: pid }));
ok(/ai-gradient/.test(slopCheck) && /generic-copy/.test(slopCheck) && /emoji-icons/.test(slopCheck) && /not passing/.test(slopCheck), `check_design catches the generic page (${slopCheck.split('\n')[0]})`);
ok((await call('publish', { project_id: pid })).isError, 'publish refused while the check fails');

// A page built from the recipe
const r = recipe; const t = r.color.tokens;
const good = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kinjo — ramen until 3am</title>
${r.starter.font_links.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
<style>${r.starter.css_tokens}
${r.starter.base_css}
.statement{min-height:100svh;display:grid;align-content:end;padding:var(--space-section) var(--gutter)}
.statement h1{font-size:var(--fs-display);line-height:var(--lh-display);max-width:12ch}
.menu{padding:var(--space-section) var(--gutter)}.menu ul{list-style:none;padding:0;border-top:1px solid var(--line)}
.menu li{display:grid;grid-template-columns:4rem 1fr auto;padding:1.25rem 0;border-bottom:1px solid var(--line)}
.menu em{color:var(--accent-text);font-style:normal}</style></head>
<body><section class="statement"><p class="label">Gulberg, Lahore · 7pm–3am</p><h1>Broth that took eighteen hours. Noodles that take four minutes.</h1></section>
<section class="menu"><h2>The bowls</h2><ul><li><span>01</span><span>Tonkotsu, chashu, burnt garlic oil</span><em>Rs 1,850</em></li><li><span>02</span><span>Spicy miso, ground pork, corn butter</span><em>Rs 1,700</em></li><li><span>03</span><span>Shoyu, bamboo, soft egg</span><em>Rs 1,600</em></li></ul></section>
<footer class="menu"><p class="label">Walk-ins only · no reservations after midnight</p></footer></body></html>`;
const w = await call('write_files', { project_id: pid, files: [{ path: 'index.html', content: good }] });
ok(!w.isError, 'write_files saves the recipe-based page');
const goodCheck = textOf(await call('check_design', { project_id: pid }));
ok(/passed/.test(goodCheck.split('\n')[0]), `check_design passes the recipe page (${goodCheck.split('\n')[0]})`);

const pv = await call('preview', { project_id: pid, view: 'desktop' });
ok(/Preview: http/.test(textOf(pv)), `preview responds (${pv.content.some((c) => c.type === 'image') ? 'with screenshot' : 'no screenshot: ' + (textOf(pv).match(/Screenshot not available: ([^.]+)/) || [])[1]})`);

const page = await fetch(`${BASE}/p/${pid}/`);
ok(page.status === 200 && (await page.text()).includes('eighteen hours'), 'preview link serves the page');

const pub = textOf(await call('publish', { project_id: pid, slug: 'kinjo-ramen-' + pid.slice(0, 4) }));
const siteUrl = pub.match(/Published: (\S+)/)?.[1];
ok(!!siteUrl, `publish → ${siteUrl}`);
const live = await fetch(siteUrl.replace(/^https?:\/\/[^/]+/, BASE));
ok(live.status === 200, 'published site is served');
ok(/Kinjo/.test(textOf(await call('list_files', {}))), 'list_files lists projects');
