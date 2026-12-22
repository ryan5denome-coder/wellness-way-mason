// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://www.thewellnesswaymason.com',
  trailingSlash: 'never',

  build: {
    format: 'file',
    // Inline page CSS into the HTML: removes two render-blocking requests on
    // first paint (PageSpeed flagged ~0.7s on mobile). ~15 KB per page.
    inlineStylesheets: 'always',
  },

  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/admin') &&
        !page.includes('/style-guide') &&
        // /links is the link-in-bio hub — noindex, so keep it out of the sitemap too
        !page.includes('/links') &&
        // /gift is the Gift of Health card's QR destination: noindex, card holders only
        !page.includes('/gift') &&
        // /privacy-policy is noindex; listing it here contradicts that
        !page.includes('/privacy-policy') &&
        !page.includes('/uploads/') &&
        !page.includes('/_'),
      changefreq: 'weekly',
      priority: 0.7,
      lastmod: new Date(),
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
  },

  adapter: cloudflare({
    // Skip the Cloudflare Images runtime binding — Astro Image already produces
    // WebP variants at build time via 'compile' mode. Avoids needing the IMAGES
    // binding to be provisioned.
    imageService: 'compile',
  }),
});