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
    // La beta.1 ne gardait pas la grande image : elle disparaît de la carte remise en l'état.
    interface CarteGardee {
      set: string;
      images?: { small: string; normal: string; large?: string; artCrop?: string };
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

/**
 * Parmi les images servies par Scryfall, les images JPEG de cartes (vignette, carte, grande
 * carte) : une appli à jour n'en demande aucune. L'illustration seule (`art_crop`) n'est pas
 * comptée : elle n'est jamais gardée hors ligne, et tant que l'écran montre les cartes de
 * l'appareil (le temps de leur renouvellement, ou entre le retour du réseau et la fin du
 * retéléchargement), le bandeau peut la demander à son ancienne adresse. Les cartes fraîches
 * n'ont plus que des adresses WebP.
 */
const jpegDeCartes = (servies: readonly string[]) =>
  servies.filter((url) => url.includes('.jpg') && !url.includes('/art_crop/'));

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

/** Le bouton « Hors ligne » du bandeau, avec sa coche : l'extension s'annonce gardée. */
const boutonGardee = (page: Page) =>
  page.getByRole('button', { name: 'Hors ligne : extension gardée' });

/** Toutes les images de la galerie et de la fiche d'une carte s'affichent. */
async function toutSAffiche(page: Page): Promise<void> {
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));
  await page.getByRole('img', { name: 'Bête des Cendres' }).click();
  // La fiche se dessine en deux temps (les cartes de l'appareil, puis leur relecture) : on
  // laisse à ses images le temps de s'afficher. En cas d'échec, le message donne les adresses
  // de celles qui manquent.
  await expect
    .poll(async () => {
      const affichees = await imagesAffichees(page, 'main img');
      const adresses = await page
        .locator('main img')
        .evaluateAll((images: HTMLImageElement[]) => images.map((image) => image.src));
      return affichees.length === 0
        ? ['aucune image']
        : adresses.filter((_, i) => affichees[i] !== true);
    })
    .toEqual([]);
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
  // Les cartes de l'appareil sont montrées tout de suite, avec leurs adresses JPEG (ces images
  // sont gardées hors ligne) ; les cartes fraîches les remplacent dès que Scryfall a répondu.
  await expect
    .poll(async () => (await adressesDeLaGalerie(page)).every((src) => src.includes('/thumb/')))
    .toBe(true);

  // Ses images WebP sont téléchargées toutes seules ; les images JPEG ne partent qu'ensuite.
  await expect(boutonGardee(page)).toBeVisible({ timeout: 30_000 });
  await boutonGardee(page).click();
  const fenetre = page.getByRole('dialog');
  await expect(fenetre.getByText(/Gardée hors ligne le/)).toBeVisible();
  await expect(fenetre.getByRole('button', { name: 'Retélécharger les images' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await imagesGardees(page)).toEqual({ jpg: 0, webp: 16 });
  // Celles des cartes de l'appareil, montrées le temps du renouvellement, venaient des images
  // gardées.
  expect(jpegDeCartes(imagesServies)).toEqual([]);

  // Il part jouer sans réseau : rien ne manque.
  await ouvrirLaGalerieHorsLigne(page, context);
  await expect(boutonGardee(page)).toBeVisible();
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
  // L'extension ne s'annonce plus « gardée » : pas de coche sur le bouton du bandeau, et sa
  // fenêtre dit que ses images sont à retélécharger.
  await expect(boutonGardee(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  const fenetre = page.getByRole('dialog');
  await expect(fenetre.getByRole('button', { name: 'Retélécharger les images' })).toBeVisible();
  await expect(fenetre.getByText(/sont à retélécharger/)).toBeVisible();
  await expect(fenetre.getByText(/Gardée hors ligne le/)).toHaveCount(0);
  // Sans réseau, le retéléchargement échoue sans rien perdre ni rien prétendre.
  await fenetre.getByRole('button', { name: 'Retélécharger les images' }).click();
  await expect(fenetre.getByRole('alert')).toContainText('Le téléchargement a échoué');
  expect(await imagesGardees(page)).toEqual({ jpg: 16, webp: 0 });
  await page.keyboard.press('Escape');
  await page.goto('./#/reglages?onglet=hors-ligne');
  await expect(page.getByText(/Images à retélécharger/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();

  // 2. Le réseau revient sans que l'appli soit relancée : le joueur reprend le téléchargement.
  // Scryfall simulé est rebranché avant le retour du réseau, pour la même raison.
  const imagesServies = await simulerScryfall(context);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  await fenetre.getByRole('button', { name: 'Reprendre le téléchargement' }).click();
  await expect(fenetre.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  // L'écran ne montre plus d'anciennes adresses : après le 1er janvier, elles n'existeront plus.
  await expect
    .poll(async () => (await adressesDeLaGalerie(page)).every((src) => src.includes('/thumb/')))
    .toBe(true);
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));
  // Les images JPEG, que plus aucune carte n'affiche, ont libéré la place.
  expect(await imagesGardees(page)).toEqual({ jpg: 0, webp: 16 });
  expect(jpegDeCartes(imagesServies)).toEqual([]);

  // 3. De nouveau sans réseau, appli relancée : l'extension s'affiche avec ses images WebP.
  await ouvrirLaGalerieHorsLigne(page, context);
  await expect(boutonGardee(page)).toBeVisible();
  await toutSAffiche(page);

  // 4. Retirée dans les réglages : il ne reste aucune image de carte sur l'appareil.
  await page.goto('./#/reglages?onglet=hors-ligne');
  await page.getByRole('button', { name: /^Retirer .+ du hors ligne$/ }).click();
  await expect.poll(() => imagesGardees(page)).toEqual({ jpg: 0, webp: 0 });
});
