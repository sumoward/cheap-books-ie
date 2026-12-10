const HOUR = 60 * 60 * 1000;
const COOLDOWN = 5 * 60 * 1000;

const SAMPLE_BOOKS = [
  { title: 'The Quiet Atlas', author: 'Nora Kelleher', publisher: 'Alder House Press', format: 'Paperback', price: 49, theme: 'atlas' },
  { title: 'A Light Beyond the Harbour', author: 'Maeve Quinlan', publisher: 'North Quay Books', format: 'Paperback', price: 65, theme: 'harbour' },
  { title: 'Letters from the Orchard', author: 'Daniel Rowan', publisher: 'Alder House Press', format: 'Paperback', price: 79, theme: 'orchard' },
  { title: 'The Last Train to Galway', author: 'Niamh Walsh', publisher: 'Lantern Lane Editions', format: 'Paperback', price: 85, theme: 'train' },
  { title: 'Notes on a Small Island', author: 'Fintan Keane', publisher: 'North Quay Books', format: 'Hardback', price: 95, theme: 'island' },
  { title: 'Winter on the Liffey', author: 'Eileen Nolan', publisher: 'Lantern Lane Editions', format: 'Paperback', price: 99, theme: 'winter' },
];

export function createCatalog(search, { now = Date.now, report = console.error } = {}) {
  let saved;
  let nextRefresh = 0;
  let pending = false;
  let failed = false;
  function refresh() {
    pending = true;
    const started = now();
    Promise.resolve().then(search).then(books => {
      saved = { started, books };
      nextRefresh = now() + HOUR;
      failed = false;
    }, error => {
      report(error.message);
      nextRefresh = now() + COOLDOWN;
      failed = true;
    }).finally(() => { pending = false; });
  }

  return function catalog(manual = false) {
    if (!search) return { mode: 'sample', status: 'ready', books: SAMPLE_BOOKS };
    if (saved && now() - saved.started >= 24 * HOUR) saved = undefined;
    if (!pending && (!saved || manual) && now() >= nextRefresh) refresh();
    return {
      mode: 'live', status: pending ? 'loading' : failed ? 'error' : 'ready',
      books: saved?.books ?? [], hasSnapshot: Boolean(saved), refreshIn: Math.max(0, nextRefresh - now()),
    };
  };
}
