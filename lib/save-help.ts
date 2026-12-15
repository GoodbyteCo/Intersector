// iPadOS can send the same user agent as desktop Safari.
export function mobileSaveHelp(userAgent: string, maxTouchPoints: number, touchPrimary: boolean) {
	if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 0)) {
		return {
			action: 'Touch and hold the link. In Safari, choose “Download Linked File”.',
			location: 'Files → Downloads',
		}
	}
	if (/Android/i.test(userAgent)) {
		return {
			action: 'Touch and hold the link. In Chrome, choose “Download link”.',
			location: 'Downloads',
		}
	}
	if (touchPrimary || /Mobile/i.test(userAgent)) {
		return {action: 'Touch and hold the link and choose the download option.', location: 'Downloads'}
	}
	return null
}
