#!/usr/bin/env node
// One-command deploy (used by the GitHub "Deploy MCP server" workflow, also works locally).
// Needs env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, OWNER_SECRET (16+ characters).
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: ['pipe', 'pipe', 'inherit'], encoding: 'utf8', env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' }, ...opts });
const step = (m) => console.log(`\n▶ ${m}`);

for (const k of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'OWNER_SECRET']) if (!process.env[k]) { console.error(`Missing ${k}. Add it under GitHub → Settings → Secrets and variables → Actions.`); process.exit(1); }
if (process.env.OWNER_SECRET.length < 16 || !/^[A-Za-z0-9_-]+$/.test(process.env.OWNER_SECRET)) { console.error('OWNER_SECRET must be at least 16 characters, letters/numbers/-/_ only.'); process.exit(1); }
if (!fs.existsSync('data/library.json')) { console.error('data/library.json is missing. Run: node scripts/prepare-library.mjs <library folder>'); process.exit(1); }

step('Finding or creating the D1 database "taste-engine"');
let dbs = JSON.parse(run('npx wrangler d1 list --json'));
let db = dbs.find((d) => d.name === 'taste-engine');
if (!db) { run('npx wrangler d1 create taste-engine', { stdio: 'inherit' }); dbs = JSON.parse(run('npx wrangler d1 list --json')); db = dbs.find((d) => d.name === 'taste-engine'); }
if (!db) { console.error('Could not create the database. Check the API token has D1 Edit permission.'); process.exit(1); }
const cfg = fs.readFileSync('wrangler.jsonc', 'utf8').replace(/"database_id":\s*"[^"]*"/, `"database_id": "${db.uuid}"`);
fs.writeFileSync('wrangler.jsonc', cfg);
console.log(`Database id ${db.uuid}`);

step('Creating tables (migrations)');
run('npx wrangler d1 migrations apply taste-engine --remote', { stdio: 'inherit' });

step('Deploying the Worker');
const out = run('npx wrangler deploy');
console.log(out);
const url = (out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/) || [])[0];

step('Setting the owner secret');
execSync('npx wrangler secret put OWNER_SECRET', { input: process.env.OWNER_SECRET, stdio: ['pipe', 'inherit', 'inherit'], env: { ...process.env, CI: 'true' } });

console.log(`\n✅ Deployed.${url ? `\nServer:      ${url}\nMCP address: ${url}/s/<your OWNER_SECRET>/mcp` : ''}\nOpen the server address in a browser: it should say "Taste Engine is running".`);
if (process.env.GITHUB_STEP_SUMMARY && url) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Taste Engine deployed\nServer: ${url}\n\nMCP address: \`${url}/s/<your OWNER_SECRET>/mcp\`\n`);
