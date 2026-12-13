#!/usr/bin/env node
// Converts the extractor's library (sites.json + pieces.jsonl) into one compact file the Worker bundles.
// Usage: node scripts/prepare-library.mjs <library folder> [out file]
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve(process.argv[2] || '../library');
const out = path.resolve(process.argv[3] || 'data/library.json');
const sites = JSON.parse(fs.readFileSync(path.join(src, 'sites.json'), 'utf8'));
const pieces = fs.readFileSync(path.join(src, 'pieces.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

const r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const slimFeel = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, r2(v)]));
const slimAttrs = (kind, a) => {
  if (kind === 'color') return { mode: a.mode, strategy: a.strategy, base: a.base, ink: a.ink, accent: a.accent ? { hex: a.accent.hex, c: r2(a.accent.c), h: a.accent.h, share: r2(a.accent.share) } : null, palette: (a.palette || []).slice(0, 6).map((p) => ({ hex: p.hex, c: r2(p.c), h: p.h, share: r2(p.share) })), contrast: a.contrast, gradients: a.gradients, baseL: r2(a.baseOklch?.l), textOnMedia: a.textOnMedia };
  return a;
};

const fontUsage = {};
for (const p of pieces) if (p.kind === 'type' && p.attrs.displayFamily) fontUsage[p.attrs.displayFamily] = (fontUsage[p.attrs.displayFamily] || 0) + 1;

const lib = {
  builtAt: new Date().toISOString(),
  sites: Object.fromEntries(sites.filter((s) => !s.excluded).map((s) => [s.id, { name: s.name, url: s.url, award: s.award, cat: s.sourceCategory, tags: s.tags, w: r2(s.weight) }])),
  pieces: pieces.map((p) => ({ id: p.id, site: p.site, kind: p.kind, a: slimAttrs(p.kind, p.attrs), f: slimFeel(p.feel), w: r2(p.weight) })),
  fontUsage,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(lib));
console.log(`Library: ${Object.keys(lib.sites).length} sites, ${lib.pieces.length} pieces -> ${out} (${(fs.statSync(out).size / 1e6).toFixed(2)} MB)`);
