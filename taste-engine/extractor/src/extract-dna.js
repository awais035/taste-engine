// Runs INSIDE the page (via page.evaluate). Must be fully self-contained.
// Collects measurements only: no copy text, no images, no code is stored.
export function extractDNA() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

  const isVisible = (el, cs) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    cs = cs || getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const absRect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  };
  const parseColor = (s) => {
    const m = s && s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    const a = p.length > 3 ? p[3] : 1;
    if (a < 0.05) return null;
    return [p[0], p[1], p[2], a];
  };
  const firstFamily = (ff) => (ff || '').split(',')[0].replace(/["']/g, '').trim();
  const genericOf = (ff) => {
    const s = (ff || '').toLowerCase();
    if (/monospace/.test(s)) return 'monospace';
    if (/(^|,)\s*serif/.test(s)) return 'serif';
    if (/sans-serif/.test(s)) return 'sans-serif';
    if (/cursive|fantasy/.test(s)) return 'display';
    return null;
  };

  const all = Array.from(document.body ? document.body.querySelectorAll('*') : []);
  const styleCache = new Map();
  const cs = (el) => { let s = styleCache.get(el); if (!s) { s = getComputedStyle(el); styleCache.set(el, s); } return s; };

  // Real page height. Many award sites scroll inside a container or move content with transforms,
  // so document.scrollHeight alone can say "one screen" for a long page.
  const docScrollH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
  let scrollRoot = null, rootScrollH = docScrollH;
  for (const el of all) {
    const s = cs(el);
    if (/(auto|scroll)/.test(s.overflowY) && el.clientHeight >= vh * 0.8 && el.scrollHeight > rootScrollH * 1.2) { scrollRoot = el; rootScrollH = el.scrollHeight; }
  }
  let maxBottom = 0;
  for (const el of all) { const r = el.getBoundingClientRect(); if (r.height > 0 && r.width > 0) maxBottom = Math.max(maxBottom, r.bottom + scrollY); }
  const docH = Math.min(40000, Math.max(docScrollH, rootScrollH, maxBottom));

  // What a piece of text actually sits on: nearest solid background, or 'media' (image/video/canvas/bg-image)
  const pageBgRaw = (() => { const p = (x) => { const m = x && x.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return (v.length > 3 ? v[3] : 1) > 0.05 ? v.slice(0, 3) : null; }; return p(getComputedStyle(document.body).backgroundColor) || p(getComputedStyle(document.documentElement).backgroundColor); })();
  const backdropOf = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = cs(n);
      if (s.backgroundImage && s.backgroundImage.includes('url(')) return 'media';
      const m = s.backgroundColor.match(/rgba?\(([^)]+)\)/);
      if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if ((v.length > 3 ? v[3] : 1) > 0.5) return v.slice(0, 3); }
    }
    return pageBgRaw || [255, 255, 255];
  };

  // ---------- TYPOGRAPHY ----------
  const textRuns = [];
  for (const el of all) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH'].includes(el.tagName)) continue;
    let chars = 0, words = 0;
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        const t = n.textContent.trim();
        if (t) { chars += t.length; words += t.split(/\s+/).length; }
      }
    }
    if (!chars) continue;
    const s = cs(el);
    if (!isVisible(el, s)) continue;
    const r = absRect(el);
    textRuns.push({
      tag: el.tagName.toLowerCase(),
      family: firstFamily(s.fontFamily),
      generic: genericOf(s.fontFamily),
      size: parseFloat(s.fontSize),
      weight: parseInt(s.fontWeight, 10) || 400,
      lineHeight: s.lineHeight === 'normal' ? null : parseFloat(s.lineHeight),
      tracking: s.letterSpacing === 'normal' ? 0 : parseFloat(s.letterSpacing),
      upper: s.textTransform === 'uppercase',
      italic: s.fontStyle === 'italic',
      align: s.textAlign,
      color: parseColor(s.color),
      backdrop: backdropOf(el),
      chars, words, y: r.y, x: r.x, w: r.w, h: r.h,
    });
  }
  // body size = size carrying the most characters
  const sizeChars = {};
  for (const t of textRuns) sizeChars[Math.round(t.size)] = (sizeChars[Math.round(t.size)] || 0) + t.chars;
  const bodySize = +Object.entries(sizeChars).sort((a, b) => b[1] - a[1])[0]?.[0] || 16;
  const isHeading = (t) => /^h[1-6]$/.test(t.tag) || t.size >= bodySize * 1.6;
  const famAgg = (runs) => {
    const m = {};
    for (const t of runs) { const k = t.family; m[k] = m[k] || { family: k, generic: t.generic, chars: 0, weights: {} }; m[k].chars += t.chars; m[k].weights[t.weight] = (m[k].weights[t.weight] || 0) + t.chars; }
    return Object.values(m).sort((a, b) => b.chars - a.chars).slice(0, 4);
  };
  const headings = textRuns.filter(isHeading);
  const bodyRuns = textRuns.filter((t) => !isHeading(t));
  const uniqSizes = [...new Set(textRuns.map((t) => Math.round(t.size)))].sort((a, b) => a - b);
  const ratios = [];
  for (let i = 1; i < uniqSizes.length; i++) { const q = uniqSizes[i] / uniqSizes[i - 1]; if (q > 1.05) ratios.push(q); }
  ratios.sort((a, b) => a - b);
  const maxHeading = headings.reduce((m, t) => (t.size > m.size ? t : m), { size: bodySize, weight: 400, tracking: 0, lineHeight: null, family: '', upper: false, italic: false });
  const smallLabels = textRuns.filter((t) => t.size <= Math.max(14, bodySize * 0.9));
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

  let loadedFonts = [];
  try { document.fonts.forEach((f) => { if (f.status === 'loaded') loadedFonts.push(f.family.replace(/["']/g, '')); }); } catch (e) {}
  loadedFonts = [...new Set(loadedFonts)];

  const typography = {
    bodySize,
    sizes: uniqSizes,
    scaleRatio: ratios.length ? round(ratios[Math.floor(ratios.length / 2)], 3) : 1,
    displaySize: maxHeading.size,
    displaySizeVw: round((maxHeading.size / vw) * 100, 2),
    displayToBody: round(maxHeading.size / bodySize, 2),
    displayWeight: maxHeading.weight,
    displayTrackingEm: round(maxHeading.tracking / maxHeading.size, 3),
    displayLineHeight: maxHeading.lineHeight ? round(maxHeading.lineHeight / maxHeading.size, 2) : null,
    displayUpper: maxHeading.upper,
    displayItalic: maxHeading.italic,
    headingFamilies: famAgg(headings),
    bodyFamilies: famAgg(bodyRuns),
    bodyLineHeight: (() => { const b = bodyRuns.filter((t) => t.lineHeight); return b.length ? round(sum(b, (t) => (t.lineHeight / t.size) * t.chars) / sum(b, (t) => t.chars), 2) : null; })(),
    uppercaseLabelShare: smallLabels.length ? round(sum(smallLabels.filter((t) => t.upper), (t) => t.chars) / Math.max(1, sum(smallLabels, (t) => t.chars)), 2) : 0,
    italicHeadingShare: headings.length ? round(headings.filter((t) => t.italic).length / headings.length, 2) : 0,
    centeredTextShare: textRuns.length ? round(sum(textRuns.filter((t) => t.align === 'center'), (t) => t.chars) / Math.max(1, sum(textRuns, (t) => t.chars)), 2) : 0,
    totalChars: sum(textRuns, (t) => t.chars),
    totalWords: sum(textRuns, (t) => t.words),
    loadedFonts: loadedFonts.slice(0, 12),
  };

  // ---------- COLOR ----------
  const bgSamples = [];
  const textColors = [];
  let gradientCount = 0;
  for (const el of all) {
    const s = cs(el);
    if (!isVisible(el, s)) continue;
    const r = absRect(el);
    const area = Math.min(r.w, vw) * Math.min(r.h, docH);
    const bg = parseColor(s.backgroundColor);
    if (bg && area > 400) bgSamples.push({ rgb: bg.slice(0, 3), area, depth: 0 });
    if (s.backgroundImage && s.backgroundImage.includes('gradient')) gradientCount++;
  }
  for (const t of textRuns) if (t.color) textColors.push({ rgb: t.color.slice(0, 3), weight: t.chars });
  const rootBg = parseColor(cs(document.body).backgroundColor) || parseColor(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
  // Element backgrounds overlap; approximate visible coverage by subtracting children later in node. Keep raw.
  const colors = {
    pageBackground: rootBg.slice(0, 3),
    backgrounds: bgSamples.sort((a, b) => b.area - a.area).slice(0, 120).map((b) => [b.rgb, Math.round(b.area)]),
    text: textColors.map((t) => [t.rgb, t.weight]),
    textOnBackdrop: textRuns.filter((t) => t.color).map((t) => [t.color.slice(0, 3), t.backdrop, t.chars]),
    pageBackgroundExplicit: !!pageBgRaw,
    gradientCount,
    docArea: Math.round(vw * docH),
  };

  // ---------- SHAPE & DETAIL ----------
  const radii = [], borders = { thin: 0, thick: 0 }, effects = { shadows: 0, blur: 0, blend: 0, grayscale: 0, objectCover: 0 };
  let grain = 0;
  for (const el of all) {
    const s = cs(el);
    if (!isVisible(el, s)) continue;
    const r = el.getBoundingClientRect();
    const hasBox = parseColor(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0 || el.tagName === 'IMG' || el.tagName === 'BUTTON';
    const rad = parseFloat(s.borderTopLeftRadius);
    if (hasBox && r.width > 20 && r.height > 14) radii.push(rad >= Math.min(r.width, r.height) / 2 - 1 ? 9999 : Math.round(rad));
    const bw = Math.max(parseFloat(s.borderTopWidth), parseFloat(s.borderBottomWidth), parseFloat(s.borderLeftWidth));
    if (bw > 0 && bw <= 1.5) borders.thin++; else if (bw > 1.5) borders.thick++;
    if (s.boxShadow && s.boxShadow !== 'none') effects.shadows++;
    if ((s.backdropFilter && s.backdropFilter !== 'none') || /blur/.test(s.filter)) effects.blur++;
    if (s.mixBlendMode && s.mixBlendMode !== 'normal') effects.blend++;
    if (/grayscale/.test(s.filter)) effects.grayscale++;
    if (s.objectFit === 'cover') effects.objectCover++;
    if (/noise|grain/i.test(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '') || /url\(.*(noise|grain)/i.test(s.backgroundImage)) grain++;
  }
  const radiusHist = {};
  for (const r of radii) { const k = r === 9999 ? 'pill' : r === 0 ? '0' : r <= 4 ? '1-4' : r <= 12 ? '5-12' : r <= 24 ? '13-24' : '25+'; radiusHist[k] = (radiusHist[k] || 0) + 1; }
  const details = { radiusHist, borders, effects, grain, boxCount: radii.length };

  // ---------- SPACING ----------
  const pads = [], gaps = [];
  for (const el of all) {
    const s = cs(el);
    const r = el.getBoundingClientRect();
    if (r.width < vw * 0.5 || r.height < 120) continue;
    const pt = parseFloat(s.paddingTop), pb = parseFloat(s.paddingBottom);
    if (pt > 0) pads.push(Math.round(pt));
    if (pb > 0) pads.push(Math.round(pb));
    const g = parseFloat(s.rowGap) || parseFloat(s.columnGap);
    if (g > 0) gaps.push(Math.round(g));
  }
  const median = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const spacing = { sectionPaddingMedian: median(pads), sectionPaddingMax: pads.length ? Math.max(...pads) : null, gapMedian: median(gaps), paddingValues: pads.slice(0, 80), gapValues: gaps.slice(0, 80) };

  // ---------- LAYOUT / SECTIONS ----------
  const visKids = (el) => Array.from(el.children).filter((c) => { const s = cs(c); return isVisible(c, s) && !['SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK'].includes(c.tagName); });
  let container = scrollRoot || document.body;
  for (let i = 0; i < 8; i++) {
    const kids = visKids(container);
    const big = kids.filter((k) => k.getBoundingClientRect().height > docH * 0.8);
    if (kids.length && big.length === 1 && kids.filter((k) => k.getBoundingClientRect().height > vh * 0.3).length === 1) container = big[0]; else break;
  }
  const sectionEls = visKids(container).filter((k) => k.getBoundingClientRect().height >= Math.min(160, vh * 0.2));
  const rowsOf = (el) => {
    // descend until there are 2+ visible children, then group children by row
    let node = el;
    for (let d = 0; d < 6; d++) { const k = visKids(node); if (k.length === 1) node = k[0]; else break; }
    const kids = visKids(node).map((k) => k.getBoundingClientRect()).filter((r) => r.width > 24 && r.height > 12);
    const rows = [];
    for (const r of kids) {
      const row = rows.find((rw) => Math.abs(rw.top - r.top) < 24);
      if (row) row.items.push(r); else rows.push({ top: r.top, items: [r] });
    }
    return rows;
  };
  const sections = sectionEls.slice(0, 40).map((el, idx) => {
    const r = absRect(el);
    const s = cs(el);
    const inside = Array.from(el.querySelectorAll('*'));
    let mediaArea = 0, imgs = 0, videos = 0, canvases = 0, fullBleed = 0;
    for (const m of inside) {
      if (!['IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'svg'].includes(m.tagName)) continue;
      const mr = m.getBoundingClientRect();
      if (mr.width < 40 || mr.height < 40) continue;
      if (m.tagName === 'IMG' || m.tagName === 'PICTURE') imgs++;
      if (m.tagName === 'VIDEO') videos++;
      if (m.tagName === 'CANVAS') canvases++;
      mediaArea += Math.min(mr.width, vw) * mr.height;
      if (mr.width >= vw * 0.95) fullBleed++;
    }
    const bgImg = s.backgroundImage && s.backgroundImage.includes('url(');
    if (bgImg) mediaArea += r.w * r.h;
    const runs = textRuns.filter((t) => t.y >= r.y && t.y < r.y + r.h);
    const maxText = runs.reduce((m, t) => Math.max(m, t.size), 0);
    const rows = rowsOf(el);
    const maxCols = rows.reduce((m, rw) => Math.max(m, rw.items.length), 0);
    const centers = runs.map((t) => t.x + t.w / 2);
    const avgCenter = centers.length ? centers.reduce((a, b) => a + b, 0) / centers.length : vw / 2;
    return {
      index: idx,
      tag: el.tagName.toLowerCase(),
      heightVh: round(r.h / vh, 2),
      bg: (parseColor(s.backgroundColor) || [null]).slice(0, 3),
      chars: runs.reduce((a, t) => a + t.chars, 0),
      maxTextSize: maxText,
      maxTextVw: round((maxText / vw) * 100, 2),
      mediaShare: round(Math.min(1, mediaArea / Math.max(1, r.w * r.h)), 2),
      imgs, videos, canvases, fullBleed, bgImage: !!bgImg,
      rows: rows.length, maxCols,
      centeredShare: runs.length ? round(runs.filter((t) => t.align === 'center').length / runs.length, 2) : 0,
      horizontalOffset: round((avgCenter - vw / 2) / vw, 2),
      topInset: runs.length ? Math.round(Math.min(...runs.map((t) => t.y)) - r.y) : null,
      sticky: s.position === 'sticky',
      display: s.display,
    };
  });

  // ---------- NAV ----------
  const header = document.querySelector('header, nav, [class*="header" i], [class*="nav" i]');
  let nav = null;
  if (header) {
    const s = cs(header); const r = header.getBoundingClientRect();
    nav = { position: s.position, heightPx: Math.round(r.height), links: header.querySelectorAll('a').length, transparent: !parseColor(s.backgroundColor) };
  }

  // ---------- MOTION / TECH ----------
  const scripts = Array.from(document.scripts).map((s) => s.src || '').join(' ').toLowerCase();
  const html = document.documentElement;
  const has = (g, re) => !!window[g] || (re && re.test(scripts));
  let animatedEls = 0, transitionEls = 0;
  for (const el of all) {
    const s = cs(el);
    if (s.animationName && s.animationName !== 'none') animatedEls++;
    if (s.transitionDuration && s.transitionDuration.split(',').some((d) => parseFloat(d) > 0)) transitionEls++;
  }
  let runningAnimations = 0;
  try { runningAnimations = document.getAnimations().length; } catch (e) {}
  const cursorHidden = cs(document.body).cursor === 'none' || cs(html).cursor === 'none';
  const fixedSmall = all.filter((el) => { const s = cs(el); if (s.position !== 'fixed' || s.pointerEvents !== 'none') return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.width < 120 && Math.abs(r.width - r.height) < 6; }).length;
  const marquee = all.filter((el) => /marquee|ticker/i.test(typeof el.className === 'string' ? el.className : '') || el.tagName === 'MARQUEE').length;
  const webgl = Array.from(document.querySelectorAll('canvas')).some((c) => { try { return !!(c.getContext('webgl2') || c.getContext('webgl')) && c.getBoundingClientRect().width > vw * 0.3; } catch (e) { return false; } });
  const motion = {
    libs: {
      gsap: has('gsap', /gsap|greensock|tweenmax/), scrollTrigger: has('ScrollTrigger', /scrolltrigger/), lenis: has('Lenis', /lenis/) || html.classList.contains('lenis'),
      locomotive: has('LocomotiveScroll', /locomotive/) || html.classList.contains('has-scroll-smooth'), three: has('THREE', /three(\.module)?(\.min)?\.js/), barba: has('barba', /barba/),
      swiper: has('Swiper', /swiper/), lottie: has('lottie', /lottie|bodymovin/), splitting: has('Splitting', /splitting|splittype|split-type/), framerMotion: /framer-motion|framerusercontent/.test(scripts),
    },
    animatedEls, transitionEls, runningAnimations, cursorHidden, customCursor: fixedSmall > 0, marquee, webgl,
    videoCount: document.querySelectorAll('video').length,
  };
  const gen = document.querySelector('meta[name="generator"]');
  const builder = /framer/i.test(gen?.content || '') || /framerusercontent/.test(scripts) ? 'framer' : /webflow/i.test(gen?.content || '') || html.dataset.wfPage ? 'webflow' : /wordpress/i.test(gen?.content || '') ? 'wordpress' : /_next\//.test(scripts) ? 'nextjs' : /nuxt/.test(scripts) ? 'nuxt' : /shopify/.test(scripts) ? 'shopify' : 'unknown';

  return {
    viewport: { w: vw, h: vh }, docHeightVh: round(docH / vh, 2), innerScroll: !!scrollRoot,
    typography, colors, details, spacing, sections, nav, motion, builder,
    counts: { elements: all.length, images: document.images.length, links: document.links.length, svgs: document.querySelectorAll('svg').length },
  };
}

// Small mobile probe (also runs in page)
export function extractMobile() {
  const vw = innerWidth;
  const hs = Array.from(document.querySelectorAll('h1,h2,[class*="title" i],[class*="heading" i]'));
  let max = 0;
  for (const h of hs) { const r = h.getBoundingClientRect(); if (r.width > 0 && r.top < innerHeight * 1.2) max = Math.max(max, parseFloat(getComputedStyle(h).fontSize)); }
  const burger = !!document.querySelector('[class*="burger" i],[class*="menu-toggle" i],[aria-label*="menu" i],button[class*="menu" i]');
  return { displaySize: max, displaySizeVw: Math.round((max / vw) * 1000) / 10, burgerMenu: burger, overflowX: document.documentElement.scrollWidth > vw + 4 };
}
