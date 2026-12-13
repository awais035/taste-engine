// sRGB <-> OKLab / OKLCH helpers and palette clustering.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

export function rgbToOklab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function rgbToOklch(rgb) {
  const [L, a, b] = rgbToOklab(rgb);
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: +L.toFixed(3), c: +C.toFixed(3), h: C < 0.008 ? null : Math.round(h) };
}

export const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const oklabDist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

// Greedy weighted clustering in OKLab space
export function cluster(samples, threshold = 0.06) {
  const clusters = [];
  for (const { rgb, weight } of samples.sort((a, b) => b.weight - a.weight)) {
    const lab = rgbToOklab(rgb);
    const hit = clusters.find((c) => oklabDist(c.lab, lab) < threshold);
    if (hit) hit.weight += weight;
    else clusters.push({ rgb, lab, weight });
  }
  const total = clusters.reduce((s, c) => s + c.weight, 0) || 1;
  return clusters.map((c) => ({ hex: hex(c.rgb), rgb: c.rgb, ...rgbToOklch(c.rgb), share: +(c.weight / total).toFixed(3) }))
    .sort((a, b) => b.share - a.share);
}

// Warm hues in OKLCH: roughly reds/oranges/yellows (h 0-110) and magenta-reds (h > 330)
export function hueWarmth(h) {
  if (h === null || h === undefined) return 0;
  if (h <= 110 || h >= 330) return 1;
  if (h >= 160 && h <= 300) return -1;
  return 0;
}
