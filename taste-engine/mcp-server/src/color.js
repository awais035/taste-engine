// OKLCH color math: conversions, WCAG contrast and design-token generation.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const gam = (c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, v)) * 255); };

export const hexToRgb = (hex) => { const h = hex.replace('#', ''); const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
export const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

export function rgbToOklch(rgb) {
  const [R, G, B] = rgb.map(lin);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let h = (Math.atan2(b, a) * 180) / Math.PI; if (h < 0) h += 360;
  return { l: L, c: Math.hypot(a, b), h };
}

export function oklchToRgb({ l, c, h }) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    gam(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    gam(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    gam(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

export const oklchHex = (o) => rgbToHex(oklchToRgb(o));
export const hexOklch = (hex) => rgbToOklch(hexToRgb(hex));
export const cssOklch = ({ l, c, h }) => `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${Math.round(h || 0)})`;

export function contrastRatio(hexA, hexB) {
  const Y = (hex) => { const [r, g, b] = hexToRgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [Y(hexA), Y(hexB)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

// Move a color's lightness until it reaches a target contrast against a background
export function ensureContrast(fgHex, bgHex, target) {
  let o = hexOklch(fgHex); const bgL = hexOklch(bgHex).l;
  const dir = bgL > 0.5 ? -1 : 1;
  for (let i = 0; i < 60 && contrastRatio(oklchHex(o), bgHex) < target; i++) o = { ...o, l: Math.max(0, Math.min(1, o.l + dir * 0.015)) };
  return oklchHex(o);
}

// Warm or cool hue families in OKLCH degrees
export const isWarmHue = (h) => h <= 110 || h >= 330;
export const isCoolHue = (h) => h >= 160 && h <= 300;

/**
 * Build a full color token set from a source palette, nudged toward the requested feeling.
 * source: { base, ink, accent } hex strings (accent may be null)
 * feel: target axes (darkness, warmth, colorfulness, contrast) 0..1, any may be missing
 */
export function buildColorTokens(source, feel = {}) {
  let base = hexOklch(source.base);
  let ink = hexOklch(source.ink);
  let accent = source.accent ? hexOklch(source.accent) : null;

  // Feeling nudges: keep the source's character, adjust temperature of near-neutrals
  if (feel.warmth !== undefined && base.c < 0.03) {
    const tint = Math.abs(feel.warmth - 0.5) * 0.04;
    if (feel.warmth > 0.6) base = { ...base, c: Math.max(base.c, tint), h: 75 };
    if (feel.warmth < 0.4) base = { ...base, c: Math.max(base.c, tint * 0.8), h: 250 };
  }
  if (accent && feel.colorfulness !== undefined && feel.colorfulness < 0.3 && accent.c > 0.15) {
    // quiet requests keep the reference accent's hue but lower its intensity
    accent = { ...accent, c: 0.06 + feel.colorfulness * 0.25 };
  }
  if (!accent) {
    // quiet requests get a restrained accent derived from the ink/base
    const h = feel.warmth !== undefined ? (feel.warmth > 0.55 ? 45 : feel.warmth < 0.45 ? 240 : base.h) : base.h;
    accent = { l: base.l > 0.5 ? 0.55 : 0.75, c: feel.colorfulness !== undefined ? 0.04 + feel.colorfulness * 0.16 : 0.12, h };
  }

  const dark = base.l < 0.5;
  const baseHex = oklchHex(base);
  const inkHex = ensureContrast(oklchHex(ink), baseHex, feel.contrast !== undefined && feel.contrast < 0.5 ? 7 : 12);
  const surface = oklchHex({ ...base, l: base.l + (dark ? 0.05 : -0.035) });
  const surface2 = oklchHex({ ...base, l: base.l + (dark ? 0.1 : -0.07) });
  const muted = ensureContrast(oklchHex({ ...hexOklch(inkHex), l: dark ? 0.72 : 0.45 }), baseHex, 4.6);
  const line = oklchHex({ ...base, l: base.l + (dark ? 0.14 : -0.12), c: base.c * 0.8 });
  const accentHex = oklchHex(accent);
  const onAccent = contrastRatio('#ffffff', accentHex) >= contrastRatio('#111111', accentHex) ? '#ffffff' : '#111111';
  const accentText = ensureContrast(accentHex, baseHex, 4.5);

  return {
    mode: dark ? 'dark' : 'light',
    tokens: { bg: baseHex, surface, 'surface-2': surface2, ink: inkHex, muted, line, accent: accentHex, 'on-accent': onAccent, 'accent-text': accentText },
    contrast: { inkOnBg: +contrastRatio(inkHex, baseHex).toFixed(1), mutedOnBg: +contrastRatio(muted, baseHex).toFixed(1), accentTextOnBg: +contrastRatio(accentText, baseHex).toFixed(1) },
  };
}
