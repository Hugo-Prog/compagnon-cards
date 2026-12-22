import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { CONTENT_SECURITY_POLICY } from './csp.config.ts';
import { IMAGES_RUNTIME_CACHING } from './images-cache.config.ts';
import { OCR_RUNTIME_CACHING, ocrAssets } from './ocr-assets.config.ts';

/** Insère la politique CSP dans index.html, au build uniquement. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'compagnon-cards:csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

// Configuration Vite : https://vite.dev/config/
export default defineConfig({
  // Chemin de publication : « / » en local, « /compagnon-cards/ » sur GitHub Pages
  // (fourni par le workflow de déploiement).
  base: process.env.BASE_PATH ?? '/',
  build: {
    rolldownOptions: {
      output: {
        // Bibliothèques chargées dès le démarrage, rangées à part du code de l'appli : elles
        // changent rarement, et restent donc en cache d'une version de l'appli à l'autre.
        // (Les écrans, eux, sont chargés à la demande : voir src/presentation/app/routes.tsx.)
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
            { name: 'donnees', test: /node_modules[\\/](dexie|zod)[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    contentSecurityPolicy(),
    // Lecteur de texte du scan de cartes, servi par l'appli (dossier ocr/).
    ocrAssets(),
    // PWA : manifeste, fichiers de l'appli en cache, images Scryfall en « cache d'abord ».
    // Les données Scryfall restent dans IndexedDB.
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
        // Le lecteur de texte (7 Mo) n'est pas pré-chargé : seul le premier scan le télécharge,
        // puis il reste en cache pour le hors ligne.
        globIgnores: ['**/ocr/**'],
        runtimeCaching: [...IMAGES_RUNTIME_CACHING, OCR_RUNTIME_CACHING],
        // Recharge les pages ouvertes quand une mise à jour s'active (fichier de public/) :
        // sans cela, la nouvelle version ne s'applique qu'à la visite suivante.
        importScripts: ['recharger-apres-mise-a-jour.js'],
      },
    }),
  ],
});
