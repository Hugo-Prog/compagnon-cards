import type { VitePWAOptions } from 'vite-plugin-pwa';

type RuntimeCaching = NonNullable<NonNullable<VitePWAOptions['workbox']>['runtimeCaching']>[number];

/**
 * Cache des images Scryfall dans le service worker, en « cache d'abord ».
 *
 * Deux caches :
 * - les images simplement consultées, dans `compagnon-images-consultees`, avec un
 *   plafond (500 images, 30 jours) pour ne pas remplir l'appareil ;
 * - les extensions gardées hors ligne, rangées par l'appli elle-même dans un autre cache
 *   (`compagnon-images-hors-ligne`), sans plafond : seul le joueur les supprime.
 *
 * Le service worker cherche d'abord dans le premier, puis dans tous les caches
 * (`caches.match`) : les images gardées hors ligne sont donc servies sans réseau.
 */
export const IMAGES_RUNTIME_CACHING: RuntimeCaching[] = [
  {
    // Images des cartes, de leur dos (ouverture de boosters) et icônes.
    urlPattern: ({ url }) =>
      url.origin === 'https://cards.scryfall.io' ||
      url.origin === 'https://backs.scryfall.io' ||
      url.origin === 'https://svgs.scryfall.io',
    handler: 'CacheFirst',
    options: {
      cacheName: 'compagnon-images-consultees',
      expiration: { maxEntries: 500, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
      // 0 : images chargées par <img> sans CORS (réponses « opaques »).
      cacheableResponse: { statuses: [0, 200] },
      plugins: [
        {
          // Cette fonction est recopiée telle quelle dans le service worker :
          // elle ne doit dépendre d'aucune variable de ce fichier.
          cachedResponseWillBeUsed: async ({ cachedResponse, request }) => {
            // Une image vue dans une <img> est gardée « opaque » ; une requête CORS
            // (le téléchargement hors ligne, qui mesure la taille) ne peut pas la recevoir :
            // elle repart alors vers le réseau.
            const usable = (response: Response | undefined) =>
              response && (request.mode !== 'cors' || response.type !== 'opaque') ? response : null;
            return usable(cachedResponse) ?? usable(await caches.match(request));
          },
        },
      ],
    },
  },
];
