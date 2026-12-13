# Intersector

Find the films shared by two to six public Letterboxd lists. Intersector keeps each matching film once, in the first list’s order.

## Try it

Enter `holopollock/shocktober-2022` and `holopollock/full-shocktober-2022`, then choose **Combine**. Click a film to view it on Letterboxd. To save the result, select **Download CSV** and use **Import** in the [Letterboxd list editor](https://letterboxd.com/list/new/). The file includes the Letterboxd URI for exact matching.

| Input | Example |
| --- | --- |
| Watchlist | `holopollock` or `holopollock/watchlist` |
| Custom list | `holopollock/queer-indie-films` |
| Watched films | `holopollock/films` |
| Director | `director/miranda-july` |
| Full URL | `https://letterboxd.com/holopollock/list/shocktober-2022/` |
| Short link | `https://boxd.it/ijB2Y` |

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

The local site runs at [localhost:3000](http://localhost:3000). Run `npm test` for offline tests, `npm run check` for type checking and `npm run build` for Vercel’s build output.

## How it works

Astro prerenders the form. The browser requests one public Letterboxd page at a time from `/api/films` for each list. The endpoint validates input and redirects, reads the film grid and pagination with Cheerio, and returns JSON. The browser intersects film slugs and creates the CSV locally. No database, API key or Letterboxd login is needed.

The Vercel adapter bundles the endpoint as a Node.js function. Use the Astro preset, repository root and default build command. Successful public page responses can be cached at the edge for five minutes. The app does not save comparisons or write to Letterboxd accounts.

Intersector relies on Letterboxd’s public HTML. Private lists, rate limits, changes to page markup and lists over 500 pages can prevent a comparison. The app shows an error if a requested page fails instead of returning partial matches.
