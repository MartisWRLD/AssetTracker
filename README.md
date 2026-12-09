# AssetTracker

A small frontend-only web app that shows what your crypto and cash holdings are worth.
You enter what you own; the app fetches current prices and works out value, 24-hour change,
portfolio share and profit or loss. Everything is stored in the browser.

## Pages

| Page | What it does |
| --- | --- |
| Portfolio (`index.html`) | Search for an asset, add, edit and remove holdings, see totals in EUR, USD, CHF or GBP |
| Markets (`markets.html`) | The 50 largest crypto assets with filter, sorting and a shortcut to add one to the portfolio |
| About (`about.html`) | How figures are calculated, data sources, accessibility statement |

## Run it

No build step and no dependencies. Serve the `public` folder with any static file server:

```sh
npm start        # python -m http.server 8080 --directory public
```

Then open <http://localhost:8080>. Opening the HTML files directly from disk does not work,
because browsers block JavaScript modules on `file://`.

## Tests

```sh
npm test
```

Runs the unit tests for the calculation, formatting and validation modules with Node's
built-in test runner (Node 20 or newer).

## Structure

```
public/
  index.html, markets.html, about.html
  css/styles.css
  js/
    lib/        calculations, formatting, validation, storage (no DOM, unit tested)
    services/   API access: CoinGecko, Frankfurter, shared fetch with timeout and cache
    ui/         small DOM helpers shared by the pages
    pages/      one controller per page: reads input, calls lib and services, renders
  _headers      security headers for Cloudflare Pages
tests/          unit tests for js/lib
```

## Public APIs

- [CoinGecko API](https://docs.coingecko.com/) (no key): `/search`, `/coins/markets`
- [Frankfurter API](https://frankfurter.dev/) (no key): `/v1/latest`, ECB reference rates

Both are rate limited. Responses are cached in `sessionStorage` for one minute (prices) or
one hour (exchange rates).

## Deploy to Cloudflare Pages

Connect the repository and use these build settings:

- Framework preset: None
- Build command: leave empty
- Build output directory: `public`

## Third-party code

None. The app uses no libraries, frameworks, fonts or icon sets.
