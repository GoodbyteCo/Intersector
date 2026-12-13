import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: 'https://intersector.vercel.app',
  adapter: vercel(),
  devToolbar: { enabled: false },
  server: { port: 3000 },
});
