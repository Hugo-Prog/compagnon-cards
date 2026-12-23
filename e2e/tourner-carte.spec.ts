import { expect, test, type Page } from '@playwright/test';
import { boite, captures } from './outils.ts';
import { EXTENSION_CURIOSITES, imagesAffichees, simulerScryfall } from './scryfall-simule.ts';

/**
 * « Tourner la carte », dans la fiche d'une carte qui se lit couchée (carte d'art, carte
 * partagée, face avant d'une bataille) : toutes les cartes arrivent en portrait, le bouton les
 * tourne d'un quart de tour, un second appui les remet en portrait. L'image reste entière, et
 * la place qu'elle occupe suit : rien ne se chevauche, du plus petit téléphone au grand écran.
 */

// Sans animation, les mesures sont prises sur la carte arrivée ; l'animation a son propre test.
test.use({ reducedMotion: 'reduce' });

const fiche = (numero: number) =>
  `./#/extensions/${EXTENSION_CURIOSITES.code}/cartes/${String(numero)}`;
const image = (page: Page) => page.locator('.card-details__image img');
// Nom exact : « Retourner la carte » contient « tourner la carte ».
const tourner = (page: Page) => page.getByRole('button', { name: 'Tourner la carte', exact: true });

/** Vrai si les deux boîtes se touchent ou se recouvrent (à un demi-pixel près). */
function seChevauchent(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return (
    a.x < b.x + b.width - 0.5 &&
    b.x < a.x + a.width - 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    b.y < a.y + a.height - 0.5
  );
}

/** L'image telle qu'elle est rendue : entière, à ses proportions, sans filtre. */
const rendu = (page: Page) =>
  image(page).evaluate((img: HTMLImageElement) => ({
    proportions: img.clientWidth / img.clientHeight,
    ajustement: getComputedStyle(img).objectFit,
    filtre: getComputedStyle(img).filter,
    rotation: getComputedStyle(img).rotate,
    debordeCache: getComputedStyle(img.parentElement ?? img).overflow,
  }));

test('carte d’art : en portrait à l’arrivée, tournée d’un quart de tour, puis remise', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(1));
  await expect(image(page)).toBeVisible();
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);

  // À l'arrivée : en portrait, le bouton relâché, pas de « Retourner la carte ».
  const portrait = await boite(image(page));
  expect(portrait.width / portrait.height).toBeCloseTo(488 / 680, 2);
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Retourner la carte' })).toHaveCount(0);
  expect((await rendu(page)).rotation).toBe('none');
  if (captures) await page.screenshot({ path: `${captures}/tourner-portrait.png` });

  // Tournée : la même image, couchée, entière et à ses proportions, dans la largeur de l'écran.
  await tourner(page).click();
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'true');
  const couchee = await boite(image(page));
  expect(couchee.width / couchee.height).toBeCloseTo(680 / 488, 2);
  const largeur = page.viewportSize()?.width ?? 0;
  expect(couchee.gauche).toBeGreaterThanOrEqual(0);
  expect(couchee.droite).toBeLessThanOrEqual(largeur);
  const tournee = await rendu(page);
  expect(tournee.rotation).toBe('90deg');
  expect(tournee.proportions).toBeCloseTo(488 / 680, 2);
  expect(tournee.ajustement).toBe('fill');
  expect(tournee.filtre).toBe('none');
  expect(tournee.debordeCache).toBe('visible');
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);
  // Le bouton et le texte suivent sous la carte couchée, sans la toucher.
  expect(seChevauchent(couchee, await boite(tourner(page)))).toBe(false);
  expect(seChevauchent(couchee, await boite(page.locator('.card-details__text')))).toBe(false);
  if (captures) await page.screenshot({ path: `${captures}/tourner-couchee.png` });

  // Un second appui la remet en portrait, à la même place qu'à l'arrivée.
  await tourner(page).click();
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await boite(image(page))).toEqual(portrait);

  // Tournée, puis carte suivante : elle arrive en portrait, bouton relâché ; la précédente aussi.
  await tourner(page).click();
  await page.getByRole('link', { name: /Ash Harbor/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/^Ash Harbor\b/);
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'false');
  const suivante = await boite(image(page));
  expect(suivante.width / suivante.height).toBeCloseTo(488 / 680, 2);
  await page.getByRole('link', { name: /Mist Ponies/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/^Mist Ponies\b/);
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'false');
});

test('bataille : « Retourner la carte » et « Tourner la carte », l’un sous l’autre', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(3));
  const retourner = page.getByRole('button', { name: 'Retourner la carte' });
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  await expect(retourner).toBeVisible();
  await expect(tourner(page)).toBeVisible();

  // Les deux boutons ont le même style, et ni l'un ni l'autre ne touche la carte ou son voisin.
  const style = (bouton: typeof retourner) =>
    bouton.evaluate((b) => {
      const s = getComputedStyle(b);
      return [s.font, s.padding, s.borderRadius, s.backgroundColor, s.color, s.minHeight];
    });
  expect(await style(tourner(page))).toEqual(await style(retourner));
  for (const etat of ['portrait', 'couchée']) {
    const carte = await boite(image(page));
    const boutons = [await boite(retourner), await boite(tourner(page))] as const;
    expect(seChevauchent(carte, boutons[0]), etat).toBe(false);
    expect(seChevauchent(carte, boutons[1]), etat).toBe(false);
    expect(seChevauchent(boutons[0], boutons[1]), etat).toBe(false);
    if (etat === 'portrait') await tourner(page).click();
  }
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'true');
  expect((await rendu(page)).rotation).toBe('90deg');
  if (captures) await page.screenshot({ path: `${captures}/tourner-bataille.png` });

  // Le verso est en portrait : il arrive en portrait, et ne se tourne pas.
  await retourner.click();
  await expect(image(page)).toHaveAttribute('src', /cur-302\.webp/);
  await expect(tourner(page)).toHaveCount(0);
  const verso = await boite(image(page));
  expect(verso.width / verso.height).toBeCloseTo(488 / 680, 2);
  expect((await rendu(page)).rotation).toBe('none');

  // De retour au recto : en portrait, le bouton relâché.
  await retourner.click();
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  await expect(tourner(page)).toHaveAttribute('aria-pressed', 'false');
});

test('bataille tournée puis retournée : le verso arrive droit, sans se redresser à vue', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Animations actives : c'est la transition du quart de tour qui pouvait rejouer sur le verso.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(fiche(3));
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  expect((await rendu(page)).rotation).toBe('none');
  await tourner(page).click();
  await expect.poll(async () => (await rendu(page)).rotation).toBe('90deg');
  await expect
    .poll(() => image(page).evaluate((img) => img.getAnimations().length), {
      message: 'le quart de tour du recto est fini',
    })
    .toBe(0);

  // L'appui et la mesure se font dans la page, sans aller-retour : l'image est lue telle que le
  // verso arrive, avant la fin d'une transition d'un quart de seconde.
  const arrivee = await page.evaluate(async () => {
    const retourner = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Retourner la carte',
    );
    retourner?.click();
    await new Promise((suite) => setTimeout(suite, 0));
    const img = document.querySelector('.card-details__image img');
    if (!img) return undefined;
    return {
      src: img.getAttribute('src') ?? '',
      rotation: getComputedStyle(img).rotate,
      animations: img.getAnimations().length,
    };
  });
  expect(arrivee?.src).toMatch(/cur-302\.webp/);
  expect(arrivee?.rotation).toBe('none');
  expect(arrivee?.animations).toBe(0);
  const verso = await boite(image(page));
  expect(verso.width / verso.height).toBeCloseTo(488 / 680, 2);
  await expect(tourner(page)).toHaveCount(0);

  // Sur une même face, le quart de tour reste animé.
  await page.getByRole('button', { name: 'Retourner la carte' }).click();
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  expect((await rendu(page)).rotation).toBe('none');
  const enCours = await page.evaluate(async () => {
    const bouton = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Tourner la carte',
    );
    bouton?.click();
    await new Promise((suite) => setTimeout(suite, 0));
    const img = document.querySelector('.card-details__image img');
    // La lecture du style lance la transition ; elle est alors en cours.
    return img ? [getComputedStyle(img).rotate, img.getAnimations().length] : undefined;
  });
  expect(enCours?.[1]).toBe(1);
  await expect.poll(async () => (await rendu(page)).rotation).toBe('90deg');
});

test('carte partagée : elle se tourne aussi ; une carte en portrait n’a pas le bouton', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(4));
  await expect(page.getByRole('heading', { level: 3, name: 'Mist' })).toBeVisible();
  await tourner(page).click();
  expect((await rendu(page)).rotation).toBe('90deg');
  await expect(page.getByRole('button', { name: 'Retourner la carte' })).toHaveCount(0);

  await page.goto('./#/extensions/bbb/cartes/1');
  await expect(image(page)).toBeVisible();
  await expect(tourner(page)).toHaveCount(0);
});

test('carte couchée : rien ne se chevauche ni ne déborde, de 320 à 2560 px', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // La bataille : les deux boutons sous la carte. Tournée une fois, elle le reste quand la
  // fenêtre change de taille.
  await page.goto(fiche(3));
  await expect(image(page)).toBeVisible();
  await tourner(page).click();
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [2560, 1300],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(tourner(page)).toHaveAttribute('aria-pressed', 'true');

    const etape = `à ${String(width)} px`;
    const carte = await boite(image(page));
    expect(carte.width / carte.height, etape).toBeCloseTo(680 / 488, 2);
    expect(carte.gauche, etape).toBeGreaterThanOrEqual(0);
    expect(carte.droite, etape).toBeLessThanOrEqual(width);
    // Jamais plus grande que l'image servie (680 px de long), jamais minuscule.
    expect(carte.width, etape).toBeLessThanOrEqual(680.5);
    expect(carte.width, etape).toBeGreaterThanOrEqual(Math.min(width - 64, 400));
    const autres = [
      page.getByRole('button', { name: 'Retourner la carte' }),
      tourner(page),
      page.locator('.card-details__text'),
      page.getByRole('link', { name: '← Galerie' }),
    ];
    for (const autre of autres) {
      expect(seChevauchent(carte, await boite(autre)), etape).toBe(false);
    }
    // Pas de défilement horizontal de la page.
    const deborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(deborde, etape).toBeLessThanOrEqual(0);
  }
});

test('animation : le quart de tour se voit, sauf si les animations sont réduites', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const transition = () =>
    image(page).evaluate((img) => {
      const s = getComputedStyle(img);
      return { propriete: s.transitionProperty, duree: s.transitionDuration };
    });

  // Animations réduites par le système : aucune transition, même la carte une fois tournée.
  await page.goto(fiche(1));
  await expect(image(page)).toBeVisible();
  expect((await transition()).duree).toBe('0s');
  await tourner(page).click();
  expect((await rendu(page)).rotation).toBe('90deg');
  expect((await transition()).duree).toBe('0s');

  // Animations acceptées : après un appui sur « Tourner la carte », la rotation, et elle
  // seule, dure un quart de seconde.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await transition()).toEqual({ propriete: 'rotate', duree: '0.25s' });
  // Le réglage « Animations réduites » de l'appli la coupe aussi.
  const reglage = (valeur: string | null) =>
    page.evaluate((v) => {
      if (v === null) document.documentElement.removeAttribute('data-motion');
      else document.documentElement.setAttribute('data-motion', v);
    }, valeur);
  const avant = await page.evaluate(() => document.documentElement.getAttribute('data-motion'));
  await reglage('reduites');
  expect((await transition()).duree).toBe('0s');
  await reglage(avant);
  expect((await transition()).duree).toBe('0.25s');
  // Remise en portrait, puis tournée de nouveau : la carte finit bien son quart de tour.
  const proportions = async () => {
    const b = await boite(image(page));
    return Math.round((b.width / b.height) * 100);
  };
  await tourner(page).click();
  await expect.poll(async () => (await rendu(page)).rotation).toBe('none');
  await expect.poll(proportions).toBe(Math.round((488 / 680) * 100));
  await tourner(page).click();
  await expect.poll(async () => (await rendu(page)).rotation).toBe('90deg');
  await expect.poll(proportions).toBe(Math.round((680 / 488) * 100));

  // Une carte qui arrive n'a pas encore de transition : elle n'est posée qu'au premier appui.
  await page.goto(fiche(4));
  await expect(image(page)).toBeVisible();
  expect((await transition()).duree).toBe('0s');
});
