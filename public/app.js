const el = id => document.getElementById(id);
const notice = el('notice');
const books = el('books');
const search = el('search');
const sort = el('sort');
const refresh = el('refresh');
const results = el('results');
const announcements = el('announcements');
const clearSearch = el('clear-search');
const previous = el('previous');
const next = el('next');
const sampleDetail = el('sample-detail');
const exclusions = el('exclusions');
const PAGE_SIZE = 24;
const priceFormat = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', roundingMode: 'floor' });
const timeFormat = new Intl.DateTimeFormat('en-IE', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Dublin',
});
let catalog;
let timer;
let announcementTimer;
let page = 1;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function formatPrice(price) {
  return price === 0 ? 'Free' : priceFormat.format(price);
}

function openSampleDetail(book) {
  el('sample-detail-title').textContent = book.title;
  el('sample-detail-publisher').textContent = `Publisher: ${book.publisher}`;
  el('sample-detail-price').textContent = `Sample price: ${formatPrice(book.price)}`;
  sampleDetail.showModal();
}

function renderBook(book, sample) {
  const card = element('li', 'book');
  const cover = element(sample ? 'button' : 'div', 'cover');
  const title = element('h3', '', sample ? '' : book.title);
  if (sample) {
    const button = element('button', 'sample-title', book.title);
    for (const trigger of [button, cover]) {
      trigger.type = 'button';
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.addEventListener('click', () => openSampleDetail(book));
    }
    cover.tabIndex = -1;
    cover.setAttribute('aria-label', `View sample cover details for ${book.title}`);
    cover.classList.add('demo-cover', book.id);
    cover.append(element('span', '', book.title));
    title.append(button);
  } else if (book.image) {
    const image = new Image();
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.src = book.image;
    cover.append(image);
  }
  const about = element('div', 'about');
  about.append(title);
  if (book.author) about.append(element('p', '', book.author));
  about.append(element('p', 'publisher', book.publisher));
  if (book.format) about.append(element('p', 'format', book.format));
  const offer = element('div', 'offer');
  offer.append(element('span', 'price', formatPrice(book.price)));
  if (sample && book.listPrice !== undefined) {
    offer.append(element('p', 'list-price', `List: ${priceFormat.format(book.listPrice)}`));
  }
  if (!sample) {
    const stamp = element('time', '', `As of ${timeFormat.format(new Date(book.checkedAt))} (Ireland)`);
    stamp.dateTime = book.checkedAt;
    const link = element('a', '', 'Amazon.ie ↗');
    link.href = book.url;
    link.target = '_blank';
    link.rel = 'sponsored noopener';
    link.setAttribute('aria-label', `View ${book.title} on Amazon.ie (opens in a new tab)`);
    offer.append(stamp, link);
  }
  card.append(cover, about, offer);
  return card;
}

function renderCatalogStatus() {
  const sample = catalog.mode === 'sample';
  if (sample) {
    const label = element('strong', '', 'Sample mode. ');
    const setup = element('a', '', 'How to get live listings');
    setup.href = '#live-setup';
    notice.replaceChildren(label, 'These books and prices are fictional. Open a sample title or cover to see its details here. ', setup);
  } else {
    notice.textContent = {
      loading: 'Checking Amazon Ireland for books under €1…',
      error: catalog.hasSnapshot ? 'Amazon could not be refreshed. Showing the last available results.' :
        'Amazon listings are unavailable right now. Try again in a few minutes.',
      ready: 'Live Amazon Ireland listings. Book prices exclude delivery and may change.',
    }[catalog.status];
  }
  refresh.hidden = sample;
  refresh.disabled = catalog.status === 'loading' || catalog.refreshIn > 0;
  refresh.textContent = catalog.status === 'loading' ? 'Checking Amazon Ireland…' :
    catalog.refreshIn > 0 ? `Refresh in ${Math.ceil(catalog.refreshIn / 60_000)} min` : 'Refresh Amazon listings';
  el('pricing').hidden = sample;
  el('disclosure').hidden = sample;
  exclusions.hidden = !sample;
  el('live-setup').hidden = !sample;
}

function updateResults(message) {
  if (results.textContent === message) return;
  results.textContent = message;
  clearTimeout(announcementTimer);
  if (announcements.textContent !== message) {
    announcementTimer = setTimeout(() => { announcements.textContent = message; }, 300);
  }
}

function searchKey(text = '') {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-IE');
}

function matchesSearch(book, query) {
  return [book.title, book.author, book.publisher, book.format].some(value => searchKey(value).includes(query));
}

function render() {
  if (!catalog) return;
  const sample = catalog.mode === 'sample';
  const query = searchKey(search.value.trim());
  const matches = catalog.books.filter(book =>
    (sample || Date.now() - Date.parse(book.checkedAt) < 86_400_000) &&
    matchesSearch(book, query));
  const excluded = sample ? catalog.excluded.filter(book => matchesSearch(book, query)) : [];
  if (sample) {
    el('exclusions-summary').textContent = `Show excluded (${excluded.length})`;
    el('excluded-description').textContent = excluded.length ? 'These fictional listings did not qualify for the sample bookshelf.' :
      'No excluded listings match your search.';
    el('excluded-books').replaceChildren(...excluded.map(({ title, reason }) =>
      element('li', '', `${title} — ${reason}`)));
  }
  const direction = sort.value === 'asc' ? 1 : -1;
  matches.sort((a, b) => direction * (a.price - b.price) || a.title.localeCompare(b.title, 'en-IE'));
  const unavailable = catalog.status === 'error' && !catalog.hasSnapshot;
  const count = matches.length ? `${matches.length} ${sample ? 'sample ' : ''}${matches.length === 1 ? 'book' : 'books'}` :
    catalog.status === 'loading' ? 'Looking for books…' :
    unavailable ? 'No listings available' :
    query ? 'No eligible books match your search.' : 'No qualifying books found in this search.';
  const excludedCount = excluded.length === 1 ? '1 excluded listing matches' : `${excluded.length} excluded listings match`;
  updateResults(query && excluded.length ? `${count}${matches.length ? '.' : ''} ${excludedCount} — see Show excluded.` : count);
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  if (sample || catalog.status === 'ready' || catalog.hasSnapshot) {
    page = currentPage;
    saveState();
  }
  const start = (currentPage - 1) * PAGE_SIZE;
  books.replaceChildren(...matches.slice(start, start + PAGE_SIZE).map(book => renderBook(book, sample)));
  el('pagination').hidden = pageCount === 1;
  previous.disabled = currentPage === 1;
  next.disabled = currentPage === pageCount;
  el('current-page').textContent = `Page ${currentPage} of ${pageCount}`;
}

async function load(path = '/api/books', method = 'GET') {
  clearTimeout(timer);
  try {
    const response = await fetch(path, { method, cache: 'no-store' });
    if (!response.ok) throw new Error();
    catalog = await response.json();
    renderCatalogStatus();
    render();
    if (catalog.mode === 'live') timer = setTimeout(load, catalog.status === 'loading' ? 2000 : 60_000);
  } catch {
    catalog = undefined;
    books.replaceChildren();
    exclusions.hidden = true;
    el('pagination').hidden = true;
    updateResults('The bookshelf could not be loaded. Retrying shortly…');
    notice.textContent = 'The bookshelf could not be loaded. Retrying shortly…';
    refresh.hidden = true;
    timer = setTimeout(load, 5000);
  }
}

function restoreFilters() {
  const filters = new URLSearchParams(window.location.search);
  search.value = cappedSearch(filters.get('q') ?? '');
  sort.value = filters.get('sort') === 'desc' ? 'desc' : 'asc';
  const rawPage = filters.get('page');
  const savedPage = Number(rawPage);
  page = rawPage && /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(savedPage) ? savedPage : 1;
  exclusions.open = filters.get('excluded') === '1';
  clearSearch.hidden = !search.value;
  saveState();
  render();
}

function cappedSearch(text) {
  return text.slice(0, search.maxLength).toWellFormed();
}

function saveState() {
  const url = new URL(window.location.href);
  if (search.value.trim()) url.searchParams.set('q', search.value.trim());
  else url.searchParams.delete('q');
  if (sort.value === 'desc') url.searchParams.set('sort', 'desc');
  else url.searchParams.delete('sort');
  if (page > 1) url.searchParams.set('page', page);
  else url.searchParams.delete('page');
  if (exclusions.open) url.searchParams.set('excluded', '1');
  else url.searchParams.delete('excluded');
  if (window.location.href !== url.href) history.replaceState(null, '', url);
}

function changeFilters() {
  search.value = cappedSearch(search.value);
  clearSearch.hidden = !search.value;
  const filters = new URLSearchParams(window.location.search);
  if (search.value.trim() !== (filters.get('q') ?? '') ||
      sort.value !== (filters.get('sort') === 'desc' ? 'desc' : 'asc')) page = 1;
  saveState();
  render();
}

search.addEventListener('input', changeFilters);
sort.addEventListener('change', changeFilters);
el('search-form').addEventListener('submit', event => {
  event.preventDefault();
  changeFilters();
  search.blur();
});
clearSearch.addEventListener('click', () => {
  search.value = '';
  changeFilters();
  search.focus();
});
window.addEventListener('popstate', restoreFilters);
exclusions.addEventListener('toggle', saveState);
previous.addEventListener('click', () => { page--; render(); });
next.addEventListener('click', () => { page++; render(); });
refresh.addEventListener('click', () => {
  refresh.disabled = true;
  load('/api/refresh', 'POST');
});
restoreFilters();
load();
