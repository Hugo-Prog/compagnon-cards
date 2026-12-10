import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Configuration Vite : https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA minimale : manifeste et mise en cache des fichiers de l'appli.
    // Les données Scryfall restent dans IndexedDB ; le cache des images arrive en v0.2.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Compagnon Cards',
        short_name: 'Compagnon',
        description:
          "Apprendre le jeu et s'entraîner au format limité. Contenu de fan non officiel.",
        lang: 'fr',
        start_url: '.',
        display: 'standalone',
        theme_color: '#1f2a44',
        background_color: '#f7f5ef',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
      },
    }),
  ],
});
