import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

const MESSAGE = 'ne répond pas ou demande de ralentir';

/**
 * Scryfall simulé dont la recherche de cartes répond 429 (trop de requêtes), comme la vraie
 * réponse relevée le 22 décembre 2026 : `retry-after: 40`, et pas d'en-têtes CORS si
 * `lisible` est faux. Renvoie le nombre de recherches reçues.
 */
async function simulerUn429(context: BrowserContext, lisible: boolean): Promise<{ n: number }> {
  // Garde-fou : rien ne sort vers un vrai serveur, même si une route manquait.
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await simulerScryfall(context);
  const recherches = { n: 0 };
  await context.route(
    (url) => url.hostname === 'api.scryfall.com' && url.pathname === '/cards/search',
    (route) => {
      recherches.n += 1;
      return route.fulfill({
        status: 429,
        json: { object: 'error', status: 429, code: 'rate_limited', details: 'Fictif' },
        headers: {
          'retry-after': '40',
          // Une origine qui n'est pas celle de l'appli : le navigateur refuse la réponse,
          // comme il refuse une réponse sans en-têtes CORS.
          'access-control-allow-origin': lisible ? '*' : 'https://ailleurs.invalid',
        },
      });
    },
  );
  return recherches;
}

/** Ce que la page voit de cette réponse : son code, ou « aucune réponse » si le navigateur la refuse. */
const vuParLaPage = (page: Page) =>
  page.evaluate(() =>
    fetch('https://api.scryfall.com/cards/search?q=controle').then(
      (response) => String(response.status),
      () => 'aucune réponse',
    ),
  );

test('un 429 sans en-têtes CORS met les appels à l’arrêt : « Réessayer », le rechargement et un autre onglet n’envoient plus rien', async ({
  page,
  context,
}) => {
  const recherches = await simulerUn429(context, false);
  const galerie = new RegExp(EXTENSION.nom);

  await page.goto('./');
  await page.getByRole('link', { name: galerie }).click();
  await expect(page.getByRole('alert')).toContainText(MESSAGE);
  expect(recherches.n).toBe(1);

  // Le joueur insiste : le message revient aussitôt, et aucune recherche ne part.
  for (let essai = 0; essai < 3; essai++) {
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByRole('alert')).toContainText(MESSAGE);
  }
  expect(recherches.n).toBe(1);

  // La page est rechargée : l'arrêt est toujours là.
  await page.reload();
  await expect(page.getByRole('alert')).toContainText(MESSAGE);
  expect(recherches.n).toBe(1);

  // Un second onglet le respecte aussi.
  const onglet = await context.newPage();
  await onglet.goto('./#/extensions/aaa');
  await expect(onglet.getByRole('alert')).toContainText(MESSAGE);
  expect(recherches.n).toBe(1);

  // Contrôle du montage : pour la page, ce 429 est bien une panne de réseau sans code.
  expect(await vuParLaPage(page)).toBe('aucune réponse');
});

test('un 429 lisible rend la main tout de suite, sans nouvel essai automatique', async ({
  page,
  context,
}) => {
  const recherches = await simulerUn429(context, true);

  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  // Pas de « Chargement des cartes… » pendant toute la durée de l'arrêt.
  await expect(page.getByRole('alert')).toContainText(MESSAGE, { timeout: 5_000 });

  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('alert')).toContainText(MESSAGE);
  expect(recherches.n).toBe(1);
  expect(await vuParLaPage(page)).toBe('429');
});
