#!/usr/bin/env node
// Step 1: visit each site, take screenshots and measure its design DNA.
// Usage: node src/capture.mjs [--limit 20] [--concurrency 2] [--only name] [--sites sites.csv] [--out ../data] [--force]
//        [--shard 3/20]  capture only every 20th site starting at the 3rd (for parallel machines)
//        [--fast]        skip the mobile pass and use shorter waits (about 2x faster)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import robotsParser from 'robots-parser';
import pLimit from 'p-limit';
import { parse } from 'csv-parse/sync';
import { extractDNA, extractMobile } from './extract-dna.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));

const SITES = path.resolve(args.sites || path.join(__dirname, '..', 'sites.csv'));
const OUT = path.resolve(args.out || path.join(__dirname, '..', '..', 'data'));
const LIMIT = args.limit ? Number(args.limit) : Infinity;
const CONCURRENCY = Number(args.concurrency || 2);
const FORCE = !!args.force;
const FAST = !!args.fast;
const SHARD = args.shard ? String(args.shard).split('/').map(Number) : null; // [index, total], 1-based
const WAIT = FAST ? { settle: 1200, idle: 4000, step: 900, pause: 90, mobileSettle: 0 } : { settle: 2500, idle: 8000, step: 500, pause: 140, mobileSettle: 2500 };
const UA_TOKEN = 'TasteEngineBot';
const USER_AGENT = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 ${UA_TOKEN}/0.1`;

export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function robotsAllows(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    const robotsUrl = `${u.origin}/robots.txt`;
    const res = await fetch(robotsUrl, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return true; // no robots.txt = allowed
    const robots = robotsParser(robotsUrl, await res.text());
    return robots.isAllowed(url, UA_TOKEN) !== false;
  } catch {
    return true; // unreachable robots.txt: treat as allowed, page load will tell
  }
}

async function dismissOverlays(page) {
  const labels = /^(accept( all)?|allow( all)?|agree|i agree|ok|okay|got it|continue|accepter|aceptar|akzeptieren|alle akzeptieren|accetta)$/i;
  try {
    const buttons = await page.$$('button, a[role="button"], [class*="cookie" i] a');
    for (const b of buttons.slice(0, 60)) {
      const t = ((await b.innerText().catch(() => '')) || '').trim();
      if (labels.test(t)) { await b.click({ timeout: 1500 }).catch(() => {}); await sleep(400); break; }
    }
  } catch {}
}

// Marks elements below the fold, scrolls through the page, then reports how many changed
// opacity/transform once seen = scroll-reveal animations.
async function scrollAndMeasureReveals(page) {
  await page.evaluate(() => {
    const vh = innerHeight; let i = 0;
    for (const el of document.body.querySelectorAll('h1,h2,h3,h4,p,img,video,figure,section > *,li,a,span')) {
      const r = el.getBoundingClientRect();
      if (r.top > vh && r.width > 10 && i < 400) {
        const s = getComputedStyle(el);
        el.dataset.teProbe = `${s.opacity}|${s.transform}|${s.clipPath}`; i++;
      }
    }
  });
  await page.mouse.move(720, 450); // wheel events go to whatever is under the mouse (inner scroll areas too)
  const total = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...Array.from(document.querySelectorAll('*')).filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight)));
  const cap = Math.min(total, 30000);
  for (let y = 0; y < cap; y += WAIT.step) {
    await page.mouse.wheel(0, WAIT.step);
    await sleep(WAIT.pause);
  }
  await sleep(800);
  return page.evaluate(() => {
    let probed = 0, changed = 0;
    for (const el of document.querySelectorAll('[data-te-probe]')) {
      probed++;
      const s = getComputedStyle(el);
      if (el.dataset.teProbe !== `${s.opacity}|${s.transform}|${s.clipPath}`) changed++;
      delete el.dataset.teProbe;
    }
    return { probed, changed, revealShare: probed ? Math.round((changed / probed) * 100) / 100 : 0 };
  });
}

async function captureSite(browser, site) {
  const slug = slugify(site.name || new URL(site.url).hostname);
  const dir = path.join(OUT, 'sites', slug);
  if (!FORCE && fs.existsSync(path.join(dir, 'dna.json'))) return { slug, status: 'skipped' };
  if (!(await robotsAllows(site.url))) return { slug, status: 'robots-disallowed' };
  fs.mkdirSync(dir, { recursive: true });

  const started = Date.now();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, userAgent: USER_AGENT, locale: 'en-US', reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  try {
    const resp = await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: WAIT.idle }).catch(() => {});
    await sleep(WAIT.settle); // preloaders and intro animations
    await dismissOverlays(page);
    await page.screenshot({ path: path.join(dir, 'hero-desktop.jpg'), type: 'jpeg', quality: 72 });

    const reveals = await scrollAndMeasureReveals(page);
    await page.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('*')) if (e.scrollTop > 0) e.scrollTop = 0; });
    await sleep(600);
    const dna = await page.evaluate(extractDNA);
    dna.motion.scrollReveals = reveals;

    // Full-page strip, capped at 9000px so huge pages stay manageable
    const height = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), 9000);
    await page.setViewportSize({ width: 1440, height: Math.max(900, height) }).catch(() => {});
    await sleep(800);
    await page.screenshot({ path: path.join(dir, 'full-desktop.jpg'), type: 'jpeg', quality: 55, clip: { x: 0, y: 0, width: 1440, height: Math.max(900, height) } }).catch(() => {});

    // Mobile pass (skipped in --fast mode)
    let mobile = null;
    if (!FAST) {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: USER_AGENT.replace('Macintosh; Intel Mac OS X 10_15_7', 'iPhone; CPU iPhone OS 18_0 like Mac OS X') });
    const mpage = await mctx.newPage();
    try {
      await mpage.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await mpage.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
      await sleep(WAIT.mobileSettle);
      await dismissOverlays(mpage);
      await mpage.screenshot({ path: path.join(dir, 'hero-mobile.jpg'), type: 'jpeg', quality: 70 });
      mobile = await mpage.evaluate(extractMobile);
    } catch (e) { mobile = { error: String(e.message || e).slice(0, 200) }; }
    await mctx.close();
    }

    const record = {
      site: { name: site.name, url: site.url, finalUrl: page.url(), sourceCategory: site.source_category, award: site.award || null, httpStatus: resp ? resp.status() : null },
      capturedAt: new Date().toISOString(), durationMs: Date.now() - started,
      dna, mobile,
    };
    fs.writeFileSync(path.join(dir, 'dna.json'), JSON.stringify(record, null, 2));
    return { slug, status: 'ok', ms: Date.now() - started };
  } catch (e) {
    return { slug, status: 'error', error: String(e.message || e).split('\n')[0].slice(0, 300) };
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function main() {
  const sites = parse(fs.readFileSync(SITES), { columns: true, skip_empty_lines: true })
    .filter((s) => !args.only || slugify(s.name).includes(slugify(String(args.only))))
    .filter((s, i) => !SHARD || i % SHARD[1] === SHARD[0] - 1)
    .slice(0, LIMIT);
  fs.mkdirSync(path.join(OUT, 'sites'), { recursive: true });
  log(`Capturing ${sites.length} sites -> ${OUT} (concurrency ${CONCURRENCY}${SHARD ? `, shard ${SHARD.join('/')}` : ''}${FAST ? ', fast mode' : ''})`);

  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--disable-blink-features=AutomationControlled'] });
  const limit = pLimit(CONCURRENCY);
  const report = fs.createWriteStream(path.join(OUT, SHARD ? `capture-log-shard${SHARD[0]}.jsonl` : 'capture-log.jsonl'), { flags: 'a' });
  let done = 0; const tally = {};
  await Promise.all(sites.map((s) => limit(async () => {
    const r = await captureSite(browser, s);
    done++; tally[r.status] = (tally[r.status] || 0) + 1;
    report.write(JSON.stringify({ ...r, url: s.url, at: new Date().toISOString() }) + '\n');
    log(`[${done}/${sites.length}] ${r.status.padEnd(17)} ${s.name}${r.error ? '  — ' + r.error : ''}`);
    await sleep(1000); // be polite between sites
  })));
  await browser.close();
  report.end();
  log('Done', tally);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
