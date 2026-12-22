import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { EXTENSION, imagesAffichees, simulerScryfall } from './scryfall-simule.ts';

/**
 * Remet l'appareil dans l'état laissé par la 0.4.0-beta.1 pour l'extension ouverte : cartes
 * au format 2 avec les adresses des images JPEG, extension gardée hors ligne sans version,
 * et ces images JPEG (seulement elles) dans le cache des images gardées.
 */
async function revenirALaBeta1(page: Page, setCode: string): Promise<void> {
  await page.evaluate(async (code) => {
    const demande = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(request.error ?? new Error('IndexedDB'));
        };
      });
    const enJpeg = (url: string, ancienne: string) =>
      url.replace(/\/(thumb|grid|art)\//, `/${ancienne}/`).replace('.webp', '.jpg');
    interface CarteGardee {
      set: string;
      images?: { small: string; normal: string; artCrop?: string };
    }

    const db = await demande(indexedDB.open('compagnon-cards'));
    const tx = db.transaction(['cards', 'meta', 'downloads'], 'readwrite');
    const cartes = await demande(tx.objectStore('cards').getAll() as IDBRequest<CarteGardee[]>);
    const jpeg: string[] = [];
    for (const carte of cartes) {
      if (carte.set !== code || !carte.images) continue;
      carte.images = {
        small: enJpeg(carte.images.small, 'small'),
        normal: enJpeg(carte.images.normal, 'normal'),
        artCrop: enJpeg(carte.images.artCrop ?? '', 'art_crop'),
      };
      jpeg.push(carte.images.small, carte.images.normal);
      tx.objectStore('cards').put(carte);
    }
    tx.objectStore('meta').put({ key: `cards.${code}.format`, value: '2' });
    tx.objectStore('downloads').put({
      set: code,
      downloadedAt: '2026-12-11T10:00:00.000Z',
      imageCount: jpeg.length,
      bytes: 1_600_000,
    });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('IndexedDB'));
      };
    });
    db.close();

    // Plus aucune image WebP en cache : hors ligne, seules les images JPEG gardées servent.
    for (const nom of await caches.keys()) {
      if (nom.includes('images')) await caches.delete(nom);
    }
    const gardees = await caches.open('compagnon-images-hors-ligne');
    const dessin =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" fill="#765"/></svg>';
    for (const url of new Set(jpeg)) {
      await gardees.put(
        url,
        new Response(dessin, { headers: { 'Content-Type': 'image/svg+xml' } }),
      );
    }
  }, setCode);
}

/** Adresses des images de cartes gardées hors ligne, par extension de fichier. */
async function imagesGardees(page: Page): Promise<{ jpg: number; webp: number }> {
  return page.evaluate(async () => {
    const gardees = await caches.open('compagnon-images-hors-ligne');
    const adresses = (await gardees.keys())
      .map((request) => new URL(request.url))
      .filter((url) => url.hostname === 'cards.scryfall.io');
    return {
      jpg: adresses.filter((url) => url.pathname.endsWith('.jpg')).length,
      webp: adresses.filter((url) => url.pathname.endsWith('.webp')).length,
    };
  });
}

const GALERIE = new RegExp(EXTENSION.nom);

const adressesDeLaGalerie = (page: Page) =>
  page
    .locator('.gallery__grid img')
    .evaluateAll((images: HTMLImageElement[]) => images.map((image) => image.src));

/**
 * Appareil sur lequel la 0.4.0-beta.1 a gardé « Aube des Cendres » hors ligne : service worker
 * en place, extension ouverte une fois, puis état de la beta.1 (16 images JPEG gardées).
 */
async function appareilMisAJour(page: Page, context: BrowserContext): Promise<void> {
  await simulerScryfall(context);
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.getByRole('link', { name: GALERIE }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  await revenirALaBeta1(page, EXTENSION.code);
  expect(await imagesGardees(page)).toEqual({ jpg: 16, webp: 0 });
}

/** Coupe tout le réseau, relance l'appli et ouvre la galerie de l'extension. */
async function ouvrirLaGalerieHorsLigne(page: Page, context: BrowserContext): Promise<void> {
  // Le réseau est coupé avant de retirer Scryfall simulé : entre les deux, aucune requête
  // ne peut partir vers le vrai Scryfall.
  await context.setOffline(true);
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto('./#/');
  await page.reload();
  await page.getByRole('link', { name: GALERIE }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
}

/** Toutes les images de la galerie et de la fiche d'une carte s'affichent. */
async function toutSAffiche(page: Page): Promise<void> {
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));
  await page.getByRole('img', { name: 'Bête des Cendres' }).click();
  const imagesFiche = await imagesAffichees(page, 'main img');
  expect(imagesFiche.length).toBeGreaterThan(0);
  expect(imagesFiche.every(Boolean)).toBe(true);
}

test('appareil mis à jour depuis la 0.4.0-beta.1, ouvert en ligne : l’extension gardée est remise à jour sans rien demander', async ({
  page,
  context,
}) => {
  await appareilMisAJour(page, context);

  // Le joueur rouvre l'appli chez lui et regarde ses cartes, sans toucher à aucun bouton.
  const imagesServies = await simulerScryfall(context);
  await page.goto('./#/');
  await page.reload();
  await page.getByRole('link', { name: GALERIE }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  expect((await adressesDeLaGalerie(page)).every((src) => src.includes('/thumb/'))).toBe(true);

  // Ses images WebP sont téléchargées toutes seules ; les images JPEG ne partent qu'ensuite.
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Retélécharger les images' })).toHaveCount(0);
  expect(await imagesGardees(page)).toEqual({ jpg: 0, webp: 16 });
  expect(imagesServies.some((url) => url.includes('.jpg'))).toBe(false);

  // Il part jouer sans réseau : rien ne manque.
  await ouvrirLaGalerieHorsLigne(page, context);
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible();
  await toutSAffiche(page);
});

test('appareil mis à jour depuis la 0.4.0-beta.1, ouvert sans réseau : images JPEG gardées, puis retéléchargées en WebP quand le réseau revient', async ({
  page,
  context,
}) => {
  await appareilMisAJour(page, context);

  // 1. Sans réseau : l'appareil continue d'afficher ce qu'il a, avec ses images JPEG.
  await ouvrirLaGalerieHorsLigne(page, context);
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));
  expect((await adressesDeLaGalerie(page)).every((src) => src.includes('/small/'))).toBe(true);
  // L'extension ne s'annonce plus « gardée » : ses images sont à retélécharger.
  await expect(page.getByRole('button', { name: 'Retélécharger les images' })).toBeVisible();
  await expect(page.getByText(/sont à retélécharger/)).toBeVisible();
  await expect(page.getByText(/Gardée hors ligne le/)).toHaveCount(0);
  // Sans réseau, le retéléchargement échoue sans rien perdre ni rien prétendre.
  await page.getByRole('button', { name: 'Retélécharger les images' }).click();
  await expect(page.getByRole('alert')).toContainText('Le téléchargement a échoué');
  expect(await imagesGardees(page)).toEqual({ jpg: 16, webp: 0 });
  await page.getByRole('link', { name: 'Réglages', exact: true }).click();
  await expect(page.getByText(/Images à retélécharger/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();

  // 2. Le réseau revient sans que l'appli soit relancée : le joueur reprend le téléchargement.
  // Scryfall simulé est rebranché avant le retour du réseau, pour la même raison.
  const imagesServies = await simulerScryfall(context);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Reprendre le téléchargement' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  // L'écran ne montre plus d'anciennes adresses : après le 1er janvier, elles n'existeront plus.
  await expect
    .poll(async () => (await adressesDeLaGalerie(page)).every((src) => src.includes('/thumb/')))
    .toBe(true);
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));
  // Les images JPEG, que plus aucune carte n'affiche, ont libéré la place.
  expect(await imagesGardees(page)).toEqual({ jpg: 0, webp: 16 });
  expect(imagesServies.some((url) => url.includes('.jpg'))).toBe(false);

  // 3. De nouveau sans réseau, appli relancée : l'extension s'affiche avec ses images WebP.
  await ouvrirLaGalerieHorsLigne(page, context);
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible();
  await toutSAffiche(page);

  // 4. Supprimée dans les réglages : il ne reste aucune image de carte sur l'appareil.
  await page.getByRole('link', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: /Supprimer/ }).click();
  await expect.poll(() => imagesGardees(page)).toEqual({ jpg: 0, webp: 0 });
});
