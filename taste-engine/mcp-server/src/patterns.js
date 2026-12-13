// Layout moves: how to build each section kind well. Written as instructions + a minimal skeleton
// that uses the recipe tokens, so the AI builds structure, not a copy of any site.
const P = (title, when, structure, css, mobile, avoid) => ({ title, when, structure, css, mobile, avoid });

export const PATTERNS = {
  'type-statement': P(
    'Type statement',
    'Hero or interlude where one sentence carries the page. Strong brands, studios, manifestos.',
    `<section class="statement">
  <p class="label">01 — Studio</p>
  <h1 class="statement__title">A sentence about <em>this brand</em> set very large.</h1>
  <div class="statement__meta"><p>Short supporting line.</p><a href="#work">See the work</a></div>
</section>`,
    `.statement{min-height:100svh;display:grid;align-content:end;padding:var(--space-section) var(--gutter) calc(var(--gutter)*1.5)}
.statement__title{font:var(--weight-display) var(--fs-display)/var(--lh-display) var(--font-display);letter-spacing:var(--tracking-display);max-width:14ch;margin:0}
.statement__title em{font-style:italic;color:var(--accent-text)}
.statement__meta{display:flex;justify-content:space-between;align-items:end;margin-top:4rem;border-top:1px solid var(--line);padding-top:1rem}`,
    'Keep the size dramatic (display clamp handles it). Meta row stacks; keep the hairline.',
    'Do not add a subtitle paragraph and two buttons under the headline. One quiet link at most.'),
  'full-bleed-media': P(
    'Full-bleed media',
    'Hospitality, products, film, architecture: when imagery sells the feeling.',
    `<section class="bleed">
  <img class="bleed__media" src="..." alt="Describe the image" width="2400" height="1600">
  <div class="bleed__content"><h1 class="bleed__title">Place or product name</h1><p class="label">Location · Since 1962</p></div>
</section>`,
    `.bleed{position:relative;min-height:100svh;display:grid;align-items:end;color:#fff;overflow:hidden}
.bleed__media{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bleed::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgb(0 0 0/.55),transparent 55%)}
.bleed__content{position:relative;z-index:1;padding:var(--gutter);display:flex;justify-content:space-between;align-items:end;width:100%}
.bleed__title{font:var(--weight-display) var(--fs-display)/var(--lh-display) var(--font-display);letter-spacing:var(--tracking-display);margin:0}`,
    'Use a portrait crop (object-position) for mobile. Title may wrap to two lines; keep it bottom-left.',
    'No centered text box floating over the image, no blur card. Let the image breathe.'),
  'split': P(
    'Split',
    'Balanced two-column: text and image, or two kinds of content side by side.',
    `<section class="split">
  <div class="split__text"><p class="label">Our kitchen</p><h2>Heading</h2><p>Paragraph.</p></div>
  <figure class="split__media"><img src="..." alt="..." width="1200" height="1500"></figure>
</section>`,
    `.split{display:grid;grid-template-columns:repeat(12,1fr);gap:var(--gutter);padding:var(--space-section) var(--gutter);align-items:center}
.split__text{grid-column:1/6}.split__media{grid-column:7/13;margin:0}
.split h2{font:var(--weight-display) var(--fs-h2)/1.05 var(--font-display);letter-spacing:var(--tracking-display)}`,
    'Stack text above media; media full-width.',
    'Do not put an icon above the heading or a button under every split.'),
  'split-asymmetric': P(
    'Asymmetric split',
    'Editorial rhythm: unequal columns, text offset from media, deliberate empty space.',
    `<section class="asym">
  <h2 class="asym__title">Heading that spans</h2>
  <figure class="asym__img"><img src="..." alt="..." width="900" height="1200"></figure>
  <p class="asym__body">Body text placed low and narrow.</p>
</section>`,
    `.asym{display:grid;grid-template-columns:repeat(12,1fr);gap:var(--gutter);padding:var(--space-section) var(--gutter)}
.asym__title{grid-column:1/9;font:var(--weight-display) var(--fs-h2)/1 var(--font-display);letter-spacing:var(--tracking-display)}
.asym__img{grid-column:8/13;grid-row:2/4;margin:0}
.asym__body{grid-column:2/6;grid-row:3;align-self:end;max-width:38ch}`,
    'Collapse to one column but keep an offset (e.g. body indented 15%).',
    'Avoid perfectly centered alignment here; the tension is the point.'),
  'offset-column': P(
    'Offset column',
    'Calm reading sections, about pages, statements with a narrow measure pushed off-center.',
    `<section class="offset"><p class="label">About</p><div class="offset__body"><h2>Heading</h2><p>Text.</p></div></section>`,
    `.offset{display:grid;grid-template-columns:repeat(12,1fr);gap:var(--gutter);padding:var(--space-section) var(--gutter)}
.offset .label{grid-column:1/4}.offset__body{grid-column:5/11;max-width:60ch}`,
    'Label above body; keep generous top/bottom space.',
    'Do not center it to "fix" the empty space; the empty space is intentional.'),
  'centered-stack': P(
    'Centered stack',
    'Short, friendly or ceremonial moments: an invitation, a booking call, a final statement.',
    `<section class="center"><p class="label">Reservations</p><h2>Heading</h2><p>One line.</p><a class="button" href="#">Book a table</a></section>`,
    `.center{text-align:center;padding:var(--space-section) var(--gutter);display:grid;justify-items:center;gap:1.25rem}
.center h2{font:var(--weight-display) var(--fs-h2)/1 var(--font-display);max-width:16ch}`,
    'Works as is.',
    'Use at most once per page. Never for the hero together with three cards below it.'),
  'long-read': P(
    'Long read',
    'Stories, process, menus with descriptions: real reading with a comfortable measure.',
    `<article class="read"><header><p class="label">Story</p><h2>Heading</h2></header><div class="read__body"><p>...</p><p>...</p></div></article>`,
    `.read{display:grid;grid-template-columns:repeat(12,1fr);gap:var(--gutter);padding:var(--space-section) var(--gutter)}
.read header{grid-column:1/5;position:sticky;top:2rem;align-self:start}.read__body{grid-column:6/12;max-width:65ch;font-size:calc(var(--fs-body)*1.1)}`,
    'Header stops being sticky; body full width.',
    'No drop shadows or cards around text. Typography and spacing only.'),
  'stack': P(
    'Stack',
    'Simple sequence of blocks with strong hairline dividers: lists, services, FAQs, menus.',
    `<section class="list"><h2>Menu</h2><ul class="list__items"><li><span>01</span><h3>Item</h3><p>Detail</p><span>€14</span></li></ul></section>`,
    `.list{padding:var(--space-section) var(--gutter)}.list__items{list-style:none;padding:0;margin:2rem 0 0;border-top:1px solid var(--line)}
.list__items li{display:grid;grid-template-columns:4rem 1fr 2fr auto;gap:var(--gutter);padding:1.25rem 0;border-bottom:1px solid var(--line);align-items:baseline}`,
    'Two-row grid per item: number + title, then detail + price.',
    'No icons in circles. Numbers, hairlines and type are enough.'),
  'grid-3': P('Grid (3)', 'Projects, products, rooms: when items are equal.', `<section class="grid"><h2>Rooms</h2><div class="grid__items"><a class="tile" href="#"><img src="..." alt="..." width="800" height="1000"><h3>Name</h3><p>Detail</p></a></div></section>`,
    `.grid{padding:var(--space-section) var(--gutter)}.grid__items{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--gutter);margin-top:2rem}
.tile img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--radius)}`,
    'Two columns on tablet, one on phone; or a horizontal scroll strip.',
    'Vary at least one thing (sizes, offsets, a wider first item). Not three identical icon cards.'),
  'grid-4': null, 'grid-5': null, 'grid-6': null,
  'sticky-stack': P('Sticky stack', 'Process steps, features or services that build up as you scroll.', `<section class="stack"><article class="stack__card">...</article><article class="stack__card">...</article></section>`,
    `.stack__card{position:sticky;top:calc(10vh + var(--i,0)*2rem);min-height:70vh;background:var(--surface);border-top:1px solid var(--line);padding:var(--gutter);margin-bottom:10vh}`,
    'Reduce min-height to 60vh; keep the effect.', 'Set --i per card; keep content short inside each card.'),
  'index-list': P('Index list with hover image', 'Portfolios, menus, collections: a typographic list where hovering reveals an image.', `<ul class="index"><li><a href="#"><span>01</span><span class="index__name">Project</span><span>2025</span></a></li></ul>`,
    `.index{list-style:none;padding:0;border-top:1px solid var(--line)}.index a{display:grid;grid-template-columns:4rem 1fr auto;padding:1.5rem var(--gutter);border-bottom:1px solid var(--line);font:var(--fs-h3)/1 var(--font-display);color:inherit;text-decoration:none}
.index a:hover .index__name{color:var(--accent-text)}`,
    'Show the image inline under each item on touch devices.', 'Pair with get_motion("hover-image-reveal").'),
  'marquee-band': P('Marquee band', 'A moving strip of a key phrase between sections.', `<div class="marquee" aria-hidden="true"><div class="marquee__track"><span>Phrase — </span><span>Phrase — </span></div></div>`,
    `See get_motion("marquee").`, 'Smaller type, same speed.', 'Only one per page.'),
  'footer-statement': P('Footer statement', 'Finish with the brand at full width.', `<footer class="foot"><p class="foot__big">Brand</p><div class="foot__row"><a href="#">Instagram</a><span>© 2026</span></div></footer>`,
    `.foot{padding:var(--space-section) var(--gutter) var(--gutter);border-top:1px solid var(--line)}.foot__big{font:var(--weight-display) clamp(64px,18vw,320px)/.85 var(--font-display);letter-spacing:-.04em;margin:0}`,
    'Shrinks with the clamp.', 'No four-column link farm unless the site really has that many pages.'),
};
// grids beyond 3 share the grid recipe with a different column count
for (const n of [4, 5, 6]) PATTERNS[`grid-${n}`] = { ...PATTERNS['grid-3'], title: `Grid (${n})`, css: PATTERNS['grid-3'].css.replace('repeat(3,1fr)', `repeat(${n},1fr)`) };

export const BASE_CSS = `/* Base: paste after the recipe tokens */
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 var(--fs-body)/var(--lh-body) var(--font-text);-webkit-font-smoothing:antialiased}
img,video{display:block;max-width:100%;height:auto}
a{color:inherit}
h1,h2,h3{font-family:var(--font-display);font-weight:var(--weight-display);line-height:1.05;margin:0 0 .5em}
h1{font-size:var(--fs-display);line-height:var(--lh-display);letter-spacing:var(--tracking-display)}
h2{font-size:var(--fs-h2);letter-spacing:var(--tracking-display)}
h3{font-size:var(--fs-h3);letter-spacing:-.01em}
.label{font:500 var(--fs-small)/1.2 var(--font-label,var(--font-text));text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.button{display:inline-flex;align-items:center;gap:.5em;padding:.9em 1.4em;border-radius:var(--radius);background:var(--ink);color:var(--bg);text-decoration:none;font-weight:500}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}`;
