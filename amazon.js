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
  'self publishing', 'createspace', 'kindle direct publishing', 'kdp', 'lulu',
  'draft2digital', 'smashwords', 'bookbaby', 'ingramspark', 'lightning source',
  'authorhouse', 'xlibris', 'iuniverse', 'blurb', 'outskirts press', 'kobo writing life',
];

function normalize(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function isPublisherEligible(publisher, ...otherImprints) {
  const imprint = normalize(publisher);
  return Boolean(imprint) && !['unknown', 'not available', 'none', 'n a', 'na'].includes(imprint) &&
    ![publisher, ...otherImprints].map(normalize).some(value =>
      SELF_PUBLISHING.some(marker => ` ${value} `.includes(` ${marker} `)));
}

export function underEuro(listings = []) {
  const cents = listings.flatMap(offer => {
    const money = offer.price?.money;
    const amount = money?.amount;
    if (money?.currency !== 'EUR' || typeof amount !== 'number' ||
        !Number.isFinite(amount) || amount < 0 || amount >= 1 ||
        offer.violatesMAP || offer.type?.includes('SUBSCRIBE') ||
        (offer.dealDetails?.accessType && offer.dealDetails.accessType !== 'ALL') ||
        offer.availability?.type !== 'IN_STOCK') return [];
    const minor = Math.round(amount * 100);
    return minor < 100 && amount === minor / 100 ? [minor] : [];
  });
  return cents.length ? Math.min(...cents) : null;
}

export function toBook(item, checkedAt) {
  const info = item.itemInfo;
  const byline = info?.byLineInfo;
  const manufacturer = byline?.manufacturer?.displayValue;
  const publisher = byline?.publisher?.displayValue ?? manufacturer;
  const title = info?.title?.displayValue?.trim();
  const price = underEuro(item.offersV2?.listings);
  const url = item.detailPageURL;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.origin !== `https://${MARKETPLACE}` || !parsed.searchParams.get('tag') ||
      !item.asin || !title || price === null ||
      !isPublisherEligible(publisher, manufacturer, byline?.brand?.displayValue)) return null;
  const authors = (byline?.contributors ?? [])
    .filter(person => person.roleType?.toLowerCase() === 'author' || person.role?.toLowerCase() === 'author')
    .map(person => person.name).filter(Boolean);
  const image = item.images?.primary?.medium?.url;
  return {
    id: item.asin, title, author: authors.join(', '), publisher: publisher.trim(),
    format: info?.classifications?.binding?.displayValue ?? '', price, url, checkedAt,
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
        body.__type === 'com.amazon.creators#ResourceNotFoundException' &&
        body.resourceType === 'SearchResult') return { searchResult: { items: [] } };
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
          const book = toBook(item, checkedAt);
          if (book && (!books.has(book.id) || book.price < books.get(book.id).price)) books.set(book.id, book);
        }
        if (result.items.length < 10 || result.totalResultCount <= itemPage * 10) break;
      }
    }
    return [...books.values()];
  };
}
