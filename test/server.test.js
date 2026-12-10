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
  const shelf = await home.text();
  assert.match(shelf, /id="live-setup"/);
  assert.match(shelf, /<dialog id="sample-detail" aria-labelledby="sample-detail-title"/);
  assert.match(shelf, /This is a fictional sample, not an Amazon\.ie offer\./);
  assert.match(shelf, /placeholder="Title, author, publisher"[^>]*maxlength="200"/);
  for (const variable of ['AMAZON_CLIENT_ID', 'AMAZON_CLIENT_SECRET', 'AMAZON_PARTNER_TAG', 'AMAZON_CREDENTIAL_VERSION']) {
    assert.ok(shelf.includes(`<code>${variable}</code>`));
  }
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

  await t.test('normalizes overlong saved searches and invalid page parameters, preserving valid shelf state', async () => {
    const oversized = await fetch(`${origin}/?q=${'z'.repeat(5000)}&sort=desc&page=9999999999999999`, { redirect: 'manual' });
    assert.equal(oversized.status, 302);
    assert.equal(oversized.headers.get('location'), `/?q=${'z'.repeat(200)}&sort=desc`);
    assert.equal((await fetch(origin + oversized.headers.get('location'))).status, 200);
    const invalidPage = await fetch(`${origin}/?page=abc`, { redirect: 'manual' });
    assert.equal(invalidPage.headers.get('location'), '/');
    const page = await fetch(`${origin}/?page=2&excluded=1`, { redirect: 'manual' });
    assert.equal(page.status, 200);
  });

  await t.test('serves tap target minimums and intact cover word wrapping', async () => {
    const css = await (await fetch(`${origin}/style.css`)).text();
    for (const selector of ['.sample-title', '#exclusions-summary', '#sample-detail button']) {
      const rule = css.split(`\n${selector} {`)[1]?.split('}')[0];
      assert.ok(Number(/min-height:\s*(\d+)px/.exec(rule)?.[1]) >= 44, selector);
    }
    assert.match(css, /\.demo-cover span \{[^}]*overflow-wrap:\s*normal;[^}]*hyphens:\s*none;/);
  });
});
