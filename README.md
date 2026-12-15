# Intersector

Find the films shared by two to six public Letterboxd lists. Intersector keeps each matching film once, in the first list’s order.

## Try it

Enter `holopollock/shocktober-2022` and `holopollock/full-shocktober-2022`, then choose **Combine**. Click a film to view it on Letterboxd. To save the result, select **Download CSV** and use **Import** in the [Letterboxd list editor](https://letterboxd.com/list/new/). The file includes the Letterboxd URI for exact matching.

The filename uses the inputs in order. Comparing the watchlists `holopollock` and `qjack` produces `holopollock-qjack-intercepted.csv`. Custom lists include the owner and list name. Short links use the list they resolve to.

| Input         | Example                                                    |
| ------------- | ---------------------------------------------------------- |
| Watchlist     | `holopollock` or `holopollock/watchlist`                   |
| Custom list   | `holopollock/queer-indie-films`                            |
| Watched films | `holopollock/films`                                        |
| Director      | `director/miranda-july`                                    |
| Actor         | `actor/miranda-july`                                       |
| Full URL      | `https://letterboxd.com/holopollock/list/shocktober-2022/` |
| Short link    | `https://boxd.it/ijB2Y`                                    |

Compare `director/miranda-july` with `actor/miranda-july` to find films Miranda July both directed and appeared in. You can also paste either filmography’s full Letterboxd URL.

If Letterboxd blocks automatic loading, replace the shortcut with a link to a public Letterboxd list of the same films, or choose a saved HTML file under the matching field.

- On iPhone or iPad, Safari may only preview the linked page. To get the HTML, touch and hold the link and use **Share** to send it to a computer. Open the page there, save it as HTML and put the file in iCloud Drive. In Intersector, choose it from **Files**.
- On Android, touch and hold the link in Chrome. If **Download link** appears, choose it and look in **Downloads**.
- In desktop Chrome, **Alt-click** the link (**Option-click** on Mac). If the page opens in a new tab, use **Save Page As** and select **HTML only**.

The file picker accepts `.html` and `.htm` files. A copied link, PDF or web archive won’t work as a saved HTML file.

Intersector checks the file on your device as soon as you select it. If you picked the wrong page, choose another file or use **Remove file** to start over. When each saved page shows its film count, press **Combine**.

Only complete single-page filmographies up to 8 MB are supported. For a longer filmography, add all the films to a public Letterboxd list and use that list’s link.

## Development

Use Node.js 24 and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

The local site runs at [localhost:3000](http://localhost:3000). Run `bun run test` for offline tests, `bun run check` for type checking and `bun run build` for Vercel’s build output.

Intersector and Watchlist Picker share [`@goodbyteco/letterboxd`](https://github.com/GoodbyteCo/letterboxd) for parsing public lists and film pages. To update the parser, copy the URL of the built `.tgz` asset from [GitHub Releases](https://github.com/GoodbyteCo/letterboxd/releases), run `bun add <asset-url>`, and commit both `package.json` and `bun.lock` after testing.

## How it works

The saved-page importer checks the file size, extension, reported type, UTF-8 encoding and document structure. It parses the HTML locally without rendering it, checks the filmography URL and credit count, and keeps only cleaned text and validated film identifiers. The checks cannot prove who created a file. Save the page directly from Letterboxd.

Astro prerenders the form. The browser requests one public Letterboxd page at a time from `/api/films` for each list. The endpoint validates input and redirects, uses the shared parser to read the film grid and pagination, and returns JSON. The browser intersects film slugs and creates the CSV locally. No database, API key or Letterboxd login is needed.

The browser loads thumbnails as you scroll through the matches. It uses a poster link from the list when available. Letterboxd usually provides a placeholder and a film ID instead, so the browser tries the standard thumbnail path for that ID and film slug. If the list lacks usable poster data or the image fails to load, `/api/poster` looks up the artwork on the film page. Missing artwork leaves the film link and CSV available.

The Vercel adapter bundles both endpoints as a Node.js function. Use the Astro preset, repository root and default build command. The edge can cache public list pages for five minutes and poster redirects for a day. The app does not save comparisons or write to Letterboxd accounts.

Intersector relies on Letterboxd’s public HTML. Private lists, rate limits, changes to page markup and lists over 500 pages can prevent a comparison. The app shows an error if a requested page fails instead of returning partial matches.
