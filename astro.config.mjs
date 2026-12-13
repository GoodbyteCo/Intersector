import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: 'https://www.boxdintersector.app',
  adapter: vercel(),
  devToolbar: { enabled: false },
  server: { port: 3000 },
});
