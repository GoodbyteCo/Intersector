import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'

const host = '127.0.0.1'
const port = 4321
const url = `http://${host}:${port}/share-image`

const server = Bun.spawn(['bun', 'run', 'astro', 'dev', '--host', host, '--port', String(port), '--strictPort'], {
	stdout: 'ignore',
	stderr: 'inherit',
})

let browser

try {
	// Wait for the preview server to become available.
	const timeout = Date.now() + 15_000

	while (Date.now() < timeout) {
		if (server.exitCode !== null) {
			throw new Error('Astro preview server exited unexpectedly')
		}

		try {
			const response = await fetch(url)
			if (response.ok) break
		} catch {}

		await Bun.sleep(250)
	}

	if (Date.now() >= timeout) {
		throw new Error('Timed out waiting for Astro preview server')
	}

	// Capture the page.
	browser = await chromium.launch()

	const page = await browser.newPage({
		viewport: {width: 1200, height: 630},
		deviceScaleFactor: 1,
	})

	await page.goto(url, {waitUntil: 'networkidle'})
	await page.evaluate(() => document.fonts.ready)

	await mkdir('public', {recursive: true})

	await page.screenshot({
		path: 'public/intersector.png',
	})

	console.log('Generated public/intersector.png')
} finally {
	await browser?.close()

	server.kill()
	await server.exited
}
