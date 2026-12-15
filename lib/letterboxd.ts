import {load} from 'cheerio/slim'
import {letterboxd, listURL, maxPages, type Film, type FilmPage} from './lists.ts'

const userAgent = 'Intersector/1.0 (public Letterboxd list comparison)'
const filmSlug = /^(?:[\w-]+|film:\d+)$/

export class ListError extends Error {
	status: number
	constructor(message: string, status = 422) {
		super(message)
		this.status = status
	}
}

function posterURL(src?: string): string | null {
	if (!src) return null
	const image = URL.parse(src)
	if (image?.origin !== 'https://a.ltrbxd.com' || image.username || image.password) return null
	if (!image.pathname.startsWith('/resized/')) return null
	image.pathname = image.pathname.replace(/-0-600-0-900-crop\.jpg$/, '-0-125-0-187-crop.jpg')
	return image.href
}

// LazyPoster grids use empty images. Keep only the data needed to try the
// standard CDN filename when a match actually comes into view.
function posterMetadata(raw: string | undefined, slug: string) {
	if (!raw || slug.startsWith('film:')) return
	let path
	try {
		path = JSON.parse(raw)
	} catch {
		return
	}
	if (path?.posteredBaseLink !== '/film/' + slug + '/') return
	if (path.hasDefaultPoster !== true || path.isAdultThemed !== false) return
	const uid = path.postered?.uid
	const id = typeof uid === 'string' && uid.match(/^film:([1-9]\d{0,11})$/)?.[1]
	const version = path.cacheBustingKey
	if (id && typeof version === 'string' && /^[a-f0-9]{8,32}$/i.test(version)) return {id, version}
}

export function parsePage(html: string, source: string, page: number): FilmPage {
	const $ = load(html)
	const name = $('meta[property="og:title"]').attr('content')?.trim() || source
	const films: Film[] = []
	// Exclude posters in comments, the navigation and related lists.
	const grid = $('ul.poster-list, ol.poster-list, ul.grid, .poster-grid, .film-list')
	grid.find('[data-item-slug], [data-film-slug], [data-film-link]').each((_, element) => {
		const item = $(element)
		const link = item.attr('data-item-link') || item.attr('data-film-link')
		const slug = item.attr('data-item-slug') || item.attr('data-film-slug') || link?.split('/')[2]
		if (!slug || !filmSlug.test(slug) || (link && !link.startsWith('/film/'))) return
		const image = item.find('img').first()
		const label =
			item.attr('data-item-name') ||
			item.attr('data-film-name') ||
			item.closest('li').attr('title') ||
			image.attr('alt') ||
			slug
		const year = label.match(/ \((\d{4})\)$/)?.[1] || ''
		const film: Film = {slug, title: year ? label.slice(0, -7) : label, year}
		const poster =
			posterURL(image.attr('data-src')) ||
			posterURL(image.attr('src')) ||
			posterMetadata(item.attr('data-resolvable-poster-path'), slug)
		if (poster) film.poster = poster
		films.push(film)
	})

	if (!films.length) {
		const empty =
			$('.js-watchlist-count').text().trim().startsWith('0 ') ||
			/\b(?:0 (?:films|titles)|no films|no titles|watchlist is empty|list is empty|hasn’t (?:watched|added))\b/i.test(
				$('body').text().replace(/\s+/g, ' '),
			)
		if (!empty || page !== 1)
			throw new ListError('No films could be read. Check that the list is public and try again.')
	}

	const current = Number($('.paginate-current').first().text())
	if (current && current !== page) throw new ListError('The list changed while loading. Please try again.')
	const next = !!$('a.next[href], link[rel="next"][href]').length
	let pages = next ? page + 1 : page
	$('.paginate-page a').each((_, link) => {
		const last = Number($(link).text())
		if (Number.isInteger(last)) pages = Math.max(pages, last)
	})
	if (pages > maxPages) throw new ListError('This list is too large. Try one with up to ' + maxPages + ' pages.')
	return {source, name, films, next, pages}
}

const unavailable = 'List not found or private. Check the link and its visibility on Letterboxd.'

export async function fetchPage(input: string, page: number, request = fetch): Promise<FilmPage> {
	let source = listURL(input)
	if (!source || !Number.isInteger(page) || page < 1 || page > maxPages) {
		throw new ListError('Enter a username, username/list-name or public Letterboxd link.', 400)
	}

	const signal = AbortSignal.timeout(15000)
	for (let redirects = 0; redirects <= 4; redirects++) {
		const url: string = page === 1 || source.startsWith('https://boxd.it/') ? source : source + 'page/' + page + '/'
		const response = await request(url, {
			headers: {Accept: 'text/html', 'User-Agent': userAgent},
			redirect: 'manual',
			signal,
		})
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location')
			await response.body?.cancel()
			if (!location) throw new ListError(unavailable)
			// Rebuild each destination, including boxd.it redirects, using the same allowlist.
			const target = new URL(location, url)
			const resolved = listURL(target.href)
			if (!resolved || !['letterboxd.com', 'www.letterboxd.com', 'boxd.it'].includes(target.host)) {
				throw new ListError('That link does not lead to a supported Letterboxd list.')
			}
			source = resolved
			continue
		}
		if (!response.ok) {
			await response.body?.cancel()
			if (response.status === 404) throw new ListError(unavailable, 404)
			if (response.status === 429)
				throw new ListError('Letterboxd is rate limiting requests. Please wait a few minutes.', 429)
			if (response.status === 403)
				throw new ListError('Letterboxd denied access. Check that this list is public or try again later.', 403)
			throw new ListError('Letterboxd is unavailable. Please try again later.', 502)
		}
		return parsePage(await response.text(), source, page)
	}
	throw new ListError('Could not follow this link. Try the full Letterboxd list URL.')
}

// Letterboxd's thumbnail API rejects requests from Vercel. Film pages publish
// the actual poster in Movie metadata, while og:image is a landscape preview.
function posterFromPage(html: string): string | null {
	const $ = load(html)
	for (const script of $('script[type="application/ld+json"]')) {
		const json = $(script)
			.text()
			.trim()
			.replace(/^\/\* <!\[CDATA\[ \*\//, '')
			.replace(/\/\* \]\]> \*\/$/, '')
		let movie
		try {
			movie = JSON.parse(json)
		} catch {
			continue
		}
		if (movie?.['@type'] !== 'Movie' || typeof movie.image !== 'string') continue
		return posterURL(movie.image)
	}
	return null
}

export async function fetchPoster(slug: string, request = fetch): Promise<string | null> {
	if (!filmSlug.test(slug) || slug.length > 512) return null
	const signal = AbortSignal.timeout(10000)
	const lookup = (name: string) =>
		request(letterboxd + '/film/' + name + '/', {
			headers: {Accept: 'text/html', 'User-Agent': userAgent},
			redirect: 'manual',
			signal,
		})

	let response = await lookup(slug)
	// Numeric film IDs can redirect to their canonical slugs.
	if (response.status >= 300 && response.status < 400) {
		const target = response.headers.get('location')?.match(/^(?:https:\/\/letterboxd\.com)?\/film\/([\w-]+)\/$/)
		await response.body?.cancel()
		if (!target) return null
		response = await lookup(target[1])
	}
	if (!response.ok) {
		await response.body?.cancel()
		if (response.status === 404) return null
		throw new ListError('Letterboxd film request returned ' + response.status, 502)
	}
	return posterFromPage(await response.text())
}
