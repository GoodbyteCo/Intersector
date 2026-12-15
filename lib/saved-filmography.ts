import {load} from 'cheerio/slim'
import {filmographyRole, type Film, type FilmPage} from './lists.ts'

const incomplete =
	'Choose a complete, unfiltered filmography saved as HTML. For multiple pages, add all films to a public Letterboxd list and use its link.'

// Parse as data only. Never put saved HTML in the browser DOM or follow its links.
export function parseSavedFilmography(html: string, source: string): FilmPage {
	const $ = load(html)
	const role = filmographyRole(source)
	const canonical = $('meta[property="og:url"]')
	if (!role || canonical.length !== 1 || canonical.attr('content') !== source) {
		throw new Error('This file does not match the filmography. Open the link below and save that page as HTML.')
	}
	const credits = $('.contextual-page-header .smenu-subselected .selected')
		.first()
		.text()
		.trim()
		.match(/^(actor|director)\s*(\d+(?:,\d{3})*)$/i)
	const entries = $('.poster-grid ul.grid > li')
	if (
		!credits ||
		credits[1].toLowerCase() !== role ||
		$('.poster-grid ul.grid').length !== 1 ||
		!entries.length ||
		Number(credits[2].replaceAll(',', '')) !== entries.length ||
		$('.paginate-page, a.next[href], a.previous[href], link[rel="next"], link[rel="prev"]').length
	)
		throw new Error(incomplete)

	const films: Film[] = []
	const seen = new Set<string>()
	for (const entry of entries) {
		const item = $(entry).find('[data-item-slug]')
		const slug = item.attr('data-item-link')?.match(/^\/film\/([\w-]+|film:\d+)\/$/)?.[1]
		const label = item.attr('data-item-name')?.trim()
		if (item.length !== 1 || !slug || slug !== item.attr('data-item-slug') || seen.has(slug) || !label) {
			throw new Error(incomplete)
		}
		seen.add(slug)
		const year = label.match(/ \((\d{4})\)$/)?.[1] || ''
		films.push({slug, title: year ? label.slice(0, -7) : label, year})
	}
	const name = $('meta[property="og:title"]').attr('content')?.trim() || source
	return {source, name, films, next: false, pages: 1}
}
