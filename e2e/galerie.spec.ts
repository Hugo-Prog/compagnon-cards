import { expect, test, type Page } from '@playwright/test';
import { boite, captures, ORDINATEUR } from './outils.ts';
import { EXTENSION, GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * La taille des cartes de la galerie : sur ordinateur, le cran 4 au départ et deux crans de
 * plus (24 et 30 rem), avec la grande image de Scryfall ; sur téléphone, rien ne change.
 */

/**
 * Le nombre de cartes de la première rangée de la galerie. On lit la mise en page (`offsetTop`),
 * pas la position à l'écran : les cartes arrivent avec une petite animation.
 */
const cartesParRangee = (page: Page) =>
  page.evaluate(() => {
    const tuiles = [...document.querySelectorAll<HTMLElement>('.gallery__grid > li')];
    const haut = tuiles[0]?.offsetTop;
    return tuiles.filter((t) => t.offsetTop === haut).length;
  });

const tailleGardee = (page: Page) =>
  page.evaluate(() => localStorage.getItem('compagnon-cards.taille-cartes'));

test.describe('sur ordinateur', () => {
  test.use(ORDINATEUR);

  test('galerie : cran 4 au départ, deux crans de plus, gardés d’une visite à l’autre', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 2560, height: 1300 });
    const images = await simulerScryfall(context);
    await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
    const grille = page.locator('.gallery__grid');
    const curseur = page.getByRole('slider', { name: 'Taille des cartes' });
    const plus = page.getByRole('button', { name: 'Cartes plus grandes' });
    const premiere = grille.locator('img').first();

    // Premier affichage : le cran 4 (cartes de 19 rem), sans rien garder tant que rien n'est choisi.
    await expect(grille).toHaveAttribute('data-zoom', '4');
    await expect(curseur).toHaveValue('4');
    await expect(curseur).toHaveAttribute('max', '6');
    expect(await tailleGardee(page)).toBeNull();
    expect(await cartesParRangee(page)).toBe(7);
    await expect(premiere).toHaveAttribute('src', /\/normal\//);
    expect(images.some((url) => url.includes('/large/'))).toBe(false);

    // Deux crans au-dessus : 5 puis 4 cartes par rangée, avec la grande image pour rester net.
    await plus.click();
    await expect(grille).toHaveAttribute('data-zoom', '5');
    expect(await cartesParRangee(page)).toBe(5);
    await expect(premiere).toHaveAttribute('src', /\/large\//);
    await plus.click();
    await expect(grille).toHaveAttribute('data-zoom', '6');
    expect(await cartesParRangee(page)).toBe(4);
    await expect(plus).toBeDisabled();
    expect((await boite(premiere)).width).toBeGreaterThanOrEqual(480);
    // L'image est celle de Scryfall, entière : ni recadrée, ni déformée, ni filtrée.
    const rendu = await premiere.evaluate((img: HTMLImageElement) => ({
      chargee: img.complete && img.naturalWidth > 0,
      proportions: img.clientWidth / img.clientHeight,
      ajustement: getComputedStyle(img).objectFit,
      filtre: getComputedStyle(img).filter,
    }));
    expect(rendu.chargee).toBe(true);
    expect(rendu.proportions).toBeCloseTo(488 / 680, 2);
    expect(rendu.ajustement).toBe('fill');
    expect(rendu.filtre).toBe('none');
    if (captures) await page.screenshot({ path: `${captures}/galerie-cran-6.png` });

    // Le réglage est gardé et relu à chaque visite : rechargement, puis retour par le menu.
    expect(await tailleGardee(page)).toBe('6');
    await page.reload();
    await expect(grille).toHaveAttribute('data-zoom', '6');
    await expect(curseur).toHaveValue('6');
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await expect(grille).toHaveAttribute('data-zoom', '6');

    // Sur une fenêtre étroite, le cran 6 s'affiche comme le cran 4, sans être oublié.
    await page.setViewportSize({ width: 412, height: 915 });
    await expect(grille).toHaveAttribute('data-zoom', '4');
    await expect(curseur).toHaveAttribute('max', '4');
    expect(await cartesParRangee(page)).toBe(1);
    expect(await tailleGardee(page)).toBe('6');
    await page.setViewportSize({ width: 2560, height: 1300 });
    await expect(grille).toHaveAttribute('data-zoom', '6');
  });

  test('galerie : sans la grande image, la normale prend sa place', async ({ page, context }) => {
    await simulerScryfall(context);
    // Le réseau refuse les grandes images, comme hors ligne (elles n'y sont pas gardées).
    await context.route('https://cards.scryfall.io/large/**', (route) => route.abort());
    await page.goto(`./#/extensions/${EXTENSION.code}`);
    const plus = page.getByRole('button', { name: 'Cartes plus grandes' });
    await plus.click();
    await plus.click();
    await expect(page.locator('.gallery__grid')).toHaveAttribute('data-zoom', '6');
    const tuiles = page.locator('.gallery__grid img');
    await expect(tuiles).toHaveCount(EXTENSION.cartes);
    for (const image of await tuiles.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveAttribute('src', /\/normal\//);
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth > 0))
        .toBe(true);
    }
  });
});

test('sur téléphone : cran 1 au départ, cran 4 au plus', async ({ page, context }) => {
  await simulerScryfall(context);

  // La galerie part du cran 1 (trois cartes par rangée) et s'arrête au cran 4.
  await page.goto(`./#/extensions/${EXTENSION.code}`);
  const grille = page.locator('.gallery__grid');
  const curseur = page.getByRole('slider', { name: 'Taille des cartes' });
  await expect(grille).toHaveAttribute('data-zoom', '1');
  await expect(curseur).toHaveAttribute('max', '4');
  expect(await cartesParRangee(page)).toBe(3);
  await expect(grille.locator('img').first()).toHaveAttribute('src', /\/small\//);
  expect(await tailleGardee(page)).toBeNull();
  // Un cran 6 choisi sur l'ordinateur et relu ici vaut le cran 4 : une carte par rangée.
  await page.evaluate(() => {
    localStorage.setItem('compagnon-cards.taille-cartes', '6');
  });
  await page.reload();
  await expect(grille).toHaveAttribute('data-zoom', '4');
  await expect(curseur).toHaveValue('4');
  await expect(page.getByRole('button', { name: 'Cartes plus grandes' })).toBeDisabled();
  expect(await cartesParRangee(page)).toBe(1);
  expect(await tailleGardee(page)).toBe('6');
});
