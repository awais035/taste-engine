# Upgrade to Eligo (accounts, dashboard, admin, product site)

About 15 minutes. Your existing projects are kept.

## 1. Deploy
Already done for you: this update was pushed to GitHub and Cloudflare builds it automatically.
The new database tables (users, sessions, invites) are created by the server on its first request,
so there is no SQL to run.

## 2. Create your super admin account (once)
Open `https://taste-engine.<your-subdomain>.workers.dev/setup`, enter your **OWNER_SECRET**, your
name, email and a password. You get your **personal MCP link**: copy it (it is shown once).

- Your existing projects move to your account automatically.
- Your old connector link (`/s/<secret>/mcp`) keeps working, but switch Claude to the new personal
  link: Settings → Connectors → Eligo → edit the URL.
- `/setup` only works once. After that it redirects to sign in.

## 3. Invite people
Sign in → **Admin** → **Invite someone** (email, name, role User or Admin) → copy the invite link and
send it (WhatsApp, email…). It works once and expires in 7 days. They set their own password and get
their own MCP link.

| | Super admin (you) | Admin | User |
|---|---|---|---|
| Own projects, previews, download, delete | ✓ | ✓ | ✓ |
| See all users and projects | ✓ | ✓ | |
| Disable / enable users | ✓ | ✓ (users only) | |
| Delete any project | ✓ | ✓ | |
| Create users and admins, reset links | ✓ | | |
| Change roles, delete accounts | ✓ | | |

## 4. Your domain (when you buy eligo.design)
Add the domain to Cloudflare (or buy it there), then **Workers & Pages → taste-engine → Settings →
Domains & Routes → Add → Custom domain → eligo.design**. Everything (site, sign-in, MCP links,
previews) then works on eligo.design. Make new MCP links afterwards so they use the new address.

## What changed
- **No publishing.** Eligo only hosts private previews. People download the code (dashboard →
  Download) and host it anywhere. The `publish` tool is gone; `delete_project` is new.
- **Previews are never indexed** (`robots.txt` + `X-Robots-Tag: noindex`) and run **sandboxed**, so
  code in a preview cannot act as a signed-in person. Old `/sites/…` links answer *410 Gone* so search
  engines drop them.
- **Accounts:** invite-only, passwords hashed, 30-day sessions, lockout after 5 wrong passwords,
  personal MCP links stored only as hashes (shown once, replaceable anytime).
- **Engine fix:** section headings were capped too small; body text is now at least 16px.
