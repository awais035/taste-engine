#!/usr/bin/env node
// Preview of the recipe engine: turn words into a feeling, search the WHOLE library
// (every category) and assemble one design recipe from pieces of different sites.
// Usage: node src/query.mjs "late-night ramen bar, bold, warm, playful" [--seed 3] [--library ../library]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AXES } from './atomize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Words -> target values on feeling axes. Extend freely; this becomes an LLM step later.
export const LEXICON = {
  bold: { scale: 0.9, contrast: 0.9 }, confident: { scale: 0.8, contrast: 0.8 },
  calm: { motion: 0.2, density: 0.3, colorfulness: 0.25 }, quiet: { motion: 0.15, scale: 0.35, density: 0.25 },
  luxury: { formality: 0.85, density: 0.2, colorfulness: 0.2, scale: 0.6 }, premium: { formality: 0.8, density: 0.25, colorfulness: 0.2 }, elegant: { formality: 0.85, softness: 0.3, density: 0.25 },
  playful: { playfulness: 0.9, softness: 0.7, colorfulness: 0.75 }, fun: { playfulness: 0.9, colorfulness: 0.8 },
  minimal: { density: 0.2, colorfulness: 0.12, softness: 0.3 }, clean: { density: 0.25, colorfulness: 0.2, asymmetry: 0.2 },
  dark: { darkness: 0.9 }, night: { darkness: 0.92 }, 'late-night': { darkness: 0.92 }, moody: { darkness: 0.8, contrast: 0.6 },
  light: { darkness: 0.08 }, bright: { darkness: 0.05, colorfulness: 0.6 }, airy: { darkness: 0.05, density: 0.15 },
  warm: { warmth: 0.85 }, cozy: { warmth: 0.85, softness: 0.6, motion: 0.3 }, cool: { warmth: 0.2 },
  tech: { warmth: 0.25, motion: 0.65, formality: 0.4 }, futuristic: { warmth: 0.2, motion: 0.85, darkness: 0.75 },
  editorial: { formality: 0.7, scale: 0.7, density: 0.5 }, magazine: { formality: 0.6, scale: 0.7, density: 0.55 },
  gritty: { softness: 0.05, contrast: 0.95, asymmetry: 0.6 }, raw: { softness: 0.05, contrast: 0.9 }, brutalist: { softness: 0, contrast: 1, asymmetry: 0.7, density: 0.7 },
  energetic: { motion: 0.9, colorfulness: 0.8, scale: 0.85 }, loud: { scale: 0.95, colorfulness: 0.85, contrast: 0.9 }, vibrant: { colorfulness: 0.9 },
  friendly: { softness: 0.8, playfulness: 0.6 }, soft: { softness: 0.85, contrast: 0.5 },
  experimental: { asymmetry: 0.8, motion: 0.8, scale: 0.8 }, creative: { asymmetry: 0.6, playfulness: 0.6, motion: 0.6 },
  corporate: { formality: 0.6, asymmetry: 0.1, playfulness: 0.15, motion: 0.3 }, trustworthy: { formality: 0.6, playfulness: 0.2, contrast: 0.7 }, professional: { formality: 0.65, asymmetry: 0.15 },
  cinematic: { darkness: 0.7, motion: 0.8, scale: 0.7 }, immersive: { motion: 0.9, darkness: 0.6 },
  organic: { warmth: 0.7, softness: 0.6, colorfulness: 0.4 }, natural: { warmth: 0.65, colorfulness: 0.35 },
  retro: { warmth: 0.75, formality: 0.45, colorfulness: 0.55 }, vintage: { warmth: 0.75, formality: 0.55 },
  dense: { density: 0.85 }, informative: { density: 0.75, formality: 0.5 }, spacious: { density: 0.12 },
};

export function feelingFromText(text) {
  const words = text.toLowerCase().match(/[a-z-]+/g) || [];
  const acc = {}; const n = {}; const matched = [];
  for (const w of words) {
    const e = LEXICON[w]; if (!e) continue;
    matched.push(w);
    for (const [k, v] of Object.entries(e)) { acc[k] = (acc[k] || 0) + v; n[k] = (n[k] || 0) + 1; }
  }
  return { target: Object.fromEntries(Object.keys(acc).map((k) => [k, +(acc[k] / n[k]).toFixed(2)])), matched };
}

const score = (feel, target, weight) => {
  const keys = Object.keys(target); if (!keys.length) return weight;
  const d = Math.sqrt(keys.reduce((s, k) => s + (feel[k] - target[k]) ** 2, 0) / keys.length);
  return (1 - d) * (0.7 + 0.3 * weight);
};

// Seeded shuffle so two users with the same words still get different (but good) mixes
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

export function recipe(text, { libraryDir, seed = Date.now() % 100000, alternates = 2 } = {}) {
  const pieces = fs.readFileSync(path.join(libraryDir, 'pieces.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const { target, matched } = feelingFromText(text);
  const rand = rng(seed);
  const usedSites = new Set();
  const pick = (filter, label) => {
    const ranked = pieces.filter(filter).map((p) => ({ p, s: score(p.feel, target, p.weight) + rand() * 0.04 })).sort((a, b) => b.s - a.s);
    // diversity: prefer a site we have not used yet, but only if it fits almost as well as the best
    const best = ranked[0];
    const chosen = ranked.slice(0, 8).find((r) => !usedSites.has(r.p.site) && r.s >= best?.s - 0.06) || best;
    if (!chosen) return null;
    usedSites.add(chosen.p.site);
    return { slot: label, from: chosen.p.site, sourceCategory: chosen.p.sourceCategory, fit: +chosen.s.toFixed(3), attrs: chosen.p.attrs, alternates: ranked.filter((r) => r !== chosen).slice(0, alternates).map((r) => ({ from: r.p.site, fit: +r.s.toFixed(3) })) };
  };
  const slots = [
    pick((p) => p.kind === 'type', 'typography'),
    pick((p) => p.kind === 'color', 'color'),
    pick((p) => p.kind === 'layout' && p.attrs.role === 'hero', 'hero-layout'),
    pick((p) => p.kind === 'layout' && p.attrs.role === 'section', 'section-layout'),
    pick((p) => p.kind === 'motion', 'motion'),
    pick((p) => p.kind === 'detail', 'details'),
    pick((p) => p.kind === 'composition', 'composition'),
  ].filter(Boolean);
  return { request: text, understood: matched, feeling: target, seed, recipe: slots };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const get = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
  const text = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--')).join(' ');
  if (!text) { console.log('Usage: node src/query.mjs "bold warm late-night playful" [--seed 7]'); process.exit(1); }
  const libraryDir = path.resolve(get('library', path.join(__dirname, '..', '..', 'library')));
  console.log(JSON.stringify(recipe(text, { libraryDir, seed: Number(get('seed', Date.now() % 100000)) }), null, 2));
}
