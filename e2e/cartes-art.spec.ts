import { expect, test } from '@playwright/test';
import { captures } from './outils.ts';
import {
  EXTENSION_CURIOSITES,
  EXTENSION_SCELLEE,
  imagesAffichees,
  simulerScryfall,
} from './scryfall-simule.ts';

/**
 * La fiche d'une carte d'art (extensions « Art Series ») : Scryfall lui donne deux faces du même
 * nom et, au verso, une image de remplacement. L'appli n'en montre que la face avant, sans
 * bouton « Retourner la carte » ; une vraie carte recto verso garde le sien, et aussi la carte
 * d'art dont le verso est une vraie face imprimée (ses deux faces ont des noms différents).
 */

test('carte d’art : la face avant seule, sans « Retourner la carte »', async ({
  page,
  context,
}) => {
  const images = await simulerScryfall(context);
  await page.goto(`./#/extensions/${EXTENSION_CURIOSITES.code}/cartes/1`);

  // Le nom une seule fois (Scryfall dit « Mist Ponies // Mist Ponies »), et un seul bloc.
  const titre = page.getByRole('heading', { level: 2 });
  await expect(titre).toHaveText(/^Mist Ponies\b/);
  await expect(titre).not.toContainText('//');
  await expect(page.locator('.card-details h3')).toHaveCount(0);
  await expect(page.locator('.card-details .face')).toHaveCount(1);
  await expect(page.locator('.face__type')).toHaveText('Carte d’art');
  await expect(page.getByText('CUR 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Artiste Fictif')).toBeVisible();
  // Le recto est une illustration nue : le copyright, imprimé au verso, est écrit dans la fiche.
  const credits = page.locator('.card-details__meta');
  await expect(credits.locator('dt').last()).toHaveText('Copyright');
  await expect(credits.locator('dd').last()).toHaveText('™ & © Wizards of the Coast');
  // La carte d'art voisine est nommée une seule fois, elle aussi.
  const voisines = page.getByRole('navigation', { name: 'Cartes voisines' });
  await expect(voisines.getByRole('link')).toHaveText('Ash Harbor →');

  // Une seule image, celle du recto, entière ; le verso n'est ni montré ni même demandé.
  const image = page.locator('.card-details__image img');
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute('src', /\/grid\/front\//);
  await expect(image).toHaveAccessibleName('Mist Ponies');
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);
  await expect(page.getByRole('button', { name: 'Retourner la carte' })).toHaveCount(0);
  if (captures) await page.screenshot({ path: `${captures}/carte-art.png`, fullPage: true });

  // La carte d'art voisine : même fiche, toujours sans verso.
  await page.getByRole('link', { name: /Ash Harbor/ }).click();
  await expect(titre).toHaveText(/^Ash Harbor\b/);
  await expect(page.getByRole('button', { name: 'Retourner la carte' })).toHaveCount(0);

  // La galerie de l'extension montre aussi les faces avant, et elles seules.
  await page.goto(`./#/extensions/${EXTENSION_CURIOSITES.code}`);
  await expect(page.locator('.gallery__grid img')).toHaveCount(EXTENSION_CURIOSITES.cartes);
  // Une carte d'art y est nommée une seule fois ; une vraie carte à deux noms garde les deux.
  const noms = await page
    .locator('.gallery__grid img')
    .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('alt')));
  expect(noms).toEqual([
    'Mist Ponies',
    'Ash Harbor',
    'Siege of the Mists // Mist Victor',
    'Mist // Ash',
    'Plateau of Mists',
    'Pupil of Mists // Master of Mists',
    'Spark of Mists // Echo of Mists',
    'Mist Watcher',
  ]);
  expect(images.filter((url) => url.includes('/back/'))).toEqual([]);
});

test('carte d’art à vrai verso : elle se retourne, et se tourne sur ses deux faces', async ({
  page,
  context,
}) => {
  // Dix cartes d'art réelles ont une fiche imprimée au verso, sous un autre nom que le recto :
  // celles-là se retournent (décision de Hugo, 24 décembre 2026).
  const images = await simulerScryfall(context);
  await page.goto(`./#/extensions/${EXTENSION_CURIOSITES.code}/cartes/8`);

  const titre = page.getByRole('heading', { level: 2 });
  await expect(titre).toHaveText(/^Mist Watcher\b/);
  await expect(titre).not.toContainText('//');
  const image = page.locator('.card-details__image img');
  await expect(image).toHaveAttribute('src', /\/grid\/front\/.*couchee-cur-8\.webp/);
  await expect(image).toHaveAccessibleName('Mist Watcher');
  // Le verso n'est demandé qu'une fois la carte retournée.
  expect(images.filter((url) => url.includes('/back/'))).toEqual([]);

  // « Retourner la carte » au-dessus, les trois boutons pour tourner sur une ligne dessous :
  // rien ne se touche, ni entre eux ni avec la carte, droite comme couchée, recto comme verso.
  const retourner = page.getByRole('button', { name: 'Retourner la carte' });
  const tourner = page.getByRole('group', { name: 'Tourner la carte' }).getByRole('button');
  const droite = page.getByRole('button', { name: 'Tourner à droite', exact: true });
  const retablir = page.getByRole('button', { name: 'Rétablir', exact: true });
  await expect(tourner).toHaveCount(3);
  const boite = async (element: ReturnType<typeof page.locator>) => {
    const b = await element.boundingBox();
    if (!b) throw new Error('élément absent de l’écran');
    return b;
  };
  const separes = (a: Awaited<ReturnType<typeof boite>>, b: typeof a) =>
    a.x + a.width <= b.x + 0.5 ||
    b.x + b.width <= a.x + 0.5 ||
    a.y + a.height <= b.y + 0.5 ||
    b.y + b.height <= a.y + 0.5;
  /**
   * La carte est posée : son cadre ne bouge plus. À l'arrivée de la fiche, elle paraît en
   * tournant sur elle-même, et son cadre déborde un instant sur le bouton du dessous (une
   * dizaine de pixels pendant moins de 0,1 s) : mesuré à ce moment-là, le test échouait une
   * fois sur douze sur une machine chargée.
   */
  const carteImmobile = async () => {
    let avant = '';
    await expect
      .poll(async () => {
        const cadre = JSON.stringify(await boite(image));
        const immobile = cadre === avant;
        avant = cadre;
        return immobile;
      })
      .toBe(true);
  };
  const verifierLesBoutons = async (etat: string) => {
    await carteImmobile();
    const carte = await boite(image);
    const haut = await boite(retourner);
    const ligne = [];
    for (const bouton of await tourner.all()) ligne.push(await boite(bouton));
    const largeur = page.viewportSize()?.width ?? 0;
    for (const [i, b] of [haut, ...ligne].entries()) {
      expect(separes(carte, b), `${etat} : bouton ${String(i)} et carte`).toBe(true);
      expect(b.height, etat).toBeGreaterThanOrEqual(44);
      expect(b.x, etat).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, etat).toBeLessThanOrEqual(largeur);
      for (const autre of [haut, ...ligne].slice(i + 1)) expect(separes(b, autre), etat).toBe(true);
    }
    for (const b of ligne) {
      expect(b.y, etat).toBeGreaterThanOrEqual(haut.y + haut.height);
      expect(b.y, etat).toBeCloseTo(ligne[0]?.y ?? 0, 0);
    }
  };
  await verifierLesBoutons('recto droit');
  await droite.click();
  await expect(page.locator('.card-details__cadre--couchee')).toHaveCount(1);
  await verifierLesBoutons('recto couché');
  if (captures) await page.screenshot({ path: `${captures}/carte-art-recto-couche.png` });

  // Retournée : la fiche du verso, entière, sous son nom ; elle arrive droite.
  await retourner.click();
  await expect(image).toHaveAttribute('src', /\/grid\/back\/.*fiche-cur-8\.webp/);
  await expect(image).toHaveAccessibleName('Watcher');
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);
  await expect(page.getByRole('heading', { level: 3, name: 'Watcher' })).toBeVisible();
  await expect(page.locator('.card-details__cadre--couchee')).toHaveCount(0);
  await expect(retablir).toBeDisabled();
  await verifierLesBoutons('verso droit');
  // Elle reste une carte d'art : son type, son artiste, et le copyright écrit dans la fiche.
  await expect(page.locator('.card-details .face')).toHaveCount(1);
  await expect(page.locator('.face__type')).toHaveText('Carte d’art');
  await expect(page.locator('.card-details__meta dd').last()).toHaveText(
    '™ & © Wizards of the Coast',
  );
  // Le verso se tourne lui aussi.
  await droite.click();
  await expect(page.locator('.card-details__cadre--couchee')).toHaveCount(1);
  await expect(retablir).toBeEnabled();
  await verifierLesBoutons('verso couché');
  if (captures) await page.screenshot({ path: `${captures}/carte-art-verso-couche.png` });

  // Et revient à son recto, droit.
  await retourner.click();
  await expect(image).toHaveAccessibleName('Mist Watcher');
  await expect(page.locator('.card-details__cadre--couchee')).toHaveCount(0);

  // Dans la petite fiche et la galerie, rien ne change : la face avant, nommée une fois.
  await page.goto(`./#/extensions/${EXTENSION_CURIOSITES.code}`);
  await expect(page.locator('.gallery__grid img').last()).toHaveAttribute('alt', 'Mist Watcher');
});

test('carte recto verso : « Retourner la carte » montre l’autre face', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // La première carte de « Contrée Scellée » est une commune recto verso.
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/cartes/1`);

  const image = page.locator('.card-details__image img');
  const retourner = page.getByRole('button', { name: 'Retourner la carte' });
  await expect(image).toHaveAttribute('src', /hob-101\.webp/);
  await retourner.click();
  await expect(image).toHaveAttribute('src', /hob-102\.webp/);
  await expect(page.getByRole('heading', { level: 3, name: 'Revers 1' })).toBeVisible();
  await retourner.click();
  await expect(image).toHaveAttribute('src', /hob-101\.webp/);
});
