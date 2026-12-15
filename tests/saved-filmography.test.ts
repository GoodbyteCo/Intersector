import assert from 'node:assert/strict'
import {test} from 'node:test'
import {exportCSV} from '../lib/lists.ts'
import {parseSavedFilmography, readSavedFilmography} from '../lib/saved-filmography.ts'

const actor = 'https://letterboxd.com/actor/miranda-july/'
const html = `
	<!doctype html><html><head>
	<meta property="og:url" content="${actor}">
	<meta property="og:title" content="Films starring Miranda July">
	</head><body>
	<header class="contextual-page-header">
		<li class="smenu-subselected"><span class="selected">Actor <small>2</small></span></li>
	</header>
	<div class="poster-grid"><ul class="grid">
		<li><div data-item-slug="the-future" data-item-link="/film/the-future/" data-item-name="The Future (2011)">
			<img src="https://example.org/tracker">
		</div></li>
		<li><div data-item-slug="somebody" data-item-link="/film/somebody/" data-item-name="Somebody (2014)"></div></li>
	</ul></div>
	<script>throw new Error('Do not run saved scripts')</script>
	</body></html>`

test('reads only film data from a complete saved filmography', () => {
	const saved = parseSavedFilmography(html, actor)
	assert.equal(saved.source, actor)
	assert.equal(saved.name, 'Films starring Miranda July')
	assert.deepEqual(saved.films, [
		{slug: 'the-future', title: 'The Future', year: '2011'},
		{slug: 'somebody', title: 'Somebody', year: '2014'},
	])
})

test('reads a complete browser save with the role menu moved out of the header', () => {
	const moved = html
		.replace(
			'<header class="contextual-page-header">',
			'<ul class="smenu-menu"><li class="smenu-subselected"><span class="selected">Any genre</span></li></ul><ul class="smenu-menu">',
		)
		.replace('</header>', '</ul>')
	assert.deepEqual(parseSavedFilmography(moved, actor), parseSavedFilmography(html, actor))
	assert.throws(() => parseSavedFilmography(moved.replace('Actor', 'Director'), actor), /credit count/)
	assert.throws(() => parseSavedFilmography(moved.replace('<small>2', '<small>3'), actor), /credits are missing/)
})

test('checks the file type, size and readability before parsing', async () => {
	await assert.rejects(readSavedFilmography(new File([html], 'films.csv'), actor), /html or .htm/)
	await assert.rejects(
		readSavedFilmography(new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'page.html'), actor),
		/over 8 MB/,
	)
	const unreadable = new File([html], 'page.htm')
	unreadable.arrayBuffer = async () => {
		throw new DOMException('unreadable')
	}
	await assert.rejects(readSavedFilmography(unreadable, actor), /Could not read/)
	assert.equal((await readSavedFilmography(new File([html], 'Films.HTML'), actor)).films.length, 2)
})

test('checks file contents even when the filename and MIME type claim HTML', async () => {
	const file = (data: BlobPart[], type = 'text/html') => new File(data, 'page.html', {type})
	await assert.rejects(readSavedFilmography(file([]), actor), /empty/)
	await assert.rejects(readSavedFilmography(file([html], 'image/png'), actor), /html or .htm/)
	for (const parts of [[new Uint8Array([0xff]), html], ['%PDF-1.7', html], [html, '\0'], ['<html></html>']]) {
		await assert.rejects(readSavedFilmography(file(parts), actor), /not a saved HTML page/)
	}
	const page = await readSavedFilmography(file(['\uFEFF', html], 'text/html;charset=utf-8'), actor)
	assert.equal(page.films.length, 2)
})

test('discards embedded content, event handlers, resource URLs and unrelated attributes', () => {
	const saved = html
		.replace(
			'<body>',
			'<body><iframe src="https://example.org/"></iframe><template><li data-item-slug="extra"></li></template>',
		)
		.replace(
			'data-item-name="Somebody',
			'onclick="untrusted()" data-poster="https://example.org/" data-item-name="Somebody',
		)
		.replace('<img', '<img onerror="untrusted()"')
	assert.deepEqual(parseSavedFilmography(saved, actor), parseSavedFilmography(html, actor))
	assert.throws(
		() => parseSavedFilmography(html.replace('/film/somebody/', 'https://example.org/film/somebody/'), actor),
		/missing/,
	)
})

test('normalizes imported text and keeps spreadsheet formulas inert in the CSV', () => {
	const saved = html
		.replace('Films starring Miranda July', 'Films&#x202e; starring\n  Miranda July')
		.replace('The Future (2011)', '&#x200b;&#x2066;=1+2 (2011)')
		.replace('Somebody (2014)', 'Café&#9;&amp;  映画 (2014)')
	const page = parseSavedFilmography(saved, actor)
	assert.equal(page.name, 'Films starring Miranda July')
	assert.equal(page.films[0].title, '=1+2')
	assert.equal(page.films[1].title, 'Café & 映画')
	assert.ok(exportCSV(page.films).includes(`,"'=1+2",2011\r\n`))
})

test('rejects excessive labels, slugs and filmography paths', () => {
	assert.throws(() => parseSavedFilmography(html.replace('The Future', 'a'.repeat(1025)), actor), /title is too long/)
	assert.throws(() => parseSavedFilmography(html.replaceAll('somebody', 'a'.repeat(513)), actor), /missing/)
	assert.throws(
		() => parseSavedFilmography(html.replace('miranda-july', 'a'.repeat(513)), actor),
		/Letterboxd filmography/,
	)
})

test('identifies the selected and expected pages when the filmography is wrong', () => {
	assert.throws(
		() => parseSavedFilmography(html, actor.replace('actor', 'director')),
		/actor\/miranda-july.*director\/miranda-july/,
	)
	assert.throws(
		() => parseSavedFilmography(html, actor.replace('miranda-july', 'qjack')),
		/actor\/miranda-july.*actor\/qjack/,
	)
})

test('requires a single canonical Letterboxd filmography URL', () => {
	for (const source of [actor + 'page/2/', '']) {
		assert.throws(() => parseSavedFilmography(html, source), /Letterboxd filmography/)
	}
	for (const bad of [
		html.replace('letterboxd.com', 'letterboxd.com.example.org'),
		html.replace('og:url', 'other'),
		html.replace('</head>', `<meta property="og:url" content="${actor}"></head>`),
		html.replace('</head><body>', '').replace('<head>', '<head></head><body>'),
	]) {
		assert.throws(() => parseSavedFilmography(bad, actor), /Letterboxd filmography/)
	}
})

test('distinguishes multiple pages from missing or invalid credits', () => {
	for (const more of ['<a class="next" href="page/2/">Next</a>', '<link rel="prev" href="../">']) {
		assert.throws(() => parseSavedFilmography(html + more, actor), /multiple pages/)
	}
	assert.throws(() => parseSavedFilmography(html.replace('Actor', 'Director'), actor), /credit count/)
	for (const bad of [
		html.replace('<small>2', '<small>3'),
		html.replaceAll('somebody', 'the-future'),
		html.replace('/film/the-future/', '/film/../'),
		html.replace('data-item-slug="somebody"', ''),
	]) {
		assert.throws(() => parseSavedFilmography(bad, actor), /credits are missing/)
	}
})
