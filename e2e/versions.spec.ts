import { expect, test } from '@playwright/test';
import { EXTENSION_VERSIONS, simulerScryfall } from './scryfall-simule.ts';

test('galerie : une impression par version, les doubles sur demande, les cartes possédées toujours', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') erreurs.push(message.text());
  });
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION_VERSIONS.nom) }).click();

  // Par défaut, chaque carte une fois, en français : ses doubles brillants en anglais sont
  // masqués, et le compteur ne compte que ce qui est affichable. La vraie variante (cadre
  // « vitrine »), restée en anglais, est toujours là. Les fiches françaises décrivent mal
  // l'aspect (effet de cadre oublié, illustration intégrale à tort) : il est lu sur l'anglaise,
  // sans quoi la plaine n° 1 et la tour seraient montrées deux fois, en français et en anglais.
  const affichables = String(EXTENSION_VERSIONS.versions);
  await expect(page.getByText(`${affichables} cartes sur ${affichables}`)).toBeVisible();
  const grille = page.locator('.gallery__grid');
  await expect(grille.getByRole('img', { name: 'Plaine', exact: true })).toHaveCount(2);
  await expect(grille.getByRole('img', { name: 'Tour Argentée' })).toHaveCount(1);
  await expect(grille.getByRole('img', { name: 'Silver Tower' })).toHaveCount(1);
  await expect(grille.getByRole('img', { name: 'Plains' })).toHaveCount(0);

  // « Toutes les versions », avec les autres filtres : les trois doubles reviennent.
  const ouvrirFiltres = async () => {
    await page.getByRole('button', { name: 'Recherche et filtres' }).click();
    await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  };
  await ouvrirFiltres();
  await page.getByRole('checkbox', { name: 'Toutes les versions (+ 3)' }).check();
  const toutes = String(EXTENSION_VERSIONS.cartes);
  await expect(page.getByText(`${toutes} cartes sur ${toutes}`)).toBeVisible();
  await expect(grille.getByRole('img', { name: 'Plains' })).toHaveCount(2);
  await expect(grille.getByRole('img', { name: 'Silver Tower' })).toHaveCount(2);

  // Le réglage est gardé sur l'appareil : il survit à un rechargement, puis se retire.
  await page.reload();
  await expect(page.getByText(`${toutes} cartes sur ${toutes}`)).toBeVisible();
  await ouvrirFiltres();
  await page.getByRole('checkbox', { name: 'Toutes les versions (+ 3)' }).uncheck();
  await expect(page.getByText(`${affichables} cartes sur ${affichables}`)).toBeVisible();

  // La saisie d'un lot voit toujours toutes les impressions : le double n° 11, masqué dans la
  // galerie, s'ajoute par son numéro.
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nom du lot').fill('Brillantes');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Brillantes' })).toBeVisible();
  const numero = page.getByLabel(/son numéro ou son nom/);
  await numero.fill('11');
  await expect(page.locator('.entry__preview strong')).toHaveText(/Plains/);
  await numero.press('Enter');
  await expect(page.locator('.pool__resume')).toHaveText(/^1 carte/);

  // Une carte possédée n'est jamais masquée : la voilà dans la galerie, à côté de la française.
  await page
    .getByRole('navigation', { name: 'Sections de l’extension' })
    .getByRole('link', { name: 'Galerie' })
    .click();
  await expect(page.getByText('5 cartes sur 5')).toBeVisible();
  await expect(grille.getByRole('img', { name: 'Plains' })).toHaveCount(1);
  // La recherche est restée dépliée d'un onglet à l'autre ; ses filtres, eux, se sont repliés.
  await expect(page.getByRole('button', { name: 'Recherche et filtres' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Toutes les versions (+ 2)' })).toBeVisible();
  expect(erreurs).toEqual([]);
});
