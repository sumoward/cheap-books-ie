import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { makeAmazonSearch, readCredentials } from './amazon.js';
import { createCatalog } from './catalog.js';

const credentials = readCredentials(process.env);
const catalog = createCatalog(credentials ? makeAmazonSearch(credentials) : null);
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/icon-192.png', ['icon-192.png', 'image/png']],
  ['/icon-512.png', ['icon-512.png', 'image/png']],
]);

function infoPage(title, content) {
  return `<!doctype html>
<html lang="en-IE">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} — Cheap Books IE</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main class="wrap">
    <section class="info-panel">
      <h1>${title}</h1>
      ${content}
      <a href="/">Back to the bookshelf</a>
    </section>
  </main>
</body>
</html>`;
}

const activeRequests = new WeakMap();
const server = createServer({ maxHeaderSize: 64 * 1024 }, async (req, res) => {
  const socket = req.socket;
  activeRequests.set(socket, (activeRequests.get(socket) ?? 0) + 1);
  res.once('finish', () => activeRequests.set(socket, activeRequests.get(socket) - 1));
  const route = req.url?.split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if ((req.method === 'GET' && route === '/api/books') ||
      (req.method === 'POST' && route === '/api/refresh')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(catalog(req.method === 'POST')));
  }
  if (route === '/api' || route?.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ error: 'Not found' }));
  }
  if (req.method === 'GET' && route === '/' && req.url.startsWith('/?')) {
    const params = new URLSearchParams(req.url.slice(2));
    const query = params.get('q');
    const page = params.get('page');
    const invalidPage = page !== null && (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)));
    if (query?.length > 200 || invalidPage) {
      if (query?.length > 200) params.set('q', query.slice(0, 200).toWellFormed());
      if (invalidPage) params.delete('page');
      res.writeHead(302, { Location: params.size ? `/?${params}` : '/' });
      return res.end();
    }
  }
  const entry = req.method === 'GET' && files.get(route);
  const [file, contentType] = entry || ['404.html', 'text/html; charset=utf-8'];
  try {
    if (req.method === 'GET' && route === '/readme') {
      const markdown = await readFile(new URL('./README.md', import.meta.url), 'utf8');
      const text = markdown.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(infoPage('Setup README', `<pre class="readme">${text}</pre>`));
    }
    const body = await readFile(new URL(`./public/${file}`, import.meta.url));
    res.writeHead(entry ? 200 : 404, { 'Content-Type': contentType });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end('Could not load page');
  }
});

const overflowPage = infoPage('Request too long', '<p>This address or its headers are too long. Go back to the bookshelf and try a shorter search.</p>');
server.on('clientError', (error, socket) => {
  if (!socket.writable || socket.writableEnded || activeRequests.get(socket) || error.code === 'ECONNRESET') {
    return socket.destroy();
  }
  if (error.code === 'HPE_HEADER_OVERFLOW') {
    return socket.end(`HTTP/1.1 431 Request Header Fields Too Large\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(overflowPage)}\r\nConnection: close\r\n\r\n${overflowPage}`);
  }
  const status = error.code === 'ERR_HTTP_REQUEST_TIMEOUT' ? '408 Request Timeout' : '400 Bad Request';
  socket.end(`HTTP/1.1 ${status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
});

const port = Number(process.env.PORT || 8080);
server.listen(port, '0.0.0.0', () => {
  console.log(`Cheap Books IE listening on port ${server.address().port} (${credentials ? 'live' : 'sample'} mode)`);
});
