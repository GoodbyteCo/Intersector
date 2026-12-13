import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportCSV, intersection, letterboxd, listURL, maxPages } from '../src/lib/lists.ts';
import { fetchPage, parsePage } from '../src/lib/letterboxd.ts';

const list = letterboxd + '/alex/list/new-favorites/';
const watchlist = letterboxd + '/alex/watchlist/';

test('bare usernames and profile links mean watchlists', () => {
  for (const value of ['alex', ' Alex/ ', '/alex/watchlist/', 'letterboxd.com/alex/', watchlist]) {
    assert.equal(listURL(value), watchlist);
  }
  assert.equal(listURL('alex/films'), letterboxd + '/alex/films/');
});

test('supports full links, shorthand, director paths and case-sensitive share codes', () => {
  for (const value of ['alex/new-favorites', 'alex/list/new-favorites/', list, list + 'page/3/?query#start']) {
    assert.equal(listURL(value), list);
  }
  assert.equal(listURL('boxd.it/AbC2/?s=test'), 'https://boxd.it/AbC2');
  assert.equal(listURL('director/miranda-july'), letterboxd + '/director/miranda-july/');
});

test('rejects invalid sources, unsupported paths and page numbers before fetching', async () => {
  for (const value of ['', 'https://example.org/a', 'https://localhost', 'https://letterboxd.com.example.com/user',
    'letterboxd.com/film/some-film/', 'a/b/c', '../admin', 'alex/list/%2Fother', 'boxd.it/a/b']) {
    assert.equal(listURL(value), null);
  }
  for (const n of [0, 0.5, maxPages + 1]) {
    await assert.rejects(fetchPage('alex', n, async () => assert.fail()), /username/);
  }
});

const html = `
  <meta property="og:title" content="Old &amp; new">
  <ul class="poster-list">
    <li><div data-item-slug="possession" data-item-name="Possession (1981)" data-item-link="/film/possession/"></div></li>
    <li><div data-film-slug="possession-2002"><img alt="Possession"></div></li>
    <li><div data-item-slug="film:609407" data-item-name="Tender (2019)"></div></li>
  </ul>
  <div class="sidebar"><div data-item-slug="unrelated"></div></div>
  <div class="pagination"><a class="next" href="/alex/list/new-favorites/page/2/">Next</a>
    <li class="paginate-page"><a>4</a></li>
  </div>`;

test('reads just the list grid with old and new poster markup, preserving distinct releases', () => {
  const page = parsePage(html, list, 1);
  assert.equal(page.name, 'Old & new');
  assert.equal(page.next, true);
  assert.equal(page.pages, 4);
  assert.deepEqual(page.films, [
    { slug: 'possession', title: 'Possession', year: '1981' },
    { slug: 'possession-2002', title: 'Possession', year: '' },
    { slug: 'film:609407', title: 'Tender', year: '2019' }
  ]);
});

test('follows short links and requests the next page of the resolved list', async () => {
  const calls: string[] = [];
  const request: typeof fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.redirect, 'manual');
    return calls.length === 1 ? Response.redirect(list, 302) : new Response(html);
  };
  const first = await fetchPage('boxd.it/AbC', 1, request);
  await fetchPage(first.source, 2, request);
  assert.deepEqual(calls, ['https://boxd.it/AbC', list, list + 'page/2/']);
});

test('does not follow off-site redirects or treat private pages as empty', async () => {
  await assert.rejects(fetchPage('boxd.it/AbC', 1, async () => Response.redirect('https://example.com')), /supported/);
  await assert.rejects(fetchPage('alex', 1, async () => new Response('', { status: 404 })), /private/);
  assert.throws(() => parsePage('<html>Unavailable</html>', watchlist, 1), /No films/);
  assert.deepEqual(parsePage('<body>Watchlist is empty</body>', watchlist, 1).films, []);
});

test('keeps shared films once in first-list order across all sources', () => {
  const [a,b,c] = parsePage(html, list, 1).films;
  assert.deepEqual(intersection([[c,a,a,b], [a,c,b], [a,c]]), [c,a]);
  assert.deepEqual(intersection([[a], [b]]), []);
  assert.deepEqual(intersection([[a], []]), []);
});

test('exports an exact Letterboxd URI with quoted title and year', () => {
  assert.equal(exportCSV([{slug: 'movie', title: 'Movie, "One"', year: '2020'}]),
    'LetterboxdURI,Title,Year\r\nhttps://letterboxd.com/film/movie/,"Movie, ""One""",2020\r\n');
});
