// Free, commercially usable fonts (Google Fonts = OFL, Fontshare = ITF Free Font License).
// Each has traits so a font seen on a reference site (often paid) can be translated into
// a free one with the same character.
// style: sans | serif | mono   width: condensed | normal | wide
// tags: grotesk, neo-grotesk, geometric, humanist, didone, transitional, oldstyle, slab, editorial,
//       characterful, quirky, technical, elegant, friendly, brutal, text (good for body copy)
const G = (name, style, width, tags, weights = '400;500;700') => ({ name, source: 'google', style, width, tags, weights });
const F = (name, slug, style, width, tags, weights = '400,500,700') => ({ name, slug, source: 'fontshare', style, width, tags, weights });

export const FONTS = [
  // Sans: grotesk / neo-grotesk
  G('Inter Tight', 'sans', 'normal', ['neo-grotesk', 'text', 'technical']),
  G('Schibsted Grotesk', 'sans', 'normal', ['grotesk', 'text', 'editorial']),
  G('Hanken Grotesk', 'sans', 'normal', ['grotesk', 'text']),
  G('Familjen Grotesk', 'sans', 'normal', ['grotesk', 'characterful']),
  G('Instrument Sans', 'sans', 'normal', ['neo-grotesk', 'text', 'elegant']),
  G('Onest', 'sans', 'normal', ['neo-grotesk', 'text']),
  G('Archivo', 'sans', 'normal', ['grotesk', 'text', 'technical'], '400;500;700;900'),
  G('Chivo', 'sans', 'normal', ['grotesk', 'text', 'brutal'], '400;700;900'),
  G('Public Sans', 'sans', 'normal', ['neo-grotesk', 'text']),
  G('IBM Plex Sans', 'sans', 'normal', ['grotesk', 'technical', 'text']),
  G('Space Grotesk', 'sans', 'normal', ['grotesk', 'quirky', 'technical']),
  G('Bricolage Grotesque', 'sans', 'normal', ['grotesk', 'characterful', 'quirky'], '400;600;800'),
  G('Darker Grotesque', 'sans', 'condensed', ['grotesk', 'characterful'], '400;600;900'),
  F('Switzer', 'switzer', 'sans', 'normal', ['neo-grotesk', 'text', 'elegant']),
  F('General Sans', 'general-sans', 'sans', 'normal', ['neo-grotesk', 'text']),
  F('Satoshi', 'satoshi', 'sans', 'normal', ['geometric', 'neo-grotesk', 'text']),
  F('Cabinet Grotesk', 'cabinet-grotesk', 'sans', 'normal', ['grotesk', 'characterful'], '400,500,700,800,900'),
  F('Clash Grotesk', 'clash-grotesk', 'sans', 'normal', ['grotesk', 'characterful', 'brutal'], '400,500,600,700'),
  F('Supreme', 'supreme', 'sans', 'normal', ['neo-grotesk', 'technical', 'text']),
  F('Author', 'author', 'sans', 'normal', ['humanist', 'editorial', 'text']),
  // Sans: geometric / friendly / humanist
  G('Manrope', 'sans', 'normal', ['geometric', 'text', 'friendly']),
  G('Outfit', 'sans', 'normal', ['geometric', 'friendly']),
  G('Sora', 'sans', 'normal', ['geometric', 'technical']),
  G('Plus Jakarta Sans', 'sans', 'normal', ['geometric', 'text', 'friendly']),
  G('Figtree', 'sans', 'normal', ['geometric', 'friendly', 'text']),
  G('Red Hat Display', 'sans', 'normal', ['geometric', 'friendly'], '400;500;700;900'),
  G('Epilogue', 'sans', 'normal', ['grotesk', 'characterful'], '400;600;800'),
  G('Nunito', 'sans', 'normal', ['friendly', 'humanist', 'text'], '400;700;900'),
  F('Chillax', 'chillax', 'sans', 'normal', ['geometric', 'friendly', 'quirky'], '400,500,600,700'),
  F('Pally', 'pally', 'sans', 'normal', ['friendly', 'quirky'], '400,500,700'),
  // Sans: condensed / wide display
  G('Anton', 'sans', 'condensed', ['grotesk', 'brutal'], '400'),
  G('Bebas Neue', 'sans', 'condensed', ['grotesk', 'brutal'], '400'),
  G('Oswald', 'sans', 'condensed', ['grotesk'], '400;500;700'),
  G('Big Shoulders Display', 'sans', 'condensed', ['grotesk', 'technical', 'brutal'], '400;700;900'),
  G('Archivo Black', 'sans', 'normal', ['grotesk', 'brutal'], '400'),
  G('Syne', 'sans', 'wide', ['characterful', 'quirky'], '400;600;800'),
  G('Unbounded', 'sans', 'wide', ['geometric', 'technical', 'characterful'], '400;600;800'),
  F('Clash Display', 'clash-display', 'sans', 'normal', ['grotesk', 'characterful'], '400,500,600,700'),
  F('Panchang', 'panchang', 'sans', 'wide', ['technical', 'brutal'], '400,600,800'),
  F('Tanker', 'tanker', 'sans', 'condensed', ['brutal', 'characterful'], '400'),
  F('Nippo', 'nippo', 'sans', 'normal', ['geometric', 'technical'], '400,500,700'),
  // Serif
  G('Instrument Serif', 'serif', 'condensed', ['editorial', 'elegant', 'didone'], '400'),
  G('Playfair Display', 'serif', 'normal', ['didone', 'elegant', 'editorial'], '400;600;800'),
  G('Bodoni Moda', 'serif', 'normal', ['didone', 'elegant'], '400;600;800'),
  G('DM Serif Display', 'serif', 'normal', ['didone', 'editorial'], '400'),
  G('Fraunces', 'serif', 'normal', ['oldstyle', 'characterful', 'friendly', 'editorial'], '400;600;800'),
  G('Young Serif', 'serif', 'normal', ['oldstyle', 'characterful', 'friendly'], '400'),
  G('Gloock', 'serif', 'normal', ['didone', 'characterful', 'editorial'], '400'),
  G('Cormorant Garamond', 'serif', 'normal', ['oldstyle', 'elegant'], '400;500;600'),
  G('EB Garamond', 'serif', 'normal', ['oldstyle', 'elegant', 'text'], '400;500;700'),
  G('Libre Caslon Text', 'serif', 'normal', ['transitional', 'editorial', 'text'], '400;700'),
  G('Newsreader', 'serif', 'normal', ['transitional', 'editorial', 'text'], '400;500;600'),
  G('Source Serif 4', 'serif', 'normal', ['transitional', 'text'], '400;600'),
  G('Literata', 'serif', 'normal', ['transitional', 'text'], '400;600'),
  G('Spectral', 'serif', 'normal', ['transitional', 'elegant', 'text'], '400;500;700'),
  G('Roboto Slab', 'serif', 'normal', ['slab', 'technical'], '400;700'),
  F('Erode', 'erode', 'serif', 'normal', ['transitional', 'editorial', 'text'], '400,500,600,700'),
  F('Zodiak', 'zodiak', 'serif', 'normal', ['didone', 'characterful', 'editorial'], '400,700,800'),
  F('Sentient', 'sentient', 'serif', 'normal', ['transitional', 'elegant', 'text'], '400,500,700'),
  F('Gambetta', 'gambetta', 'serif', 'normal', ['transitional', 'editorial', 'text'], '400,500,600'),
  F('Boska', 'boska', 'serif', 'normal', ['didone', 'elegant', 'characterful'], '400,500,700'),
  F('Bespoke Serif', 'bespoke-serif', 'serif', 'normal', ['didone', 'editorial'], '400,500,700'),
  // Mono
  G('JetBrains Mono', 'mono', 'normal', ['technical'], '400;600'),
  G('IBM Plex Mono', 'mono', 'normal', ['technical', 'editorial'], '400;500'),
  G('Space Mono', 'mono', 'normal', ['quirky', 'technical'], '400;700'),
  G('DM Mono', 'mono', 'normal', ['technical', 'elegant'], '400;500'),
  G('Fragment Mono', 'mono', 'normal', ['technical', 'elegant'], '400'),
  G('Geist Mono', 'mono', 'normal', ['technical'], '400;500'),
];

// Fonts that make sites look like every other AI or SaaS site. Never suggested unless asked for.
export const OVERUSED = /^(inter|inter display|geist|poppins|montserrat|roboto|open sans|lato|dm sans|helvetica|helvetica neue|arial|system-ui|-apple-system|sf pro.*|segoe ui|noto sans|raleway|source sans.*)$/i;

export function fontCss(font) {
  if (font.source === 'google') return `https://fonts.googleapis.com/css2?family=${font.name.replace(/ /g, '+')}:wght@${font.weights}&display=swap`;
  return `https://api.fontshare.com/v2/css?f[]=${font.slug}@${font.weights}&display=swap`;
}

// Read the character of any font name (including paid fonts seen on reference sites)
export function traitsOf(name = '', styleHint = 'sans') {
  const n = name.toLowerCase();
  const t = { style: styleHint, width: 'normal', tags: [] };
  if (/mono|code|courier/.test(n)) t.style = 'mono';
  if (/condensed|compressed|narrow|druk|anton|bebas|oswald|obviously|tanker|knockout|league gothic/.test(n)) t.width = 'condensed';
  if (/extended|expanded|wide|monument|unbounded|syne|panchang|druk wide/.test(n)) t.width = 'wide';
  if (/grotesk|grotesque|haas|helvetica|neue|suisse|aeonik|graphik|unica|akzidenz|montreal|inter|geist|sf pro|mabry|untitled sans|abc|diatype|favorit|pp |fk /.test(n)) t.tags.push('neo-grotesk', 'grotesk');
  if (/futura|circular|gilroy|avenir|sofia|brandon|satoshi|outfit|manrope|poppins|montserrat|euclid|gt walsheim|eina|tt norms|sora/.test(n)) t.tags.push('geometric');
  if (/didot|bodoni|editorial|canela|ogg|saol|playfair|domaine|gloock|zodiak|boska|ppeditorial|reckless|noe/.test(n)) { t.style = 'serif'; t.tags.push('didone', 'editorial'); }
  if (/garamond|caslon|tiempos|newsreader|lyon|signifier|freight|chronicle|sectra|portrait|lora|merriweather|baskerville|georgia|times|source serif|minion/.test(n)) { t.style = 'serif'; t.tags.push('transitional', 'editorial'); }
  if (/black|heavy|ultra|fat|poster|stencil/.test(n)) t.tags.push('brutal');
  if (/display/.test(n)) t.tags.push('characterful');
  return t;
}

const rng = (seed) => { let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/**
 * Pick a free font with the same character as a reference font.
 * want: { style, width, tags, characterful, role: 'display'|'text', avoid: [names] }
 */
export function matchFont(refName, want, seed = 1) {
  const exact = FONTS.find((f) => f.name.toLowerCase() === (refName || '').toLowerCase());
  if (exact && !OVERUSED.test(exact.name) && !(want.avoid || []).includes(exact.name)) return { font: exact, matched: 'same font (free)' };
  const t = traitsOf(refName, want.style || 'sans');
  const style = want.style || t.style;
  const width = want.width || t.width;
  const tags = new Set([...(t.tags || []), ...(want.tags || [])]);
  const scored = FONTS.filter((f) => f.style === style && !(want.avoid || []).includes(f.name)).map((f) => {
    let s = 0;
    if (f.width === width) s += 3; else if (width === 'normal' || f.width === 'normal') s += 0.5;
    for (const tag of f.tags) if (tags.has(tag)) s += 1.2;
    if (want.role === 'text') s += f.tags.includes('text') ? 2 : -3;
    if (want.role === 'display' && want.characterful && f.tags.includes('characterful')) s += 1.5;
    if (want.role === 'display' && /^(Inter Tight|Public Sans|Onest)$/.test(f.name)) s -= 1; // safe text faces, weak as display
    return { f, s };
  }).sort((a, b) => b.s - a.s);
  const top = scored.slice(0, 3).filter((x) => x.s >= scored[0].s - 1.5);
  const r = rng(seed)();
  const pick = top[Math.floor(r * top.length)] || scored[0];
  return { font: pick.f, matched: `free alternative with the same character (${style}, ${width}${tags.size ? ', ' + [...tags].slice(0, 3).join(', ') : ''})` };
}
