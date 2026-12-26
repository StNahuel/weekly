import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Bookkeeping fields of data/*.json that no schema reads: they stay in the files and out of the bundle.
const UNREAD_FIELDS = new Set([
  'nutritionEstimateIncludingOneSoupPortion',
  'carbsG',
  'fatG',
  'proteinG',
  'referenceFromPriorCatalog',
  'legacyId',
  'legacyDinnerIds',
  'estimateMethod',
  'estimateQuality',
  'nutritionSource',
  'batchOption',
  'fromPriorReview',
  'allergens',
  'legacyRecipeHints',
]);

const slimData = (): Plugin => ({
  name: 'slim-data',
  enforce: 'pre',
  transform: {
    filter: { id: /[\\/]data[\\/][^\\/]+\.json$/ },
    handler: (code) => ({
      code: JSON.stringify(JSON.parse(code, (key, value: unknown) => (UNREAD_FIELDS.has(key) ? undefined : value))),
      map: null,
    }),
  },
});

export default defineConfig({
  base: './',
  plugins: [
    slimData(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'icons/*.png'],
      manifest: {
        name: 'weekly',
        short_name: 'weekly',
        lang: 'es-UY',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fcf0b1',
        theme_color: '#fcf0b1',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    // The recipe book JSON alone is ~900 kB raw (47 kB gzip); the gzip budget lives in scripts/check-bundle.mjs.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
            },
            { name: 'vendor-dexie', test: /[\\/]node_modules[\\/](dexie|dexie-react-hooks)[\\/]/ },
            { name: 'seed', test: /[\\/]data[\\/][^\\/]+\.json$/ },
          ],
        },
      },
    },
  },
});
