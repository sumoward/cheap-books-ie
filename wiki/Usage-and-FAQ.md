# Usage and FAQ — Cheap Books IE

## Everyday use

- Browse the shelf, sort by price, or search by title, author, publisher or format. Your search and sort are kept in the URL, so they survive reloads and can be shared as a link.
- Open **Show excluded** to see which listings did not qualify and why.

## FAQ

**Does “under €1” include delivery?**
No. The filter uses the current EUR offer price, including free offers, without rounding it up to €1. Prices exclude delivery.

**Why is a traditionally published book missing?**
The self-publishing filter is a heuristic: an unlisted traditional publisher can be left out, and an unmarked self-published book can still appear. **Show excluded** labels these matches as guesses.

**Is this every sub-€1 book on Amazon.ie?**
No. The Creators API `SearchItems` operation requires a search term and caps results; the app searches eight topics and deduplicates by ASIN. There is no exhaustive catalogue listing.

**Why does it show a fictional sample shelf?**
No Amazon credentials are configured, or the account does not yet qualify for Creators API access (10 qualified sales in the trailing 30 days). The sample shelf is labelled as fictional.

**Does it scrape Amazon?**
No. Live listings come from the Amazon Creators API over OAuth 2.0, and detail-page links keep the affiliate tag intact.

**Screenshot:** pending — the repository has app icons (`assets/icon.svg`, `public/icon-192.png`, `public/icon-512.png`) but no screenshot yet.
