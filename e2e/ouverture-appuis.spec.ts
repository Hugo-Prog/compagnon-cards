import { expect, test, type Locator, type Page } from '@playwright/test';
import { ORDINATEUR } from './outils.ts';
import {
  attendreLAppui,
  attendreLaPile,
  attendreLeResume,
  carteRevelee,
  ouvrirJusquALaPile,
  ouvrirLeBooster,
  revelation,
} from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * Les appuis pendant la révélation : la carte retournée arrive là où l'on vient d'appuyer. Un
 * double clic, un double toucher ou une touche maintenue ne doit passer aucune carte sans
 * qu'elle ait été vue ; et un appui tout au bord de la carte compte quand même. Le résumé du
 * booster arrive lui aussi sous le doigt : le second appui n'y ouvre la fiche d'aucune carte.
 * « Tout dévoiler », lui, n'est jamais à la place de la carte : il répond pendant qu'elle se
 * retourne.
 */

const position = (page: Page, n: number) =>
  revelation(page).getByText(new RegExp(`^Carte ${String(n)} sur \\d+$`));
const toutDevoiler = (page: Page) => page.getByRole('button', { name: /^Tout dévoiler/ });
const titreDuResume = (page: Page) =>
  page.getByRole('heading', { name: /^Les \d+ cartes du booster$/ });

/** Deux touchers au même endroit, à `ecart` ms l'un de l'autre. */
async function doubleToucher(page: Page, x: number, y: number, ecart: number) {
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(ecart);
  await page.touchscreen.tap(x, y);
}

/** Le milieu d'un bouton, là où il est à l'écran. */
async function milieu(bouton: Locator): Promise<[number, number]> {
  const boite = await bouton.boundingBox();
  if (!boite) throw new Error('bouton absent');
  return [boite.x + boite.width / 2, boite.y + boite.height / 2];
}

/**
 * Le résumé est arrivé et il est seul à l'écran : le second appui, tombé sur une de ses cartes,
 * n'a ouvert aucune fiche, et l'on n'est passé ni au booster suivant ni à la révélation.
 */
async function resumeSeul(page: Page, ou: string) {
  await expect(titreDuResume(page), `${ou} : le résumé est là`).toBeVisible();
  await attendreLeResume(page);
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog'), `${ou} : aucune fiche ouverte`).toHaveCount(0);
  await expect(titreDuResume(page), `${ou} : le résumé est toujours là`).toBeVisible();
}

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

/**
 * Ouvre le premier booster, va jusqu'à sa dernière carte et rend un point de cette carte où le
 * résumé posera une des siennes. Les cartes du résumé arrivent en cascade : une carte de la
 * deuxième rangée ou d'après n'a pas encore bougé une demi-seconde après l'arrivée du résumé,
 * et attend, réduite (40 %), 1,5 rem sous sa place. C'est là qu'un second appui la trouve.
 */
async function surLaDerniereCarteEtSurLeResume(page: Page): Promise<[number, number]> {
  const pile = await ouvrirJusquALaPile(page);
  await pile.click();
  // Le résumé d'abord, pour savoir où il pose ses cartes ; puis les cartes une à une.
  await page.getByRole('button', { name: 'Résumé', exact: true }).click();
  await attendreLeResume(page);
  const places = await page.locator('.resume__grille').evaluate(async (grille) => {
    // La cascade est finie (les effets de rareté, eux, tournent sans fin).
    await Promise.all(
      grille
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished),
    );
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return [...grille.querySelectorAll('.resume__image')].map((image) => {
      const r = image.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 + 1.5 * rem, visible: r.bottom > 0 };
    });
  });
  await page.getByRole('button', { name: 'Revoir une à une' }).click();
  for (;;) {
    await attendreLAppui(page);
    if ((await revelation(page).locator('.revelation__reste').count()) === 0) break;
    await carteRevelee(page).click();
  }
  const carte = await carteRevelee(page).boundingBox();
  if (!carte) throw new Error('carte absente');
  // La dernière carte du résumé (elle attend le plus longtemps) qui tombe dans la carte révélée.
  const place = places
    .slice(5)
    .reverse()
    .find(
      (p) =>
        p.x > carte.x + 4 &&
        p.x < carte.x + carte.width - 4 &&
        p.y > carte.y + 4 &&
        p.y < carte.y + carte.height - 4,
    );
  if (!place) throw new Error('aucune carte du résumé à la place de la dernière carte');
  return [place.x, place.y];
}

test('Révélation, téléphone : « Tout dévoiler » répond pendant que la carte se retourne', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const pile = await ouvrirJusquALaPile(page);
  await pile.click();
  await attendreLAppui(page);
  // Un toucher de la carte puis, 100 ms après, « Tout dévoiler » : la carte suivante se retourne
  // encore (0,72 s), le bouton n'est pas à sa place, et l'appui n'est pas perdu.
  const [x, y] = await milieu(carteRevelee(page));
  const [bx, by] = await milieu(toutDevoiler(page));
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(100);
  await page.touchscreen.tap(bx, by);
  await resumeSeul(page, 'après une carte');
});

test('Résumé, téléphone : un double toucher sur la dernière carte n’ouvre aucune fiche', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const [x, y] = await surLaDerniereCarteEtSurLeResume(page);
  await doubleToucher(page, x, y, 120);
  await resumeSeul(page, 'dernière carte');
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
});

for (const [width, height] of [
  [844, 390],
  [568, 320],
] as const) {
  test.describe(`Résumé, téléphone couché (${String(width)} × ${String(height)})`, () => {
    test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });

    test('un double toucher sur « Tout dévoiler » n’ouvre aucune fiche', async ({
      page,
      context,
    }) => {
      await simulerScryfall(context);
      await ouvrirJusquALaPile(page);
      // Sous la pile : un booster par écart entre les deux touchers.
      for (const [i, ecart] of [120, 300].entries()) {
        await attendreLaPile(page);
        const [x, y] = await milieu(toutDevoiler(page));
        await doubleToucher(page, x, y, ecart);
        const ou = `sous la pile, ${String(ecart)} ms`;
        await resumeSeul(page, ou);
        await expect(
          page.getByRole('heading', { name: `Booster ${String(i + 1)} sur 6` }),
        ).toBeVisible();
        await page
          .getByRole('button', { name: `Booster ${String(i + 2)} sur 6`, exact: true })
          .click();
        await ouvrirLeBooster(page);
      }
      // Sous la carte révélée.
      await page
        .getByRole('button', { name: /cartes face cachée : retourner la première/ })
        .click();
      await attendreLAppui(page);
      const [x, y] = await milieu(toutDevoiler(page));
      await doubleToucher(page, x, y, 120);
      await resumeSeul(page, 'sous la carte');
    });
  });
}

test.describe('Révélation, ordinateur (1440 × 900)', () => {
  test.use(ORDINATEUR);

  test('un double clic sur la dernière carte n’ouvre aucune fiche', async ({ page, context }) => {
    await simulerScryfall(context);
    const [x, y] = await surLaDerniereCarteEtSurLeResume(page);
    // Deux clics à 250 ms : le second tombe sur le résumé, arrivé à la place de la carte.
    await page.mouse.click(x, y);
    await page.waitForTimeout(250);
    await page.mouse.click(x, y);
    await resumeSeul(page, 'dernière carte');
  });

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
