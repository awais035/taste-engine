// Tested motion recipes. Libraries load from jsDelivr, so plain HTML pages need no build step.
// GSAP (incl. ScrollTrigger and SplitText) is free for commercial use; Lenis is MIT.
export const CDN = {
  gsap: 'https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js',
  scrollTrigger: 'https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js',
  splitText: 'https://cdn.jsdelivr.net/npm/gsap@3/dist/SplitText.min.js',
  lenis: 'https://cdn.jsdelivr.net/npm/lenis@1/dist/lenis.min.js',
  lenisCss: 'https://cdn.jsdelivr.net/npm/lenis@1/dist/lenis.css',
};

const reduced = `const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;`;

export const MOTION = {
  'smooth-scroll': {
    what: 'Weighted, smooth page scrolling (Lenis) synced with GSAP ScrollTrigger.',
    head: [`<link rel="stylesheet" href="${CDN.lenisCss}">`],
    scripts: [CDN.gsap, CDN.scrollTrigger, CDN.lenis],
    js: `${reduced}
gsap.registerPlugin(ScrollTrigger);
if (!reduce) {
  const lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}`,
  },
  'reveal-lines': {
    what: 'Headlines rise in line by line (masked) when they enter the screen or on load.',
    scripts: [CDN.gsap, CDN.scrollTrigger, CDN.splitText],
    html: '<h2 data-reveal>Your headline</h2>',
    js: `${reduced}
gsap.registerPlugin(ScrollTrigger, SplitText);
if (!reduce) document.fonts.ready.then(() => {
  document.querySelectorAll('[data-reveal]').forEach((el) => {
    const split = SplitText.create(el, { type: 'lines', mask: 'lines' });
    gsap.from(split.lines, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.08,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
  });
});`,
  },
  'fade-up': {
    what: 'Blocks fade and rise slightly as they enter. The quiet default.',
    scripts: [CDN.gsap, CDN.scrollTrigger],
    html: '<div data-fade>...</div>',
    js: `${reduced}
gsap.registerPlugin(ScrollTrigger);
if (!reduce) gsap.utils.toArray('[data-fade]').forEach((el) => gsap.from(el, { y: 32, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } }));`,
  },
  'image-parallax': {
    what: 'Images drift slower than the page inside a cropped frame.',
    scripts: [CDN.gsap, CDN.scrollTrigger],
    html: '<figure class="px"><img data-parallax src="..." alt="..."></figure>',
    css: '.px{overflow:hidden}.px img{height:120%;width:100%;object-fit:cover;will-change:transform}',
    js: `${reduced}
gsap.registerPlugin(ScrollTrigger);
if (!reduce) gsap.utils.toArray('[data-parallax]').forEach((img) => gsap.fromTo(img, { yPercent: -10 }, { yPercent: 10, ease: 'none', scrollTrigger: { trigger: img.parentElement, scrub: true } }));`,
  },
  marquee: {
    what: 'Endless horizontal band of text. Pure CSS, pauses for reduced motion.',
    html: '<div class="marquee" aria-hidden="true"><div class="marquee__track"><span>Open late — noodles — fire — </span><span>Open late — noodles — fire — </span></div></div>',
    css: `.marquee{overflow:hidden;border-block:1px solid var(--line);padding:1rem 0}
.marquee__track{display:flex;width:max-content;animation:marquee 28s linear infinite}
.marquee__track span{font:var(--weight-display) var(--fs-h2)/1 var(--font-display);white-space:nowrap;padding-right:.4em}
@keyframes marquee{to{transform:translateX(-50%)}}`,
  },
  'custom-cursor': {
    what: 'A small dot cursor that grows over links. Desktop only.',
    scripts: [CDN.gsap],
    html: '<div class="cursor" aria-hidden="true"></div>',
    css: `.cursor{position:fixed;top:0;left:0;width:12px;height:12px;border-radius:50%;background:var(--accent);pointer-events:none;z-index:999;translate:-50% -50%;transition:width .3s,height .3s}
.cursor.is-link{width:48px;height:48px}@media (hover:none){.cursor{display:none}}`,
    js: `const c = document.querySelector('.cursor');
if (c && matchMedia('(hover:hover)').matches) {
  const x = gsap.quickTo(c, 'x', { duration: 0.35, ease: 'power3' }), y = gsap.quickTo(c, 'y', { duration: 0.35, ease: 'power3' });
  addEventListener('pointermove', (e) => { x(e.clientX); y(e.clientY); });
  document.querySelectorAll('a,button').forEach((a) => { a.addEventListener('pointerenter', () => c.classList.add('is-link')); a.addEventListener('pointerleave', () => c.classList.remove('is-link')); });
}`,
  },
  'hover-image-reveal': {
    what: 'Hovering list items shows an image that follows the cursor (pairs with the index-list pattern).',
    scripts: [CDN.gsap],
    html: '<ul class="index"><li><a href="#" data-img="img/one.jpg">...</a></li></ul><img class="float-img" alt="" aria-hidden="true">',
    css: '.float-img{position:fixed;top:0;left:0;width:min(28vw,360px);aspect-ratio:4/5;object-fit:cover;pointer-events:none;opacity:0;translate:-50% -50%;z-index:5}@media (hover:none){.float-img{display:none}}',
    js: `const f = document.querySelector('.float-img');
if (f && matchMedia('(hover:hover)').matches) {
  const x = gsap.quickTo(f, 'x', { duration: 0.5, ease: 'power3' }), y = gsap.quickTo(f, 'y', { duration: 0.5, ease: 'power3' });
  addEventListener('pointermove', (e) => { x(e.clientX); y(e.clientY); });
  document.querySelectorAll('[data-img]').forEach((a) => {
    a.addEventListener('pointerenter', () => { f.src = a.dataset.img; gsap.to(f, { opacity: 1, scale: 1, duration: 0.3 }); });
    a.addEventListener('pointerleave', () => gsap.to(f, { opacity: 0, scale: 0.9, duration: 0.3 }));
  });
}`,
  },
  'page-intro': {
    what: 'A short intro: page content fades up after fonts load; optional brand-name curtain.',
    scripts: [CDN.gsap],
    html: '<div class="intro" aria-hidden="true"><span>Brand</span></div>',
    css: '.intro{position:fixed;inset:0;background:var(--ink);color:var(--bg);display:grid;place-items:center;z-index:1000;font:var(--weight-display) var(--fs-h2) var(--font-display)}',
    js: `${reduced}
document.fonts.ready.then(() => {
  const i = document.querySelector('.intro'); if (!i) return;
  if (reduce) return i.remove();
  gsap.timeline().to(i.firstElementChild, { opacity: 0, duration: 0.4, delay: 0.5 }).to(i, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }).add(() => i.remove());
});`,
  },
  'pinned-steps': {
    what: 'A section pins while its steps change on scroll (process, menu courses, timeline).',
    scripts: [CDN.gsap, CDN.scrollTrigger],
    html: '<section class="pin"><div class="pin__frame"><div class="pin__step">1</div><div class="pin__step">2</div><div class="pin__step">3</div></div></section>',
    css: '.pin__frame{height:100svh;display:grid;place-items:center}.pin__step{grid-area:1/1;opacity:0}',
    js: `gsap.registerPlugin(ScrollTrigger);
const steps = gsap.utils.toArray('.pin__step');
const tl = gsap.timeline({ scrollTrigger: { trigger: '.pin', start: 'top top', end: '+=' + steps.length * 100 + '%', pin: '.pin__frame', scrub: true } });
steps.forEach((s, i) => { tl.to(s, { opacity: 1, duration: 0.5 }); if (i < steps.length - 1) tl.to(s, { opacity: 0, duration: 0.5 }, '+=0.5'); });`,
  },
  'webgl-optional': {
    what: 'WebGL is optional and costly. Prefer one restrained effect (e.g. a slow gradient shader or image distortion on hover) only if the brand needs it. Skip it if unsure.',
    note: 'If used, load three.js from https://cdn.jsdelivr.net/npm/three@0/build/three.module.min.js as a module, keep it decorative, and provide a static image fallback.',
  },
};
