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
  // Les filtres ouverts poussent la grille sous l'écran : une illustration n'est demandée
  // qu'une fois à l'écran ou tout près (file d'attente des images).
  await illustrations.locator('.illustrations__cadre').first().scrollIntoViewIfNeeded();
  await expect(illustrations.locator('img').first()).toHaveAttribute('src', /\/art\//);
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

test('illustrations injoignables : chaque tuile montre la carte entière, sans image cassée', async ({
  page,
  context,
}) => {
  // Deux nouveaux essais (2 s puis 5 s) avant le repli, pour chaque rangée de tuiles.
  test.setTimeout(90_000);
  await simulerScryfall(context);
  // Comme derrière certains proxys d'entreprise : chaque illustration seule est coupée net.
  // (Route posée après celles de Scryfall simulé : elle passe avant elles.)
  const illustrationsDemandees: string[] = [];
  await context.route('https://cards.scryfall.io/art/**', (route) => {
    illustrationsDemandees.push(route.request().url());
    return route.abort('connectionclosed');
  });

  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(
    page.getByText(`${String(EXTENSION.cartes)} cartes sur ${String(EXTENSION.cartes)}`),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Favorites', exact: true }).click();
  await page.getByRole('button', { name: 'Étoiler des cartes dans la galerie' }).click();
  const illustrations = page.getByRole('list', { name: `Illustrations de ${EXTENSION.nom}` });
  const cadres = illustrations.locator('.illustrations__cadre');
  await expect(cadres).toHaveCount(EXTENSION.cartes);

  // Chaque tuile, une fois à l'écran, finit sur la carte entière (jamais rognée), avec le
  // nom et l'artiste dessous.
  for (const cadre of await cadres.all()) {
    await cadre.scrollIntoViewIfNeeded();
    await expect(cadre).toHaveAttribute('data-image', 'carte', { timeout: 20_000 });
    await expect(cadre).toHaveClass(/illustrations__cadre--entiere/);
    await expect(cadre.locator('img')).toHaveAttribute('src', /\/thumb\//);
  }
  await expect(illustrations.getByText('Illustration : Artiste Fictif')).toHaveCount(
    EXTENSION.cartes,
  );
  // Aucune image cassée : toutes les images de la grille sont affichées.
  expect(await imagesAffichees(page, '.illustrations img')).toEqual(
    Array.from({ length: EXTENSION.cartes }, () => true),
  );
  // Chaque illustration a été tentée au moins trois fois : le premier essai et deux nouveaux
  // (le bandeau de l'extension peut en demander aussi).
  const essais = new Map<string, number>();
  for (const url of illustrationsDemandees) essais.set(url, (essais.get(url) ?? 0) + 1);
  expect(essais.size).toBe(EXTENSION.cartes);
  expect([...essais.values()].every((n) => n >= 3)).toBe(true);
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

  // L'extension porte les deux jeux d'images : seules les images WebP sont demandées. La
  // vignette et la carte sont gardées ; le bandeau de l'extension peut y ajouter des illustrations.
  const versions = new Set(imagesServies.map((url) => new URL(url).pathname.split('/')[1]));
  expect(versions.has('thumb') && versions.has('grid')).toBe(true);
  expect(
    [...versions].filter((v) => !['thumb', 'grid', 'display', 'art'].includes(v ?? '')),
  ).toEqual([]);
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

  // Réglages, onglet « Hors ligne » : l'extension apparaît, et on peut la retirer.
  await page.getByRole('link', { name: 'Réglages' }).click();
  await page.getByRole('tab', { name: 'Hors ligne' }).click();
  await expect(page.getByRole('link', { name: EXTENSION.nom })).toBeVisible();
  await page.getByRole('button', { name: `Retirer ${EXTENSION.nom} du hors ligne` }).click();
  await expect(page.getByText(/Aucune extension gardée hors ligne/)).toBeVisible();
});
