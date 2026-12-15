export function mobileSaveHelp(userAgent: string, maxTouchPoints: number, touchPrimary: boolean) {
	// iPadOS can send the same user agent as desktop Safari. A long press on
	// a webpage can offer only a link preview and sharing, with no HTML download.
	if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 0)) {
		return {
			action: 'Paste a public Letterboxd list link for these films in the field above, or choose a saved HTML file.',
			location: 'Files',
			summary: 'How do I get the HTML file?',
			details:
				'Touch and hold the link and use Share to send it to a computer. Open the page there, save it as HTML and put the file in iCloud Drive. PDFs and web archives won’t work.',
		}
	}
	const android = /Android/i.test(userAgent)
	if (!android && !touchPrimary && !/Mobile/i.test(userAgent)) return null
	return {
		action: android
			? 'Touch and hold the link in Chrome. Choose “Download link” if available.'
			: 'Touch and hold the link and choose the download option if available.',
		location: 'Downloads',
		summary: 'No HTML download option?',
		details:
			'PDFs and web archives won’t work. Save the HTML on a computer and transfer it to this device, or paste a link to a public Letterboxd list of the films.',
	}
}
