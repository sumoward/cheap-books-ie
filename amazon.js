import { setTimeout as wait } from 'node:timers/promises';

const MARKETPLACE = 'www.amazon.ie';
const SEARCH = 'https://creatorsapi.amazon/catalog/v1/searchItems';
const TOKEN_ENDPOINTS = {
  '3.1': 'https://api.amazon.com/auth/o2/token',
  '3.2': 'https://api.amazon.co.uk/auth/o2/token',
  '3.3': 'https://api.amazon.co.jp/auth/o2/token',
};
const RESOURCES = [
  'images.primary.medium', 'itemInfo.title', 'itemInfo.byLineInfo',
  'itemInfo.classifications', 'offersV2.listings.price',
  'offersV2.listings.availability', 'offersV2.listings.type', 'offersV2.listings.dealDetails',
];
const TOPICS = ['fiction', 'classics', 'mystery', 'romance', 'fantasy', 'history', 'biography', 'poetry'];
const SELF_PUBLISHING = [
  'independently published', 'independent publishing platform', 'self published',
  'self publishing', 'privately published', 'createspace', 'kindle direct publishing',
  'kdp', 'lulu press', 'lulu publishing', 'lulu.com', 'blurb', 'draft2digital', 'smashwords', 'bookbaby', 'ingramspark',
  'authorhouse', 'xlibris', 'iuniverse', 'outskirts press', 'kobo writing life',
  'books on demand', 'publishdrive', 'streetlib', 'barnes & noble press',
  'publication indépendante', 'publicación independiente', 'selbstverlag', 'austin macauley',
  'friesenpress', 'balboa press', 'archway publishing', 'dorrance', 'trafford publishing',
  'westbow press', 'page publishing', 'xulon press',
];
const EXACT_SELF_PUBLISHING = ['self', 'the author', 'trafford'];
const SELF_PUBLISHING_WORDS = /(?:^| )(?:lulu|bod|b o d)(?: |$)/;
const AMAZON_IMPRINTS = ['amazon digital services', 'amazon media eu', 'amazon fulfillment'];
const TRADITIONAL_PUBLISHERS = [
  'Lonely Planet', 'DK', 'DK Publishing', 'Dorling Kindersley', 'Collins', 'William Collins',
  'Oxford University Press', 'OUP', 'Penguin', 'Penguin Books', 'Penguin Classics',
  'Faber', 'Faber & Faber', 'HarperCollins', 'Bloomsbury', 'Pan Macmillan', 'Gill Books',
  "O'Brien Press", "The O'Brien Press", 'Lilliput', 'The Lilliput Press', 'Bodley Head',
  'Rough Guides', 'National Geographic', 'The Economist', 'British Museum', 'Ordnance Survey', "Reader's Digest",
  'Encyclopaedia Britannica', 'Encyclopedia Britannica', 'Britannica', 'World Health Organization', 'WHO',
  'Guinness World Records', "Fodor's", "Fodor's Travel", 'Financial Times', 'FT', 'New Scientist', 'Harvard Business Review', 'HBR',
  'Usborne', 'Michelin', 'Time Out', 'BBC Books', 'BBC',
];
const PUBLISHER_SUFFIXES = /(?: (?:press|publish(?:ing|ers?)|publications?|books?|house|editions?|media|group|ltd|limited|llc|l l c|inc|co|company|gmbh|plc|p l c|sa|s a|sarl|s a r l|bv|b v|pty|(?:and )?sons))+$/u;
const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

function normalize(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function compact(value) {
  return normalize(value).replaceAll(' ', '');
}

function publisherName(value) {
  const name = String(value ?? '').replace(/['’]s(?![\p{L}\p{N}])/giu, '');
  return normalize(name).replace(/^the /u, '').replace(PUBLISHER_SUFFIXES, '');
}

const SELF_PUBLISHING_KEYS = SELF_PUBLISHING.map(compact);
const EXACT_SELF_PUBLISHING_KEYS = new Set(EXACT_SELF_PUBLISHING.map(compact));
const AMAZON_IMPRINT_KEYS = AMAZON_IMPRINTS.map(compact);
const TRADITIONAL_PUBLISHER_KEYS = new Set(TRADITIONAL_PUBLISHERS.map(value => publisherName(value).replaceAll(' ', '')));
const SELF_PUBLISHED = 'Self-published: ';
const POSSIBLE_SELF_PUBLISHING = 'Possibly self-published (guess): ';

function matchesAuthor(imprint, authors) {
  const name = publisherName(imprint);
  const key = name.replaceAll(' ', '');
  if (!key || TRADITIONAL_PUBLISHER_KEYS.has(key)) return false;
  return authors.some(author => {
    const parts = /^([^,]+),([^,]+)$/.exec(author);
    const names = [publisherName(author)];
    if (parts) names.push(publisherName(`${parts[2]} ${parts[1]}`));
    return names.some(candidate => {
      if (!/\p{L}.*\p{L}/u.test(candidate)) return false;
      if (` ${name} `.includes(` ${candidate} `)) return true;
      const nameTokens = candidate.split(' ').filter(token => /\p{L}/u.test(token));
      return nameTokens.length >= 2 && nameTokens.some(token => /\p{L}.*\p{L}/u.test(token)) &&
        key.includes(candidate.replaceAll(' ', ''));
    });
  });
}

function publisherExclusion(publisher, manufacturer, brand, hasNamedPublisher) {
  let fallback;
  for (const imprint of [publisher, manufacturer, brand]) {
    const words = normalize(imprint);
    const key = words.replaceAll(' ', '');
    const amazonImprint = AMAZON_IMPRINT_KEYS.some(marker => key.includes(marker));
    if (EXACT_SELF_PUBLISHING_KEYS.has(key) || SELF_PUBLISHING_WORDS.test(words) ||
        SELF_PUBLISHING_KEYS.some(marker => key.includes(marker)) ||
        (hasNamedPublisher && imprint === publisher && amazonImprint)) {
      return { reason: `${SELF_PUBLISHED}${imprint}`, blocksDuplicates: true };
    }
    if (!hasNamedPublisher && amazonImprint) fallback ??= `${SELF_PUBLISHED}${imprint}`;
  }
  if (fallback) return { reason: fallback };
  const words = normalize(publisher);
  if (!words || ['unknown', 'notavailable', 'none', 'na'].includes(compact(publisher))) {
    return { reason: 'Publisher not provided' };
  }
}

function lowestPrice(listings = []) {
  const prices = listings.filter(offer => !offer.violatesMAP && !offer.type?.includes('SUBSCRIBE') &&
      (!offer.dealDetails?.accessType || offer.dealDetails.accessType === 'ALL') &&
      ['IN_STOCK', 'IN_STOCK_SCARCE'].includes(offer.availability?.type))
    .map(offer => offer.price?.money)
    .filter(money => Number.isFinite(money?.amount) && money.amount >= 0);
  const euroPrices = prices.filter(money => money.currency === 'EUR').map(money => money.amount);
  return {
    amount: euroPrices.length ? Math.min(...euroPrices) : null,
    otherCurrency: prices.find(money => money.currency && money.currency !== 'EUR')?.currency,
  };
}

export function toBook(item, checkedAt, { sample = false, onExclude } = {}) {
  const info = item.itemInfo;
  const byline = info?.byLineInfo;
  const namedPublisher = byline?.publisher?.displayValue?.trim();
  const manufacturer = byline?.manufacturer?.displayValue?.trim();
  const brand = byline?.brand?.displayValue;
  const publisher = namedPublisher || manufacturer || '';
  const title = info?.title?.displayValue?.trim() || '';
  const authors = (byline?.contributors ?? [])
    .filter(person => person.roleType?.toLowerCase() === 'author' || person.role?.toLowerCase() === 'author')
    .map(person => person.name).filter(Boolean);
  const details = {
    title, author: authors.join(', '), publisher, format: info?.classifications?.binding?.displayValue ?? '',
  };
  const reject = (reason, blocksDuplicates = false) => {
    onExclude?.({ ...details, reason }, blocksDuplicates);
    return null;
  };
  const publishingExclusion = publisherExclusion(publisher, manufacturer, brand, Boolean(namedPublisher));
  if (!item.asin || (!title && !publishingExclusion?.reason.startsWith(SELF_PUBLISHED))) return reject('Book details not provided');
  if (publishingExclusion) return reject(publishingExclusion.reason, publishingExclusion.blocksDuplicates);

  const { amount: price, otherCurrency } = lowestPrice(item.offersV2?.listings);
  if (price === null) return reject(otherCurrency ? `Price is not in EUR (${otherCurrency})` : 'Current price not provided');
  const cents = Math.round(price * 100);
  if (price === cents / 100 ? cents >= 100 : price >= 1) return reject(`${euro.format(price)} is not under €1`);

  const url = item.detailPageURL;
  if (!sample) {
    let parsed;
    try { parsed = new URL(url); } catch { return reject('Amazon Ireland product link not provided'); }
    if (parsed.origin !== `https://${MARKETPLACE}` || !parsed.searchParams.get('tag')) {
      return reject('Amazon Ireland product link not provided');
    }
  }
  for (const [field, imprint] of [['publisher', namedPublisher], ['manufacturer', manufacturer], ['brand', brand]]) {
    if (matchesAuthor(imprint, authors)) {
      return reject(`${POSSIBLE_SELF_PUBLISHING}${field} matches the author (${imprint})`);
    }
  }
  const image = item.images?.primary?.medium?.url;
  return {
    id: item.asin, ...details, price, url, checkedAt,
    image: /^https:\/\//i.test(image ?? '') ? image : '',
  };
}

export function readCredentials(env) {
  const { AMAZON_CLIENT_ID: clientId, AMAZON_CLIENT_SECRET: clientSecret, AMAZON_PARTNER_TAG: tag } = env;
  const version = env.AMAZON_CREDENTIAL_VERSION || '3.2';
  if (!clientId || !clientSecret || !tag) return null;
  if (!Object.hasOwn(TOKEN_ENDPOINTS, version)) throw new Error('AMAZON_CREDENTIAL_VERSION must be 3.1, 3.2, or 3.3');
  return { clientId, clientSecret, tag, version };
}

export function makeAmazonSearch(config, { fetcher = fetch, pace = wait, topics = TOPICS } = {}) {
  let token;
  let expires = 0;
  async function post(url, data, headers = {}) {
    const response = await fetcher(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(data), signal: AbortSignal.timeout(8000), redirect: 'error',
    });
    const body = await response.json();
    if (url === SEARCH && response.status === 404 &&
        body?.resourceType === 'SearchResult' &&
        (body.type === 'ResourceNotFoundException' ||
          body.__type === 'com.amazon.creators#ResourceNotFoundException')) return { searchResult: { items: [] } };
    if (!response.ok) throw new Error(`Amazon ${url === SEARCH ? 'search' : 'authentication'} HTTP ${response.status}`);
    return body;
  }

  async function authorize() {
    if (Date.now() >= expires) {
      const result = await post(TOKEN_ENDPOINTS[config.version], {
        grant_type: 'client_credentials', client_id: config.clientId,
        client_secret: config.clientSecret, scope: 'creatorsapi::default',
      });
      if (!result.access_token || !Number.isFinite(result.expires_in)) throw new Error('Invalid Amazon token reply');
      token = result.access_token;
      expires = Date.now() + Math.max(0, result.expires_in - 30) * 1000;
    }
    return token;
  }

  return async function search() {
    const books = new Map();
    const excluded = new Map();
    const selfPublished = new Set();
    let first = true;
    for (const keywords of topics) {
      for (let itemPage = 1; itemPage <= 10; itemPage++) {
        if (!first) await pace(1100);
        first = false;
        const accessToken = await authorize();
        const data = await post(SEARCH, {
          marketplace: MARKETPLACE, partnerTag: config.tag, currencyOfPreference: 'EUR',
          searchIndex: 'Books', keywords, maxPrice: 100, sortBy: 'Price:LowToHigh',
          itemCount: 10, itemPage, resources: RESOURCES,
        }, { Authorization: `Bearer ${accessToken}`, 'x-marketplace': MARKETPLACE });
        const result = data.searchResult;
        if (!Array.isArray(result?.items)) throw new Error('Invalid Amazon SearchItems reply');
        const checkedAt = new Date().toISOString();
        for (const item of result.items) {
          if (selfPublished.has(item.asin)) continue;
          const book = toBook(item, checkedAt, { onExclude: (entry, blocksDuplicates) => {
            if (blocksDuplicates) {
              selfPublished.add(item.asin);
              books.delete(item.asin);
              excluded.delete(item.asin);
            } else if (entry.reason.startsWith(POSSIBLE_SELF_PUBLISHING)) {
              excluded.set(item.asin, { ...entry, checkedAt });
              books.delete(item.asin);
            }
          } });
          if (book && !excluded.has(book.id) && (!books.has(book.id) || book.price < books.get(book.id).price)) {
            books.set(book.id, book);
          }
        }
        if (result.items.length < 10 || result.totalResultCount <= itemPage * 10) break;
      }
    }
    return { books: [...books.values()], excluded: [...excluded.values()] };
  };
}
