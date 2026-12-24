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
 * bouton « Retourner la carte » ; une vraie carte recto verso garde le sien.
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
  ]);
  expect(images.filter((url) => url.includes('/back/'))).toEqual([]);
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
