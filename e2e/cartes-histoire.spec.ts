import { expect, test } from '@playwright/test';
import { CARTES_HISTOIRE, EXTENSION, simulerScryfall } from './scryfall-simule.ts';

test('cartes de l’histoire : depuis la galerie, puis la fiche et retour', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') erreurs.push(message.text());
  });
  await simulerScryfall(context);

  await page.goto(`./#/extensions/${EXTENSION.code}`);
  await expect(page.getByText(`${String(EXTENSION.cartes)} cartes sur`)).toBeVisible();

  // Le lien discret de la galerie donne le nombre de cartes marquées.
  const nombre = CARTES_HISTOIRE.length;
  await page.getByRole('link', { name: `Cartes de l’histoire (${String(nombre)})` }).click();
  await expect(page).toHaveURL(/#\/extensions\/aaa\/histoire$/);
  await expect(page.getByRole('heading', { name: 'Cartes de l’histoire' })).toBeVisible();
  await expect(page.getByText(`${String(nombre)} cartes trouvées`)).toBeVisible();

  // Seulement les cartes marquées, entières (image « normal »), avec leur illustrateur.
  const cartes = page.locator('.histoire__carte');
  await expect(cartes).toHaveCount(nombre);
  await expect(cartes.getByText('Illustration : Artiste Fictif')).toHaveCount(nombre);
  const golem = page.getByRole('img', { name: 'Golem Brut' });
  await expect(golem).toHaveAttribute('src', /\/normal\/7\.svg$/);
  await expect(page.getByRole('img', { name: 'Bête des Cendres' })).toHaveCount(0);

  // Un toucher ouvre la fiche ; « Retour » ramène à l'écran.
  await golem.click();
  await expect(page).toHaveURL(/#\/extensions\/aaa\/cartes\/7$/);
  await expect(page.getByRole('heading', { name: 'Golem Brut' })).toBeVisible();
  await page.getByRole('button', { name: '← Retour' }).click();
  await expect(page).toHaveURL(/#\/extensions\/aaa\/histoire$/);
  await expect(page.getByText(`${String(nombre)} cartes trouvées`)).toBeVisible();
  expect(erreurs).toEqual([]);
});
