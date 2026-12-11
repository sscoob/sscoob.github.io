// Local edit server: serves the site and saves edits to index.html. Only listens on this PC.
import http from 'node:http';
import { readFile, writeFile, mkdir, copyFile, rename, readdir, unlink } from 'node:fs/promises';
import { join, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = 5317;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8'
};

const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const KEEP_BACKUPS = 40;

const server = http.createServer(async (req, res) => {
  try {
    // DNS-rebinding guard: only answer requests addressed to this local server
    if (!HOSTS.has(String(req.headers.host || '').toLowerCase())) return res.writeHead(403).end('forbidden host');
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname === '/__edit/ping') return res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    if (url.pathname === '/__edit/save' && req.method === 'POST') {
      // other websites open in the browser must not be able to overwrite the page:
      // require our own origin and the text/html type (a cross-site form or no-cors fetch can't send it)
      const origin = req.headers.origin;
      if (origin && !HOSTS.has(origin.replace(/^http:\/\//, '').toLowerCase())) return res.writeHead(403).end('forbidden origin');
      if (!/^text\/html\b/i.test(req.headers['content-type'] || '')) return res.writeHead(415).end('wrong type');
      const chunks = [];
      let bytes = 0;
      for await (const c of req) {
        bytes += c.length;
        if (bytes > 2e6) return res.writeHead(413).end('too big');
        chunks.push(c);
      }
      const body = Buffer.concat(chunks).toString('utf8');
      if (!/^<!doctype html>/i.test(body.trimStart()) || !/<\/html>/i.test(body)) {
        return res.writeHead(400).end('not a page');
      }
      const bak = join(root, '.edit-backups');
      await mkdir(bak, { recursive: true });
      const target = join(root, 'index.html');
      const tmp = join(bak, `index-${Date.now()}.tmp`);
      await copyFile(target, join(bak, `index-${Date.now()}.html`));
      await writeFile(tmp, body, 'utf8');
      await rename(tmp, target);
      // keep only the newest backups
      const old = (await readdir(bak)).filter(f => /^index-\d+\.html$/.test(f)).sort().reverse().slice(KEEP_BACKUPS);
      await Promise.all(old.map(f => unlink(join(bak, f)).catch(() => {})));
      console.log('saved index.html');
      return res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    }
    let decoded;
    try { decoded = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); }
    catch { return res.writeHead(400).end('bad path'); }
    const rel = decoded.replace(/^[\\/]+/, '');
    if (/(^|[\\/])\./.test(rel)) return res.writeHead(403).end('forbidden'); // .git, .edit-backups and other dotfiles
    const full = resolve(root, rel);
    if (full !== root && !full.startsWith(root + sep)) return res.writeHead(403).end('forbidden');
    try {
      const data = await readFile(full);
      res.writeHead(200, { 'content-type': TYPES[extname(full).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end('not found'); }
  } catch (err) {
    console.error('edit-server error:', err?.message || err);
    if (!res.headersSent) res.writeHead(500).end('server error');
  }
});
server.on('error', err => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use.` : err.message);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  const u = `http://127.0.0.1:${PORT}/`;
  console.log(`Edit mode on ${u}  (close this window to stop)`);
  if (!process.env.NO_OPEN) exec(`start "" "${u}"`);
});
