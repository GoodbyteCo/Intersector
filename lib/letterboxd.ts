import {parseFilmPage, parseListPage} from '@goodbyteco/letterboxd'
import {inputHint, letterboxd, listURL, maxPages, type Film, type FilmPage} from './lists.ts'

const userAgent = 'Intersector/1.0 (public Letterboxd list comparison)'
const filmSlug = /^(?:[\w-]+|film:\d+)$/

export class ListError extends Error {
	status: number
	constructor(message: string, status = 422) {
		super(message)
		this.status = status
	}
}

function thumbnail(poster: URL): string {
	const image = new URL(poster)
	image.pathname = image.pathname.replace(/-0-600-0-900-crop\.jpg$/, '-0-125-0-187-crop.jpg')
	return image.href
}

export function parsePage(html: string, source: string, page: number): FilmPage {
	const list = parseListPage(html)
	if (!list.films.length && (!list.empty || page !== 1)) {
		throw new ListError('No films could be read. Check that the list is public and try again.')
	}
	if (list.current && list.current !== page) throw new ListError('The list changed while loading. Please try again.')
	const pages = Math.max(list.lastLinkedPage, list.next ? page + 1 : page)
	if (pages > maxPages) throw new ListError('This list is too large. Try one with up to ' + maxPages + ' pages.')

	const films = list.films.map(({slug, title, year, poster}) => {
		const film: Film = {slug, title, year}
		if (poster) film.poster = poster instanceof URL ? thumbnail(poster) : poster
		return film
	})
	return {source, name: list.name || source, films, next: list.next, pages}
}

const unavailable = 'List not found or private. Check the link and its visibility on Letterboxd.'

export async function fetchPage(input: string, page: number, request = fetch): Promise<FilmPage> {
	let source = listURL(input)
	if (!source || !Number.isInteger(page) || page < 1 || page > maxPages) {
		throw new ListError(inputHint, 400)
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
	const {movies} = parseFilmPage(html)
	const poster = movies.find((movie) => movie.poster !== undefined)?.poster
	return poster ? thumbnail(poster) : null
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
