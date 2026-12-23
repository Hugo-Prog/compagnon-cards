import { expect, test, type Page } from '@playwright/test';
import { ORDINATEUR } from './outils.ts';
import {
  attendreLAppui,
  carteRevelee,
  ouvrirJusquALaPile,
  revelation,
} from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * Les appuis pendant la révélation : la carte retournée arrive là où l'on vient d'appuyer. Un
 * double clic, un double toucher ou une touche maintenue ne doit passer aucune carte sans
 * qu'elle ait été vue ; et un appui tout au bord de la carte compte quand même.
 */

const position = (page: Page, n: number) =>
  revelation(page).getByText(new RegExp(`^Carte ${String(n)} sur \\d+$`));

/** Rien ne bouge plus : la carte n est posée, et c'est toujours elle après un moment. */
async function resteSurLaCarte(page: Page, n: number) {
  await expect(position(page, n)).toBeVisible();
  await attendreLAppui(page);
  await page.waitForTimeout(300);
  await expect(position(page, n)).toBeVisible();
}

test('Révélation, téléphone : un double toucher sur la pile montre bien la première carte', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const pile = await ouvrirJusquALaPile(page);
  const boite = await pile.boundingBox();
  if (!boite) throw new Error('pile absente');
  const [x, y] = [boite.x + boite.width / 2, boite.y + boite.height / 2];
  // Deux touchers rapprochés : le second tombe sur la carte, arrivée à la place de la pile.
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(x, y);
  await resteSurLaCarte(page, 1);
  // Ensuite, un toucher retourne la suivante, et un double toucher une seule carte.
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(x, y);
  await resteSurLaCarte(page, 2);
});

test.describe('Révélation, ordinateur (1440 × 900)', () => {
  test.use(ORDINATEUR);

  test('un double clic ne passe aucune carte, sur la pile comme sur la carte', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    const pile = await ouvrirJusquALaPile(page);
    await pile.dblclick();
    await resteSurLaCarte(page, 1);
    await carteRevelee(page).dblclick();
    await resteSurLaCarte(page, 2);
    // La pile des cartes restantes, à côté de la carte : pareil.
    await revelation(page)
      .getByRole('button', { name: /restantes : retourner la suivante$/ })
      .dblclick();
    await resteSurLaCarte(page, 3);
  });

  test('Entrée maintenue ne retourne pas les cartes à la chaîne', async ({ page, context }) => {
    await simulerScryfall(context);
    const pile = await ouvrirJusquALaPile(page);
    await expect(pile).toBeFocused();
    // Un appui, puis la répétition automatique de la touche tant qu'elle reste enfoncée.
    await page.keyboard.down('Enter');
    await expect(position(page, 1)).toBeVisible();
    await attendreLAppui(page);
    for (let i = 0; i < 5; i += 1) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await resteSurLaCarte(page, 1);
    // Un nouvel appui retourne la suivante.
    await page.keyboard.press('Enter');
    await resteSurLaCarte(page, 2);
  });

  test('un clic tout au bord de la carte ou de la pile restante compte', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    const pile = await ouvrirJusquALaPile(page);
    await pile.click();
    await attendreLAppui(page);
    /** Un clic lent (bouton enfoncé un instant), à 2 px à l'intérieur d'un bord. */
    const cliquerAuBord = async (boite: { x: number; y: number; height: number }, dx: number) => {
      await page.mouse.move(boite.x + dx, boite.y + boite.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(150);
      await page.mouse.up();
    };
    // Le bouton ne rétrécit pas sous le pointeur : sa boîte est la même, bouton enfoncé.
    const carte = await carteRevelee(page).boundingBox();
    if (!carte) throw new Error('carte absente');
    await page.mouse.move(carte.x + 2, carte.y + carte.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    expect(await carteRevelee(page).boundingBox()).toEqual(carte);
    await page.mouse.up();
    await expect(position(page, 2)).toBeVisible();
    await attendreLAppui(page);
    await cliquerAuBord({ ...carte, x: carte.x + carte.width }, -2);
    await expect(position(page, 3)).toBeVisible();
    // La pile restante : son bord droit (ses cartes du dessous dépassent à gauche).
    await attendreLAppui(page);
    const reste = await revelation(page).locator('.revelation__reste').boundingBox();
    if (!reste) throw new Error('pile restante absente');
    await cliquerAuBord({ ...reste, x: reste.x + reste.width }, -2);
    await expect(position(page, 4)).toBeVisible();
  });
});
