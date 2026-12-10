import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { makeAmazonSearch, readCredentials, toBook } from '../amazon.js';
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

function rejection(input) {
  let rejected;
  assert.equal(toBook(input, undefined, { onExclude: entry => { rejected = entry; } }), null);
  return rejected.reason;
}

test('publisher filter rejects missing values and known self-publishing imprints and spelling variants', () => {
  for (const imprint of ['Independently Published', 'Self-published',
    'CreateSpace Independent Publishing Platform', 'Kindle Direct Publishing', 'Lulu.com',
    'Draft2Digital, LLC', 'Smashwords Edition', 'BookBaby', 'IngramSpark',
    'Amazon Digital Services LLC', 'Amazon Media EU S.à r.l.', 'Amazon Fulfillment',
    'The Author', 'Self', 'Privately Published', 'K.D.P.', 'Create Space', 'Ingram Spark',
    'Book Baby', 'Author House', 'Draft 2 Digital', 'SelfPublished', 'IndependentlyPublished',
    'LuluPress', 'Lulú', 'BoD - Books on Demand', 'PublishDrive', 'StreetLib',
    'Barnes & Noble Press', 'Publication indépendante', 'Publicación independiente', 'Selbstverlag',
    'Austin Macauley Publishers', 'FriesenPress', 'Balboa Press', 'Archway Publishing',
    'Dorrance Publishing', 'Trafford Publishing', 'WestBow Press', 'Page Publishing',
    'Xulon Press', 'iUniverse', 'Xlibris', 'Outskirts Press',
    'Amazon KDP', 'Amazon CreateSpace', 'Amazon Kindle Direct Publishing', 'Published by CreateSpace',
    'A Smashwords Edition', 'KDP Print', 'KDP Publishing', 'Lulu Publishing', 'Blurb Books', 'BoD GmbH']) {
    const input = item();
    input.itemInfo.byLineInfo.publisher = { displayValue: imprint };
    assert.equal(rejection(input), `Self-published: ${imprint}`);
  }
  const input = item();
  delete input.itemInfo.byLineInfo.manufacturer;
  input.itemInfo.byLineInfo.brand = { displayValue: 'Ordinary Book Brand' };
  for (const imprint of ['', undefined, '  ', 'N/A']) {
    input.itemInfo.byLineInfo.publisher = { displayValue: imprint };
    assert.equal(rejection(input), 'Publisher not provided');
  }
  input.itemInfo.byLineInfo.manufacturer = { displayValue: 'Ordinary Press' };
  input.itemInfo.byLineInfo.brand = { displayValue: 'KDP' };
  input.itemInfo.byLineInfo.publisher = undefined;
  assert.equal(rejection(input), 'Self-published: KDP');
  input.itemInfo.byLineInfo.publisher = { displayValue: 'Ordinary Press' };
  assert.equal(rejection(input), 'Self-published: KDP');
  input.itemInfo.byLineInfo.brand = { displayValue: 'Amazon Digital Services LLC' };
  assert.equal(toBook(input).publisher, 'Ordinary Press');
});

test('a clear self-publishing manufacturer marker still counts with an explicit publisher', () => {
  const input = item();
  input.itemInfo.byLineInfo.publisher = { displayValue: 'Starlight Imprint' };
  for (const manufacturer of ['KDP', 'Independently published']) {
    input.itemInfo.byLineInfo.manufacturer = { displayValue: manufacturer };
    assert.equal(rejection(input), `Self-published: ${manufacturer}`);
  }
  input.itemInfo.byLineInfo.manufacturer = { displayValue: 'Lightning Source' };
  assert.equal(toBook(input).publisher, 'Starlight Imprint');
});

test('publisher filter recognizes the author, keeps Unicode imprints and ignores a printer for a named publisher', () => {
  const input = item();
  const byline = input.itemInfo.byLineInfo;
  byline.contributors = [{ roleType: 'author', name: 'Séamus Byrne' }];
  for (const imprint of ['Seamus Byrne', 'SEAMUS BYRNE Press']) {
    byline.publisher = { displayValue: imprint };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${imprint})`);
  }
  byline.contributors = [{ roleType: 'author', name: 'Byrne, Seamus' }];
  byline.publisher = { displayValue: 'Seamus Byrne Press' };
  assert.equal(rejection(input), 'Possibly self-published (guess): publisher matches the author (Seamus Byrne Press)');
  for (const [author, imprint] of [
    ['J.R.R. Walsh', 'J. R. R. Walsh Books'],
    ['Walsh, J. R.', 'J. R. Walsh Editions'],
    ['J. K. Rowling', 'JKRowlingPress'],
    ['Anne-Marie O’Neill', "Anne-Marie O'Neill Publishing"],
  ]) {
    byline.contributors = [{ roleType: 'author', name: author }];
    byline.publisher = { displayValue: imprint };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${imprint})`);
  }
  for (const [imprint, printer] of [['Penguin Classics', 'Lightning Source UK Ltd'],
    ['Cambridge University Press', 'Lightning Source'], ['Independent Book Press', 'Lightning Source'],
    ['講談社', 'Lightning Source'], ['АСТ', 'Lightning Source'], ['Εκδόσεις Πατάκη', 'Lightning Source'],
    ['Penguin Classics', 'Amazon Digital Services LLC']]) {
    byline.publisher = { displayValue: imprint };
    byline.manufacturer = { displayValue: printer };
    assert.equal(toBook(input).publisher, imprint);
  }
  for (const imprint of ['', ' \t ']) {
    byline.publisher = { displayValue: imprint };
    byline.manufacturer = { displayValue: 'Faber & Faber' };
    assert.equal(toBook(input).publisher, 'Faber & Faber');
  }
});

test('corporate authors and traditional imprints do not trip author-name or platform detection', () => {
  for (const [author, publisher] of [
    ['Lonely Planet', 'Lonely Planet'], ['DK', 'DK Publishing'], ['Collins', 'William Collins'],
    ['Oxford University Press', 'Oxford University Press'], ['Oxford University Press', 'OUP'],
    ['BBC', 'BBC Books'], ['BBC Books', 'BBC'],
    ...['Rough Guides', 'National Geographic', 'Usborne', 'Michelin', 'Time Out', 'BBC Books',
      'The Economist', 'British Museum', 'Ordnance Survey', "Reader's Digest", 'Encyclopaedia Britannica',
      'World Health Organization', 'WHO', 'Guinness World Records', "Fodor's Travel", 'Financial Times',
      'New Scientist', 'Harvard Business Review'].map(name => [name, name]),
    ...['Penguin', 'Faber', 'HarperCollins', 'Bloomsbury', 'Pan Macmillan', 'Gill Books',
      "O'Brien Press", 'Lilliput', 'Bodley Head'].map(name => [name, name]),
  ]) {
    const input = item();
    input.itemInfo.byLineInfo.contributors = [{ roleType: 'author', name: author }];
    input.itemInfo.byLineInfo.publisher = { displayValue: publisher };
    assert.equal(toBook(input)?.publisher, publisher);
  }
});

test('matching an author is a labelled guess even for a mononym, long name or unlisted organization', () => {
  const input = item();
  const byline = input.itemInfo.byLineInfo;
  for (const name of ['Madonna', 'Aoife', '山田太郎', 'Maria de la Cruz Garcia', 'Acme Institute', 'Alder House Press',
    'National Library', 'Horizon Editions', 'Atlantic Classics', 'Studio 54', 'Friends of the Blue River']) {
    byline.contributors = [{ roleType: 'author', name }];
    byline.publisher = { displayValue: name };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${name})`);
  }
  byline.contributors = [{ roleType: 'author', name: 'Byrne, Séamus' }];
  byline.publisher = { displayValue: 'Starlight Imprint' };
  byline.manufacturer = { displayValue: 'Seamus Byrne Media' };
  assert.equal(rejection(input), 'Possibly self-published (guess): manufacturer matches the author (Seamus Byrne Media)');
  byline.manufacturer = { displayValue: 'The Seamus Byrne Collection' };
  assert.equal(rejection(input), 'Possibly self-published (guess): manufacturer matches the author (The Seamus Byrne Collection)');
  byline.manufacturer = { displayValue: 'The Byrne Collection' };
  assert.equal(toBook(input)?.publisher, 'Starlight Imprint');
});

test('finds an embedded full author name in publisher or brand metadata', () => {
  const input = item();
  const byline = input.itemInfo.byLineInfo;
  byline.contributors = [{ roleType: 'author', name: 'Seamus Byrne' }];
  for (const publisher of ['Published by Seamus Byrne', "Seamus Byrne's Press", 'Seamus Byrne Press UK',
    'Seamus Byrne Studios', 'Seamus Byrne Productions', 'Seamus Byrne Enterprises', 'SeamusByrnePress']) {
    byline.publisher = { displayValue: publisher };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${publisher})`);
  }
  byline.publisher = { displayValue: 'Starlight Imprint' };
  byline.brand = { displayValue: 'Seamus Byrne' };
  assert.equal(rejection(input), 'Possibly self-published (guess): brand matches the author (Seamus Byrne)');
  byline.contributors = [{ roleType: 'author', name: 'S.' }];
  assert.equal(toBook(input)?.publisher, 'Starlight Imprint');
});

test('mononyms and initials match whole imprint tokens, not parts of unrelated names', () => {
  const input = item();
  const byline = input.itemInfo.byLineInfo;
  for (const [author, imprint] of [
    ['Cher', 'Tarcher'], ['Ovid', 'Providence Press'], ['Sting', 'Hastings House'],
    ['Ray', 'Graywolf Press'], ['Art', 'Quartet Books'], ['Al', 'Alder House Press'],
    ['A. E.', 'Daedalus Books'], ['A. N.', 'Random House'],
    ['A. N.', 'Bantam Press'], ['M. A.', 'Macmillan'], ['R. A.', 'Random House'],
    ['C. A.', 'Canongate Books'], ['E. R.', 'Walker Books'], ['S. T.', 'Hodder & Stoughton'],
    ['May', 'Mayflower Books'],
  ]) {
    byline.contributors = [{ roleType: 'author', name: author }];
    byline.publisher = { displayValue: imprint };
    assert.equal(toBook(input)?.publisher, imprint, `${author} / ${imprint}`);
  }
  for (const [author, imprint] of [
    ['Cher', 'Published by Cher'], ['A. E.', 'A. E. Press'], ['山田太郎', '山田太郎 Press'],
  ]) {
    byline.contributors = [{ roleType: 'author', name: author }];
    byline.publisher = { displayValue: imprint };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${imprint})`);
  }
});

test('an unrelated imprint containing only part of a multi-part author name stays eligible', () => {
  for (const [author, imprint] of [
    ['Aoife Collins', 'HarperCollins'], ['Sarah Simon', 'Simon & Schuster'],
    ['Anna Walker', 'Walker Books'],
  ]) {
    const input = item();
    input.itemInfo.byLineInfo.contributors = [{ roleType: 'author', name: author }];
    input.itemInfo.byLineInfo.publisher = { displayValue: imprint };
    assert.equal(toBook(input)?.publisher, imprint, `${author} / ${imprint}`);
  }
});

test('stacked imprint and corporate suffixes do not hide an author match', () => {
  for (const publisher of ['Seamus Byrne Press Ltd', 'Seamus Byrne Publishing LLC',
    'Seamus Byrne Publishing House', 'Seamus Byrne Ltd', 'Séamus Byrne & Sons, Ltd.']) {
    const input = item();
    input.itemInfo.byLineInfo.contributors = [{ roleType: 'author', name: 'Seamus Byrne' }];
    input.itemInfo.byLineInfo.publisher = { displayValue: publisher };
    assert.equal(rejection(input), `Possibly self-published (guess): publisher matches the author (${publisher})`);
  }
  const input = item();
  const byline = input.itemInfo.byLineInfo;
  byline.contributors = [{ roleType: 'author', name: 'Byrne, Séamus' }];
  byline.publisher = { displayValue: 'Starlight Imprint' };
  byline.manufacturer = { displayValue: 'Seamus Byrne Publications, L.L.C.' };
  assert.equal(rejection(input), 'Possibly self-published (guess): manufacturer matches the author (Seamus Byrne Publications, L.L.C.)');
});

test('traditional publisher exceptions cover suffixed imprints and known aliases', () => {
  for (const [author, publisher] of [
    ['Usborne', 'Usborne Publishing'], ['Usborne', 'Usborne Books'], ['British Museum', 'British Museum Press'],
    ['Harvard Business Review', 'Harvard Business Review Press'], ['Harvard Business Review', 'HBR Press'],
    ['Lonely Planet', 'Lonely Planet Publications'], ['National Geographic', 'National Geographic Books'],
    ['Financial Times', 'Financial Times Publishing'], ['Financial Times', 'FT Publishing'],
    ['DK', 'DK Books'], ['Michelin', 'Michelin Editions'], ['Time Out', 'Time Out Books'],
    ['FT', 'FT'], ['HBR', 'HBR'], ['DK', 'Dorling Kindersley Limited'], ['OUP', 'Oxford University Press Ltd'],
    ['Financial Times Publishing House', 'Financial Times'], ['The British Museum', 'The British Museum Press'],
  ]) {
    const input = item();
    input.itemInfo.byLineInfo.contributors = [{ roleType: 'author', name: author }];
    input.itemInfo.byLineInfo.publisher = { displayValue: publisher };
    assert.equal(toBook(input)?.publisher, publisher);
  }
  const input = item();
  input.itemInfo.byLineInfo.contributors = [{ roleType: 'author', name: 'DK' }];
  input.itemInfo.byLineInfo.publisher = { displayValue: 'DK Books' };
  input.itemInfo.byLineInfo.manufacturer = { displayValue: 'KDP' };
  assert.equal(rejection(input), 'Self-published: KDP');
});

test('price checks keep €0.00, €0.99 and €0.995 and exclude the €1 threshold and above', () => {
  const input = item();
  const listings = values => { input.offersV2.listings = values; };
  for (const price of [0, 0.99, 0.995, 0.999]) {
    listings([offer(price)]);
    assert.equal(toBook(input).price, price);
  }
  listings([offer(0), offer(0.99)]);
  assert.equal(toBook(input).price, 0);
  listings([offer(0.8), offer(0.65), offer(0.85)]);
  assert.equal(toBook(input).price, 0.65);
  for (const price of [1, 1.01]) {
    listings([offer(price)]);
    assert.equal(rejection(input), `€${price.toFixed(2)} is not under €1`);
  }
  for (const currency of ['GBP', 'USD']) {
    listings([offer(0.1, currency)]);
    assert.equal(rejection(input), `Price is not in EUR (${currency})`);
  }
  listings([
    offer(-0.01), offer('0.40'), offer(undefined),
    offer(0.4, 'EUR', { availability: { type: 'OUT_OF_STOCK' } }),
    offer(0.4, 'EUR', { type: 'SUBSCRIBE AND_SAVE' }),
    offer(0.4, 'EUR', { dealDetails: { accessType: 'PRIME_EXCLUSIVE' } }),
    offer(0.4, 'EUR', { violatesMAP: true }), {},
  ]);
  assert.equal(rejection(input), 'Current price not provided');
});

test('limited in-stock offers count, but preorder and future availability do not', () => {
  const input = item();
  input.offersV2.listings = [
    offer(0.59, 'EUR', { availability: { type: 'IN_STOCK_SCARCE' } }),
    offer(0.09, 'EUR', { availability: { type: 'PREORDER' } }),
    offer(0.19, 'EUR', { availability: { type: 'AVAILABLE_DATE' } }),
  ];
  assert.equal(toBook(input)?.price, 0.59);
  input.offersV2.listings.push(offer(0.49));
  assert.equal(toBook(input)?.price, 0.49);
});

test('Kindle uses the sale/current price only, not the list or subscription price', () => {
  const input = item();
  input.itemInfo.classifications = { binding: { displayValue: 'Kindle Edition' } };
  const price = input.offersV2.listings[0].price;
  price.savingBasis = { money: { currency: 'EUR', amount: 4.99 } };
  assert.equal(toBook(input).format, 'Kindle Edition');
  assert.equal(toBook(input).price, 0.49);
  price.savingBasis.money.amount = 0.49;
  delete price.money;
  assert.equal(rejection(input), 'Current price not provided');
});

test('maps the Amazon Ireland offer and preserves its tagged destination', () => {
  const input = item();
  const checkedAt = '2026-12-10T08:00:00.000Z';
  assert.deepEqual(toBook(input, checkedAt), {
    id: input.asin, title: 'A Book', author: 'A. Writer', publisher: 'Alder House Press',
    price: 0.49, format: '', image: '', url: input.detailPageURL, checkedAt,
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
      const guess = item('GUESS00001');
      guess.itemInfo.byLineInfo.publisher = { displayValue: 'A. Writer Books' };
      const items = body.itemPage === 1 ? Array.from({ length: 10 }, (_, i) => item(`TESTBOOK${String(i).padStart(2, '0')}`)) :
        [item('TESTBOOK01', 0.39), guess, item(guess.asin)];
      return Response.json({ searchResult: { items, totalResultCount: 13 } });
    },
  });
  const { books, excluded } = await search();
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
  assert.equal(books.find(book => book.id === 'TESTBOOK01').price, 0.39);
  assert.equal(excluded.length, 1);
  assert.equal(excluded[0].reason, 'Possibly self-published (guess): publisher matches the author (A. Writer Books)');
});

test('a SearchResult 404 with the documented type skips only that topic', async () => {
  const config = { version: '3.2' };
  const topics = ['classics', 'poetry', 'history'];
  const fetcher = async (url, init) => {
    if (url.startsWith('https://api.amazon.co.uk/')) {
      return Response.json({ access_token: 'mock', expires_in: 3600 });
    }
    const { keywords } = JSON.parse(init.body);
    if (keywords === 'poetry') {
      return Response.json({ type: 'ResourceNotFoundException', resourceType: 'SearchResult' }, { status: 404 });
    }
    return Response.json({ searchResult: { items: [item(keywords)] } });
  };
  const search = makeAmazonSearch(config, { topics, fetcher, pace: async () => {} });
  assert.deepEqual((await search()).books.map(book => book.id), ['classics', 'history']);
  const unrelated404 = makeAmazonSearch(config, {
    topics: ['poetry'],
    fetcher: (url, init) => url.startsWith('https://api.amazon.co.uk/') ? fetcher(url, init) :
      Response.json({ type: 'ResourceNotFoundException', resourceType: 'Item' }, { status: 404 }),
  });
  await assert.rejects(unrelated404(), /Amazon search HTTP 404/);
});

test('a self-publishing marker blocks every copy of the same ASIN across topics', async () => {
  const marked = (asin, partial = false) => {
    const input = item(asin);
    input.itemInfo.byLineInfo.brand = { displayValue: 'KDP' };
    if (partial) {
      delete input.itemInfo.title;
      input.itemInfo.byLineInfo.manufacturer = { displayValue: 'Amazon Digital Services LLC' };
    }
    return input;
  };
  const search = makeAmazonSearch({ version: '3.2' }, {
    topics: ['classics', 'history'],
    pace: async () => {},
    fetcher: async (url, init) => {
      if (url.startsWith('https://api.amazon.co.uk/')) {
        return Response.json({ access_token: 'mock', expires_in: 3600 });
      }
      const { keywords } = JSON.parse(init.body);
      const items = keywords === 'classics' ? [item('MARKEDLAST'), marked('MARKEDFIRST', true)] :
        [marked('MARKEDLAST'), item('MARKEDFIRST'), item('UNMARKED')];
      return Response.json({ searchResult: { items } });
    },
  });
  const { books, excluded } = await search();
  assert.deepEqual(books.map(book => book.id), ['UNMARKED']);
  assert.deepEqual(excluded, []);
});

test('partial bylines cannot block an eligible copy of the same ASIN in either order', async () => {
  const amazonManufacturer = { displayValue: 'Amazon Digital Services LLC' };
  const partial = item('PARTIAL');
  partial.itemInfo.byLineInfo.manufacturer = amazonManufacturer;
  const missing = item('MISSING');
  delete missing.itemInfo.byLineInfo.manufacturer;
  const complete = [partial, missing].map(({ asin }) => {
    const input = item(asin);
    input.itemInfo.byLineInfo.manufacturer = amazonManufacturer;
    input.itemInfo.byLineInfo.publisher = { displayValue: 'Penguin Classics' };
    return input;
  });
  assert.equal(rejection(partial), 'Self-published: Amazon Digital Services LLC');
  assert.equal(rejection(missing), 'Publisher not provided');
  for (const topics of [['partial', 'complete'], ['complete', 'partial']]) {
    const search = makeAmazonSearch({ version: '3.2' }, {
      topics,
      pace: async () => {},
      fetcher: async (url, init) => {
        if (url.startsWith('https://api.amazon.co.uk/')) {
          return Response.json({ access_token: 'mock', expires_in: 3600 });
        }
        const { keywords } = JSON.parse(init.body);
        return Response.json({ searchResult: { items: keywords === 'partial' ? [partial, missing] : complete } });
      },
    });
    const { books, excluded } = await search();
    assert.deepEqual(books.map(({ id, publisher }) => [id, publisher]), [
      ['PARTIAL', 'Penguin Classics'], ['MISSING', 'Penguin Classics'],
    ]);
    assert.deepEqual(excluded, []);
  }
});

test('the demo shelf filters sample offers using the shared rules and exposes the exclusion reasons', () => {
  const { books, excluded } = createCatalog(null)();
  assert.ok(books.length >= 30);
  assert.ok(books.every(book => book.price < 1));
  assert.equal(books.find(book => book.format === 'Kindle Edition').price, 0);
  assert.equal(books.find(book => book.id === 'stone').price, 0.995);
  assert.equal(books.find(book => book.id === 'atlas').price, 0.49);
  assert.equal(books.find(book => book.id === 'atlas').listPrice, 4.99);
  assert.deepEqual(excluded.map(book => book.reason), [
    '€1.00 is not under €1', '€1.01 is not under €1', 'Price is not in EUR (GBP)',
    'Price is not in EUR (USD)', 'Current price not provided', 'Self-published: Independently published',
    'Possibly self-published (guess): publisher matches the author (Seamus Byrne Press)',
    'Self-published: Amazon Digital Services LLC', 'Self-published: K.D.P.', 'Publisher not provided',
    'Current price not provided',
  ]);
  assert.equal(excluded.find(book => book.title === 'The Pinewood Path')?.reason, 'Current price not provided');
  assert.deepEqual(excluded.find(book => book.title === 'The Red Door'), {
    title: 'The Red Door', author: 'Seamus Byrne', publisher: 'Seamus Byrne Press', format: 'Paperback',
    reason: 'Possibly self-published (guess): publisher matches the author (Seamus Byrne Press)',
  });
});

test('catalogue shares refreshes, enforces cooldown and hides expired content after an error', async () => {
  assert.equal(readCredentials({}), null);
  assert.equal(createCatalog(null)().mode, 'sample');
  let timestamp = 0;
  let calls = 0;
  const live = createCatalog(async () => {
    if (++calls > 1) throw new Error('mock outage');
    return { books: ['first snapshot'], excluded: ['first guess'] };
  }, { now: () => timestamp, report: () => {} });
  assert.equal(live().status, 'loading');
  assert.equal(live(true).status, 'loading');
  await setImmediate();
  assert.deepEqual(live(true).books, ['first snapshot']);
  assert.deepEqual(live().excluded, ['first guess']);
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
  assert.deepEqual(expired.excluded, []);
  await setImmediate();
  assert.equal(live().status, 'error');
  assert.deepEqual(live().books, []);
});
