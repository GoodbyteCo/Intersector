import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mobileSaveHelp} from '../lib/save-help.ts'

test('offers a list or a saved file without assuming Safari can download the linked page', () => {
	for (const device of ['iPhone', 'iPad', 'Macintosh']) {
		const help = mobileSaveHelp('Mozilla/5.0 (' + device + ')', 1, true)
		assert.ok(help)
		assert.match(help.action, /public Letterboxd list/)
		assert.equal(help.location, 'Files')
		assert.match(help.details, /Share.*computer.*HTML/)
		assert.doesNotMatch(Object.values(help).join(' '), /download linked file|downloads/i)
	}
	assert.equal(mobileSaveHelp('Mozilla/5.0 (Macintosh)', 0, false), null)
})

test('names the Chrome menu for Android and uses generic instructions for other touch browsers', () => {
	const android = mobileSaveHelp('Mozilla/5.0 (Linux; Android 14)', 5, true)
	assert.match(android!.action, /Download link.*if available/)
	assert.equal(android!.location, 'Downloads')
	assert.match(mobileSaveHelp('Unknown', 1, true)!.action, /Touch and hold/)
	assert.match(mobileSaveHelp('Mobile', 0, false)!.action, /Touch and hold/)
})

test('keeps desktop shortcuts for a laptop with a touchscreen and a mouse', () => {
	assert.equal(mobileSaveHelp('Mozilla/5.0 (Windows NT 10.0)', 10, false), null)
})
