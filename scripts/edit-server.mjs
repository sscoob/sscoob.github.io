// Local edit server: serves the site and saves edits to index.html. Only listens on this PC.
import http from 'node:http';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = 5317;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__edit/ping') return res.end('ok');
  if (url.pathname === '/__edit/save' && req.method === 'POST') {
    let body = '';
    for await (const c of req) { body += c; if (body.length > 2e6) return res.writeHead(413).end('too big'); }
    if (!body.startsWith('<!doctype html>') || !body.includes('</html>')) return res.writeHead(400).end('not a page');
    const bak = join(root, '.edit-backups');
    await mkdir(bak, { recursive: true });
    await copyFile(join(root, 'index.html'), join(bak, `index-${Date.now()}.html`));
    await writeFile(join(root, 'index.html'), body, 'utf8');
    console.log('saved index.html');
    return res.end('ok');
  }
  const p = normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)).replace(/^[\\/]+/, '');
  if (p.startsWith('..')) return res.writeHead(403).end();
  try {
    const data = await readFile(join(root, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  } catch { res.writeHead(404).end('not found'); }
}).listen(PORT, '127.0.0.1', () => {
  const u = `http://127.0.0.1:${PORT}/`;
  console.log(`Edit mode on ${u}  (close this window to stop)`);
  if (!process.env.NO_OPEN) exec(`start "" "${u}"`);
});
