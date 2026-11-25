import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import lazyOsStyles from './tools/lazy-os-styles.mjs';

// Static site for GitHub Pages on a custom domain. No base path.
export default defineConfig({
  site: 'https://rorosharma.me',
  output: 'static',
  outDir: './dist',
  trailingSlash: 'ignore',
  // Stylesheets stay as files, so tools/lazy-os-styles.mjs can tell them apart.
  build: { inlineStylesheets: 'never' },
  integrations: [react(), sitemap(), lazyOsStyles()],
  devToolbar: { enabled: false },
});
