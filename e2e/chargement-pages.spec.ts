import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { formatDuCache } from './outils.ts';
import {
  EXTENSION_SCELLEE,
  GRANDE_EXTENSION,
  simulerScryfall,
  type OptionsSimulation,
  type RechercheSimulee,
} from './scryfall-simule.ts';

/**
 * Le chargement des cartes au fil des pages, sur l'appli construite : une extension servie en
 * plusieurs pages, sur un réseau lent, se charge en entier sans rien changer aux règles de
 * Scryfall (une requête à la fois, espacées) ; un arrêt en route ne laisse aucune demi-liste
 * sur l'appareil, et « Réessayer » ne redemande que la suite.
 *
 * L'écran montre les cartes dès la première page, avec la barre de chargement : la fenêtre, la
 * barre fine et leurs cas limites sont vérifiés par `barre-chargement.spec.ts`.
 */

const TOUTES = `${String(EXTENSION_SCELLEE.cartes)} cartes sur ${String(EXTENSION_SCELLEE.cartes)}`;
/** « Contrée Scellée » par pages de 15 : trois pages anglaises, puis trois françaises. */
const PAGES = ['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2', 'fr 3'];
/** La limite de Scryfall : 2 recherches par seconde. L'appli en espace les départs de 600 ms. */
const LIMITE_MS = 500;

async function installer(context: BrowserContext, options: OptionsSimulation) {
  // Garde-fou : rien ne sort vers un vrai serveur, même si une route manquait.
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await simulerScryfall(context, options);
}

const demandees = (recherches: RechercheSimulee[]) =>
  recherches.map((r) => `${r.langue} ${String(r.page)}`);

/** Les cartes de la galerie, dans l'ordre de l'écran. */
const cartesAffichees = (page: Page) =>
  page
    .locator('.gallery__grid > li img')
    .evaluateAll((images: HTMLImageElement[]) => images.map((image) => image.alt));

test('une extension de plusieurs pages sur un réseau lent : tout arrive, une requête à la fois, espacées', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 200, recherches });

  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  // Des pages sont déjà arrivées : leurs cartes sont à l'écran, et le compteur ne prétend pas
  // que la liste est complète (« Pour l'instant »), ni la barre que le chargement est fini.
  await expect.poll(() => recherches.length).toBeGreaterThanOrEqual(3);
  await expect(page.locator('.gallery__grid > li').first()).toBeVisible();
  await expect(page.getByText('Pour l’instant')).toBeVisible();
  await expect(page.getByText(TOUTES)).toHaveCount(0);
  await expect(page.locator('.chargement-fin').getByRole('progressbar')).toBeVisible();

  await expect(page.getByText(TOUTES)).toBeVisible({ timeout: 20_000 });
  // Les mêmes requêtes qu'avant, dans le même ordre : les anglaises, puis les françaises.
  expect(demandees(recherches)).toEqual(PAGES);
  expect(recherches.every((r) => r.extensions === EXTENSION_SCELLEE.code)).toBe(true);
  for (const [i, recherche] of recherches.entries()) {
    const suivante = recherches[i + 1];
    if (!suivante) break;
    // Une seule à la fois : la suivante n'arrive qu'après la réponse à celle-ci.
    expect(suivante.recueA).toBeGreaterThanOrEqual(recherche.repondueA ?? Infinity);
    // Jamais plus de deux par seconde.
    expect(suivante.recueA - recherche.recueA).toBeGreaterThanOrEqual(LIMITE_MS);
  }
  // Les cartes sont en français : chaque française a pris la place de sa jumelle.
  const cartes = await cartesAffichees(page);
  expect(cartes).toHaveLength(EXTENSION_SCELLEE.cartes);
  expect(cartes.every((nom) => nom.includes('(VF)'))).toBe(true);

  // Le résultat complet est sur l'appareil : la visite suivante ne redemande rien.
  await page.reload();
  await expect(page.getByText(TOUTES)).toBeVisible();
  expect(recherches).toHaveLength(PAGES.length);
});

test('servie en plusieurs pages ou en une seule, la galerie montre les mêmes cartes dans le même ordre', async ({
  browser,
}) => {
  const ouvrir = async (options: OptionsSimulation) => {
    const context = await browser.newContext();
    await installer(context, options);
    const page = await context.newPage();
    await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
    await expect(page.getByText(/62 cartes sur 62/)).toBeVisible({ timeout: 20_000 });
    const cartes = await cartesAffichees(page);
    await context.close();
    return cartes;
  };
  const recherches: RechercheSimulee[] = [];

  const enUnePage = await ouvrir({});
  const enPages = await ouvrir({ cartesParPage: 25, sansResultat404: true, recherches });

  // L'extension et son bonus, cherchés ensemble : trois pages anglaises, aucune française.
  expect(demandees(recherches)).toEqual(['en 1', 'en 2', 'en 3', 'fr 1']);
  expect(recherches[0]?.extensions).toBe('bbb bbx');
  expect(enPages).toHaveLength(62);
  expect(enPages).toEqual(enUnePage);
});

test('un 429 en route : aucune demi-liste sur l’appareil, et « Réessayer » ne redemande que la suite', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  let refusee = false;
  await installer(context, {
    cartesParPage: 15,
    recherches,
    // La quatrième recherche (la première page des françaises) est refusée, une fois.
    refuser: (r) => {
      if (r.numero !== 4 || refusee) return false;
      refusee = true;
      return true;
    },
  });
  await page.clock.install();

  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  // L'arrêt tombe pendant l'étape 2 : toutes les cartes sont à l'écran, en anglais. L'écran le
  // dit par un avis (ce n'est plus une alerte : rien ne manque), avec la cause et « Réessayer ».
  const avis = page.locator('.chargement-arret');
  await expect(avis).toContainText('demande de ralentir', { timeout: 20_000 });
  await expect(avis).toContainText('Les cartes en français n’ont pas toutes pu être chargées');
  await expect(avis).toHaveAttribute('role', 'status');
  expect(await cartesAffichees(page)).toHaveLength(EXTENSION_SCELLEE.cartes);
  expect(demandees(recherches)).toEqual(['en 1', 'en 2', 'en 3', 'fr 1']);
  // Rien n'est gardé d'un téléchargement arrêté en route.
  expect(await formatDuCache(page, EXTENSION_SCELLEE)).toBe('');

  // Pendant l'arrêt demandé par Scryfall (40 secondes), « Réessayer » n'envoie rien.
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(avis).toContainText('demande de ralentir');
  expect(await cartesAffichees(page)).toHaveLength(EXTENSION_SCELLEE.cartes);
  expect(recherches).toHaveLength(4);

  // L'arrêt fini : seules la page refusée et les suivantes sont redemandées.
  await page.clock.fastForward(41_000);
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByText(TOUTES)).toBeVisible({ timeout: 20_000 });
  expect(demandees(recherches).slice(4)).toEqual(['fr 1', 'fr 2', 'fr 3']);
  const cartes = await cartesAffichees(page);
  expect(cartes).toHaveLength(EXTENSION_SCELLEE.cartes);
  expect(cartes.every((nom) => nom.includes('(VF)'))).toBe(true);
  expect(await formatDuCache(page, EXTENSION_SCELLEE)).not.toBe('');
});

test('quitter l’extension en plein téléchargement : il va au bout, et l’autre extension n’y mêle rien', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 150, recherches });

  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  await expect.poll(() => recherches.length).toBeGreaterThanOrEqual(2);
  // On part vers une autre extension avant la fin.
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
  await expect(page.getByText(/62 cartes sur 62/)).toBeVisible({ timeout: 30_000 });
  const autres = await cartesAffichees(page);
  expect(autres.some((nom) => nom.includes('(VF)'))).toBe(false);

  // Le premier téléchargement a continué derrière : au retour, l'extension est là, entière.
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  await expect(page.getByText(TOUTES)).toBeVisible({ timeout: 30_000 });
  const scellee = recherches.filter((r) => r.extensions === EXTENSION_SCELLEE.code);
  // Aucune de ses pages n'a été demandée deux fois.
  expect(demandees(scellee)).toEqual(PAGES);
  // Les deux téléchargements se sont partagé la file : toujours une requête à la fois.
  for (const [i, recherche] of recherches.entries()) {
    const suivante = recherches[i + 1];
    if (!suivante) break;
    expect(suivante.recueA).toBeGreaterThanOrEqual(recherche.repondueA ?? Infinity);
    expect(suivante.recueA - recherche.recueA).toBeGreaterThanOrEqual(LIMITE_MS);
  }
});
