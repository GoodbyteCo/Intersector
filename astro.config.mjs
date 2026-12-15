import vercel from '@astrojs/vercel'
import {defineConfig} from 'astro/config'

export default defineConfig({
	site: 'https://www.boxdintersector.app',
	adapter: vercel(),
	devToolbar: {enabled: false},
	server: {port: 3000},
	srcDir: '.',
})
