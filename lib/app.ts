import {
	csvFilename,
	exportCSV,
	filmURL,
	inputHint,
	intersection,
	filmographyRole,
	listURL,
	maxLists,
	type Film,
	type FilmPage,
} from './lists'
import {mobileSaveHelp} from './save-help'

const form = document.querySelector<HTMLFormElement>('#compare')!
const fields = form.querySelector('fieldset')!
const lists = document.querySelector('#lists')!
const add = document.querySelector<HTMLButtonElement>('#add')!
const combine = form.querySelector<HTMLButtonElement>('.combine')!
const progress = document.querySelector('#progress')!
const status = progress.querySelector('[role="status"]')!
const pageCount = progress.querySelector('#pages')!
const results = document.querySelector<HTMLElement>('#results')!
const title = document.querySelector<HTMLElement>('#result-title')!
const sources = document.querySelector('#sources')!
const matches = document.querySelector<HTMLOListElement>('#matches')!
const download = document.querySelector<HTMLButtonElement>('#download')!
const instructions = document.querySelector<HTMLElement>('#import')!
const more = document.querySelector<HTMLButtonElement>('#more')!
const help = document.querySelector('dialog')!

document.querySelector('#help')!.addEventListener('click', () => help.showModal())
help.addEventListener('click', (event) => {
	if (event.target === help && !help.matches(':hover')) help.close()
})

const inputs = () => Array.from(lists.querySelectorAll<HTMLInputElement>('.field input'))
const errorFor = (input: HTMLInputElement) => input.closest('.entry')!.querySelector('.error')!
const savedFor = (input: HTMLInputElement) => input.closest('.entry')!.querySelector('.saved')
const pickerFor = (input: HTMLInputElement) => savedFor(input)?.querySelector('input')
const selectedPages = new WeakMap<HTMLInputElement, Promise<FilmPage | null>>()
function resetError(input: HTMLInputElement) {
	input.removeAttribute('aria-invalid')
	errorFor(input).textContent = ''
}
function focusList(input: HTMLInputElement) {
	input.focus()
	input.closest('.entry')!.scrollIntoView({block: 'nearest'})
}
function invalid(input: HTMLInputElement, message: string) {
	const error = errorFor(input)
	input.setAttribute('aria-invalid', 'true')
	// A repeat submission changes neither focus nor the field description.
	if (input === document.activeElement && error.textContent === message) {
		status.textContent = message
	} else {
		error.textContent = message
	}
	focusList(input)
}

function labelFields() {
	const all = inputs()
	add.hidden = all.length === maxLists
	all.forEach((input, i) => {
		const label = input.closest('.entry')!.querySelector('label')!
		const error = errorFor(input)
		label.textContent = 'List ' + (i + 1)
		label.htmlFor = input.id = 'list-' + (i + 1)
		error.id = 'error-' + (i + 1)
		input.setAttribute('aria-describedby', error.id)
		const action = all.length > 2 ? 'Remove' : 'Clear'
		input.nextElementSibling!.setAttribute('aria-label', action + ' list ' + (i + 1))
	})
}
lists.addEventListener('input', (event) => {
	const field = event.target as HTMLInputElement
	const input = field.closest('.entry')!.querySelector<HTMLInputElement>('.field input')!
	if (field === input) savedFor(input)?.remove()
	resetError(input)
	status.textContent = ''
})
add.addEventListener('click', () => {
	if (inputs().length >= maxLists) return
	status.textContent = ''
	const field = lists.firstElementChild!.cloneNode(true) as HTMLElement
	field.querySelector('.saved')?.remove()
	const input = field.querySelector('input')!
	resetError(input)
	input.value = ''
	input.placeholder = 'e.g. username/list-name'
	lists.append(field)
	labelFields()
	focusList(input)
})
lists.addEventListener('click', (event) => {
	const button = (event.target as Element).closest('.clear')
	if (!button) return
	status.textContent = ''
	const input = button.previousElementSibling as HTMLInputElement
	const all = inputs()
	if (all.length > 2) {
		button.closest('.entry')!.remove()
		labelFields()
		focusList(all[all.indexOf(input) + 1] || all[all.length - 2])
	} else {
		savedFor(input)?.remove()
		resetError(input)
		input.value = ''
		focusList(input)
	}
})

type Source = Pick<FilmPage, 'name' | 'source' | 'films'>

let nextPickerId = 0
function offerSavedPage(input: HTMLInputElement, source: string) {
	const existing = pickerFor(input)
	if (existing) return existing

	const controls = document.createElement('div')
	controls.className = 'saved'
	const path = new URL(source).pathname.slice(1, -1)
	const link = linkTo(source, path)
	// Browsers can ignore download on cross-origin links. Keep the new-tab fallback.
	link.download = path.replace('/', '-') + '.html'
	const instructions = document.createElement('p')
	instructions.id = 'save-help-' + ++nextPickerId
	const mobile = mobileSaveHelp(
		navigator.userAgent,
		navigator.maxTouchPoints,
		matchMedia('(pointer: coarse) and (hover: none)').matches,
	)
	instructions.append('Letterboxd blocked automatic loading. ')
	if (mobile) {
		link.className = 'touch-link'
		instructions.append(mobile.action, ' ', link)
	} else {
		instructions.append(
			'Save ',
			link,
			' as HTML. In Chrome, Alt-click the link (Option-click on Mac). If the page opens, use Save Page As.',
		)
	}
	const picker = document.createElement('input')
	picker.type = 'file'
	picker.accept = '.html,.htm'
	picker.setAttribute('aria-label', 'Choose saved HTML for ' + path)
	const feedback = document.createElement('p')
	feedback.id = 'save-status-' + nextPickerId
	feedback.setAttribute('role', 'status')
	const remove = document.createElement('button')
	remove.type = 'button'
	remove.textContent = 'Remove file'
	remove.setAttribute('aria-label', 'Remove file for ' + path)
	remove.addEventListener('click', () => {
		status.textContent = ''
		picker.value = ''
		reset()
		picker.focus()
	})

	function reset() {
		selectedPages.delete(picker)
		instructions.hidden = false
		picker.setAttribute('aria-describedby', instructions.id + ' ' + feedback.id)
		picker.removeAttribute('aria-invalid')
		feedback.className = ''
		feedback.textContent = mobile
			? 'Choose the HTML file from ' + mobile.location + ' (up to 8 MB). It stays on this device.'
			: 'Choose the saved HTML file (up to 8 MB). It stays on this device.'
		remove.hidden = true
	}
	reset()
	picker.addEventListener('change', () => {
		reset()
		const file = picker.files?.[0]
		if (!file) return
		remove.hidden = false
		feedback.textContent = 'Checking the saved page…'
		selectedPages.set(picker, check(file))
	})

	async function check(file: File) {
		try {
			const {readSavedFilmography} = await import('./saved-filmography')
			const page = await readSavedFilmography(file, source)
			if (picker.files?.[0] !== file) return null
			instructions.hidden = true
			picker.setAttribute('aria-describedby', feedback.id)
			feedback.className = 'ready'
			const count = page.films.length
			feedback.textContent = count + (count === 1 ? ' film' : ' films') + ' ready to combine.'
			return page
		} catch (error) {
			if (picker.files?.[0] !== file) return null
			picker.setAttribute('aria-invalid', 'true')
			feedback.className = 'error'
			feedback.textContent =
				error instanceof Error && error.constructor === Error
					? error.message
					: 'Could not check the file. Choose it again or reload the page.'
			return null
		}
	}

	controls.append(instructions, picker, remove, feedback)
	if (mobile) {
		const fallback = document.createElement('details')
		const summary = document.createElement('summary')
		summary.textContent = mobile.summary
		fallback.append(summary, mobile.details)
		controls.append(fallback)
	}
	input.closest('.entry')!.append(controls)
	return picker
}

async function readList(source: string, signal: AbortSignal, report: (count: number, pages: number) => void) {
	const list: Source = {source, name: '', films: []}
	for (let page = 1; ; page++) {
		const params = new URLSearchParams({source: list.source, page: String(page)})
		const response = await fetch('/api/films?' + params, {signal})
		if (response.status === 403 && filmographyRole(source)) return null
		const data: FilmPage & {error?: string} = await response.json()
		if (!response.ok) throw new Error(data.error || 'Could not load the list. Try again later.')
		list.source = data.source
		list.name = data.name
		list.films.push(...data.films)
		report(page, data.pages)
		if (!data.next) return list
	}
}

function setBusy(busy: boolean) {
	combine.querySelector('span')!.textContent = busy ? 'Cancel' : 'Combine'
	// Move focus before disabling the list that submitted the form.
	if (busy) combine.focus()
	fields.disabled = busy
	pageCount.textContent = ''
}

let active: AbortController | undefined
form.addEventListener('submit', async (event) => {
	event.preventDefault()
	if (active) {
		active.abort()
		status.textContent = 'Comparison cancelled.'
		return
	}
	status.textContent = ''
	const all = inputs()
	const urls: string[] = []
	for (const input of all) {
		const url = listURL(input.value)
		if (!url) return invalid(input, input.value.trim() ? inputHint : 'Enter a username, link or shortcut.')
		urls.push(url)
	}

	all.forEach(resetError)
	const controller = new AbortController()
	active = controller
	setBusy(true)
	// Fast responses can finish before a queued loading announcement is spoken.
	const loading = setTimeout(() => {
		status.textContent = 'Reading lists…'
	}, 300)
	const totals = new Map(urls.map((url) => [url, {count: 0, pages: 1}]))
	const jobs = new Map<string, Promise<Source | null>>()
	let failed: HTMLInputElement | undefined
	try {
		// Validate each selected file before sharing results for duplicate URLs.
		const pickers = all.map(pickerFor)
		for (const [i, picker] of pickers.entries()) {
			if (!picker) continue
			const saved = selectedPages.get(picker)
			if (!saved) continue
			const page = await saved
			if (controller.signal.aborted) return
			if (!page) {
				fields.disabled = false
				status.textContent = ''
				picker.focus()
				return
			}
			jobs.set(urls[i], saved)
			totals.set(urls[i], {count: 1, pages: 1})
		}
		if (jobs.size) {
			const missing = pickers.findIndex((picker, i) => picker && !jobs.has(urls[i]))
			if (missing >= 0) {
				fields.disabled = false
				status.textContent = 'Choose the saved page for List ' + (missing + 1) + '.'
				pickers[missing]!.focus()
				return
			}
		}
		const loaded = await Promise.all(
			urls.map((url, index) => {
				const cached = jobs.get(url)
				if (cached) return cached
				const job = readList(url, controller.signal, (count, pages) => {
					totals.set(url, {count, pages})
					const counts = Array.from(totals.values())
					const done = counts.reduce((sum, item) => sum + item.count, 0)
					const total = counts.reduce((sum, item) => sum + item.pages, 0)
					pageCount.textContent = ' ' + done + ' of ' + total + ' pages'
				}).catch((cause) => {
					failed ??= all[index]
					throw cause
				})
				jobs.set(url, job)
				return job
			}),
		)
		if (!controller.signal.aborted) {
			if (!loaded.every((list) => list !== null)) {
				fields.disabled = false
				status.textContent = ''
				loaded.forEach((list, i) => {
					if (!list) offerSavedPage(all[i], urls[i])
				})
				pickerFor(all[loaded.indexOf(null)])!.focus()
				return
			}
			const names = loaded.map((list, i) => (urls[i].startsWith('https://boxd.it/') ? list.source : all[i].value))
			filename = csvFilename(names)
			showResults(loaded)
		}
	} catch (cause) {
		if (!controller.signal.aborted) {
			controller.abort()
			status.textContent = ''
			fields.disabled = false
			const message =
				cause instanceof Error && cause.constructor === Error
					? cause.message
					: 'Could not load the lists. Check your connection and try again.'
			invalid(failed || all[0], message)
		}
	} finally {
		clearTimeout(loading)
		active = undefined
		setBusy(false)
	}
})

function linkTo(url: string, ...content: (string | Node)[]) {
	const link = document.createElement('a')
	link.href = url
	link.append(...content)
	link.target = '_blank'
	link.rel = 'noopener noreferrer'
	return link
}

function listPoster({poster, slug, year}: Film) {
	if (!poster || typeof poster === 'string') return poster
	// Standard filenames use the film ID in both the directories and the
	// filename. A release year added to disambiguate the slug is omitted.
	const {id, version} = poster
	const name = year && slug.endsWith('-' + year) ? slug.slice(0, -5) : slug
	return `https://a.ltrbxd.com/resized/film-poster/${id.split('').join('/')}/${id}-${name}-0-125-0-187-crop.jpg?v=${version}`
}

function filmPoster(film: Film) {
	const poster = document.createElement('img')
	poster.alt = ''
	poster.width = 60
	poster.height = 90
	poster.loading = 'lazy'
	poster.referrerPolicy = 'no-referrer'
	// Renamed films and uploaded artwork can have unrelated filenames.
	const lookup = () => {
		poster.addEventListener(
			'error',
			() => {
				poster.className = 'unavailable'
				poster.src = '/mark.svg'
			},
			{once: true},
		)
		poster.src = '/api/poster?slug=' + encodeURIComponent(film.slug)
	}
	const url = listPoster(film)
	if (url) {
		poster.addEventListener('error', lookup, {once: true})
		poster.src = url
	} else lookup()
	return poster
}

let shared: Film[] = []
let filename: string
function addMatches() {
	const offset = matches.childElementCount
	for (const film of shared.slice(offset, offset + 50)) {
		const item = document.createElement('li')
		const details = document.createElement('span')
		details.textContent = film.title
		const year = document.createElement('small')
		year.textContent = film.year
		details.append(year)
		item.append(linkTo(filmURL(film), filmPoster(film), details))
		matches.append(item)
	}
	more.hidden = matches.childElementCount === shared.length
	if (offset) matches.children[offset]?.querySelector('a')?.focus()
}
more.addEventListener('click', addMatches)

function showResults(loaded: Source[]) {
	shared = intersection(loaded.map((list) => list.films))
	title.textContent = (shared.length || 'No') + (shared.length === 1 ? ' film' : ' films') + ' in common'
	sources.replaceChildren()
	for (const list of loaded) {
		const row = document.createElement('li')
		const count = document.createElement('span')
		count.textContent = ' · ' + list.films.length.toLocaleString() + (list.films.length === 1 ? ' film' : ' films')
		row.append(linkTo(list.source, list.name), count)
		sources.append(row)
	}
	matches.hidden = download.hidden = instructions.hidden = !shared.length
	matches.replaceChildren()
	addMatches()
	form.hidden = true
	results.hidden = false
	window.scrollTo(0, 0)
	results.focus({preventScroll: true})
	title.scrollIntoView({block: 'nearest'})
	// Keep the status region mounted when the form disappears. Focus alone
	// doesn't consistently announce the heading on subsequent comparisons.
	status.textContent = title.textContent
}

document.querySelector('#edit')!.addEventListener('click', () => {
	status.textContent = ''
	results.hidden = true
	form.hidden = false
	focusList(inputs()[0])
})

download.addEventListener('click', () => {
	const csv = new Blob([exportCSV(shared)], {type: 'text/csv;charset=utf-8'})
	const link = document.createElement('a')
	link.href = URL.createObjectURL(csv)
	link.download = filename
	link.click()
	setTimeout(() => URL.revokeObjectURL(link.href), 30000)
})
