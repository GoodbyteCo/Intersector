import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseSavedFilmography, readSavedFilmography} from '../lib/saved-filmography.ts'

const actor = 'https://letterboxd.com/actor/miranda-july/'
const html = `
	<meta property="og:url" content="${actor}">
	<meta property="og:title" content="Films starring Miranda July">
	<header class="contextual-page-header">
		<li class="smenu-subselected"><span class="selected">Actor <small>2</small></span></li>
	</header>
	<div class="poster-grid"><ul class="grid">
		<li><div data-item-slug="the-future" data-item-link="/film/the-future/" data-item-name="The Future (2011)">
			<img src="https://example.org/tracker">
		</div></li>
		<li><div data-item-slug="somebody" data-item-link="/film/somebody/" data-item-name="Somebody (2014)"></div></li>
	</ul></div>
	<script>throw new Error('Do not run saved scripts')</script>`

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
	const moved =
		'<body>' +
		html
			.replace(
				'<header class="contextual-page-header">',
				'<ul class="smenu-menu"><li class="smenu-subselected"><span class="selected">Any genre</span></li></ul><ul class="smenu-menu">',
			)
			.replace('</header>', '</ul>') +
		'</body>'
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
	const unreadable = new File([], 'page.htm')
	unreadable.text = async () => {
		throw new DOMException('unreadable')
	}
	await assert.rejects(readSavedFilmography(unreadable, actor), /Could not read/)
	assert.equal((await readSavedFilmography(new File([html], 'Films.HTML'), actor)).films.length, 2)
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
		html + html,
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
