// MCP tools: the environment the user's own AI works in.
import { buildRecipe, AXES, RULES, librarySummary } from './recipe.js';
import { PATTERNS, BASE_CSS } from './patterns.js';
import { MOTION } from './motion.js';
import { checkDesign } from './check.js';
import { createStore, MAX_FILE, MAX_PROJECT } from './store.js';
import { screenshot } from './screenshot.js';

export const INSTRUCTIONS = `Taste Engine builds distinctive, award-level websites (not generic AI sites). It holds a taste library measured from ${'~600'} award-winning sites and gives you concrete design decisions. You write the code; the engine supplies taste, checks and hosting.

Always follow this workflow:
1. start_project with the user's request.
2. If the brief is thin, ask the user 2–4 short questions (brand personality, audience, content they have, a site they love). Do not ask more.
3. Translate the brief into feeling scores (0–1) and call get_recipe. The recipe is binding: its fonts, color tokens, type scale, spacing, layout moves and motion.
4. Plan the page: content sections for this brand, mapped onto the recipe's hero kind and section moves. Pick ONE signature moment.
5. Call get_pattern for each layout move and get_motion for each technique you use.
6. write_files: plain HTML/CSS/JS (no build step). Paste the recipe starter (font links, css_tokens, base_css). Use CSS variables, never stray colors or fonts. Images: real photos from images.unsplash.com URLs with descriptive alt text, or simple SVG.
7. preview to see your work (screenshots), then check_design. Fix every error and most warnings. Iterate until it looks intentional.
8. Show the user the preview link and ask for feedback. publish only when the user is happy.
Write real, specific copy for the brand. Never use lorem ipsum or generic phrases.`;

const S = (type, description, extra = {}) => ({ type, description, ...extra });
const feelingSchema = { type: 'object', description: 'Feeling scores 0..1. Give the 4–8 axes that matter for this brand.', properties: Object.fromEntries(Object.entries(AXES).map(([k, d]) => [k, S('number', d, { minimum: 0, maximum: 1 })])), additionalProperties: false };

export const TOOLS = [
  { name: 'start_project', description: 'Create a new website project. Returns the project id and its live preview link. Call this first.', inputSchema: { type: 'object', properties: { name: S('string', 'Short project name, e.g. "Kinjo ramen bar"'), brief: S('string', "The user's request and everything known about the brand, audience and content") }, required: ['name', 'brief'] } },
  { name: 'get_recipe', description: 'Get the design recipe for a project: fonts (free), color tokens, type scale, spacing, layout moves, motion and signature-moment ideas, mixed from award-winning reference sites to match the feeling. Call again with reroll=true for a different direction.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id'), feeling: feelingSchema, keywords: { type: 'array', items: { type: 'string' }, description: 'A few mood words, e.g. ["late-night", "smoky", "loud"]' }, reroll: S('boolean', 'Ask for a different direction than last time') }, required: ['project_id', 'feeling'] } },
  { name: 'get_pattern', description: 'Build instructions for a layout move (structure, CSS using the recipe tokens, mobile, what to avoid). Call without kind to list all moves.', inputSchema: { type: 'object', properties: { kind: S('string', 'e.g. type-statement, full-bleed-media, split-asymmetric, index-list, sticky-stack') } } },
  { name: 'get_motion', description: 'Tested animation code (GSAP, Lenis, CSS) with reduced-motion fallbacks. Call without name to list all techniques.', inputSchema: { type: 'object', properties: { name: S('string', 'e.g. reveal-lines, smooth-scroll, marquee, image-parallax, hover-image-reveal') } } },
  { name: 'write_files', description: 'Create or replace files in the project (html, css, js, svg, json, txt). Requires a recipe first. Returns the preview link.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id'), files: { type: 'array', items: { type: 'object', properties: { path: S('string', 'e.g. index.html, css/style.css, js/main.js'), content: S('string', 'Full file content') }, required: ['path', 'content'] } }, delete: { type: 'array', items: { type: 'string' }, description: 'Paths to delete' } }, required: ['project_id', 'files'] } },
  { name: 'read_file', description: 'Read one file from the project.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id'), path: S('string', 'File path') }, required: ['project_id', 'path'] } },
  { name: 'list_files', description: 'List the files in a project, or list all projects when project_id is omitted.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id (optional)') } } },
  { name: 'preview', description: 'Screenshot the live page so you can see your work (desktop and/or mobile), plus the preview link. Screenshots are limited per day on the free plan, so use them at real checkpoints.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id'), page: S('string', 'Path, default index.html'), view: { type: 'string', enum: ['desktop', 'mobile', 'both', 'none'], description: 'Default desktop' } }, required: ['project_id'] } },
  { name: 'check_design', description: 'Check the project for generic-AI patterns and quality problems (off-recipe fonts/colors, AI gradients, generic copy, emoji icons, template layouts, accessibility). Returns a score and fixes.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id') }, required: ['project_id'] } },
  { name: 'publish', description: 'Publish the site at a public link. Only after the user approves. Requires a passing check_design after the last change.', inputSchema: { type: 'object', properties: { project_id: S('string', 'Project id'), slug: S('string', 'URL name, e.g. kinjo-ramen'), override_reason: S('string', 'Only if publishing despite a failing check: why') }, required: ['project_id'] } },
];

const text = (t) => ({ content: [{ type: 'text', text: t }] });
const fail = (t) => ({ content: [{ type: 'text', text: t }], isError: true });
const json = (o) => '```json\n' + JSON.stringify(o, null, 2) + '\n```';
const EXT = /\.(html?|css|js|mjs|svg|json|txt|md|xml|webmanifest)$/i;

export async function callTool(name, args, env, origin) {
  const store = createStore(env.DB);
  const previewUrl = (pid, page = '') => `${origin}/p/${pid}/${page}`;
  const needProject = async () => {
    const p = args.project_id && (await store.getProject(args.project_id));
    if (!p) throw new UserError(`Unknown project_id "${args.project_id}". Call start_project or list_files.`);
    return p;
  };

  switch (name) {
    case 'start_project': {
      const pid = await store.createProject(String(args.name).slice(0, 80), String(args.brief || '').slice(0, 4000));
      const lib = librarySummary();
      return text(`Project created.\n\nproject_id: ${pid}\npreview: ${previewUrl(pid)}\n\nNext: if the brief is missing brand personality, audience or real content, ask the user 2–4 short questions. Then call get_recipe with feeling scores (0–1) on these axes:\n${Object.entries(AXES).map(([k, d]) => `- ${k}: ${d}`).join('\n')}\n\nTaste library: ${lib.sites} reference sites, ${lib.pieces} design pieces.`);
    }

    case 'get_recipe': {
      const p = await needProject();
      const memory = await store.memory();
      const prev = p.recipe ? JSON.parse(p.recipe) : null;
      const avoidSites = args.reroll && prev ? prev.pieceSites : [];
      const recipe = buildRecipe({ feeling: args.feeling || {}, keywords: args.keywords || [], memory, avoidSites });
      recipe.starter.base_css = BASE_CSS;
      await store.setRecipe(p.id, recipe);
      await store.remember(recipe.pieceSites);
      const { pieceSites, usedSites, ...shown } = recipe;
      const tok = recipe.color.tokens;
      const summary = `Recipe ${recipe.recipe_id} for "${p.name}"

Type: ${recipe.typography.display.family} (display) + ${recipe.typography.text.family} (text)${recipe.typography.labels ? ` + ${recipe.typography.labels.family} (labels)` : ''}, display ${recipe.typography.scale.display}
Color (${recipe.color.mode}, ${recipe.color.strategy}): bg ${tok.bg}, ink ${tok.ink}, accent ${tok.accent}
Layout: hero = ${recipe.layout.hero.kind}; moves = ${recipe.layout.section_moves.map((m) => m.kind).join(', ')}
Motion: ${recipe.motion.character} (${recipe.motion.techniques.join(', ') || 'none'})
Details: ${recipe.details.corners} corners, ${recipe.details.hairlines ? 'hairlines' : 'no hairlines'}, ${recipe.details.image_treatment}

This recipe is binding. Paste starter.font_links into <head>, starter.css_tokens and starter.base_css at the top of your CSS. Then get_pattern for each move and get_motion for each technique.

`;
      return text(summary + json(shown));
    }

    case 'get_pattern': {
      if (!args.kind) return text('Layout moves:\n' + Object.entries(PATTERNS).map(([k, v]) => `- ${k}: ${v.when}`).join('\n'));
      const pat = PATTERNS[args.kind];
      if (!pat) return fail(`Unknown pattern "${args.kind}". Available: ${Object.keys(PATTERNS).join(', ')}`);
      return text(`# ${pat.title}\nWhen: ${pat.when}\n\nStructure:\n\`\`\`html\n${pat.structure}\n\`\`\`\nCSS (uses recipe tokens):\n\`\`\`css\n${pat.css}\n\`\`\`\nMobile: ${pat.mobile}\nAvoid: ${pat.avoid}\n\nAdapt the structure to the real content; do not copy class names blindly.`);
    }

    case 'get_motion': {
      if (!args.name) return text('Motion techniques:\n' + Object.entries(MOTION).map(([k, v]) => `- ${k}: ${v.what}`).join('\n'));
      const m = MOTION[args.name];
      if (!m) return fail(`Unknown technique "${args.name}". Available: ${Object.keys(MOTION).join(', ')}`);
      const parts = [`# ${args.name}\n${m.what}`];
      if (m.head) parts.push('In <head>:\n```html\n' + m.head.join('\n') + '\n```');
      if (m.scripts) parts.push('Before </body>, load once per page (skip duplicates):\n```html\n' + m.scripts.map((s) => `<script src="${s}"></script>`).join('\n') + '\n```');
      if (m.html) parts.push('Markup:\n```html\n' + m.html + '\n```');
      if (m.css) parts.push('CSS:\n```css\n' + m.css + '\n```');
      if (m.js) parts.push('JS (after the scripts):\n```js\n' + m.js + '\n```');
      if (m.note) parts.push(m.note);
      return text(parts.join('\n\n'));
    }

    case 'write_files': {
      const p = await needProject();
      if (!p.recipe) return fail('No recipe yet. Call get_recipe first: the files must follow the recipe.');
      const files = (args.files || []).map((f) => ({ path: String(f.path || '').replace(/^\/+/, ''), content: String(f.content ?? '') }));
      for (const f of files) {
        if (!f.path || f.path.includes('..') || !EXT.test(f.path)) return fail(`Bad path "${f.path}". Use relative paths ending in .html .css .js .svg .json .txt .md.`);
        if (f.content.length > MAX_FILE) return fail(`${f.path} is too large (${f.content.length} chars, max ${MAX_FILE}). Split it.`);
      }
      const size = (await store.projectSize(p.id)) + files.reduce((s, f) => s + f.content.length, 0);
      if (size > MAX_PROJECT) return fail(`Project would exceed ${MAX_PROJECT} characters. Remove unused files.`);
      await store.writeFiles(p.id, files, (args.delete || []).map(String));
      const list = await store.listFiles(p.id);
      return text(`Saved ${files.length} file(s)${args.delete?.length ? `, deleted ${args.delete.length}` : ''}.\nPreview: ${previewUrl(p.id)}\nFiles: ${list.map((f) => f.path).join(', ')}\n\nNext: preview to look at it, then check_design.`);
    }

    case 'read_file': {
      const p = await needProject();
      const f = await store.readFile(p.id, String(args.path).replace(/^\/+/, ''));
      return f ? text(f.content) : fail(`No file "${args.path}".`);
    }

    case 'list_files': {
      if (!args.project_id) {
        const ps = await store.listProjects();
        return text(ps.length ? ps.map((x) => `- ${x.name} (project_id ${x.id})${x.published_at ? ` published: ${origin}/sites/${x.slug}/` : ''} preview: ${previewUrl(x.id)}`).join('\n') : 'No projects yet.');
      }
      const p = await needProject();
      const list = await store.listFiles(p.id);
      return text(`${p.name}: ${list.length} file(s)\n` + list.map((f) => `- ${f.path} (${f.size} chars)`).join('\n') + `\nPreview: ${previewUrl(p.id)}`);
    }

    case 'preview': {
      const p = await needProject();
      const page = String(args.page || '').replace(/^\/+/, '');
      const url = previewUrl(p.id, page);
      const view = args.view || 'desktop';
      const content = [{ type: 'text', text: `Preview: ${url}` }];
      if (view !== 'none') {
        const shots = await screenshot(env, url, view);
        if (shots.error) content.push({ type: 'text', text: `Screenshot not available: ${shots.error}. Open the preview link to check visually, and rely on check_design.` });
        for (const s of shots.images || []) content.push({ type: 'text', text: `${s.label} (${s.width}×${s.height}):` }, { type: 'image', data: s.data, mimeType: 'image/jpeg' });
        if (shots.images?.length) content.push({ type: 'text', text: 'Look critically: does it match the recipe and feel intentional, specific and premium? Fix what does not, then check_design.' });
      }
      return { content };
    }

    case 'check_design': {
      const p = await needProject();
      const files = await store.allFiles(p.id);
      const result = checkDesign(files, p.recipe ? JSON.parse(p.recipe) : null);
      await store.saveCheck(p.id, result);
      const lines = result.issues.map((i) => `- [${i.severity}] ${i.rule}: ${i.detail} → ${i.fix}`);
      return text(`Design check: ${result.score}/100 ${result.passed ? '(passed)' : '(not passing yet)'}\n${lines.join('\n') || 'No issues found.'}\n\n${result.passed ? 'Show the user the preview and ask for feedback before publishing.' : 'Fix the issues, write_files, then check again.'}`);
    }

    case 'publish': {
      const p = await needProject();
      const fresh = p.last_check_at && (!p.last_write_at || p.last_check_at >= p.last_write_at);
      if (!fresh) return fail('Run check_design after your last change before publishing.');
      if (!p.last_check_passed && !args.override_reason) return fail(`The last design check did not pass (score ${p.last_check_score}). Fix the issues, or pass override_reason if the user insists.`);
      const slug = String(args.slug || p.slug || p.name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || p.id;
      if (await store.slugTaken(slug, p.id)) return fail(`The name "${slug}" is taken. Choose another slug.`);
      await store.publish(p.id, slug);
      return text(`Published: ${origin}/sites/${slug}/\nIt updates whenever you write files to this project.`);
    }
  }
  return fail(`Unknown tool ${name}`);
}

export class UserError extends Error {}
export { RULES };
