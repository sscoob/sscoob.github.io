// Local edit server: serves the site and saves edits to index.html. Only listens on this PC.
import http from 'node:http';
import { readFile, writeFile, mkdir, copyFile, rename } from 'node:fs/promises';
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

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname === '/__edit/ping') return res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    if (url.pathname === '/__edit/save' && req.method === 'POST') {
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
      console.log('saved index.html');
      return res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    }
    let decoded;
    try { decoded = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); }
    catch { return res.writeHead(400).end('bad path'); }
    const rel = decoded.replace(/^[\\/]+/, '');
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
