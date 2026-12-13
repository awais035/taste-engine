# Put the Taste Engine online (free) and connect your AI

About 20 minutes, no credit card, nothing to install on your computer.
GitHub builds and deploys everything to your free Cloudflare account.

## 1. Cloudflare account (5 min)

1. Sign up free at https://dash.cloudflare.com/sign-up
2. In the left menu open **Workers & Pages** (on newer dashboards: **Compute → Workers & Pages**).
   If it asks you to choose a **workers.dev subdomain**, pick one (e.g. `awais`). Your server will live at
   `https://taste-engine.<subdomain>.workers.dev`.
3. Copy your **Account ID**: it is shown on the Workers & Pages overview page (right side), and it is
   the long code in the dashboard address bar after `dash.cloudflare.com/`.

## 2. API token so GitHub can deploy (3 min)

1. Top right profile icon → **My Profile → API Tokens → Create Token**.
2. Use the template **Edit Cloudflare Workers**.
3. Under **Permissions** click **+ Add more** twice and add:
   - Account → **D1** → Edit
   - Account → **Browser Rendering** → Edit
4. **Account Resources**: Include → your account. **Zone Resources**: All zones.
5. **Continue to summary → Create Token**. Copy the token now (it is shown once).

## 3. Choose your owner secret

This is the password inside your private MCP address. Make it 24+ random letters and numbers,
for example from a password generator (letters, numbers, `-` and `_` only). Keep it private:
anyone with it can use your server.

## 4. Add the three secrets to GitHub (2 min)

In your `taste-engine` repository: **Settings → Secrets and variables → Actions → New repository secret**.
Add these three:

| Name | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | the token from step 2 |
| `CLOUDFLARE_ACCOUNT_ID` | the account id from step 1 |
| `OWNER_SECRET` | your secret from step 3 |

## 5. Upload the new files (3 min)

1. On the repository's main page: **Add file → Upload files**, drag in the **`mcp-server`** folder
   and **`SETUP-MCP-SERVER.md`**, then **Commit changes**.
2. The workflow file is hidden, so add it by hand: **Add file → Create new file**, name it
   `.github/workflows/deploy.yml`, paste the contents of that file from the zip, **Commit changes**.

## 6. Deploy (3 min)

**Actions → Deploy MCP server → Run workflow → Run workflow.**
When it turns green, open the run: the summary shows your server address. Open it in a browser;
it should say **"Taste Engine is running"** with 618 sites.

Your private MCP address is:

```
https://taste-engine.<subdomain>.workers.dev/s/<OWNER_SECRET>/mcp
```

## 7. Connect your AI

**Claude** (claude.ai or the desktop app, on plans that allow custom connectors):
Settings → **Connectors → Add custom connector** → name `Taste Engine`, URL = your MCP address → Add.
Then in a new chat turn the connector on and say:
> Use Taste Engine to build a website for a late-night ramen bar in Lahore called Kinjo.

**Cursor** (works on the free plan): Settings → MCP → Add new MCP server, or put this in `~/.cursor/mcp.json`:

```json
{ "mcpServers": { "taste-engine": { "url": "https://taste-engine.<subdomain>.workers.dev/s/<OWNER_SECRET>/mcp" } } }
```

**VS Code (Copilot Chat)**: Command palette → *MCP: Add Server* → HTTP → paste the MCP address.

## What your AI can do with it

| Tool | What it does |
|---|---|
| `start_project` | new project + live preview link |
| `get_recipe` | the design direction: free fonts, color tokens, type scale, spacing, layout moves, motion, signature-moment ideas, mixed from 618 reference sites |
| `get_pattern` / `get_motion` | build instructions and tested animation code |
| `write_files` / `read_file` / `list_files` | the project's HTML/CSS/JS |
| `preview` | screenshots so the AI sees its own work (free plan: about 10 browser-minutes a day) |
| `check_design` | catches generic-AI patterns and quality problems, with fixes |
| `publish` | public link at `/sites/<name>/` |

## Updating later

- Changed code or a new library: upload the changed files, then run **Deploy MCP server** again.
- New taste library after a capture run: in `mcp-server`, run
  `node scripts/prepare-library.mjs <unzipped library folder> data/library.json`, upload
  `data/library.json`, deploy again. (Or send the library to Claude and ask for the new file.)
