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
  assert.match(shelf, /id="shelf-title" tabindex="-1"/);
  assert.match(shelf, /id="sample-detail-status"[^>]*role="status"/);
  assert.match(shelf, /id="dismiss-sample-notice" type="button" aria-label="Dismiss sample book notice" hidden/);
  assert.match(shelf, /<dialog id="sample-detail" aria-labelledby="sample-detail-title"/);
  assert.match(shelf, /<h2 id="sample-detail-title" tabindex="-1" autofocus><\/h2>/);
  assert.match(shelf, /This is a fictional sample, not an Amazon\.ie offer\./);
  for (const field of ['author', 'format', 'list-price']) assert.ok(shelf.includes(`id="sample-detail-${field}"`));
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
    for (const length of [18_000, 60_000]) {
      const longSearch = await fetch(`${origin}/?q=${'z'.repeat(length)}&sort=desc&book=stone`, { redirect: 'manual' });
      assert.equal(longSearch.status, 302);
      assert.equal(longSearch.headers.get('location'), `/?q=${'z'.repeat(200)}&sort=desc&book=stone`);
    }
    const overflow = await fetch(`${origin}/?q=${'z'.repeat(70_000)}`);
    assert.equal(overflow.status, 431);
    assert.match(overflow.headers.get('content-type'), /^text\/html/);
    const recovery = await overflow.text();
    assert.match(recovery, /href="\/style.css"/);
    assert.match(recovery, /<a href="\/">Back to the bookshelf<\/a>/);
    assert.ok(recovery.length < 2000);
  });

  await t.test('links setup step 4 to the bundled README', async () => {
    assert.match(shelf, /restart the app[^<]+<a href="\/readme">setup README<\/a>/);
    const docs = await fetch(`${origin}/readme`);
    assert.equal(docs.status, 200);
    assert.match(docs.headers.get('content-type'), /^text\/html/);
    const readme = await docs.text();
    assert.match(readme, /<article class="readme"><h1>Cheap Books IE<\/h1>/);
    assert.match(readme, /<a href="https:\/\/affiliate-program\.amazon\.ie\/">Amazon Associates Ireland<\/a>/);
    assert.match(readme, /<td><code>AMAZON_CLIENT_SECRET<\/code><\/td>/);
    assert.match(readme, /class="readme-table" role="region" aria-label="README table" tabindex="0"/);
    const css = await (await fetch(`${origin}/style.css`)).text();
    assert.match(css, /\.readme-table \{[^}]*overflow-x:\s*auto;/);
    assert.match(css, /\.readme table \{[^}]*min-width:\s*20rem;/);
  });

  await t.test('serves tap target minimums and intact cover word wrapping', async () => {
    const css = await (await fetch(`${origin}/style.css`)).text();
    for (const selector of ['.sample-title', '#exclusions-summary', '#sample-detail button', '#dismiss-sample-notice', '.pagination button']) {
      const rule = css.split(`\n${selector} {`)[1]?.split('}')[0];
      assert.ok(Number(/min-height:\s*(\d+)px/.exec(rule)?.[1]) >= 44, selector);
    }
    assert.match(css, /\.demo-cover span \{[^}]*overflow-wrap:\s*normal;[^}]*hyphens:\s*none;/);
  });
});
