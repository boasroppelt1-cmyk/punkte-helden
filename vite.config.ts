import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Relative Basis: läuft so unter GitHub Pages (/<repo>/), Firebase Hosting oder lokal.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Punkte-Helden',
        short_name: 'Punkte',
        description: 'Punkte sammeln für Aufgaben – mit Abzeichen, Meilensteinen und Übersichts-Monitor',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fff7e6',
        theme_color: '#ff8a00',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Anmeldeseite und API immer vom Server holen
        navigateFallbackDenylist: [/^\/login/, /^\/api\//],
      },
    }),
  ],
});
