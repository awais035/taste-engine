# Taste Engine MCP server

Owner-mode MCP server on Cloudflare Workers (free plan). The user's own AI (Claude, Cursor,
ChatGPT, VS Code) connects to it and gets the taste library, design checks, previews and hosting.

- `src/index.js`: routes: MCP endpoint, previews `/p/<id>/`, published sites `/sites/<slug>/`
- `src/tools.js`: the 10 MCP tools and the workflow instructions sent to the AI
- `src/recipe.js`: recipe engine (scores pieces on their own design properties, seeded variety, site memory)
- `src/fonts.js`: free font catalog and paid-to-free font matching
- `src/color.js`: OKLCH color tokens with guaranteed contrast
- `src/patterns.js`, `src/motion.js`: layout moves and tested animation code
- `src/check.js`: the design checker
- `data/library.json`: the taste library (from `scripts/prepare-library.mjs`)

Deploy: see `../SETUP-MCP-SERVER.md`. Local: `npx wrangler d1 migrations apply taste-engine --local`,
put `OWNER_SECRET="..."` in `.dev.vars`, `npx wrangler dev`, then `npm run smoke`.
