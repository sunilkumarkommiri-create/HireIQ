// Local-only launcher for the prebuilt React dashboard. No npm install required.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';

const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const host = '127.0.0.1';
const port = 5173;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function error(res, status, detail) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify({ detail }));
}
if (!existsSync(join(dist, 'index.html'))) {
  console.error('Missing dist/index.html. Extract the full ZIP or run npm install and npm run build.');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://127.0.0.1'); }
  catch { return error(res, 400, 'Invalid request.'); }
  // Enforce local Host to limit DNS-rebinding risks.
  if (req.headers.host !== '127.0.0.1:5173' && req.headers.host !== 'localhost:5173') {
    return error(res, 403, 'Use the local HireIQ URL.');
  }
  if (url.pathname.startsWith('/api/')) {
    if (req.headers.origin && !['http://127.0.0.1:5173','http://localhost:5173'].includes(req.headers.origin)) {
      return error(res, 403, 'Invalid request origin.');
    }
    const path = url.pathname.slice(4);
    const allowed = new Map([
      ['/auth/login', 'POST'], ['/auth/register', 'POST'], ['/auth/me', 'GET'],
      ['/resume/extract', 'POST'], ['/resume/analyze', 'POST'], ['/interview/generate', 'POST'],
      ['/history/resumes', 'GET'], ['/history/interviews', 'GET'],
    ]);
    if (!(allowed.get(path) === req.method || (req.method === 'DELETE' && /^\/history\/(resumes|interviews)\/[1-9][0-9]*$/.test(path)))) {
      return error(res, 404, 'API route not found.');
    }
    const headers = {};
    for (const key of ['authorization', 'content-type', 'content-length', 'accept']) {
      if (req.headers[key]) headers[key] = req.headers[key];
    }
    const upstream = http.request({
      hostname: host, port: 8001, method: req.method, path: path + url.search,
      headers, timeout: 65000,
    }, incoming => {
      res.writeHead(incoming.statusCode || 502, {
        'content-type': incoming.headers['content-type'] || 'application/json',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      incoming.on('error', () => res.destroy());
      incoming.pipe(res);
    });
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', () => error(res, 502, 'Could not reach the HireIQ backend. Check that it is running on port 8001, then try again.'));
    req.on('aborted', () => upstream.destroy());
    res.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
    req.pipe(upstream);
    return;
  }

  if (!['GET','HEAD'].includes(req.method)) return error(res, 405, 'Method not allowed.');
  // Only the compiled entry point and Vite-generated asset names are public.
  const path = url.pathname === '/' || url.pathname === '/index.html' ? 'index.html' :
    /^\/assets\/[A-Za-z0-9_.-]+\.(js|css)$/.test(url.pathname) ? url.pathname.slice(1) : '';
  if (!path) return error(res, 404, 'Page not found.');
  const file = join(dist, path);
  if (!existsSync(file) || !statSync(file).isFile()) return error(res, 404, 'File not found.');
  res.writeHead(200, {
    'content-type': mime[extname(file)],
    'content-length': statSync(file).size,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? 'Port 5173 is already in use. Close the other frontend first.' : e.message);
  process.exit(1);
});
server.listen(port, host, () => console.log('HireIQ frontend running at http://127.0.0.1:5173\nKeep this window open. Backend must be running at http://127.0.0.1:8001.'));
