# Architecture — Cheap Books IE

## Shape of the app

- `server.js` — the Node.js server (no dependencies); serves the static front end and, when configured, fetches live listings.
- `catalog.js` — catalogue filtering: the strictly-under-€1 price rule and the self-publishing/publisher eligibility checks.
- `amazon.js` — Amazon Creators API access over OAuth 2.0 (PA-API 5.0 was deprecated for 15 May 2026).
- `markdown.js` — small Markdown helper, covered by its own tests.
- `public/` — the browser app (`index.html`, `app.js`, `style.css`, PWA manifest and icons). Search and sort state live in the URL query parameters, so the UI is stateless and shareable without a frontend framework.
- `test/` — Node test suites for books, Markdown and the server.

## Key design points (from the README)

- **No scraping.** Live data comes only from the Amazon Creators API. The Ireland locale lists the `www.amazon.ie` marketplace, EUR and the `Books` index (no separate Kindle index); the app includes whatever qualifying formats the Books index returns.
- **Search is not exhaustive.** `SearchItems` requires a search term and caps each search at ten pages of ten results. The app searches eight topics and deduplicates by ASIN; Amazon does not offer an exhaustive catalogue listing through this operation.
- **Eligibility is explicit.** The filter uses the current EUR offer price (including free offers, excluding delivery) without rounding up to €1, and excludes known self-publishing markers and books with no identifiable publisher. When the full author name appears in the publisher/manufacturer/brand, the book is excluded unless the imprint is on a list of known traditional publishers. **Show excluded** labels these matches as guesses.
- **Polite caching.** On first access the server fetches a live snapshot shared across readers. Manual refreshes are limited to one per hour, requests are spaced at least 1.1 seconds apart, and after an upstream error it waits at least five minutes. Results are held in process memory for less than 24 hours; cover images are loaded from Amazon rather than downloaded into the cache.
- **Links keep the affiliate tag.** The site links to the detail page supplied by Amazon with the affiliate tag intact.
