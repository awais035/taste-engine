#!/usr/bin/env node
// Step 3: atomize every captured site and write the taste library.
// Usage: node src/build-library.mjs [--data ../data] [--out ../library]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomize, AXES } from './atomize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const DATA = path.resolve(arg('data', path.join(__dirname, '..', '..', 'data')));
const OUT = path.resolve(arg('out', path.join(__dirname, '..', '..', 'library')));

const dirs = fs.existsSync(path.join(DATA, 'sites')) ? fs.readdirSync(path.join(DATA, 'sites')) : [];
const sites = []; const pieces = []; const errors = []; const excluded = [];
for (const slug of dirs) {
  const f = path.join(DATA, 'sites', slug, 'dna.json');
  if (!fs.existsSync(f)) continue;
  try {
    const record = JSON.parse(fs.readFileSync(f, 'utf8'));
    record.slug = slug;
    const out = atomize(record);
    out.site.screens = ['hero-desktop.jpg', 'full-desktop.jpg', 'hero-mobile.jpg'].filter((s) => fs.existsSync(path.join(DATA, 'sites', slug, s))).map((s) => `sites/${slug}/${s}`);
    if (out.site.excluded) { excluded.push({ slug, quality: out.site.quality }); continue; }
    sites.push(out.site); pieces.push(...out.pieces);
  } catch (e) { errors.push({ slug, error: String(e.message || e) }); }
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'sites.json'), JSON.stringify(sites, null, 2));
fs.writeFileSync(path.join(OUT, 'pieces.jsonl'), pieces.map((p) => JSON.stringify(p)).join('\n') + '\n');

// Stats: how the library is spread across each feeling axis and piece kind
const kinds = {}; for (const p of pieces) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
const axisStats = Object.fromEntries(AXES.map((a) => {
  const v = sites.map((s) => s.feel[a]).sort((x, y) => x - y);
  return [a, v.length ? { min: v[0], median: v[Math.floor(v.length / 2)], max: v[v.length - 1] } : null];
}));
const tagCounts = {}; for (const s of sites) for (const t of s.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
const stats = { builtAt: new Date().toISOString(), sites: sites.length, pieces: pieces.length, kinds, axisStats, tags: Object.fromEntries(Object.entries(tagCounts).sort((a, b) => b[1] - a[1])), excluded, errors };
fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 2));
console.log(`Library: ${sites.length} sites, ${pieces.length} pieces ->`, OUT);
console.log('Pieces by kind:', kinds);
if (excluded.length) console.log(`Excluded ${excluded.length} sites with nothing reliable to learn from`);
if (errors.length) console.log('Errors:', errors);
