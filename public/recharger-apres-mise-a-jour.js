/*
 * Script chargé par le service worker (option `workbox.importScripts` de vite.config.ts).
 *
 * Quand une nouvelle version de l'appli s'active, les pages déjà ouvertes tournent encore sur
 * l'ancienne : elles sont rechargées, pour que la mise à jour s'applique dès cette visite et
 * non à la suivante. Seul le nouveau service worker peut le faire : les pages d'une ancienne
 * version ne savent pas se recharger elles-mêmes. À la toute première installation, il n'y a
 * rien à remplacer et rien n'est rechargé.
 */
let remplaceUneAncienneVersion = false;

self.addEventListener('install', () => {
  // Un service worker déjà actif : c'est une mise à jour, pas une première installation.
  remplaceUneAncienneVersion = Boolean(self.registration.active);
});

self.addEventListener('activate', (event) => {
  if (!remplaceUneAncienneVersion) return;
  const prise = self.clients.claim();
  event.waitUntil(prise);
  // Hors de `waitUntil` : une page ne peut être rechargée que par un service worker actif,
  // et il ne l'est qu'une fois l'activation terminée (dedans, la navigation se bloquerait).
  void prise
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then((pages) =>
      Promise.all(pages.map((page) => page.navigate(page.url).catch(() => undefined))),
    )
    .catch(() => undefined);
});
