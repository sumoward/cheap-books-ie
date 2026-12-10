const el = id => document.getElementById(id);
const notice = el('notice');
const books = el('books');
const search = el('search');
const sort = el('sort');
const refresh = el('refresh');
const priceFormat = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const timeFormat = new Intl.DateTimeFormat('en-IE', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Dublin',
});
let catalog;
let timer;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderBook(book, sample) {
  const card = element('li', 'book');
  const cover = element('div', 'cover');
  if (sample) {
    cover.classList.add('demo-cover', book.theme);
    cover.append(element('span', '', book.title));
    cover.setAttribute('aria-hidden', 'true');
  } else if (book.image) {
    const image = new Image();
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.src = book.image;
    cover.append(image);
  }
  const about = element('div', 'about');
  about.append(element('h3', '', book.title));
  if (book.author) about.append(element('p', '', book.author));
  about.append(element('p', 'publisher', book.publisher));
  if (book.format) about.append(element('p', 'format', book.format));
  const offer = element('div', 'offer');
  offer.append(element('span', 'price', priceFormat.format(book.price / 100)));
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

function render() {
  if (!catalog) return;
  const sample = catalog.mode === 'sample';
  const query = search.value.trim().toLocaleLowerCase('en-IE');
  const matches = catalog.books.filter(book =>
    (sample || Date.now() - Date.parse(book.checkedAt) < 86_400_000) &&
    [book.title, book.author, book.publisher].some(value => value.toLocaleLowerCase('en-IE').includes(query)));
  const direction = sort.value === 'asc' ? 1 : -1;
  matches.sort((a, b) => direction * (a.price - b.price) || a.title.localeCompare(b.title, 'en-IE'));
  if (sample) {
    const label = element('strong', '', 'Sample mode. ');
    notice.replaceChildren(label, 'These books and prices are fictional. Live listings need Amazon Creators API keys.');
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
  el('results').textContent = matches.length ? `${matches.length} ${sample ? 'sample ' : ''}${matches.length === 1 ? 'book' : 'books'}` :
    catalog.status === 'loading' ? 'Looking for books…' :
    catalog.status === 'error' && !catalog.hasSnapshot ? 'No listings available' :
    query ? 'No books match your search.' : 'No qualifying books found in this search.';
  books.replaceChildren(...matches.map(book => renderBook(book, sample)));
}

async function load(path = '/api/books', method = 'GET') {
  clearTimeout(timer);
  try {
    const response = await fetch(path, { method, cache: 'no-store' });
    if (!response.ok) throw new Error();
    catalog = await response.json();
    render();
    if (catalog.mode === 'live') timer = setTimeout(load, catalog.status === 'loading' ? 2000 : 60_000);
  } catch {
    catalog = undefined;
    books.replaceChildren();
    el('results').textContent = '';
    notice.textContent = 'The bookshelf could not be loaded. Retrying shortly…';
    refresh.hidden = true;
    timer = setTimeout(load, 5000);
  }
}

search.addEventListener('input', render);
sort.addEventListener('change', render);
refresh.addEventListener('click', () => {
  refresh.disabled = true;
  load('/api/refresh', 'POST');
});
load();
