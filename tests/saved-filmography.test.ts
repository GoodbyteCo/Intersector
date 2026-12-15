import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseSavedFilmography} from '../lib/saved-filmography.ts'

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

test('requires a single canonical URL matching the requested filmography', () => {
	for (const source of [
		actor.replace('actor', 'director'),
		actor.replace('miranda-july', 'qjack'),
		actor + 'page/2/',
		'',
	]) {
		assert.throws(() => parseSavedFilmography(html, source), /does not match/)
	}
	for (const bad of [
		html.replace('letterboxd.com', 'letterboxd.com.example.org'),
		html.replace('og:url', 'other'),
		html + html,
	]) {
		assert.throws(() => parseSavedFilmography(bad, actor), /does not match/)
	}
})

test('rejects partial, duplicate or invalid credits and multipage results', () => {
	for (const bad of [
		html.replace('Actor', 'Director'),
		html.replace('<small>2', '<small>3'),
		html.replaceAll('somebody', 'the-future'),
		html.replace('/film/the-future/', '/film/../'),
		html.replace('data-item-slug="somebody"', ''),
		html + '<a class="next" href="page/2/">Next</a>',
		html + '<link rel="prev" href="../">',
	]) {
		assert.throws(() => parseSavedFilmography(bad, actor), /complete, unfiltered/)
	}
})
