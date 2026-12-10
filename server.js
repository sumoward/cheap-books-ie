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

const server = createServer(async (req, res) => {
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
    const body = await readFile(new URL(`./public/${file}`, import.meta.url));
    res.writeHead(entry ? 200 : 404, { 'Content-Type': contentType });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end('Could not load page');
  }
});

const port = Number(process.env.PORT || 8080);
server.listen(port, '0.0.0.0', () => {
  console.log(`Cheap Books IE listening on port ${server.address().port} (${credentials ? 'live' : 'sample'} mode)`);
});
