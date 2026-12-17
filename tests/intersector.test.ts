import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fetchPage, fetchPoster, parsePage} from '../lib/letterboxd.ts'
import {csvFilename, exportCSV, intersection, letterboxd, listURL, maxPages} from '../lib/lists.ts'

const list = letterboxd + '/alex/list/new-favorites/'
const watchlist = letterboxd + '/alex/watchlist/'

test('bare usernames and profile links mean watchlists', () => {
	for (const value of ['alex', ' Alex/ ', '/alex/watchlist/', 'letterboxd.com/alex/', watchlist]) {
		assert.equal(listURL(value), watchlist)
	}
	assert.equal(listURL('alex/films'), letterboxd + '/alex/films/')
})

test('supports full links, shorthand and case-sensitive share codes', () => {
	for (const value of ['alex/new-favorites', 'alex/list/new-favorites/', list, list + 'page/3/?query#start']) {
		assert.equal(listURL(value), list)
	}
	assert.equal(listURL('boxd.it/AbC2/?s=test'), 'https://boxd.it/AbC2')
})

test('accepts actor and director shortcuts and full filmography links', () => {
	for (const role of ['actor', 'director']) {
		const url = letterboxd + '/' + role + '/miranda-july/'
		for (const value of [role + '/miranda-july', '/' + role + '/Miranda-July/', url, url + 'page/2/?sort=year']) {
			assert.equal(listURL(value), url)
		}
		for (const value of [role, role + '/', role + '/list/example', url + 'films/']) {
			assert.equal(listURL(value), null)
		}
	}
})

test('compares the same person’s acting and directing credits as distinct sources', async () => {
	const request: typeof fetch = async (url) => {
		const acting = String(url) === letterboxd + '/actor/miranda-july/'
		if (!acting) assert.equal(url, letterboxd + '/director/miranda-july/')
		return new Response(`
			<meta property="og:title" content="Films ${acting ? 'starring' : 'directed by'} Miranda July">
			<div class="poster-grid"><ul class="grid">
				<li><div data-item-slug="${acting ? 'fire-of-love-2022' : 'kajillionaire'}"></div></li>
				<li title="The Future (2011) as Sophie">
					<div data-item-slug="the-future" data-item-name="The Future (2011)" data-item-link="/film/the-future/"></div>
				</li>
			</ul></div>`)
	}
	const director = await fetchPage('director/miranda-july', 1, request)
	const actor = await fetchPage('actor/miranda-july', 1, request)
	assert.equal(director.name, 'Films directed by Miranda July')
	assert.equal(actor.name, 'Films starring Miranda July')
	assert.deepEqual(intersection([director.films, actor.films]), [
		{slug: 'the-future', title: 'The Future', year: '2011'},
	])
})

test('rejects invalid sources, unsupported paths and page numbers before fetching', async () => {
	for (const value of [
		'',
		'https://example.org/a',
		'https://localhost',
		'https://letterboxd.com.example.com/user',
		'letterboxd.com/film/some-film/',
		'a/b/c',
		'../admin',
		'alex/list/%2Fother',
		'boxd.it/a/b',
	]) {
		assert.equal(listURL(value), null)
	}
	for (const n of [0, 0.5, maxPages + 1]) {
		await assert.rejects(
			fetchPage('alex', n, async () => assert.fail()),
			/username/,
		)
	}
})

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
  </div>`

test('reads just the list grid with old and new poster markup, preserving distinct releases', () => {
	const page = parsePage(html, list, 1)
	assert.equal(page.name, 'Old & new')
	assert.equal(page.next, true)
	assert.equal(page.pages, 4)
	assert.deepEqual(page.films, [
		{slug: 'possession', title: 'Possession', year: '1981'},
		{slug: 'possession-2002', title: 'Possession', year: ''},
		{slug: 'film:609407', title: 'Tender', year: '2019'},
	])
})

test('keeps the original title and page shape for comparisons and CSV export', () => {
	const grid = `<ul class="poster-list"><li>
		<div data-item-slug="moon" data-item-name="Moon (2009)" data-item-full-display-name="Moon (2009) as Sam"></div>
	</li></ul><link rel="next" href="page/4/">`
	assert.deepEqual(parsePage(grid, list, 3), {
		source: list,
		name: list,
		films: [{slug: 'moon', title: 'Moon', year: '2009'}],
		next: true,
		pages: 4,
	})
})

test('rejects ambiguous empty grids, incomplete comparisons and oversized lists', () => {
	assert.throws(() => parsePage('<div class="poster-grid"></div>', list, 1), /No films/)
	assert.throws(() => parsePage('<body>List is empty</body>', list, 2), /No films/)
	assert.throws(() => parsePage(html + '<span class="paginate-current">1</span>', list, 2), /changed/)
	assert.throws(() => parsePage(html, list, maxPages), /too large/)
	const tooMany = `<li class="paginate-page"><a>${maxPages + 1}</a></li>`
	assert.throws(() => parsePage(tooMany + html, list, 1), /too large/)
})

test('follows short links and requests the next page of the resolved list', async () => {
	const calls: string[] = []
	const request: typeof fetch = async (url, options) => {
		calls.push(String(url))
		assert.equal(options?.redirect, 'manual')
		return calls.length === 1 ? Response.redirect(list, 302) : new Response(html)
	}
	const first = await fetchPage('boxd.it/AbC', 1, request)
	await fetchPage(first.source, 2, request)
	assert.deepEqual(calls, ['https://boxd.it/AbC', list, list + 'page/2/'])
})

test('does not follow off-site redirects or treat private pages as empty', async () => {
	await assert.rejects(
		fetchPage('boxd.it/AbC', 1, async () => Response.redirect('https://example.com')),
		/supported/,
	)
	await assert.rejects(
		fetchPage('alex', 1, async () => new Response('', {status: 404})),
		/private/,
	)
	assert.throws(() => parsePage('<html>Unavailable</html>', watchlist, 1), /No films/)
	assert.deepEqual(parsePage('<body>Watchlist is empty</body>', watchlist, 1).films, [])
})

test('keeps blocked filmographies distinguishable from throttled requests for the saved-page fallback', async () => {
	for (const status of [403, 429]) {
		await assert.rejects(
			fetchPage('director/miranda-july', 1, async () => new Response(null, {status})),
			{status},
		)
	}
})

const poster = 'https://a.ltrbxd.com/resized/film-poster/8/1/2/0/1/5/812015-close-0-600-0-900-crop.jpg?v=06927afaf8'
const metadata = {
	postered: {uid: 'film:812015'},
	posteredBaseLink: '/film/close-2022/',
	isAdultThemed: false,
	hasDefaultPoster: true,
	cacheBustingKey: 'ae10d5a8',
}
function listFilm(raw: string, src = 'https://s.ltrbxd.com/static/img/empty-poster-125.png') {
	const grid = `<ul class="poster-list"><li>
		<div data-item-slug="close-2022" data-item-name="Close (2022)"
		data-resolvable-poster-path='${raw.replaceAll('"', '&quot;')}'><img src="${src}"></div>
	</li></ul>`
	return parsePage(grid, list, 1).films[0]
}

test('reads list poster metadata and prefers an available image over the standard filename', () => {
	const first = listFilm(JSON.stringify(metadata))
	const later = listFilm(JSON.stringify(metadata), poster)
	assert.deepEqual(first.poster, {id: '812015', version: 'ae10d5a8'})
	assert.equal(later.poster, poster.replace('-0-600-0-900-', '-0-125-0-187-'))
	const matches = intersection([[first], [{...later, title: 'Other title'}]])
	assert.deepEqual(matches, [{...first, poster: later.poster}])
	assert.equal(exportCSV(matches), exportCSV([first]))
	assert.equal(intersection([[listFilm('')], [first]])[0].poster, first.poster)
})

test('leaves the film available for lookup when the list omits safe poster data', () => {
	for (const replacement of [
		{postered: {uid: 'film:8/../1'}},
		{posteredBaseLink: '/film/another-film/'},
		{cacheBustingKey: 'a&b'},
		{isAdultThemed: true},
		{hasDefaultPoster: false},
	]) {
		assert.equal(listFilm(JSON.stringify({...metadata, ...replacement})).poster, undefined)
	}
	for (const src of [
		'https://a.ltrbxd.com.example.org/resized/image.jpg',
		'https://user@a.ltrbxd.com/resized/image.jpg',
		'http://a.ltrbxd.com/resized/image.jpg',
		'https://a.ltrbxd.com/other/image.jpg',
	]) {
		assert.deepEqual(listFilm('invalid', src), {slug: 'close-2022', title: 'Close', year: '2022'})
	}
})

const moviePage = (image: string) =>
	'<script type="application/ld+json">' + JSON.stringify({'@type': 'Movie', image}) + '</script>'

test('uses the first supplied Movie image and never substitutes a later poster for an unsafe URL', async () => {
	const missing = '<script type="application/ld+json">{"@type":"Movie"}</script>'
	const image = 'https://a.ltrbxd.com/resized/sm/upload/poster.jpg'
	const lookup = (first: string) => fetchPoster('movie', async () => new Response(first + moviePage(image)))
	assert.equal(await lookup(missing), image)
	assert.equal(await lookup(moviePage('https://example.org/resized/poster.jpg')), null)
})

test('reads the public film page when the poster API is forbidden on Vercel', async () => {
	const calls: string[] = []
	const result = await fetchPoster('film:812015', async (url, options) => {
		assert.equal(options?.redirect, 'manual')
		calls.push(String(url))
		if (String(url).includes('/poster/')) return new Response(null, {status: 403})
		if (calls.length === 1) return Response.redirect(letterboxd + '/film/close-2022/', 301)
		return new Response(`
      <meta property="og:image" content="https://a.ltrbxd.com/resized/banner.jpg">
      <script type="application/ld+json">{"@type":"BreadcrumbList"}</script>
      <script type="application/ld+json">
        /* <![CDATA[ */
        {"image":"${poster}","@type":"Movie"}
        /* ]]> */
      </script>`)
	})
	assert.deepEqual(calls, [letterboxd + '/film/film:812015/', letterboxd + '/film/close-2022/'])
	assert.equal(result, poster.replace('-0-600-0-900-', '-0-125-0-187-'))
})

test('handles plain Movie data and distinguishes upstream errors from missing posters', async () => {
	const image = 'https://a.ltrbxd.com/resized/sm/upload/poster.jpg'
	assert.equal(await fetchPoster('movie', async () => new Response(moviePage(image))), image)
	for (const status of [403, 429, 500]) {
		await assert.rejects(
			fetchPoster('movie', async () => new Response(null, {status})),
			{status: 502},
		)
	}
})

test('rejects invalid poster requests, external redirects and unavailable artwork', async () => {
	for (const slug of ['', '../alex', 'film:1?other', 'one/two', 'a'.repeat(513)]) {
		assert.equal(await fetchPoster(slug, async () => assert.fail()), null)
	}
	for (const response of [
		Response.redirect('https://example.org/film/other/'),
		new Response(null, {status: 404}),
		new Response('<script type="application/ld+json">unreadable</script>'),
		new Response('<script type="application/ld+json">{"@type":"Movie"}</script>'),
		new Response(moviePage('https://a.ltrbxd.com.example.org/resized/poster.jpg')),
		new Response(moviePage('https://a.ltrbxd.com/other')),
		new Response(moviePage('invalid')),
	]) {
		assert.equal(await fetchPoster('movie', async () => response), null)
	}
})

test('keeps shared films once in first-list order across all sources', () => {
	const [a, b, c] = parsePage(html, list, 1).films
	assert.deepEqual(
		intersection([
			[c, a, a, b],
			[a, c, b],
			[a, c],
		]),
		[c, a],
	)
	assert.deepEqual(intersection([[a], [b]]), [])
	assert.deepEqual(intersection([[a], []]), [])
})

test('exports an exact Letterboxd URI with quoted title and year', () => {
	assert.equal(
		exportCSV([{slug: 'movie', title: 'Movie, "One"', year: '2020'}]),
		'LetterboxdURI,Title,Year\r\nhttps://letterboxd.com/film/movie/,"Movie, ""One""",2020\r\n',
	)
})

test('names downloads after the inputs in order, without URL or pagination details', () => {
	assert.equal(csvFilename([' holopollock ', 'QJack']), 'holopollock-QJack-intercepted.csv')
	assert.equal(
		csvFilename(['https://www.letterboxd.com/QJack/watchlist/?x=1', list + 'page/3/#top']),
		'QJack-alex-new-favorites-intercepted.csv',
	)
	assert.equal(
		csvFilename(['alex/new-favorites', 'director/miranda-july', 'sam/films']),
		'alex-new-favorites-director-miranda-july-sam-films-intercepted.csv',
	)
})

test('long list names leave room for all six inputs and the CSV suffix', () => {
	const name = csvFilename(['a', 'b', 'c', 'd', 'e', 'f'].map((user) => user + '/' + 'x'.repeat(400)))
	assert.ok(name.length <= 255)
	assert.match(name, /^a-x+-b-x+-c-x+-d-x+-e-x+-f-x+-intercepted\.csv$/)
})
