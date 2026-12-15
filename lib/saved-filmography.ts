import {load} from 'cheerio/slim'
import {filmographyRole, type Film, type FilmPage} from './lists.ts'

const incomplete = 'Some credits are missing. Clear any filters on Letterboxd and save the full page as HTML again.'

export async function readSavedFilmography(file: File, source: string) {
	if (!/\.html?$/i.test(file.name)) throw new Error('Choose the .html or .htm file saved from Letterboxd.')
	if (file.size > 8 * 1024 * 1024) throw new Error('This file is over 8 MB. Save the page as HTML only and try again.')
	const html = await file.text().catch(() => {
		throw new Error('Could not read this file. Choose it again or save a new copy.')
	})
	return parseSavedFilmography(html, source)
}

// Parse as data only. Never put saved HTML in the browser DOM or follow its links.
export function parseSavedFilmography(html: string, source: string): FilmPage {
	const $ = load(html)
	const role = filmographyRole(source)
	const canonical = $('meta[property="og:url"]')
	const target = canonical.attr('content') || ''
	if (!role || canonical.length !== 1 || !filmographyRole(target)) {
		throw new Error('This file has no matching Letterboxd filmography. Open the link above and save the page as HTML.')
	}
	if (target !== source) {
		const path = (url: string) => new URL(url).pathname.slice(1, -1)
		throw new Error(`This file is for ${path(target)}. Choose the saved page for ${path(source)}.`)
	}
	if ($('.paginate-page, a.next[href], a.previous[href], link[rel="next"], link[rel="prev"]').length) {
		throw new Error(
			'This filmography spans multiple pages. Add all films to a public Letterboxd list and paste its link instead.',
		)
	}

	// Letterboxd moves the role menu out of the header after the page loads.
	// A browser's complete-page save includes the moved menu alongside unrelated filters.
	const credits = $(
		'.contextual-page-header .smenu-subselected .selected, body > .smenu-menu .smenu-subselected .selected',
	)
		.toArray()
		.map((item) =>
			$(item)
				.text()
				.trim()
				.match(/^(actor|director)\s*(\d+(?:,\d{3})*)$/i),
		)
		.filter((match) => match !== null)
	if (credits.length !== 1 || credits[0][1].toLowerCase() !== role) {
		throw new Error('Could not verify the credit count. Open the link above and save the page as HTML only.')
	}
	const entries = $('.poster-grid ul.grid > li')
	if (
		$('.poster-grid ul.grid').length !== 1 ||
		!entries.length ||
		Number(credits[0][2].replaceAll(',', '')) !== entries.length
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
