import { expect, test, type Page } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Vrai si chaque image visible dans `main` est bien affichée. */
async function imagesAffichees(page: Page, selecteur: string): Promise<boolean[]> {
  return page.locator(selecteur).evaluateAll(async (images: HTMLImageElement[]) => {
    for (const image of images) {
      image.loading = 'eager';
      await image.decode().catch(() => undefined);
    }
    return images.map((image) => image.naturalWidth > 0);
  });
}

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
  await page.getByRole('button', { name: 'Recherche et filtres' }).click();
  // La loupe n'ouvre que la barre de recherche ; l'entonnoir déplie les filtres.
  await expect(page.getByRole('searchbox', { name: 'Rechercher une carte' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Rouge' })).toBeHidden();
  await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Rouge' }).check();
  await expect(page.getByText('1 carte sur 8')).toBeVisible();
  await page.getByRole('button', { name: 'Effacer les filtres' }).click();
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();

  // Étoiler ses favorites du bandeau : les illustrations seules, artiste et copyright compris.
  await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Favorites', exact: true }).click();
  await page.getByRole('button', { name: 'Étoiler des cartes dans la galerie' }).click();
  const illustrations = page.getByRole('list', { name: `Illustrations de ${EXTENSION.nom}` });
  await expect(illustrations.locator('img').first()).toHaveAttribute('src', /art_crop\//);
  await expect(illustrations.getByText('Illustration : Artiste Fictif').first()).toBeVisible();
  // Le pied reste visible au-dessus de la barre d'onglets.
  await expect(page.getByText(/^Illustrations seules, non modifiées · /)).toBeInViewport();
  const etoile = illustrations.getByRole('button', { name: /^Favorite : / }).first();
  await etoile.click();
  await expect(etoile).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Terminé' }).click();
  // Hors du choix d'un fond, les cartes entières reviennent.
  await expect(illustrations).toBeHidden();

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
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  await expect(page.getByText(/Environ .* les images des 8 cartes/)).toBeVisible();
  await page.getByRole('button', { name: 'Garder hors ligne' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');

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
