// Step 2: turn one site's raw DNA into tagged taste pieces.
// A piece is a reusable design idea (type system, color logic, layout move, motion, details,
// composition) with feeling scores, so the recipe engine can mix pieces from different sites.
import { cluster, rgbToOklch, rgbToOklab, oklabDist, hueWarmth } from './color.mjs';

export const AXES = ['darkness', 'contrast', 'colorfulness', 'warmth', 'density', 'scale', 'softness', 'motion', 'asymmetry', 'formality', 'playfulness'];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round(v * 100) / 100;

const SERIF = /serif|garamond|caslon|times|georgia|playfair|didot|bodoni|freight|tiempos|canela|ogg|sectra|roslindale|recoleta|fraunces|cormorant|lora|merriweather|baskerville|domaine|gambetta|newsreader|editorial|lyon|chronicle|reckless|saol|signifier|portrait|noe|rader|gloock|young serif|cardo|libre caslon|spectral|eb garamond|crimson|alegreya|bitter/i;
const MONO = /mono|code|courier|consol|menlo|plex mono|space mono|fragment|geist mono|jetbrains|fira code|sf mono/i;
const DISPLAY = /condensed|compressed|extended|expanded|wide|narrow|black|ultra|display|grotesk|heavy|fat|stencil|poster/i;

export const AWARD_WEIGHT = (award) => {
  const a = (award || '').toLowerCase();
  if (a.includes('month') || a.includes('year')) return 1.0;
  if (a.includes('sotd') && a.includes('developer')) return 0.9;
  if (a.includes('sotd') || a.includes('site of the day')) return 0.85;
  if (a.includes('honors')) return 0.7;
  if (a.includes('honorable')) return 0.6;
  return 0.45;
};

export function classifyFamily(fam) {
  if (!fam) return { family: null, style: 'sans', display: false };
  const name = fam.family || '';
  const style = MONO.test(name) || fam.generic === 'monospace' ? 'mono'
    : SERIF.test(name) && !/sans/i.test(name) ? 'serif'
    : fam.generic === 'serif' ? 'serif'
    : 'sans';
  return { family: name, style, display: DISPLAY.test(name) };
}

function colorPiece(dna) {
  const { colors } = dna;
  // Area view: which background colors cover the page
  const pageBase = colors.pageBackgroundExplicit === false ? 1 : 3;
  const bgSamples = [{ rgb: colors.pageBackground, weight: Math.sqrt(colors.docArea) * pageBase }]
    .concat(colors.backgrounds.map(([rgb, area]) => ({ rgb, weight: Math.sqrt(area) })));
  const bg = cluster(bgSamples, 0.05);
  const ink = cluster(colors.text.map(([rgb, w]) => ({ rgb, weight: w })), 0.06);

  // Reader view: what the text actually sits on. Text on images/video, or text that would be
  // unreadable on its measured backdrop, is assumed to sit on the opposite lightness.
  const pairs = (colors.textOnBackdrop || []).map(([t, b, chars]) => {
    const tl = rgbToOklch(t).l;
    let bl = b === 'media' ? null : rgbToOklch(b).l;
    let media = b === 'media';
    if (bl !== null && Math.abs(tl - bl) < 0.2) { bl = null; media = true; }
    if (bl === null) bl = tl > 0.55 ? 0.15 : 0.92;
    return { t, b: media ? null : b, tl, bl, chars };
  });
  const totalChars = pairs.reduce((s, p) => s + p.chars, 0) || 1;
  const seenBgL = pairs.length ? pairs.reduce((s, p) => s + p.bl * p.chars, 0) / totalChars : null;
  const readerContrast = pairs.length ? pairs.reduce((s, p) => s + Math.abs(p.tl - p.bl) * p.chars, 0) / totalChars : null;
  const mediaShare = pairs.length ? pairs.filter((p) => !p.b).reduce((s, p) => s + p.chars, 0) / totalChars : 0;
  // Base = the backdrop most text sits on; ink = the most common text color on it
  const backdrops = cluster(pairs.filter((p) => p.b).map((p) => ({ rgb: p.b, weight: p.chars })), 0.05);
  let base = backdrops[0] || bg[0] || { l: 1, c: 0, h: null, hex: '#ffffff' };
  if (!backdrops.length && seenBgL !== null && seenBgL < 0.4) base = { l: seenBgL, c: 0, h: null, hex: '#111111', assumed: true };
  const baseLab = base.rgb ? rgbToOklab(base.rgb) : null;
  const inkOnBase = baseLab ? cluster(pairs.filter((p) => p.b && oklabDist(rgbToOklab(p.b), baseLab) < 0.05).map((p) => ({ rgb: p.t, weight: p.chars })), 0.06) : [];
  const text = inkOnBase[0] || ink[0] || { l: base.l > 0.5 ? 0.15 : 0.95, c: 0, h: null, hex: '#111111' };

  const everything = [...bg.map((c) => ({ ...c, share: c.share * 0.75 })), ...ink.map((c) => ({ ...c, share: c.share * 0.25 }))];
  const chromatic = everything.filter((c) => c.c > 0.06);
  const accent = chromatic.filter((c) => c.hex !== base.hex).sort((a, b) => b.c * Math.sqrt(b.share) - a.c * Math.sqrt(a.share))[0] || null;
  const avgChroma = everything.reduce((s, c) => s + c.c * c.share, 0) / (everything.reduce((s, c) => s + c.share, 0) || 1);
  // Warmth is weighted by how much color there is: a black site with one orange button is only slightly warm.
  const warmVotes = everything.reduce((s, c) => s + hueWarmth(c.h) * c.share * c.c, 0);
  const warmTotal = Math.max(0.02, everything.reduce((s, c) => s + c.share * c.c, 0));
  const paletteSize = everything.filter((c) => c.share > 0.015).length;
  const contrast = readerContrast ?? Math.abs(base.l - text.l);
  const lightness = seenBgL !== null ? 0.65 * seenBgL + 0.35 * base.l : base.l;
  const strategy = accent && accent.c > 0.12 && accent.share < 0.15 && avgChroma < 0.06 ? 'neutral-plus-accent'
    : avgChroma < 0.02 ? 'monochrome'
    : chromatic.length >= 3 ? 'multicolor'
    : 'tinted';
  return {
    attrs: {
      mode: lightness < 0.4 ? 'dark' : lightness > 0.8 ? 'light' : 'mid',
      strategy,
      base: base.hex, baseOklch: { l: base.l, c: base.c, h: base.h }, baseAssumed: !!base.assumed,
      ink: text.hex,
      accent: accent ? { hex: accent.hex, l: accent.l, c: accent.c, h: accent.h, share: accent.share } : null,
      palette: everything.filter((c) => c.share > 0.01).slice(0, 8).map((c) => ({ hex: c.hex, l: c.l, c: c.c, h: c.h, share: r2(c.share) })),
      contrast: r2(contrast), paletteSize, gradients: colors.gradientCount > 3,
      textOnMedia: r2(mediaShare),
    },
    signals: { darkness: 1 - lightness, contrast, colorfulness: clamp(avgChroma / 0.12), warmth: 0.5 + 0.5 * clamp(warmVotes / warmTotal, -1, 1) },
  };
}

function typePiece(dna) {
  const t = dna.typography;
  const display = classifyFamily(t.headingFamilies[0]);
  const text = classifyFamily(t.bodyFamilies[0]);
  const pairing = !display.family || display.family === text.family ? 'single-family' : `${display.style}-on-${text.style}`;
  const vw = t.displaySizeVw || 0;
  return {
    attrs: {
      displayFamily: display.family, displayStyle: display.style, displayIsCharacterful: display.display,
      textFamily: text.family, textStyle: text.style, pairing,
      scaleRatio: t.scaleRatio, displaySizeVw: vw, displayToBody: t.displayToBody, bodySize: t.bodySize,
      displayWeight: t.displayWeight, displayTrackingEm: t.displayTrackingEm, displayLineHeight: t.displayLineHeight,
      displayUppercase: t.displayUpper, italicAccents: t.italicHeadingShare > 0.15 || t.displayItalic,
      uppercaseLabels: t.uppercaseLabelShare > 0.3, bodyLineHeight: t.bodyLineHeight,
      sizeSteps: t.sizes.length,
    },
    signals: {
      scale: clamp((vw - 3) / 11),
      formality: (display.style === 'serif' ? 0.45 : display.style === 'mono' ? 0.2 : 0.25) + (t.displayTrackingEm > 0.02 ? 0.15 : 0) + (t.uppercaseLabelShare > 0.3 ? 0.1 : 0) + (t.displayWeight <= 400 ? 0.15 : 0),
      typePlay: (t.displayItalic ? 0.3 : 0) + (display.display ? 0.3 : 0) + (t.displayWeight >= 800 ? 0.2 : 0),
    },
  };
}

function layoutPieces(dna) {
  const vw = dna.viewport.w;
  const kindOf = (s) => {
    if (s.mediaShare > 0.6 && (s.fullBleed || s.bgImage || s.videos || s.canvases)) return 'full-bleed-media';
    if (s.maxTextVw > 7 && s.mediaShare < 0.25) return 'type-statement';
    if (s.maxCols >= 3) return `grid-${Math.min(s.maxCols, 6)}`;
    if (s.maxCols === 2) return Math.abs(s.horizontalOffset) > 0.1 ? 'split-asymmetric' : 'split';
    if (s.centeredShare > 0.6) return 'centered-stack';
    if (Math.abs(s.horizontalOffset) > 0.12) return 'offset-column';
    if (s.chars > 900) return 'long-read';
    return 'stack';
  };
  const secs = dna.sections.filter((s) => s.heightVh > 0.25);
  const pieces = []; const seen = new Set();
  secs.forEach((s, i) => {
    const kind = kindOf(s);
    const role = i === 0 ? 'hero' : 'section';
    if (role !== 'hero' && seen.has(kind)) return;
    seen.add(kind);
    pieces.push({
      attrs: { role, kind, position: i, heightVh: s.heightVh, mediaShare: s.mediaShare, columns: s.maxCols, textScaleVw: s.maxTextVw, centered: s.centeredShare > 0.6, offset: s.horizontalOffset, chars: s.chars, sticky: s.sticky, media: { imgs: s.imgs, videos: s.videos, canvas: s.canvases, fullBleed: s.fullBleed > 0 || s.bgImage } },
      signals: { asymmetry: clamp(Math.abs(s.horizontalOffset) * 4 + (kind.includes('asymmetric') || kind === 'offset-column' ? 0.4 : 0)), density: clamp(s.chars / (s.heightVh * 900)) },
    });
  });
  return pieces.slice(0, 6);
}

function motionPiece(dna) {
  const m = dna.motion;
  const libs = Object.entries(m.libs).filter(([, v]) => v).map(([k]) => k);
  const reveal = m.scrollReveals?.revealShare || 0;
  const intensity = clamp(
    (m.libs.gsap || m.libs.framerMotion ? 0.2 : 0) + (m.libs.lenis || m.libs.locomotive ? 0.15 : 0) + (m.webgl || m.libs.three ? 0.25 : 0)
    + reveal * 0.5 + (m.marquee ? 0.1 : 0) + (m.customCursor || m.cursorHidden ? 0.1 : 0) + Math.min(0.15, m.runningAnimations / 100) + (m.videoCount ? 0.05 : 0));
  return {
    attrs: {
      libs, smoothScroll: m.libs.lenis || m.libs.locomotive, webgl: m.webgl || m.libs.three, scrollReveals: reveal > 0.15,
      revealShare: reveal, marquee: m.marquee > 0, customCursor: m.customCursor || m.cursorHidden, video: m.videoCount > 0,
      pageTransitions: m.libs.barba, intensity: r2(intensity),
      character: intensity < 0.2 ? 'still' : intensity < 0.45 ? 'subtle' : intensity < 0.7 ? 'expressive' : 'immersive',
    },
    signals: { motion: intensity },
  };
}

function detailPiece(dna) {
  const d = dna.details;
  const h = d.radiusHist; const total = d.boxCount || 1;
  const share = (k) => (h[k] || 0) / total;
  const roundness = share('pill') * 1 + share('25+') * 0.8 + share('13-24') * 0.6 + share('5-12') * 0.35 + share('1-4') * 0.1;
  const corners = roundness < 0.08 ? 'sharp' : roundness < 0.3 ? 'soft' : share('pill') > 0.15 ? 'pill' : 'round';
  const shadowShare = clamp(d.effects.shadows / total);
  const lines = d.borders.thin > 12 && d.borders.thin > d.effects.shadows;
  return {
    attrs: {
      corners, roundness: r2(roundness), hairlines: lines, shadows: shadowShare > 0.05, glass: d.effects.blur > 2,
      blendModes: d.effects.blend > 0, grayscaleImagery: d.effects.grayscale > 0, grain: d.grain > 0,
      gradients: dna.colors.gradientCount > 3,
    },
    signals: { softness: clamp(roundness * 1.3 + shadowShare) },
  };
}

function compositionPiece(dna) {
  const secs = dna.sections;
  const hs = secs.map((s) => s.heightVh);
  const mean = hs.reduce((a, b) => a + b, 0) / (hs.length || 1);
  const variance = hs.reduce((a, b) => a + (b - mean) ** 2, 0) / (hs.length || 1);
  let bgSwitches = 0;
  for (let i = 1; i < secs.length; i++) if (JSON.stringify(secs[i].bg) !== JSON.stringify(secs[i - 1].bg) && secs[i].bg[0] !== null) bgSwitches++;
  // Whitespace: how far text sits from the top of its section (median), falling back to CSS padding
  const insets = secs.filter((s) => s.topInset !== null && s.topInset !== undefined && s.topInset >= 0 && s.chars > 0).map((s) => s.topInset).sort((a, b) => a - b);
  const pad = insets.length ? insets[Math.floor(insets.length / 2)] : (dna.spacing.sectionPaddingMedian || 0);
  return {
    attrs: {
      sections: secs.length, pageLengthVh: dna.docHeightVh, rhythm: Math.sqrt(variance) > 0.6 ? 'varied' : 'even',
      colorBlocking: bgSwitches >= 3, sectionPadding: pad, whitespace: pad >= 120 ? 'generous' : pad >= 64 ? 'balanced' : 'tight',
      nav: dna.nav ? { position: dna.nav.position, transparent: dna.nav.transparent, links: dna.nav.links } : null,
      builder: dna.builder,
    },
    signals: {
      density: clamp(0.6 * clamp(dna.typography.totalChars / Math.max(1, dna.docHeightVh) / 700) + 0.4 * (1 - clamp(pad / 160))),
    },
  };
}

export function atomize(record) {
  const { dna, site } = record;
  const weight = AWARD_WEIGHT(site.award);
  const color = colorPiece(dna); const type = typePiece(dna); const motion = motionPiece(dna);
  const detail = detailPiece(dna); const comp = compositionPiece(dna); const layouts = layoutPieces(dna);
  const asym = layouts.length ? layouts.reduce((s, l) => s + l.signals.asymmetry, 0) / layouts.length : 0;

  // Site-level feeling vector (0..1 per axis)
  const feel = {
    darkness: color.signals.darkness,
    contrast: color.signals.contrast,
    colorfulness: color.signals.colorfulness,
    warmth: color.signals.warmth,
    density: comp.signals.density,
    scale: type.signals.scale,
    softness: detail.signals.softness,
    motion: motion.signals.motion,
    asymmetry: asym,
    formality: clamp(type.signals.formality + (1 - color.signals.colorfulness) * 0.25 - detail.signals.softness * 0.15),
    playfulness: clamp(color.signals.colorfulness * 0.35 + detail.signals.softness * 0.3 + type.signals.typePlay * 0.5 + motion.signals.motion * 0.15),
  };
  for (const k of AXES) feel[k] = r2(clamp(feel[k]));

  const siteId = record.slug;
  // Quality gate: pages captured mid-preloader, blank or canvas-only have nothing reliable to teach
  const quality = [];
  if (dna.typography.totalChars < 30) quality.push('almost-no-text');
  if (!layouts.length) quality.push('no-sections');
  if (!type.attrs.displayFamily) quality.push('no-fonts');
  const excluded = dna.typography.totalChars < 30 && !layouts.length;
  const tags = deriveTags(feel, color.attrs, type.attrs, motion.attrs, detail.attrs, comp.attrs);
  const mk = (kind, p, i = '') => ({ id: `${siteId}:${kind}${i !== '' ? ':' + i : ''}`, site: siteId, kind, attrs: p.attrs, feel, weight, sourceCategory: site.sourceCategory });
  if (excluded) return { site: { id: siteId, name: site.name, url: site.url, excluded: true, quality }, pieces: [] };
  const pieces = [
    ...(type.attrs.displayFamily ? [mk('type', type)] : []), mk('color', color), mk('motion', motion), mk('detail', detail), mk('composition', comp),
    ...layouts.map((l, i) => ({ ...mk('layout', l, i), feel: { ...feel, asymmetry: r2(l.signals.asymmetry), density: r2((feel.density + l.signals.density) / 2) } })),
  ];
  return { site: { id: siteId, name: site.name, url: site.url, award: site.award, sourceCategory: site.sourceCategory, weight, feel, tags, quality }, pieces };
}

function deriveTags(feel, color, type, motion, detail, comp) {
  const t = new Set();
  t.add(color.mode); t.add(color.strategy);
  if (feel.warmth > 0.65) t.add('warm'); if (feel.warmth < 0.35) t.add('cool');
  if (feel.contrast > 0.8) t.add('high-contrast');
  if (type.displayStyle === 'serif') t.add('serif-display'); if (type.displayStyle === 'mono') t.add('mono');
  if (type.displaySizeVw > 9) t.add('oversized-type'); if (type.displayUppercase) t.add('uppercase-display');
  if (type.italicAccents) t.add('italic-accents'); if (type.uppercaseLabels) t.add('uppercase-labels');
  if (type.displayIsCharacterful) t.add('characterful-type');
  t.add(`motion-${motion.character}`);
  if (motion.webgl) t.add('webgl'); if (motion.smoothScroll) t.add('smooth-scroll'); if (motion.marquee) t.add('marquee');
  if (motion.customCursor) t.add('custom-cursor'); if (motion.scrollReveals) t.add('scroll-reveals');
  t.add(`corners-${detail.corners}`);
  if (detail.hairlines) t.add('hairlines'); if (detail.grain) t.add('grain'); if (detail.glass) t.add('glass');
  if (detail.grayscaleImagery) t.add('grayscale-imagery'); if (detail.gradients) t.add('gradients');
  t.add(`whitespace-${comp.whitespace}`); if (comp.colorBlocking) t.add('color-blocking');
  return [...t];
}
