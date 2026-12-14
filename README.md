# Cheap Books IE

A small web app for finding Amazon Ireland books priced **strictly under €1**. Browse the shelf, sort by price, or search by title, author, publisher or format. The URL keeps your search and sort so they survive reloads.

## Try it

With Node.js 22 or later:

```sh
npm start
```

Open [http://localhost:8080](http://localhost:8080). There are no dependencies to install. Without Amazon credentials the app shows a labelled fictional sample shelf. Open **Show excluded** to see which sample listings did not qualify and why. Run `npm test` for the test suite. Set `PORT` to listen on a different port.

## Live Amazon Ireland listings

1. Join [Amazon Associates Ireland](https://affiliate-program.amazon.ie/) and get final acceptance. Amazon [requires 10 qualified sales in the trailing 30 days](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/troubleshooting/error-codes-and-messages) for Creators API access.
2. As the primary account owner, sign in to Associates Central and choose **Tools → Creators API → Create Application**. Name your app and add a credential. Save the credential ID, secret and version, and have your Ireland Associates tracking ID ready. See [Amazon’s registration guide](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/onboarding/register-for-creators-api).

Set the following server environment variables and restart. Use a private secrets store for the secret. Do not put credentials in chat, version control, or the browser.

| Variable | Value |
| --- | --- |
| `AMAZON_CLIENT_ID` | Creators API credential ID |
| `AMAZON_CLIENT_SECRET` | Creators API credential secret |
| `AMAZON_PARTNER_TAG` | A tracking ID for your Amazon Ireland Associates account |
| `AMAZON_CREDENTIAL_VERSION` | Optional. Defaults to `3.2` (Europe); set `3.1` or `3.3` if that is the version issued for your credentials |

If you don’t qualify yet, you can use the sample shelf and browse Amazon.ie directly. [SiteStripe](https://affiliate-program.amazon.ie/help/node/topic/GJMMT7G4C8K4Y3AY) is for creating links, not for supplying live prices to this app. The [Irish Associates policies](https://affiliate-program.amazon.ie/help/operating/policies/) require Creators API credentials and separate written approval for data feeds. No public Amazon.ie book or Kindle deals feed was found that could replace the API. Ask [Amazon Associates Ireland](https://affiliate-program.amazon.ie/contact) to confirm whether the live bookshelf needs separate written approval under the policies on aggregating Product Advertising Content.

The app uses the [Amazon Creators API](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction) over OAuth 2.0. Amazon announced PA-API 5.0's deprecation for 15 May 2026 and directs developers to Creators API. [Amazon's Ireland locale documentation](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/locale-reference/ireland) lists the `www.amazon.ie` marketplace, EUR and the `Books` index; it does not list a separate Kindle index. The app includes whatever qualifying formats the Books index returns. It does not scrape Amazon.

[SearchItems](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/api-reference/operations/search-items) requires a search term and caps each search at ten pages of ten results. The app searches eight topics and deduplicates results by ASIN; Amazon does not offer an exhaustive catalogue listing through this operation. The filter excludes known self-publishing markers and books with no identifiable publisher. When the full author name appears in the publisher, manufacturer or brand, the app excludes the book unless the matching imprint is on a list of known traditional publishers. **Show excluded** labels these matches as guesses: an unlisted traditional publisher can be left out, and an unmarked self-published book can still appear. The filter uses the current EUR offer price, including free offers, without rounding it up to €1. Prices exclude delivery. The site links to the detail page supplied by Amazon with the affiliate tag intact.

On first access the server fetches a live snapshot and shares it across readers. Manual refreshes are limited to one per hour, with requests spaced at least 1.1 seconds apart. After an upstream error it waits at least five minutes before trying again. Results are held in process memory for less than 24 hours; cover images are loaded from Amazon rather than downloaded into the cache.

## Documentation and wiki

- Wiki (seed pages in [`wiki/`](wiki/), to be published to the GitHub wiki): [Home](https://github.com/sumoward/cheap-books-ie/wiki), [Architecture](https://github.com/sumoward/cheap-books-ie/wiki/Architecture), [Setup and Build](https://github.com/sumoward/cheap-books-ie/wiki/Setup-and-Build), [Usage and FAQ](https://github.com/sumoward/cheap-books-ie/wiki/Usage-and-FAQ), [AI Lessons Learned](https://github.com/sumoward/cheap-books-ie/wiki/AI-Lessons-Learned)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md) · Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)

## Licence

MIT — see [LICENSE](LICENSE).
