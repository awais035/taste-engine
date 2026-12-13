// Design checker: free, instant checks for the mistakes that make sites look AI-made or broken.
import { OVERUSED } from './fonts.js';
import { hexOklch } from './color.js';

const GENERIC = /\b(elevate|unlock|seamless(ly)?|revolutioni[sz]e|empower|supercharge|game[- ]?changer|cutting[- ]edge|next[- ]level|welcome to|lorem ipsum|dolor sit amet|your journey|take it to the next|in today'?s (fast|digital))\b/gi;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

export function checkDesign(files, recipe) {
  const issues = [];
  const add = (severity, rule, detail, fix) => issues.push({ severity, rule, detail, fix });
  const html = files.filter((f) => /\.html?$/.test(f.path));
  const css = files.filter((f) => /\.css$/.test(f.path));
  const allCss = css.map((f) => f.content).join('\n') + html.map((f) => (f.content.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || []).join('\n')).join('\n');
  const allHtml = html.map((f) => f.content).join('\n');
  const text = allHtml.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');

  if (!html.length) { add('error', 'no-html', 'No .html files in the project.', 'Write index.html.'); return finish(issues); }
  if (!files.some((f) => f.path === 'index.html')) add('error', 'no-index', 'There is no index.html at the project root.', 'Name the main page index.html.');

  // Fonts
  const families = new Set();
  for (const m of allCss.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) { const first = m[1].split(',')[0].replace(/["']/g, '').trim(); if (!first.startsWith('var(')) families.add(first); }
  for (const m of allHtml.matchAll(/fonts\.googleapis\.com\/css2\?family=([^&:"']+)/g)) families.add(decodeURIComponent(m[1]).replace(/\+/g, ' '));
  const overused = [...families].filter((f) => OVERUSED.test(f));
  if (overused.length) add('warn', 'overused-font', `Uses ${overused.join(', ')}, the fonts that make sites look generic.`, 'Use the recipe display and text fonts.');
  if (recipe) {
    const allowed = [recipe.typography.display.family, recipe.typography.text.family, recipe.typography.labels?.family].filter(Boolean).map((s) => s.toLowerCase());
    const extra = [...families].filter((f) => !allowed.includes(f.toLowerCase()) && !/^(inherit|system-ui|sans-serif|serif|monospace|georgia|-apple-system)$/i.test(f));
    if (extra.length) add('warn', 'off-recipe-font', `Fonts not in the recipe: ${extra.join(', ')}.`, `Stick to ${allowed.join(' + ')}.`);
    if (!allCss.includes('var(--font-display)')) add('warn', 'tokens-unused', 'The display font token var(--font-display) is never used.', 'Paste the recipe css_tokens into :root and use the variables.');
    if (!/clamp\(/.test(allCss) && !allCss.includes('var(--fs-display)')) add('warn', 'flat-type', 'No fluid display size (clamp or --fs-display).', 'Use var(--fs-display) for the main headline.');
  }

  // Colors
  const hexes = [...allCss.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)].map((m) => m[0].toLowerCase());
  const tokenHexes = recipe ? Object.values(recipe.color.tokens).map((h) => h.toLowerCase()) : [];
  const stray = [...new Set(hexes.filter((h) => !tokenHexes.includes(h) && !['#fff', '#ffffff', '#000', '#000000'].includes(h)))];
  if (stray.length > 4) add('warn', 'stray-colors', `${stray.length} colors outside the recipe tokens (${stray.slice(0, 6).join(', ')}…).`, 'Use var(--bg), var(--ink), var(--accent) and the other tokens.');
  const gradients = [...allCss.matchAll(/linear-gradient\(([^;]+)\)/gi)].map((m) => m[1]);
  const purple = gradients.filter((g) => (g.match(/#[0-9a-f]{6}/gi) || []).some((h) => { const o = hexOklch(h); return o.c > 0.1 && o.h > 265 && o.h < 330; }) || /indigo|violet|purple|fuchsia/i.test(g));
  if (purple.length) add('error', 'ai-gradient', 'Purple/violet gradient detected: the most recognisable AI-site cliché.', 'Remove it. Use flat recipe colors or imagery.');
  if (/backdrop-filter\s*:\s*blur/i.test(allCss) && (allCss.match(/backdrop-filter/gi) || []).length > 2) add('warn', 'glassmorphism', 'Heavy use of blurred glass panels.', 'Use solid surfaces and hairlines.');

  // Shapes and shadows
  const radii = new Set([...allCss.matchAll(/border-radius\s*:\s*([^;}{]+)/gi)].map((m) => m[1].trim()).filter((r) => !r.startsWith('var(')));
  if (radii.size > 3) add('warn', 'radius-soup', `${radii.size} different corner radii (${[...radii].slice(0, 5).join(', ')}).`, 'Use var(--radius) and at most one other value.');
  const shadows = (allCss.match(/box-shadow\s*:/gi) || []).length;
  if (shadows > 4 && recipe && !recipe.details.shadows) add('warn', 'shadow-cards', `${shadows} box-shadows, but the recipe is flat.`, 'Separate with hairlines (var(--line)) and space, not shadows.');

  // Content
  const generic = [...new Set((text.match(GENERIC) || []).map((s) => s.toLowerCase()))];
  if (generic.length) add('error', 'generic-copy', `Generic AI phrases: ${generic.join(', ')}.`, 'Write specific copy about this brand: names, places, numbers, real details.');
  const headings = allHtml.match(/<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>/gi) || [];
  if (headings.some((h) => EMOJI.test(h)) || /<(span|div|i)[^>]*class="[^"]*icon[^"]*"[^>]*>\s*[\u{1F300}-\u{1FAFF}]/u.test(allHtml)) add('error', 'emoji-icons', 'Emoji used as icons or in headings.', 'Remove them; use type, numbers or simple SVG lines.');
  const cardCount = (allHtml.match(/class="[^"]*\bcard\b/gi) || []).length;
  const centeredHero = /<(section|header)[^>]*>[\s\S]{0,400}<h1/i.test(allHtml) && /text-align\s*:\s*center/i.test(allCss);
  if (cardCount === 3 && centeredHero) add('warn', 'template-layout', 'Centered hero followed by exactly three cards: the default template layout.', 'Use the recipe hero kind and section moves (get_pattern).');
  for (const f of html) {
    const h1 = (f.content.match(/<h1[\s>]/gi) || []).length;
    if (h1 !== 1) add('warn', 'h1-count', `${f.path} has ${h1} h1 elements.`, 'Use exactly one h1 per page.');
    if (!/<meta[^>]+name=["']viewport/i.test(f.content)) add('error', 'no-viewport', `${f.path} is missing the viewport meta tag.`, 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.');
    if (!/<title>[^<]{3,}<\/title>/i.test(f.content)) add('warn', 'no-title', `${f.path} has no real <title>.`, 'Add a descriptive title.');
    const imgs = f.content.match(/<img\b[^>]*>/gi) || [];
    const noAlt = imgs.filter((i) => !/\balt=/.test(i)).length;
    if (noAlt) add('error', 'img-alt', `${noAlt} image(s) without alt text in ${f.path}.`, 'Describe each image, or alt="" if decorative.');
    const noSize = imgs.filter((i) => !/\bwidth=/.test(i) || !/\bheight=/.test(i)).length;
    if (noSize) add('info', 'img-size', `${noSize} image(s) without width/height in ${f.path} (layout shift).`, 'Set width and height attributes.');
  }
  const animates = /gsap|@keyframes|animation\s*:|transition\s*:/i.test(allHtml + allCss);
  if (animates && !/prefers-reduced-motion/i.test(allHtml + allCss)) add('warn', 'reduced-motion', 'Animations without a prefers-reduced-motion fallback.', 'Wrap motion in a reduced-motion check (the get_motion snippets do this).');
  if (/lorem|placeholder text|your (company|brand) name/i.test(text)) add('error', 'placeholder-copy', 'Placeholder copy left in the page.', 'Replace with real content.');
  return finish(issues);
}

function finish(issues) {
  const penalty = issues.reduce((s, i) => s + (i.severity === 'error' ? 15 : i.severity === 'warn' ? 6 : 1), 0);
  const score = Math.max(0, 100 - penalty);
  return { score, passed: score >= 75 && !issues.some((i) => i.severity === 'error'), issues };
}
