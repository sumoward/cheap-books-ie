# Setup and Build — Cheap Books IE

## Try the sample shelf

With Node.js 22 or later:

```sh
npm start
```

Open <http://localhost:8080>. There are no dependencies to install. Without Amazon credentials the app shows a labelled fictional sample shelf; open **Show excluded** to see which sample listings did not qualify and why. Set `PORT` to listen on a different port.

## Live Amazon Ireland listings

1. Join Amazon Associates Ireland and get final acceptance. Amazon requires 10 qualified sales in the trailing 30 days for Creators API access.
2. As the primary account owner, sign in to Associates Central and choose **Tools → Creators API → Create Application**. Save the credential ID, secret and version, and have your Ireland Associates tracking ID ready.
3. Set these server environment variables (use a private secrets store; never put credentials in chat, version control, or the browser) and restart:

| Variable | Value |
| --- | --- |
| `AMAZON_CLIENT_ID` | Creators API credential ID |
| `AMAZON_CLIENT_SECRET` | Creators API credential secret |
| `AMAZON_PARTNER_TAG` | A tracking ID for your Amazon Ireland Associates account |
| `AMAZON_CREDENTIAL_VERSION` | Optional. Defaults to `3.2` (Europe); set `3.1` or `3.3` if that is the version issued for your credentials |

If you don't qualify yet, use the sample shelf and browse Amazon.ie directly. SiteStripe is for creating links, not for supplying live prices. See the README for the policy questions to confirm with Amazon Associates Ireland before running a live bookshelf.

## Tests

```sh
npm test
```
