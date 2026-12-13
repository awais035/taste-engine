// Runs the whole pipeline on the 3 local sample pages in test/fixtures.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = path.join(root, 'test', 'fixtures');
const server = http.createServer((req, res) => {
  const f = path.join(fixtures, path.basename(req.url.split('?')[0]));
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/html' }); fs.createReadStream(f).pipe(res);
}).listen(8765, async () => {
  const out = path.join(root, 'test', 'output');
  fs.rmSync(out, { recursive: true, force: true });
  // async spawn so this process can keep serving the sample pages
  const run = (args) => new Promise((ok, fail) => spawn(process.execPath, args, { cwd: root, stdio: 'inherit' }).on('exit', (c) => (c ? fail(new Error(`exit ${c}`)) : ok())));
  try {
    await run(['src/capture.mjs', '--sites', 'test/fixture-sites.csv', '--out', path.join(out, 'data')]);
    await run(['src/build-library.mjs', '--data', path.join(out, 'data'), '--out', path.join(out, 'library')]);
    await run(['src/query.mjs', 'late-night ramen bar, bold, warm', '--library', path.join(out, 'library'), '--seed', '7']);
  } finally { server.close(); }
});
