import { expect, test } from '@playwright/test';
import { EXTENSION, imagesAffichees, simulerScryfall } from './scryfall-simule.ts';

test('parcours : liste, galerie, fiche puis définition d’un mot-clé', async ({ page, context }) => {
  const erreurs: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') erreurs.push(message.text());
  });
  await simulerScryfall(context);

  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page).toHaveURL(/#\/extensions\/aaa$/);
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();

  // Filtre « rouge » : une seule carte rouge dans l'extension fictive.
  await page.getByText(/^Filtres/).click();
  await page.getByRole('checkbox', { name: 'Rouge' }).check();
  await expect(page.getByText('1 carte sur 8')).toBeVisible();
  await page.getByRole('button', { name: 'Effacer les filtres' }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();

  await page.getByRole('img', { name: 'Bête des Cendres' }).click();
  await expect(page).toHaveURL(/#\/extensions\/aaa\/cartes\/1$/);
  await expect(page.getByRole('heading', { name: 'Bête des Cendres' })).toBeVisible();

  await page.getByRole('button', { name: 'Vol' }).click();
  await expect(page.getByRole('region', { name: /Vol/ })).toBeVisible();

  // Le bouton retour du navigateur ramène à la galerie.
  await page.goBack();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('garder une extension hors ligne, puis la consulter en mode avion', async ({
  page,
  context,
}) => {
  const imagesServies = await simulerScryfall(context);

  // Premier passage : le service worker s'installe, puis prend la main au rechargement.
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page.getByText(/Environ .* les images des 8 cartes/)).toBeVisible();
  await page.getByRole('button', { name: 'Garder hors ligne' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });

  // L'extension porte les deux jeux d'images : seules les images WebP sont demandées.
  const versions = new Set(imagesServies.map((url) => new URL(url).pathname.split('/')[1]));
  expect([...versions].sort()).toEqual(['grid', 'thumb']);
  expect(imagesServies.every((url) => new URL(url).pathname.endsWith('.webp'))).toBe(true);

  // Mode avion : plus de Scryfall simulé, plus de réseau du tout.
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await context.setOffline(true);
  const imagesAvantCoupure = imagesServies.length;

  await page.goto('./#/');
  await page.reload();
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  expect(await imagesAffichees(page, '.gallery__grid img')).toEqual(Array(8).fill(true));

  await page.getByRole('img', { name: 'Bête des Cendres' }).click();
  await expect(page.getByRole('heading', { name: 'Bête des Cendres' })).toBeVisible();
  const imagesFiche = await imagesAffichees(page, 'main img');
  expect(imagesFiche.length).toBeGreaterThan(0);
  expect(imagesFiche.every(Boolean)).toBe(true);
  expect(imagesServies).toHaveLength(imagesAvantCoupure);

  // Réglages : l'extension apparaît, et on peut la supprimer.
  await page.getByRole('link', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: `Supprimer ${EXTENSION.nom}` }).click();
  await expect(page.getByText(/Aucune extension gardée hors ligne/)).toBeVisible();
});
