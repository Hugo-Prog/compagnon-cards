import { expect, test } from '@playwright/test';
import { EXTENSION, GRANDE_EXTENSION, LA_LISTE, simulerScryfall } from './scryfall-simule.ts';

/*
 * « The List » compte trop de cartes pour être chargée (33 pages de recherche, garde-fou à 30) :
 * l'appli ne la propose plus. Elle n'est ni dans l'écran Extensions, ni dans les listes où l'on
 * choisit une extension ; son adresse directe montre un message clair, sans attente ni fausse
 * erreur de réseau, et aucune de ses cartes n'est demandée à Scryfall.
 */

const MESSAGE =
  '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.';

/** Les recherches de cartes envoyées à Scryfall pendant le test. */
function recherchesDeCartes(page: import('@playwright/test').Page): string[] {
  const recherches: string[] = [];
  page.on('request', (requete) => {
    const url = new URL(requete.url());
    if (url.hostname === 'api.scryfall.com' && url.pathname === '/cards/search') {
      recherches.push(url.searchParams.get('q') ?? '');
    }
  });
  return recherches;
}

test('« The List » n’est proposée ni dans les extensions, ni dans celles d’un lot', async ({
  page,
  context,
}) => {
  await simulerScryfall(context, { laListe: true });
  const recherches = recherchesDeCartes(page);
  await page.goto('./');

  // L'écran Extensions : ni d'office (elle est de type « masters »), ni avec toutes les
  // extensions, ni en la cherchant par son nom ou son code.
  const liste = page.locator('.sets__liste');
  await expect(liste.getByRole('link', { name: new RegExp(EXTENSION.nom) })).toBeVisible();
  await expect(page.getByText(LA_LISTE.nom, { exact: true })).toHaveCount(0);
  await page.getByLabel(/Afficher toutes les extensions/).check();
  await expect(liste.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) })).toBeVisible();
  await expect(page.getByText(LA_LISTE.nom, { exact: true })).toHaveCount(0);
  // Sur téléphone, une loupe déplie la recherche.
  await page.getByRole('button', { name: 'Recherche' }).click();
  for (const cherche of [LA_LISTE.nom, LA_LISTE.code]) {
    await page.getByLabel('Rechercher une extension').fill(cherche);
    await expect(liste.getByRole('link', { name: new RegExp(EXTENSION.nom) })).toHaveCount(0);
    await expect(page.getByText(LA_LISTE.nom, { exact: true })).toHaveCount(0);
  }

  // Dans un lot, « Ajouter une extension au lot » ne la propose pas non plus.
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}/mes-cartes`);
  await page.getByLabel('Nom du lot').fill('Lot de test');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await page.getByRole('button', { name: 'Plus d’actions sur le lot' }).click();
  const ajouter = page.getByLabel('Ajouter une extension au lot');
  await ajouter.fill('list');
  await expect(page.getByText('Aucune extension trouvée.')).toBeVisible();
  await ajouter.fill(LA_LISTE.code);
  await expect(page.getByText('Aucune extension trouvée.')).toBeVisible();

  expect(recherches.filter((q) => q.includes(LA_LISTE.code))).toEqual([]);
});

// La dernière adresse, celle d'une proposition de deck, est hors du cadre de l'extension.
for (const adresse of ['', '/mes-cartes', '/decks', '/cartes/12', '/decks/proposition/p1']) {
  test(`adresse directe de « The List »${adresse} : un message clair, rien n’est chargé`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context, { laListe: true });
    const recherches = recherchesDeCartes(page);
    await page.goto(`./#/extensions/${LA_LISTE.code}${adresse}`);

    const alerte = page.getByRole('alert');
    await expect(alerte).toContainText(MESSAGE);
    // Ni attente sans fin, ni erreur de réseau, ni bouton pour réessayer, ni onglets.
    await expect(page.getByText(/^Chargement/)).toHaveCount(0);
    await expect(page.getByText(/Vérifie ta connexion/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Réessayer' })).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Sections de l’extension' })).toHaveCount(0);
    await expect(
      page.getByText('contenu de fan non officiel', { exact: false }).first(),
    ).toBeAttached();
    expect(recherches).toEqual([]);

    // Le lien ramène aux extensions proposées.
    await alerte.getByRole('link', { name: 'Voir les extensions proposées' }).click();
    await expect(page.getByRole('heading', { name: 'Extensions' })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(EXTENSION.nom) })).toBeVisible();
    expect(recherches.filter((q) => q.includes(LA_LISTE.code))).toEqual([]);
  });
}
