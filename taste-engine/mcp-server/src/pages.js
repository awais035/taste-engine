// Server-rendered shells for sign-in, setup, invites, the dashboard and the admin panel.
// Styled with the eligo.design recipe (Bodoni Moda + Manrope, deep green ink, bronze accent).
const CSS = `:root{--bg:#fff;--surface:#f3f3f3;--surface-2:#e8e8e8;--ink:#203727;--muted:#445c4b;--line:#d7d7d7;--accent:#846f37;--on-accent:#fff;--danger:#8a2d1f;--font-display:'Bodoni Moda',Georgia,serif;--font-text:'Manrope',system-ui,sans-serif;--radius:6px;--gutter:clamp(20px,4vw,56px)}
*,*::before,*::after{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:400 15px/1.55 var(--font-text);-webkit-font-smoothing:antialiased}
a{color:inherit}h1,h2,h3{font-family:var(--font-display);font-weight:400;line-height:1.05;margin:0 0 .4em}h1{font-size:clamp(40px,6vw,72px)}h2{font-size:clamp(26px,3vw,36px)}
em{font-style:italic;color:var(--accent)}.label{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 .75rem}
.muted{color:var(--muted)}.small{font-size:13px}
.top{display:flex;justify-content:space-between;align-items:center;padding:1rem var(--gutter);border-bottom:1px solid var(--line)}
.mark{font:italic 400 26px/1 var(--font-display);text-decoration:none}.mark span{color:var(--accent)}
.top nav{display:flex;gap:1.5rem;align-items:center;font-size:14px;font-weight:500}.top nav a{text-decoration:none}.top nav a:hover,.top nav a[aria-current]{text-decoration:underline;text-underline-offset:4px}
.wrap{max-width:1120px;margin:0 auto;padding:3rem var(--gutter) 5rem}
.narrow{max-width:460px;margin:0 auto;padding:12vh var(--gutter) 4rem}
section{padding:2.5rem 0;border-top:1px solid var(--line)}section:first-of-type{border-top:0;padding-top:0}
.head{display:flex;justify-content:space-between;align-items:end;gap:1rem;margin-bottom:1.25rem;flex-wrap:wrap}
form{display:grid;gap:1rem}label{display:grid;gap:.35rem;font-size:13px;font-weight:500}
input,select{font:inherit;padding:.75em .9em;border:1px solid var(--line);border-radius:var(--radius);background:var(--bg);color:var(--ink);width:100%}
input:focus,select:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.4em;font:500 14px/1 var(--font-text);padding:.85em 1.2em;border-radius:var(--radius);border:1px solid var(--ink);background:var(--ink);color:var(--bg);cursor:pointer;text-decoration:none;white-space:nowrap}
.btn:hover{background:var(--accent);border-color:var(--accent)}.btn.ghost{background:transparent;color:var(--ink)}.btn.ghost:hover{background:var(--surface)}
.btn.danger{background:transparent;color:var(--danger);border-color:var(--line)}.btn.danger:hover{background:var(--danger);color:#fff;border-color:var(--danger)}
.btn.sm{padding:.55em .8em;font-size:13px}.btn[disabled]{opacity:.5;cursor:default}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-weight:500;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:.6rem .5rem;border-bottom:1px solid var(--ink)}
td{padding:.85rem .5rem;border-bottom:1px solid var(--line);vertical-align:middle}td.actions{text-align:right;white-space:nowrap}td.actions .btn{margin-left:.35rem}
.pname{font:400 20px/1.2 var(--font-display)}.pill{display:inline-block;font-size:12px;padding:.2em .6em;border:1px solid var(--line);border-radius:999px}
.pill.ok{border-color:var(--ink)}.pill.off{color:var(--danger)}.pill.inv{color:var(--accent);border-color:var(--accent)}
.notice{padding:1rem 1.1rem;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:var(--radius);background:var(--surface);margin:1rem 0}
.secret{display:flex;gap:.5rem;margin-top:.6rem}.secret input{font-family:ui-monospace,monospace;font-size:13px}
.err{color:var(--danger);font-size:14px;min-height:1.2em;margin:0}
.stats{display:grid;grid-template-columns:repeat(5,1fr);border-top:1px solid var(--line)}.stats div{padding:1rem 0}.stats dt{font-size:12px;color:var(--muted)}.stats dd{margin:.2rem 0 0;font:400 40px/1 var(--font-display)}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:1.25rem;margin-top:1rem}.steps div{border-top:1px solid var(--line);padding-top:.8rem}.steps h3{font-size:20px}
.empty{padding:2rem 0;color:var(--muted)}
@media (max-width:760px){.stats{grid-template-columns:repeat(2,1fr)}.steps{grid-template-columns:1fr}td.hide,th.hide{display:none}.top nav{gap:1rem}}`;

const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital@0;1&family=Manrope:wght@400;500;700&display=swap">';

// Shared browser helpers
const HELPERS = `const $=(s,r=document)=>r.querySelector(s);
const esc=(s)=>String(s??'').replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,opts={}){const r=await fetch('/api'+path,{method:opts.method||'GET',headers:opts.body?{'Content-Type':'application/json'}:{},body:opts.body?JSON.stringify(opts.body):undefined,credentials:'same-origin'});
 if(r.status===401&&!opts.noRedirect){location.href='/login';throw new Error('signed out')}const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong.');return d}
const when=(t)=>t?new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—';
function copyBox(value){return '<div class="secret"><input readonly value="'+esc(value)+'" onclick="this.select()"><button class="btn sm" type="button" onclick="navigator.clipboard.writeText(this.previousElementSibling.value);this.textContent=\\'Copied\\'">Copy</button></div>'}
async function signOut(){await api('/logout',{method:'POST',noRedirect:true}).catch(()=>{});location.href='/login'}`;

function page(title, body, script = '', { nav = '' } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title} · Eligo</title>${FONTS}<style>${CSS}</style></head><body>
<header class="top"><a class="mark" href="/">Eligo<span>.</span></a>${nav}</header>${body}<script>${HELPERS}\n${script}</script></body></html>`;
}

const appNav = (current, admin) => `<nav aria-label="Account"><a href="/app" ${current === 'app' ? 'aria-current="page"' : ''}>Projects</a>${admin ? `<a href="/admin" ${current === 'admin' ? 'aria-current="page"' : ''}>Admin</a>` : '<span id="adminLink"></span>'}<a href="#" onclick="signOut();return false">Sign out</a></nav>`;

const CONNECT_STEPS = `<div class="steps">
<div><h3>Claude</h3><p class="small muted">Settings → Connectors → Add custom connector. Name it Eligo, paste your link, leave sign-in on none.</p></div>
<div><h3>Cursor</h3><p class="small muted">Settings → MCP → Add new server, type HTTP, paste your link as the URL.</p></div>
<div><h3>VS Code</h3><p class="small muted">Command palette → MCP: Add Server → HTTP, then paste your link.</p></div></div>
<p class="small muted">Then ask: “Use Eligo to build a website for …”. Keep your link private: anyone with it can use your account.</p>`;

export const loginPage = () => page('Sign in', `<main class="narrow">
<p class="label">Invite only</p><h1>Sign <em>in.</em></h1>
<form id="f"><label>Email<input name="email" type="email" autocomplete="email" required></label>
<label>Password<input name="password" type="password" autocomplete="current-password" required></label>
<p class="err" id="e" role="alert"></p><button class="btn" type="submit">Sign in</button></form>
<p class="small muted" style="margin-top:2rem">No account? Eligo is invite only. <a href="mailto:hello@eligo.design?subject=Eligo%20invite">Request an invite</a>.</p></main>`,
`$('#f').onsubmit=async(ev)=>{ev.preventDefault();$('#e').textContent='';const f=new FormData(ev.target);
try{await api('/login',{method:'POST',body:{email:f.get('email'),password:f.get('password')},noRedirect:true});location.href='/app'}catch(x){$('#e').textContent=x.message}}`);

export const setupPage = () => page('Set up', `<main class="narrow" id="m">
<p class="label">One-time setup</p><h1>Create the <em>owner</em> account.</h1>
<p class="muted small">This makes the single super admin. It only works once, and needs the OWNER_SECRET you set in Cloudflare.</p>
<form id="f"><label>Owner secret<input name="owner_secret" type="password" required></label>
<label>Your name<input name="name" autocomplete="name"></label>
<label>Email<input name="email" type="email" autocomplete="email" required></label>
<label>Password (10+ characters)<input name="password" type="password" autocomplete="new-password" minlength="10" required></label>
<p class="err" id="e" role="alert"></p><button class="btn" type="submit">Create owner account</button></form></main>`,
`api('/setup',{noRedirect:true}).then((d)=>{if(!d.needed)location.href='/login'});
$('#f').onsubmit=async(ev)=>{ev.preventDefault();$('#e').textContent='';const f=Object.fromEntries(new FormData(ev.target));
try{const d=await api('/setup',{method:'POST',body:f,noRedirect:true});$('#m').innerHTML='<p class="label">Done</p><h1>You are the <em>owner.</em></h1><p>This is your personal MCP link. It is shown once, so copy it now. You can make a new one anytime from your dashboard.</p>'+copyBox(d.mcp_url)+'<p style="margin-top:2rem"><a class="btn" href="/app">Open dashboard</a></p>'}catch(x){$('#e').textContent=x.message}}`);

export const invitePage = (token) => page('Accept invite', `<main class="narrow" id="m"><p class="muted">Checking your invite…</p></main>`,
`const T=${JSON.stringify(token)};
api('/invite/'+T,{noRedirect:true}).then((d)=>{$('#m').innerHTML='<p class="label">'+(d.role==='admin'?'Admin invite':'Invite')+'</p><h1>Welcome to <em>Eligo.</em></h1><p class="muted small">Set a password for '+esc(d.email)+'.</p><form id="f"><label>Your name<input name="name" value="'+esc(d.name)+'" autocomplete="name"></label><label>Password (10+ characters)<input name="password" type="password" autocomplete="new-password" minlength="10" required></label><p class="err" id="e" role="alert"></p><button class="btn" type="submit">Create my account</button></form>';
 $('#f').onsubmit=async(ev)=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));try{const r=await api('/invite/'+T,{method:'POST',body:f,noRedirect:true});
 $('#m').innerHTML='<p class="label">You are in</p><h1>Connect your <em>AI.</em></h1><p>This is your personal MCP link. It is shown once, so copy it now.</p>'+copyBox(r.mcp_url)+${JSON.stringify(CONNECT_STEPS)}+'<p style="margin-top:2rem"><a class="btn" href="/app">Open dashboard</a></p>'}catch(x){$('#e').textContent=x.message}}})
.catch((x)=>{$('#m').innerHTML='<h1>Link <em>expired.</em></h1><p class="muted">'+esc(x.message)+' Ask for a new invite.</p>'})`);

export const appPage = () => page('Projects', `<main class="wrap">
<section><div class="head"><div><p class="label" id="hello">Your workspace</p><h1>Your <em>projects.</em></h1></div></div>
<div id="projects"><p class="empty">Loading…</p></div></section>
<section id="connect"><div class="head"><div><p class="label">Connect</p><h2>Your MCP link</h2></div><button class="btn ghost" id="newLink" type="button">Make a new link</button></div>
<p class="muted small" id="linkState"></p><div id="linkBox"></div>${CONNECT_STEPS}</section>
<section><p class="label">Account</p><h2>Change password</h2>
<form id="pw" style="max-width:420px"><label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
<label>New password (10+ characters)<input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
<p class="err" id="pwe" role="alert"></p><button class="btn" type="submit">Update password</button></form></section></main>`,
`async function loadMe(){const d=await api('/me');$('#hello').textContent=(d.user.name||d.user.email)+' · '+d.user.role.replace('superadmin','super admin');
 if(d.can.admin)$('#adminLink').outerHTML='<a href="/admin">Admin</a>';
 $('#linkState').textContent=d.user.has_mcp_link?'You have an active link. For safety it is only shown when created. Making a new link stops the old one.':'You have no link yet. Make one to connect your AI.'}
async function loadProjects(){const d=await api('/projects');const el=$('#projects');
 if(!d.projects.length){el.innerHTML='<p class="empty">No projects yet. Connect your AI below and ask it to build something with Eligo.</p>';return}
 el.innerHTML='<table><thead><tr><th>Project</th><th class="hide">Updated</th><th class="hide">Check</th><th class="hide">Files</th><th></th></tr></thead><tbody>'+d.projects.map((p)=>'<tr><td><div class="pname">'+esc(p.name)+'</div></td><td class="hide small muted">'+when(p.updated_at)+'</td><td class="hide">'+(p.last_check_score==null?'<span class="small muted">—</span>':'<span class="pill '+(p.last_check_passed?'ok':'')+'">'+p.last_check_score+'/100</span>')+'</td><td class="hide small">'+p.files+'</td><td class="actions"><a class="btn sm ghost" href="'+esc(p.preview_url)+'" target="_blank" rel="noopener">Preview</a><a class="btn sm ghost" href="/api/projects/'+p.id+'/download">Download</a><button class="btn sm danger" data-del="'+p.id+'" data-name="'+esc(p.name)+'">Delete</button></td></tr>').join('')+'</tbody></table>';
 el.querySelectorAll('[data-del]').forEach((b)=>b.onclick=async()=>{if(!confirm('Delete “'+b.dataset.name+'” and its preview link? This cannot be undone.'))return;b.disabled=true;await api('/projects/'+b.dataset.del,{method:'DELETE'});loadProjects()})}
$('#newLink').onclick=async()=>{if(!confirm('Make a new MCP link? Your old link stops working right away, so update it in your AI apps.'))return;const d=await api('/me/mcp-link',{method:'POST'});$('#linkBox').innerHTML='<div class="notice"><strong>Copy it now</strong>: this link is only shown once.'+copyBox(d.mcp_url)+'</div>';loadMe()};
$('#pw').onsubmit=async(ev)=>{ev.preventDefault();$('#pwe').textContent='';const f=Object.fromEntries(new FormData(ev.target));try{await api('/me/password',{method:'POST',body:f});ev.target.reset();$('#pwe').textContent='Password updated. Other devices were signed out.'}catch(x){$('#pwe').textContent=x.message}};
loadMe();loadProjects();`, { nav: appNav('app', false) });

export const adminPage = () => page('Admin', `<main class="wrap">
<section><p class="label">Admin</p><h1>Eligo <em>control.</em></h1><dl class="stats" id="stats"></dl></section>
<section id="create" hidden><p class="label">Super admin</p><h2>Invite someone</h2>
<form id="cf" style="grid-template-columns:2fr 1.4fr 1fr auto;align-items:end"><label>Email<input name="email" type="email" required></label><label>Name<input name="name"></label>
<label>Role<select name="role"><option value="user">User</option><option value="admin">Admin</option></select></label><button class="btn" type="submit">Create invite</button></form>
<p class="err" id="ce" role="alert"></p><div id="inviteBox"></div></section>
<section><div class="head"><div><p class="label">People</p><h2>Users and admins</h2></div></div><div id="users"><p class="empty">Loading…</p></div></section>
<section><div class="head"><div><p class="label">Everything</p><h2>All projects</h2></div></div><div id="projects"><p class="empty">Loading…</p></div></section></main>`,
`let ME;
const pill=(s)=>s==='active'?'<span class="pill ok">active</span>':s==='invited'?'<span class="pill inv">invited</span>':'<span class="pill off">disabled</span>';
function showLink(url,label){$('#inviteBox').innerHTML='<div class="notice"><strong>'+esc(label)+'</strong>. Send this link to the person. It works once and expires in 7 days.'+copyBox(url)+'</div>';$('#create').hidden=false;$('#inviteBox').scrollIntoView({behavior:'smooth',block:'center'})}
async function loadStats(){const s=await api('/admin/stats');$('#stats').innerHTML=[['Users',s.users.total],['Active',s.users.active||0],['Invited',s.users.invited||0],['Projects',s.projects],['Active this week',s.active_7d]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')}
async function loadUsers(){const d=await api('/admin/users');const sup=ME.role==='superadmin';
 $('#users').innerHTML='<table><thead><tr><th>Person</th><th>Role</th><th>Status</th><th class="hide">Projects</th><th class="hide">Last seen</th><th></th></tr></thead><tbody>'+d.users.map((u)=>{
  const self=u.id===ME.id,top=u.role==='superadmin';let a='';
  if(!top&&!self){if(sup)a+='<button class="btn sm ghost" data-act="invite" data-id="'+u.id+'">'+(u.status==='invited'?'New invite link':'Reset link')+'</button>';
   if(sup||u.role==='user')a+=u.status==='disabled'?'<button class="btn sm ghost" data-act="enable" data-id="'+u.id+'">Enable</button>':(u.status==='active'?'<button class="btn sm ghost" data-act="disable" data-id="'+u.id+'">Disable</button>':'');
   if(sup)a+='<button class="btn sm ghost" data-act="role" data-role="'+(u.role==='admin'?'user':'admin')+'" data-id="'+u.id+'">'+(u.role==='admin'?'Make user':'Make admin')+'</button><button class="btn sm danger" data-act="delete" data-id="'+u.id+'" data-email="'+esc(u.email)+'">Delete</button>'}
  return '<tr><td><div class="pname">'+esc(u.name||u.email.split('@')[0])+(self?' <span class="small muted">(you)</span>':'')+'</div><div class="small muted">'+esc(u.email)+'</div></td><td>'+(top?'<em>super admin</em>':u.role)+'</td><td>'+pill(u.status)+'</td><td class="hide">'+u.projects+'</td><td class="hide small muted">'+when(u.last_seen_at||u.last_login_at)+'</td><td class="actions">'+a+'</td></tr>'}).join('')+'</tbody></table>';
 $('#users').querySelectorAll('[data-act]').forEach((b)=>b.onclick=async()=>{const id=b.dataset.id,act=b.dataset.act;try{
  if(act==='invite'){const r=await api('/admin/users/'+id+'/invite',{method:'POST'});showLink(r.invite_url,'New link ready')}
  if(act==='disable'||act==='enable')await api('/admin/users/'+id+'/status',{method:'POST',body:{status:act==='disable'?'disabled':'active'}});
  if(act==='role')await api('/admin/users/'+id+'/role',{method:'POST',body:{role:b.dataset.role}});
  if(act==='delete'){if(!confirm('Delete '+b.dataset.email+' and all their projects? This cannot be undone.'))return;await api('/admin/users/'+id,{method:'DELETE'})}
  loadUsers();loadStats();loadProjects()}catch(x){alert(x.message)}})}
async function loadProjects(){const d=await api('/admin/projects');const el=$('#projects');
 if(!d.projects.length){el.innerHTML='<p class="empty">No projects yet.</p>';return}
 el.innerHTML='<table><thead><tr><th>Project</th><th class="hide">Owner</th><th class="hide">Updated</th><th class="hide">Check</th><th></th></tr></thead><tbody>'+d.projects.map((p)=>'<tr><td><div class="pname">'+esc(p.name)+'</div></td><td class="hide small">'+esc(p.owner||'—')+'</td><td class="hide small muted">'+when(p.updated_at)+'</td><td class="hide">'+(p.last_check_score==null?'—':p.last_check_score+'/100')+'</td><td class="actions"><a class="btn sm ghost" href="'+esc(p.preview_url)+'" target="_blank" rel="noopener">Preview</a><button class="btn sm danger" data-del="'+p.id+'" data-name="'+esc(p.name)+'">Delete</button></td></tr>').join('')+'</tbody></table>';
 el.querySelectorAll('[data-del]').forEach((b)=>b.onclick=async()=>{if(!confirm('Delete “'+b.dataset.name+'”? This cannot be undone.'))return;await api('/projects/'+b.dataset.del,{method:'DELETE'});loadProjects();loadStats()})}
$('#cf').onsubmit=async(ev)=>{ev.preventDefault();$('#ce').textContent='';const f=Object.fromEntries(new FormData(ev.target));try{const r=await api('/admin/users',{method:'POST',body:f});ev.target.reset();showLink(r.invite_url,'Invite ready for '+f.email);loadUsers();loadStats()}catch(x){$('#ce').textContent=x.message}};
api('/me').then((d)=>{if(!d.can.admin){location.href='/app';return}ME=d.user;if(d.can.create)$('#create').hidden=false;loadStats();loadUsers();loadProjects()});`, { nav: appNav('admin', true) });
