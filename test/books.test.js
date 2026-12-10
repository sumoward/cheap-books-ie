import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { isPublisherEligible, makeAmazonSearch, readCredentials, toBook, underEuro } from '../amazon.js';
import { createCatalog } from '../catalog.js';

const offer = (amount, currency = 'EUR', fields) => ({
  price: { money: { amount, currency } }, availability: { type: 'IN_STOCK' }, ...fields,
});
const item = (asin = 'TESTBOOK01', price = 0.49) => ({
  asin, detailPageURL: `https://www.amazon.ie/dp/${asin}?tag=example-21&linkCode=ogi`,
  itemInfo: {
    title: { displayValue: 'A Book' },
    byLineInfo: {
      manufacturer: { displayValue: 'Alder House Press' },
      contributors: [{ name: 'A. Writer', roleType: 'Author' }, { name: 'I. Draw', roleType: 'Illustrator' }],
    },
  },
  offersV2: { listings: [offer(price)] },
});

test('publisher filter rejects missing values and known self-publishers in any imprint field', () => {
  for (const imprint of ['', undefined, '  ', 'N/A', 'Independently Published', 'Self-published',
    'CreateSpace Independent Publishing Platform', 'Kindle Direct Publishing', 'Lulu.com',
    'Draft2Digital, LLC', 'Smashwords Edition', 'BookBaby', 'IngramSpark']) {
    assert.equal(isPublisherEligible(imprint), false, imprint);
  }
  assert.equal(isPublisherEligible('Ordinary Press', 'KDP'), false);
  assert.equal(isPublisherEligible(undefined, 'Ordinary Book Brand'), false);
  assert.equal(isPublisherEligible('Independent Book Press'), true);
});

test('price is in integer cents, strictly below €1, and not a restricted or unavailable offer', () => {
  assert.equal(underEuro([offer(0.99)]), 99);
  assert.equal(underEuro([offer(0), offer(0.99)]), 0);
  assert.equal(underEuro([offer(0.8), offer(0.65), offer(0.85)]), 65);
  assert.equal(underEuro([
    offer(1), offer(1.01), offer(-0.01), offer(0.999), offer('0.40'), offer(0.1, 'GBP'),
    offer(0.4, 'EUR', { availability: { type: 'OUT_OF_STOCK' } }),
    offer(0.4, 'EUR', { type: 'SUBSCRIBE AND_SAVE' }),
    offer(0.4, 'EUR', { dealDetails: { accessType: 'PRIME_EXCLUSIVE' } }),
    offer(0.4, 'EUR', { violatesMAP: true }), {},
  ]), null);
});

test('maps the Amazon Ireland offer and preserves its tagged destination', () => {
  const input = item();
  const checkedAt = '2026-12-10T08:00:00.000Z';
  assert.deepEqual(toBook(input, checkedAt), {
    id: input.asin, title: 'A Book', author: 'A. Writer', publisher: 'Alder House Press',
    price: 49, format: '', image: '', url: input.detailPageURL, checkedAt,
  });
  input.itemInfo.byLineInfo.brand = { displayValue: 'Independently Published' };
  assert.equal(toBook(input, checkedAt), null);
  delete input.itemInfo.byLineInfo.brand;
  input.detailPageURL = input.detailPageURL.replace('www.amazon.ie', 'www.amazon.co.uk');
  assert.equal(toBook(input, checkedAt), null);
});

test('Creators API uses the EU OAuth endpoint, paginates and deduplicates', async () => {
  const config = readCredentials({
    AMAZON_CLIENT_ID: 'id', AMAZON_CLIENT_SECRET: 'secret', AMAZON_PARTNER_TAG: 'example-21',
  });
  const calls = [];
  const search = makeAmazonSearch(config, {
    pace: async () => {},
    topics: ['classics', 'poetry'],
    fetcher: async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body, headers: init.headers });
      if (calls.length === 1) return Response.json({ access_token: 'mock', expires_in: 3600 });
      if (body.keywords === 'poetry') return Response.json({
        __type: 'com.amazon.creators#ResourceNotFoundException', resourceType: 'SearchResult',
      }, { status: 404 });
      const items = body.itemPage === 1 ? Array.from({ length: 10 }, (_, i) => item(`TESTBOOK${String(i).padStart(2, '0')}`)) :
        [item('TESTBOOK01', 0.39)];
      return Response.json({ searchResult: { items, totalResultCount: 11 } });
    },
  });
  const books = await search();
  assert.equal(calls[0].url, 'https://api.amazon.co.uk/auth/o2/token');
  assert.equal(calls[0].body.scope, 'creatorsapi::default');
  assert.deepEqual(calls.slice(1).map(call => [call.body.keywords, call.body.itemPage]), [
    ['classics', 1], ['classics', 2], ['poetry', 1],
  ]);
  for (const call of calls.slice(1)) {
    assert.equal(call.url, 'https://creatorsapi.amazon/catalog/v1/searchItems');
    assert.equal(call.headers.Authorization, 'Bearer mock');
    assert.equal(call.headers['x-marketplace'], 'www.amazon.ie');
    assert.equal(call.body.marketplace, 'www.amazon.ie');
    assert.equal(call.body.searchIndex, 'Books');
    assert.equal(call.body.maxPrice, 100);
    assert.equal(call.body.currencyOfPreference, 'EUR');
  }
  assert.equal(books.length, 10);
  assert.equal(books.find(book => book.id === 'TESTBOOK01').price, 39);
});

test('catalogue shares refreshes, enforces cooldown and hides expired content after an error', async () => {
  assert.equal(readCredentials({}), null);
  assert.equal(createCatalog(null)().mode, 'sample');
  let timestamp = 0;
  let calls = 0;
  const live = createCatalog(async () => {
    if (++calls > 1) throw new Error('mock outage');
    return ['first snapshot'];
  }, { now: () => timestamp, report: () => {} });
  assert.equal(live().status, 'loading');
  assert.equal(live(true).status, 'loading');
  await setImmediate();
  assert.deepEqual(live(true).books, ['first snapshot']);
  assert.equal(calls, 1);
  timestamp = 3_600_000;
  assert.equal(live(true).status, 'loading');
  await setImmediate();
  assert.equal(live().status, 'error');
  assert.deepEqual(live(true).books, ['first snapshot']);
  assert.equal(calls, 2);
  timestamp = 86_400_000;
  const expired = live();
  assert.equal(expired.status, 'loading');
  assert.deepEqual(expired.books, []);
  await setImmediate();
  assert.equal(live().status, 'error');
  assert.deepEqual(live().books, []);
});
