import {load} from 'cheerio/slim'
import {filmographyRole, type Film, type FilmPage} from './lists.ts'

const incomplete = 'Some credits are missing. Clear any filters on Letterboxd and save the full page as HTML again.'
const invalidFile = 'This file is not a saved HTML page. Open the link above and save it as HTML only.'

export async function readSavedFilmography(file: File, source: string) {
	if (!/\.html?$/i.test(file.name) || (file.type && !/^text\/html(?:;|$)/i.test(file.type))) {
		throw new Error('Choose the .html or .htm file saved from Letterboxd.')
	}
	if (!file.size) throw new Error('This file is empty. Save the Letterboxd page again.')
	if (file.size > 8 * 1024 * 1024) throw new Error('This file is over 8 MB. Save the page as HTML only and try again.')
	const bytes = await file.arrayBuffer().catch(() => {
		throw new Error('Could not read this file. Choose it again or save a new copy.')
	})
	let html: string
	try {
		html = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
	} catch {
		throw new Error(invalidFile)
	}
	return parseSavedFilmography(html, source)
}

// Keep plain text for the results and CSV. Drop invisible formatting that can
// disguise the beginning of a spreadsheet formula or change the reading order.
function cleanLabel(value = '') {
	if (value.length > 1024) throw new Error('A title is too long. Save a fresh copy of the Letterboxd page.')
	return value
		.replace(/[\p{Bidi_Control}\u200B\uFEFF]/gu, '')
		.replace(/[\s\p{Cc}]+/gu, ' ')
		.trim()
}

// Parse as data only. Never put saved HTML in the browser DOM or follow its links.
export function parseSavedFilmography(html: string, source: string): FilmPage {
	if (html.includes('\0') || !/^\s*<(?:!doctype\s+html\b|html\b)/i.test(html)) throw new Error(invalidFile)
	const $ = load(html)
	if ($('html').length !== 1 || $('html > head').length !== 1 || $('html > body').length !== 1) {
		throw new Error(invalidFile)
	}
	// Saved pages include scripts and embedded content. Ignore their entire subtrees.
	$('script, style, template, noscript, iframe, object, embed, svg, math').remove()
	const role = filmographyRole(source)
	const canonical = $('meta[property="og:url"]')
	const target = canonical.attr('content') || ''
	if (
		!role ||
		canonical.length !== 1 ||
		!canonical.parent().is('head') ||
		target.length > 512 ||
		!filmographyRole(target)
	) {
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
		const label = cleanLabel(item.attr('data-item-name'))
		if (
			item.length !== 1 ||
			!slug ||
			slug.length > 512 ||
			slug !== item.attr('data-item-slug') ||
			seen.has(slug) ||
			!label
		) {
			throw new Error(incomplete)
		}
		seen.add(slug)
		const year = label.match(/ \((\d{4})\)$/)?.[1] || ''
		films.push({slug, title: year ? label.slice(0, -7) : label, year})
	}
	const name = cleanLabel($('head > meta[property="og:title"]').attr('content')) || source
	return {source, name, films, next: false, pages: 1}
}
