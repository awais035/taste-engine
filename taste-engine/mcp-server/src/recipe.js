// Recipe engine: turns a feeling into one design direction, mixed from pieces of different
// reference sites. Every slot is scored on the piece's OWN design properties (a color piece by its
// colors, a type piece by its type), then picked with seeded randomness among the best fits so
// two similar requests still get different results.
import LIB from '../data/library.json' with { type: 'json' };
import { FONTS, OVERUSED, fontCss, matchFont, traitsOf } from './fonts.js';
import { buildColorTokens, cssOklch, hexOklch, isWarmHue, isCoolHue } from './color.js';

export const AXES = {
  darkness: 'how dark the page feels (0 light paper, 1 near-black)',
  contrast: 'difference between text and background (0 soft, 1 stark)',
  colorfulness: 'how much saturated color (0 monochrome, 1 vivid multicolor)',
  warmth: 'color temperature (0 cool blues/greys, 0.5 neutral, 1 warm reds/oranges/creams)',
  density: 'how much content per screen (0 airy, 1 packed)',
  scale: 'size of display type (0 modest, 1 giant headlines)',
  softness: 'corner roundness and shadows (0 sharp/flat, 1 round/soft)',
  motion: 'amount of animation (0 still, 1 immersive/WebGL)',
  asymmetry: 'layout balance (0 centered/symmetric, 1 off-grid/asymmetric)',
  formality: 'tone (0 casual, 1 refined/formal)',
  playfulness: 'personality (0 serious, 1 playful)',
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// mulberry32 with a scrambled seed: nearby seeds give unrelated sequences
const rng = (seed) => { let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const byKind = {};
for (const p of LIB.pieces) (byKind[p.kind] ||= []).push(p);
const fontCount = (name) => LIB.fontUsage[name] || 0;

// ---- Each piece's own features on the feeling axes ----
function colorWarmth(a) {
  const cols = [...(a.palette || []), ...(a.accent ? [{ ...a.accent, share: Math.max(a.accent.share, 0.05) }] : [])];
  let v = 0, t = 0;
  for (const c of cols) { const w = (c.share || 0.05) * (c.c || 0); t += w; if (c.h !== null && c.h !== undefined) v += w * (isWarmHue(c.h) ? 1 : isCoolHue(c.h) ? -1 : 0); }
  return 0.5 + 0.5 * clamp(v / Math.max(t, 0.02), -1, 1);
}
const features = {
  color: (p) => ({ darkness: p.f.darkness, colorfulness: p.f.colorfulness, warmth: colorWarmth(p.a), contrast: p.a.contrast }),
  type: (p) => ({
    scale: clamp((p.a.displaySizeVw - 3) / 11),
    formality: clamp((p.a.displayStyle === 'serif' ? 0.7 : p.a.displayStyle === 'mono' ? 0.35 : 0.4) + (p.a.displayWeight <= 400 ? 0.15 : p.a.displayWeight >= 800 ? -0.15 : 0) + (p.a.uppercaseLabels ? 0.05 : 0) - (p.a.displayIsCharacterful ? 0.1 : 0)),
    playfulness: clamp((p.a.displayIsCharacterful ? 0.4 : 0.1) + (p.a.italicAccents ? 0.2 : 0) + (p.a.displayWeight >= 800 ? 0.15 : 0)),
  }),
  layout: (p) => ({ scale: clamp((p.a.textScaleVw - 2) / 10), asymmetry: p.f.asymmetry, density: p.f.density, motion: p.f.motion }),
  motion: (p) => ({ motion: p.a.intensity, playfulness: p.f.playfulness }),
  detail: (p) => ({ softness: p.f.softness, playfulness: p.f.playfulness, formality: p.f.formality }),
  composition: (p) => ({ density: p.f.density, formality: p.f.formality }),
};

function fit(p, target) {
  const keys = Object.keys(target);
  if (!keys.length) return 0.5;
  const own = p._ft || (p._ft = features[p.kind](p));
  let sum = 0, n = 0;
  for (const k of keys) {
    const v = own[k] !== undefined ? own[k] : p.f[k];
    const weight = own[k] !== undefined ? 1 : 0.35; // site-level mood counts less than the piece's own design
    sum += weight * (v - target[k]) ** 2; n += weight;
  }
  return 1 - Math.sqrt(sum / n);
}

function pick(cands, target, { rand, used, memory, label, filter }) {
  let best = -Infinity; const scored = [];
  for (const p of cands) {
    if (filter && !filter(p)) continue;
    let s = fit(p, target) * (0.75 + 0.25 * p.w);
    if (memory[p.site]) s -= memory[p.site] * 0.04;      // recently used in other recipes
    if ((used[p.site] || 0) >= 2) s -= 0.5;              // one site fills at most two slots
    if (p.kind === 'type') {
      if (p._ov ?? (p._ov = OVERUSED.test(p.a.displayFamily || ''))) s -= 0.06;
      s -= p._fc ?? (p._fc = Math.min(0.06, fontCount(p.a.displayFamily) * 0.004)); // common fonts slightly less likely
    }
    scored.push([p, s]); if (s > best) best = s;
  }
  if (!scored.length) return null;
  // Sample among strong candidates (within 0.08 of the best), favouring higher scores
  const pool = scored.filter((x) => x[1] >= best - 0.08).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const weights = pool.map((x) => Math.exp((x[1] - best) * 25));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  let chosen = pool[0];
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { chosen = pool[i]; break; } }
  used[chosen[0].site] = (used[chosen[0].site] || 0) + 1;
  return { piece: chosen[0], fit: +chosen[1].toFixed(3), label, alternatives: pool.filter((x) => x !== chosen).slice(0, 2).map((x) => x[0].site) };
}

const SIGNATURE = [
  { tags: ['motion'], idea: 'A headline that assembles itself line by line as the page loads, then stays perfectly still.' },
  { tags: ['scale'], idea: 'One word from the brand set enormous (25–40vw) and cropped by the viewport edge, used as a recurring graphic device.' },
  { tags: ['motion'], idea: 'A pinned section where the content changes on scroll while the frame stays fixed (a menu, a process, a timeline).' },
  { tags: ['playfulness'], idea: 'A hover interaction on a list: hovering each item reveals an image that follows the cursor.' },
  { tags: ['formality'], idea: 'A numbered index (01–06) running down the margin, like a printed catalogue or a book.' },
  { tags: ['darkness'], idea: 'A light switch: one section flips the whole palette (dark to light or back) as it scrolls into view.' },
  { tags: ['density'], idea: 'A dense, information-rich table or spec sheet styled like a technical document.' },
  { tags: ['asymmetry'], idea: 'Images placed off-grid at different scales, overlapping a large type block.' },
  { tags: ['motion'], idea: 'A slow marquee band of the brand’s key phrase between two sections.' },
  { tags: ['softness'], idea: 'Cards that stack on top of each other as you scroll (sticky stacking).' },
  { tags: ['warmth'], idea: 'A handwritten or scanned element (a note, a stamp, a signature) from the brand’s real world.' },
  { tags: ['formality'], idea: 'A footer that is itself a statement: the brand name or a promise set across the full width.' },
];

export const RULES = [
  'Use only the recipe fonts and color tokens. No other font families, no stray hex colors: use the CSS variables.',
  'No purple/indigo/blue-to-pink gradients, no glassmorphism cards, no emoji as icons, no generic 3D blobs.',
  'Do not default to: centered hero + subtitle + two buttons + three feature cards. Use the recipe layout moves.',
  'Write real copy for this brand. No lorem ipsum, no "Elevate / Unlock / Seamless / Revolutionize / Welcome to".',
  'One signature moment per page, rooted in the brand. Everything else stays calm and disciplined.',
  'Type does the heavy lifting: follow the display size, tracking and line-height in the recipe.',
  'Accent color is rare: under ~10% of the page. Most of the page is bg, ink and lines.',
  'Respect prefers-reduced-motion. Animations ease out, last 0.6–1.2s, and never block reading.',
  'Every image has alt text and set dimensions. One h1 per page. Semantic sections.',
  'Mobile is designed, not squeezed: re-set the type scale and stack layouts intentionally.',
];

export function buildRecipe({ feeling = {}, keywords = [], seed, memory = {}, avoidSites = [] }) {
  seed = Number.isFinite(seed) ? seed : Math.floor(Math.random() * 1e6);
  const rand = rng(seed);
  const target = Object.fromEntries(Object.entries(feeling).filter(([k, v]) => k in AXES && typeof v === 'number').map(([k, v]) => [k, clamp(v)]));
  const used = Object.fromEntries(avoidSites.map((s) => [s, 2]));
  const ctx = { rand, used, memory };

  const type = pick(byKind.type, target, { ...ctx, label: 'typography' });
  const color = pick(byKind.color, target, { ...ctx, label: 'color' });
  const hero = pick(byKind.layout, target, { ...ctx, label: 'hero', filter: (p) => p.a.role === 'hero' });
  const sectionPicks = [];
  const seenKinds = new Set([hero?.piece.a.kind]);
  for (let i = 0; i < 3; i++) {
    const s = pick(byKind.layout, target, { ...ctx, label: 'section', filter: (p) => p.a.role === 'section' && !seenKinds.has(p.a.kind) });
    if (s) { seenKinds.add(s.piece.a.kind); sectionPicks.push(s); }
  }
  const motion = pick(byKind.motion, target, { ...ctx, label: 'motion' });
  const detail = pick(byKind.detail, target, { ...ctx, label: 'details' });
  const comp = pick(byKind.composition, target, { ...ctx, label: 'composition' });

  // ---- Typography ----
  const ta = type.piece.a;
  const displayRef = ta.displayFamily;
  const display = matchFont(displayRef, { style: ta.displayStyle, role: 'display', characterful: ta.displayIsCharacterful || (target.playfulness ?? 0) > 0.6 }, seed).font;
  const textStyle = ta.textStyle === 'serif' && ta.displayStyle === 'serif' ? 'serif' : ta.textStyle === 'mono' ? 'mono' : (ta.displayStyle === 'serif' && (target.formality ?? 0.5) > 0.7 ? 'serif' : 'sans');
  const text = ta.pairing === 'single-family' && display.tags.includes('text') ? display : matchFont(ta.textFamily, { style: textStyle, role: 'text', avoid: [display.name] }, seed + 7).font;
  const labelFont = ta.uppercaseLabels && (target.formality ?? 0.5) < 0.8 ? matchFont('mono', { style: 'mono', role: 'text' }, seed + 3).font : null;
  const vw = clamp(clamp(ta.displaySizeVw || 6, 3.5, 16) * (target.scale !== undefined ? 0.75 + target.scale * 0.5 : 1), 3.5, 15);
  const ratio = clamp(ta.scaleRatio || 1.333, 1.2, 1.6);
  const body = clamp(ta.bodySize || 17, 16, 20);
  const typography = {
    display: { family: display.name, css: fontCss(display), weights: display.weights, character: `${display.style}, ${display.width}, ${display.tags.join(', ')}` },
    text: { family: text.name, css: fontCss(text), weights: text.weights },
    ...(labelFont ? { labels: { family: labelFont.name, css: fontCss(labelFont), use: 'small uppercase labels, numbers, metadata' } } : {}),
    reference: { font: displayRef, from: type.piece.site, note: 'reference only: the free font above carries the same character' },
    scale: {
      display: `clamp(${Math.max(34, Math.round(vw * 4.3))}px, ${vw.toFixed(1)}vw, ${Math.round(vw * 14.4)}px)`,
      h2: `clamp(${Math.max(30, Math.round(body * ratio ** 3))}px, ${(vw * 0.42).toFixed(1)}vw, ${Math.max(Math.round(body * ratio ** 5), Math.round(vw * 0.42 * 14.4))}px)`, // max follows the vw size so headings are never capped tiny
      h3: `${Math.round(body * ratio * ratio)}px`,
      body: `${body}px`, small: `${Math.round(body / ratio + 1)}px`, ratio: +ratio.toFixed(3),
    },
    display_weight: ta.displayWeight >= 700 ? Math.min(900, ta.displayWeight) : ta.displayWeight <= 300 ? 300 : 400,
    display_tracking: `${(ta.displayTrackingEm ?? -0.02).toFixed(3)}em`,
    display_line_height: ta.displayLineHeight ? clamp(ta.displayLineHeight, 0.82, 1.2).toFixed(2) : vw > 8 ? '0.9' : '1.05',
    body_line_height: (ta.bodyLineHeight ? clamp(ta.bodyLineHeight, 1.35, 1.75) : 1.55).toFixed(2),
    uppercase_display: !!ta.displayUppercase, italic_accents: !!ta.italicAccents, uppercase_labels: !!ta.uppercaseLabels,
  };

  // ---- Color ----
  const ca = color.piece.a;
  const colorTokens = buildColorTokens({ base: ca.base, ink: ca.ink, accent: ca.accent?.hex }, target);
  const colorOut = { ...colorTokens, strategy: ca.strategy, from: color.piece.site, usage: ca.strategy === 'multicolor' ? 'Use the palette in bold blocks: whole sections in surface/accent colors, never small scattered accents.' : 'Mostly bg + ink + hairlines. Accent only for one or two key moments (a word, a link state, one block).' };

  // ---- Space, shape, details ----
  const da = detail.piece.a; const pa = comp.piece.a;
  const padding = pa.whitespace === 'generous' ? 'clamp(96px, 14vh, 200px)' : pa.whitespace === 'balanced' ? 'clamp(72px, 10vh, 140px)' : 'clamp(48px, 7vh, 96px)';
  const radius = { sharp: '0px', soft: '6px', round: '16px', pill: '999px' }[da.corners] || '4px';
  const details = {
    corners: da.corners, radius, hairlines: da.hairlines, shadows: da.shadows && (target.softness ?? 0.5) > 0.4, grain: da.grain, glass: false,
    image_treatment: da.grayscaleImagery ? 'grayscale or duotone imagery' : da.blendModes ? 'images with blend modes over color' : 'full-color, art-directed crops',
    from: detail.piece.site,
  };
  const spacing = { section_padding: padding, gutter: 'clamp(20px, 4vw, 64px)', max_width: (target.density ?? 0.5) > 0.6 ? '1440px' : '1280px', grid: '12 columns', rhythm: pa.rhythm, nav: pa.nav ? `${pa.nav.position === 'fixed' || pa.nav.position === 'sticky' ? 'fixed' : 'static'}${pa.nav.transparent ? ', transparent over the hero' : ''}` : 'minimal top bar' };

  // ---- Layout ----
  const layout = {
    hero: { kind: hero.piece.a.kind, height: hero.piece.a.heightVh >= 0.9 ? '100svh' : `${Math.round(hero.piece.a.heightVh * 100)}svh`, text_scale: 'display', from: hero.piece.site },
    section_moves: sectionPicks.map((s) => ({ kind: s.piece.a.kind, from: s.piece.site })),
    page_length: `${Math.round(clamp(pa.pageLengthVh || 5, 3, 9))} screens`,
    note: 'Use get_pattern(kind) for build instructions of each move. Combine them with the content this brand needs.',
  };

  // ---- Motion ----
  const ma = motion.piece.a;
  const techniques = [];
  if (ma.smoothScroll) techniques.push('smooth-scroll');
  if (ma.scrollReveals || ma.intensity > 0.2) techniques.push('reveal-lines', 'fade-up');
  if (ma.marquee) techniques.push('marquee');
  if (ma.customCursor) techniques.push('custom-cursor');
  if (ma.intensity > 0.45) techniques.push('image-parallax');
  if (ma.pageTransitions) techniques.push('page-intro');
  if (ma.webgl) techniques.push('webgl-optional');
  const motionOut = { character: ma.character, intensity: ma.intensity, techniques: [...new Set(techniques)], from: motion.piece.site, note: ma.character === 'still' ? 'Almost no motion: rely on type and layout. At most a gentle fade on load.' : 'Use get_motion(name) for tested code. Keep durations 0.6–1.2s with ease-out.' };

  // ---- Signature moment ideas (seeded) ----
  const topAxes = Object.entries(target).sort((a, b) => Math.abs(b[1] - 0.5) - Math.abs(a[1] - 0.5)).map(([k]) => k).slice(0, 3);
  const ideas = SIGNATURE.filter((s) => s.tags.some((t) => topAxes.includes(t)));
  const pool = (ideas.length >= 3 ? ideas : SIGNATURE).slice();
  const signature = [];
  while (signature.length < 3 && pool.length) signature.push(pool.splice(Math.floor(rand() * pool.length), 1)[0].idea);

  const fontsLinks = [...new Set([typography.display.css, typography.text.css, typography.labels?.css].filter(Boolean))];
  const t = colorOut.tokens;
  const css = `/* Taste Engine recipe ${seed} */
:root {
  --bg: ${t.bg}; --surface: ${t.surface}; --surface-2: ${t['surface-2']};
  --ink: ${t.ink}; --muted: ${t.muted}; --line: ${t.line};
  --accent: ${t.accent}; --on-accent: ${t['on-accent']}; --accent-text: ${t['accent-text']};
  --font-display: '${typography.display.family}', ${display.style === 'serif' ? 'Georgia, serif' : display.style === 'mono' ? 'monospace' : 'system-ui, sans-serif'};
  --font-text: '${typography.text.family}', ${text.style === 'serif' ? 'Georgia, serif' : text.style === 'mono' ? 'monospace' : 'system-ui, sans-serif'};${typography.labels ? `\n  --font-label: '${typography.labels.family}', monospace;` : ''}
  --fs-display: ${typography.scale.display}; --fs-h2: ${typography.scale.h2}; --fs-h3: ${typography.scale.h3};
  --fs-body: ${typography.scale.body}; --fs-small: ${typography.scale.small};
  --lh-display: ${typography.display_line_height}; --lh-body: ${typography.body_line_height};
  --tracking-display: ${typography.display_tracking}; --weight-display: ${typography.display_weight};
  --space-section: ${spacing.section_padding}; --gutter: ${spacing.gutter}; --max: ${spacing.max_width};
  --radius: ${radius};
}`;

  const sources = [type, color, hero, ...sectionPicks, motion, detail, comp].map((x) => ({ slot: x.label, site: LIB.sites[x.piece.site]?.name || x.piece.site, url: LIB.sites[x.piece.site]?.url, category: LIB.sites[x.piece.site]?.cat, fit: x.fit }));
  return {
    recipe_id: `r${seed}`, seed, feeling: target, keywords,
    typography, color: colorOut, spacing, details, layout, motion: motionOut,
    signature_moment: { choose_one_and_adapt_to_the_brand: signature },
    rules: RULES,
    starter: { font_links: fontsLinks, css_tokens: css },
    sources,
    usedSites: [...new Set(sources.map((s) => s.site))],
    pieceSites: [type, color, hero, ...sectionPicks, motion, detail, comp].map((x) => x.piece.site),
  };
}

export const librarySummary = () => ({ sites: Object.keys(LIB.sites).length, pieces: LIB.pieces.length, builtAt: LIB.builtAt });
