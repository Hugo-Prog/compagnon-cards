import { expect, type BrowserContext, type Page } from '@playwright/test';
import { EXTENSION_SCELLEE, simulerScryfall } from './scryfall-simule.ts';

/** Ce que partagent les tests de la barre de chargement, à la taille de texte habituelle et agrandie. */

const TOTAL = EXTENSION_SCELLEE.cartes;

/**
 * Le chargement de « Contrée Scellée » du début à la fin, sur un écran étroit : la grille ne
 * bouge pas d'un pixel, même quand la ligne de la barre passe d'une à deux lignes.
 *
 * `police` : la taille du texte que l'essai croit donner à la page. Elle est vérifiée, pour qu'un
 * réglage resté sans effet fasse échouer le test au lieu de le laisser passer à vide.
 */
export async function verifierGrilleImmobile(page: Page, context: BrowserContext, police: string) {
  // Garde-fou : rien ne sort vers un vrai serveur, même si une route manquait.
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await simulerScryfall(context, { cartesParPage: 15, delaiRechercheMs: 700 });
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  const tuiles = page.locator('.gallery__grid > li');
  await expect(tuiles).toHaveCount(15);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
    police,
  );
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('dialog', { name: `Chargement de ${EXTENSION_SCELLEE.nom}` }),
  ).toHaveCount(0);
  await expect(page.locator('.chargement-fin').getByRole('progressbar')).toBeVisible();
  // Le haut de la grille dans la page (la page peut avoir défilé pour montrer la fenêtre).
  const haut = () =>
    page.evaluate(
      () =>
        (document.querySelector('.gallery__grid')?.getBoundingClientRect().top ?? Number.NaN) +
        window.scrollY,
    );
  const debut = await haut();

  // Chaque moment du chargement : étape 1, étape 2, la fin, la barre effacée.
  const ligne = page.locator('.chargement-fin__ligne');
  await expect(ligne).toContainText('30 cartes reçues');
  expect(await haut()).toBe(debut);
  await expect(ligne).toContainText('En français');
  expect(await haut()).toBe(debut);
  await expect(ligne).toContainText('30 cartes reçues');
  expect(await haut()).toBe(debut);
  await expect(page.getByText('✓ Toutes les cartes sont là')).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByText(`${String(TOTAL)} cartes sur ${String(TOTAL)}`, { exact: true }),
  ).toBeVisible();
  expect(await haut()).toBe(debut);
  await expect(page.locator('.chargement-fin--gone')).toBeAttached();
  expect(await haut()).toBe(debut);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
}
