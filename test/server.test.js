import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('serves the bookshelf, recoverable HTML 404s and JSON API 404s', { timeout: 5000 }, async t => {
  const worker = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], {
    env: { PORT: '0' },
  });
  t.after(() => worker.kill());
  const [startup] = await once(worker.stdout, 'data', { signal: AbortSignal.timeout(3000) });
  const port = /listening on port (\d+)/.exec(startup.toString())?.[1];
  assert.ok(port && port !== '0', startup.toString());
  const origin = `http://127.0.0.1:${port}`;
  const home = await fetch(`${origin}/?sort=desc&q=harbour`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /id="live-setup"/);
  const books = await fetch(`${origin}/api/books`);
  assert.equal(books.status, 200);
  assert.equal((await books.json()).mode, 'sample');
  for (const route of ['/nonexistent', '/books/series/does-not-exist/not-a-book-id?foo=bar']) {
    const missing = await fetch(origin + route);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /^text\/html/);
    const page = await missing.text();
    assert.match(page, /href="\/style.css"/);
    assert.match(page, /<a href="\/">Back to the bookshelf<\/a>/);
  }
  for (const route of ['/api', '/api/missing']) {
    const missing = await fetch(origin + route);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /^application\/json/);
    assert.deepEqual(await missing.json(), { error: 'Not found' });
  }
});
