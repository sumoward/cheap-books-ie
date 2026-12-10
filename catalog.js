import { toBook } from './amazon.js';

const HOUR = 60 * 60 * 1000;
const COOLDOWN = 5 * 60 * 1000;

function sampleItem(asin, title, name, publisher, amount, {
  currency = 'EUR', format = 'Paperback', listPrice,
} = {}) {
  return {
    asin, itemInfo: {
      title: { displayValue: title },
      byLineInfo: { publisher: { displayValue: publisher }, contributors: [{ name, roleType: 'author' }] },
      classifications: { binding: { displayValue: format } },
    },
    offersV2: { listings: [{
      price: {
        money: { amount, currency },
        savingBasis: listPrice === undefined ? undefined : { money: { amount: listPrice, currency } },
      },
      availability: { type: 'IN_STOCK' },
    }] },
  };
}

const SAMPLE_ITEMS = [
  sampleItem('atlas', 'The Quiet Atlas', 'Nora Kelleher', 'Alder House Press', 0.49, { listPrice: 4.99 }),
  sampleItem('harbour', 'A Light Beyond the Harbour', 'Maeve Quinlan', 'North Quay Books', 0.65),
  sampleItem('orchard', 'Letters from the Orchard', 'Daniel Rowan', 'Alder House Press', 0.79),
  sampleItem('train', 'The Last Train to Galway', 'Niamh Walsh', 'Lantern Lane Editions', 0.85),
  sampleItem('island', 'Notes on a Small Island', 'Fintan Keane', 'North Quay Books', 0.95, { format: 'Hardback' }),
  sampleItem('winter', 'Winter on the Liffey', 'Eileen Nolan', 'Lantern Lane Editions', 0.99),
  sampleItem('bridge', 'Over the Old Bridge', 'Máire Doyle', 'North Quay Books', 0, { format: 'Kindle Edition' }),
  sampleItem('stone', 'The Stone Garden', 'Iona Daire', 'Alder House Press', 0.995),
  sampleItem('bell', 'The Bell at Low Tide', 'Ruth Fallon', 'North Quay Books', 0.19),
  sampleItem('mill', 'A Window in the Mill', 'Colm Darcy', 'Alder House Press', 0.23),
  sampleItem('stray', 'The Stray Violin', 'Isabel Quinn', 'Lantern Lane Editions', 0.26),
  sampleItem('lantern', 'A Lantern for June', 'Aoife Collins', 'North Quay Books', 0.31),
  sampleItem('market', 'Before the Market Wakes', 'Ciarán Lowe', 'Alder House Press', 0.34),
  sampleItem('well', 'The Well of Glass', 'Grace Lawlor', 'Lantern Lane Editions', 0.37),
  sampleItem('runner', 'The Sunday Runner', 'Conor Coyle', 'North Quay Books', 0.41),
  sampleItem('storm', 'After the First Storm', 'Róisín Green', 'Alder House Press', 0.44),
  sampleItem('viaduct', 'Under the Viaduct', 'Dara Sheridan', 'Lantern Lane Editions', 0.47),
  sampleItem('brook', 'The Shape of a Brook', 'Fiona Cullen', 'North Quay Books', 0.52),
  sampleItem('fox', 'A Fox on Chapel Lane', 'Robin Buckley', 'Alder House Press', 0.54),
  sampleItem('sundial', 'The Missing Sundial', 'Cait Linnane', 'Lantern Lane Editions', 0.57),
  sampleItem('cliffs', 'Paths Above the Cliffs', 'Paul Hennessy', 'North Quay Books', 0.59),
  sampleItem('thimble', 'A Silver Thimble', 'Emer Farrell', 'Alder House Press', 0.63),
  sampleItem('station', 'Alone at the Station', 'Aidan Duffy', 'Lantern Lane Editions', 0.67),
  sampleItem('wren', 'Where the Wren Sleeps', 'Alison Byrne', 'North Quay Books', 0.71),
  sampleItem('blue', 'A Room Painted Blue', 'Evan Lacey', 'Alder House Press', 0.73),
  sampleItem('hill', 'The Hill of Small Fires', 'Nessa Martin', 'Lantern Lane Editions', 0.76),
  sampleItem('post', 'The Post at Dawn', 'Jim Molloy', 'North Quay Books', 0.82),
  sampleItem('lark', 'A Lark in October', 'Sarah Delaney', 'Alder House Press', 0.88),
  sampleItem('bees', 'The Beekeeper’s Hour', 'Deirdre Barry', 'Lantern Lane Editions', 0.91),
  sampleItem('boats', 'Boats in the Mist', 'Finn Glynn', 'North Quay Books', 0.97),
  sampleItem('map', 'A Map of the Clouds', 'Cormac Renn', 'Alder House Press', 1),
  sampleItem('lake', 'The House on the Lake', 'Shane Hayes', 'North Quay Books', 1.01),
  sampleItem('shore', 'From the Quiet Shore', 'Cora Nally', 'North Quay Books', 0.65, { currency: 'GBP' }),
  sampleItem('stars', 'When the Stars Return', 'Alan Grady', 'Alder House Press', 0.55, { currency: 'USD' }),
  sampleItem('rain', 'November Rain', 'Orla Curtin', 'Lantern Lane Editions', undefined, { listPrice: 0.75 }),
  sampleItem('tram', 'The Tram at Midnight', 'Edie Roe', 'Independently published', 0.49),
  sampleItem('door', 'The Red Door', 'Seamus Byrne', 'Seamus Byrne Press', 0.69),
  sampleItem('drift', 'The Driftwood Letter', 'Orla Flynn', 'Amazon Digital Services LLC', 0.29, { format: 'Kindle Edition' }),
  sampleItem('hedge', 'Beyond the Hawthorn', 'Molly Ryan', 'K.D.P.', 0.39),
  sampleItem('wind', 'The Wind at Your Back', 'Keira Malone', '', 0.59),
  sampleItem('pine', 'The Pinewood Path', 'Shay Redmond', 'Alder House Press', null),
];

function sampleCatalog() {
  const books = [];
  const excluded = [];
  for (const item of SAMPLE_ITEMS) {
    const book = toBook(item, undefined, { sample: true, onExclude: entry => excluded.push(entry) });
    if (book) {
      const listPrice = item.offersV2.listings[0].price.savingBasis?.money.amount;
      books.push({ ...book, listPrice });
    }
  }
  return { mode: 'sample', status: 'ready', books, excluded };
}

export function createCatalog(search, { now = Date.now, report = console.error } = {}) {
  let saved;
  let nextRefresh = 0;
  let pending = false;
  let failed = false;
  function refresh() {
    pending = true;
    const started = now();
    Promise.resolve().then(search).then(({ books, excluded }) => {
      saved = { started, books, excluded };
      nextRefresh = now() + HOUR;
      failed = false;
    }, error => {
      report(error.message);
      nextRefresh = now() + COOLDOWN;
      failed = true;
    }).finally(() => { pending = false; });
  }

  return function catalog(manual = false) {
    if (!search) return sampleCatalog();
    if (saved && now() - saved.started >= 24 * HOUR) saved = undefined;
    if (!pending && (!saved || manual) && now() >= nextRefresh) refresh();
    return {
      mode: 'live', status: pending ? 'loading' : failed ? 'error' : 'ready',
      books: saved?.books ?? [], excluded: saved?.excluded ?? [],
      hasSnapshot: Boolean(saved), refreshIn: Math.max(0, nextRefresh - now()),
    };
  };
}
