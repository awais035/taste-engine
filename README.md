# Taste Engine: Extractor

Step 1 of the taste engine. It visits every reference site, measures its design DNA, breaks
that DNA into reusable **taste pieces**, and builds one **taste library** that the recipe
engine and MCP server search.

The library is organised by **feeling, not by category**. A restaurant request can pull its
type from an agency site, its color from a fashion label and its motion from a tech product.

## Fastest: run it on GitHub (free, ~15–25 min)

See **RUN-ON-GITHUB.md**: 20 machines capture in parallel and you download the finished library.

## Run it (on your computer)

Requires Node 20+.

```bash
cd extractor
npm install
npm run setup                     # downloads Chromium for Playwright (one time)
npm test                          # 3 local sample pages, about 1 minute: confirms everything works

npm run capture -- --limit 10     # try 10 real sites first
npm run capture                   # all 652 sites in sites.csv (resumes where it stopped)
npm run library                   # turns captures into the taste library
npm run query -- "late-night ramen bar, bold, warm, playful"
```

Rough cost of a full run: ~25 s per site at 2 at a time, so **about 2–3 hours** and
**~1 GB** of screenshots. Re-running skips sites already captured (`--force` to redo).
Options: `--fast` (skips mobile, ~2x faster), `--shard 3/20` (one slice of the list), `--concurrency 3`, `--only "cal.com"`, `--sites other.csv`, `--out ../data`.
Failures are logged to `data/capture-log.jsonl`; just run capture again to retry them.

## What it produces

```
data/sites/<site>/
  dna.json            raw measurements (no copy text, no images, no code)
  hero-desktop.jpg    first screen at 1440×900
  full-desktop.jpg    page strip up to 9000 px
  hero-mobile.jpg     first screen at 390×844
library/
  sites.json          one entry per site: feeling scores, tags, award weight
  pieces.jsonl        the taste pieces (one JSON per line)
  stats.json          spread of the library across feelings, kinds and tags
```

### What is measured per site

| Area | Measured |
|---|---|
| Typography | display and text families, serif/sans/mono, type scale ratio, display size in vw, weight, tracking, line height, uppercase labels, italic accents |
| Color | background, ink and accent in OKLCH, palette shares, strategy (monochrome, neutral + accent, multicolor, tinted), contrast, gradients |
| Layout | page sections, each classified (type statement, full-bleed media, split, asymmetric split, grid-N, centered stack, offset column, long read), columns, media share, offset |
| Motion | GSAP, ScrollTrigger, Lenis, Locomotive, Three.js/WebGL, Barba, Lottie, Framer; scroll-reveal share (measured by scrolling), marquees, custom cursors, video |
| Details | corner style (sharp/soft/round/pill), hairlines, shadows, glass, blend modes, grain, grayscale imagery |
| Composition | number of sections, rhythm, color blocking, whitespace, nav style, site builder |

### Taste pieces

Each site becomes ~7–11 pieces: `type`, `color`, `motion`, `detail`, `composition` and up to
six `layout` pieces (hero + distinct section types). Every piece carries:

- **feel**: 11 scores from 0 to 1: darkness, contrast, colorfulness, warmth, density,
  scale, softness, motion, asymmetry, formality, playfulness
- **weight**: from the Awwwards award (Site of the Month 1.0 → no award 0.45), so stronger
  sites count more without anyone hand-picking
- **attrs**: the concrete design values the AI will build from

### Query preview

`npm run query` is an early version of the recipe engine. It turns words into a feeling (a small
built-in word list for now, an AI step later), searches all pieces from every category, and
picks one piece per slot. It prefers a different source site for each slot as long as that
site fits almost as well, and uses a seed so the same words still give varied mixes.

## Rules it follows

- Checks each site's `robots.txt` and skips sites that disallow it (user agent `TasteEngineBot`).
- Visits sites gently: 2 at a time with a pause between them.
- Stores **measurements only**: no page text, images, fonts or code. Screenshots are internal
  references for the vision step and are never shown to users or copied into output.
- Every generated site must be original. The library supplies principles and values, never a
  copy of anyone's page.

## Next steps

1. Run the full capture and check `library/stats.json` and a handful of sites by eye.
2. Vision pass: send screenshots to a vision model to add feeling words and spot what the
   numbers miss (art direction, imagery style, signature moments).
3. Recipe engine: compatibility rules between pieces, AI translation of requests into feelings,
   and design memory so repeat requests never get the same mix.
4. MCP server on Cloudflare that serves recipes to Claude, Cursor and ChatGPT.
