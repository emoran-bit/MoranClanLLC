/* A local copy of the site for development and tests: the pages from public/ and the same server function Vercel runs.
   node server/dev.js [port]   It reads the local Supabase stack's addresses and keys from `supabase status -o json`
   (pass the file as HOUSE_STATUS) or from the usual environment variables. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
if (process.env.HOUSE_STATUS && fs.existsSync(process.env.HOUSE_STATUS)) {
  const s = JSON.parse(fs.readFileSync(process.env.HOUSE_STATUS, 'utf8'));
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || s.API_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || s.PUBLISHABLE_KEY || s.ANON_KEY;
  process.env.SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || s.SECRET_KEY || s.SERVICE_ROLE_KEY;
}
const fn = require('../api/game');
const root = path.join(__dirname, '..', 'public'), port = +process.argv[2] || 8140;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    let raw = ''; req.on('data', c => { raw += c; if (raw.length > 1e5) req.destroy(); });
    req.on('end', () => { req.query = Object.fromEntries(u.searchParams); req.body = raw; if (u.pathname !== '/api/game') req.query.op = req.query.op || u.pathname.slice(5); fn(req, res); });
    return;
  }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  let file = path.join(root, p); if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';      /* clean URLs, as on Vercel */
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
}).listen(port, '127.0.0.1', () => console.log('house on http://127.0.0.1:' + port));
