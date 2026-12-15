export type Film = {
	slug: string
	title: string
	year: string
	poster?: string | {id: string; version: string}
}
export type FilmPage = {
	source: string
	name: string
	films: Film[]
	next: boolean
	pages: number
}

export const letterboxd = 'https://letterboxd.com'
export const maxLists = 6
export const maxPages = 500
export const inputHint = 'Use a username, username/list-name, actor/name, director/name or a public Letterboxd link.'

export function filmographyRole(source: string) {
	return source.match(/^https:\/\/letterboxd\.com\/(actor|director)\/[a-z0-9_-]+\/$/)?.[1]
}

function inputPath(raw: string) {
	return raw
		.replace(/^https?:\/\//i, '')
		.replace(/^www\./i, '')
		.split(/[?#]/, 1)[0]
		.replace(/\/$/, '')
}

function pathParts(path: string) {
	return path
		.replace(/^(?:letterboxd\.com)?\//i, '')
		.replace(/\/page\/\d+$/, '')
		.split('/')
}

/** Convert only supported public Letterboxd paths into outbound URLs. */
export function listURL(input: string): string | null {
	const raw = input.trim()
	if (raw.length > 512) return null
	if (/^https?:/i.test(raw) && !/^https?:\/\/(?:www\.)?(?:letterboxd\.com|boxd\.it)\//i.test(raw)) return null
	const path = inputPath(raw)
	const short = path.match(/^boxd\.it\/([a-z0-9]{1,20})$/i)
	if (short) return 'https://boxd.it/' + short[1]

	const fullLink = /^letterboxd\.com\//i.test(path)
	const parts = pathParts(path)
	if (!parts.every((part) => /^[a-z0-9_-]+$/i.test(part))) return null
	const [user, section, slug] = parts.map((part) => part.toLowerCase())
	if (user === 'actor' || user === 'director') {
		return parts.length === 2 ? letterboxd + '/' + user + '/' + section + '/' : null
	}
	if (['film', 'films', 'lists', 'list', 'reviews', 'members', 'search', 'journal'].includes(user)) return null

	const member = letterboxd + '/' + user + '/'
	if (parts.length === 1 || (parts.length === 2 && section === 'watchlist')) return member + 'watchlist/'
	if (parts.length === 2 && section === 'films') return member + 'films/'
	if (parts.length === 3 && section === 'list') return member + 'list/' + slug + '/'
	if (!fullLink && parts.length === 2) return member + 'list/' + section + '/'
	return null
}

export function intersection(lists: Film[][]): Film[] {
	if (!lists.length) return []
	const first = new Map(lists[0].map((film) => [film.slug, film]))
	for (const list of lists.slice(1)) {
		const others = new Map(list.map((film) => [film.slug, film]))
		for (const [slug, film] of first) {
			const match = others.get(slug)
			if (!match) {
				first.delete(slug)
				continue
			}
			// Keep the first list's title and order, but prefer a published URL to a filename guess.
			if (typeof film.poster === 'string') continue
			if (match.poster && (!film.poster || typeof match.poster === 'string')) {
				first.set(slug, {...film, poster: match.poster})
			}
		}
	}
	return [...first.values()]
}

export function filmURL(film: Film) {
	return letterboxd + '/film/' + film.slug + '/'
}

/** Keep the entered capitalization and leave space for every list and the suffix. */
export function csvFilename(inputs: string[]) {
	const limit = Math.floor(220 / inputs.length)
	const names = inputs.map((input) => {
		const [owner, section, slug] = pathParts(inputPath(input.trim()))
		const name = slug || (section?.toLowerCase() === 'watchlist' ? '' : section)
		return (name ? owner + '-' + name : owner).slice(0, limit)
	})
	return names.join('-') + '-intercepted.csv'
}

export function exportCSV(films: Film[]) {
	const rows = films.map((film) => {
		// Keep titles as text when the CSV is opened in a spreadsheet.
		const title = film.title.replace(/^(?=\s*[=+@-])/, "'").replaceAll('"', '""')
		return filmURL(film) + ',"' + title + '",' + film.year
	})
	return ['LetterboxdURI,Title,Year', ...rows, ''].join('\r\n')
}
