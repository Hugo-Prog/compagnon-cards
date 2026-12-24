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
    await expect(premiere).toHaveAttribute('src', /\/grid\//);
    expect(images.some((url) => url.includes('/display/'))).toBe(false);

    // Deux crans au-dessus : 5 puis 4 cartes par rangée, avec la grande image pour rester net.
    await plus.click();
    await expect(grille).toHaveAttribute('data-zoom', '5');
    expect(await cartesParRangee(page)).toBe(5);
    await expect(premiere).toHaveAttribute('src', /\/display\//);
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

  test('galerie : « + » s’arrête au dernier cran qui change le nombre de cartes par rangée', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
    const grille = page.locator('.gallery__grid');
    const curseur = page.getByRole('slider', { name: 'Taille des cartes' });
    const plus = page.getByRole('button', { name: 'Cartes plus grandes' });
    const moins = page.getByRole('button', { name: 'Cartes plus petites' });

    // 1440 px : 3 cartes au cran 4, 2 au cran 5 ; le cran 6 en rangerait 2 aussi, il n'est
    // pas proposé (« + » ne fait jamais avancer le curseur sans effet).
    await expect(grille).toHaveAttribute('data-zoom', '4');
    await expect(curseur).toHaveAttribute('max', '5');
    expect(await cartesParRangee(page)).toBe(3);
    await plus.click();
    await expect(grille).toHaveAttribute('data-zoom', '5');
    expect(await cartesParRangee(page)).toBe(2);
    await expect(plus).toBeDisabled();

    // 1920 px : les trois crans se distinguent (5, 4 et 3 cartes), le cran 6 est là.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(curseur).toHaveAttribute('max', '6');
    expect(await cartesParRangee(page)).toBe(4);
    await plus.click();
    await expect(grille).toHaveAttribute('data-zoom', '6');
    expect(await cartesParRangee(page)).toBe(3);
    await expect(plus).toBeDisabled();
    expect(await tailleGardee(page)).toBe('6');

    // De retour à 1440 px, le cran 6 gardé s'affiche comme le cran 5, sans être oublié.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(grille).toHaveAttribute('data-zoom', '5');
    await expect(curseur).toHaveValue('5');
    expect(await cartesParRangee(page)).toBe(2);
    expect(await tailleGardee(page)).toBe('6');

    // 1024 px : 2 cartes au cran 4, une seule au cran 5 ; chaque appui sur « − » ou « + »
    // change le nombre de cartes par rangée.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(curseur).toHaveAttribute('max', '5');
    const rangees = [await cartesParRangee(page)];
    while (await moins.isEnabled()) {
      await moins.click();
      rangees.push(await cartesParRangee(page));
    }
    expect(rangees[0]).toBe(1);
    expect(rangees.length).toBeGreaterThan(3);
    for (let i = 1; i < rangees.length; i += 1) {
      expect(rangees[i]).toBeGreaterThan(rangees[i - 1] ?? 0);
    }
    rangees.pop();
    while (await plus.isEnabled()) {
      await plus.click();
      expect(await cartesParRangee(page)).toBe(rangees.pop());
    }
    expect(rangees).toEqual([]);
    await expect(grille).toHaveAttribute('data-zoom', '5');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test('galerie parcourue en grand, puis hors ligne : les grandes images du cache s’affichent', async ({
    page,
    context,
  }) => {
    const servies = await simulerScryfall(context);
    // Le service worker s'installe, puis prend la main au rechargement : il garde les images vues.
    await page.goto('./');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await page.evaluate(() => {
      localStorage.setItem('compagnon-cards.taille-cartes', '5');
    });

    // En ligne, au cran 5 : seule la grande image de chaque carte est chargée (et gardée).
    await page.goto(`./#/extensions/${EXTENSION.code}`);
    await page.reload();
    const grille = page.locator('.gallery__grid');
    await expect(grille).toHaveAttribute('data-zoom', '5');
    const tuiles = grille.locator('img');
    await expect(tuiles).toHaveCount(EXTENSION.cartes);
    // Les cartes s'affichent dès la première page : on attend la liste définitive (le compte
    // « sur » ne paraît qu'à la fin) avant de regarder les images une à une, la première
    // changeant d'image quand sa version française arrive.
    await expect(page.getByText(`${String(EXTENSION.cartes)} cartes sur`)).toBeVisible();
    const toutesChargees = async () => {
      for (const image of await tuiles.all()) {
        await image.scrollIntoViewIfNeeded();
        await expect
          .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth > 0))
          .toBe(true);
      }
    };
    await toutesChargees();
    for (const image of await tuiles.all()) {
      await expect(image).toHaveAttribute('src', /\/display\//);
    }
    expect(servies.some((url) => url.includes('/display/'))).toBe(true);
    expect(servies.some((url) => url.includes('/grid/'))).toBe(false);

    // Plus de réseau du tout. L'extension n'est pas « gardée hors ligne » : seules les grandes
    // images, vues tout à l'heure, sont en cache.
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.route(/scryfall/, (route) => route.abort('internetdisconnected'));
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(`${String(EXTENSION.cartes)} cartes sur`)).toBeVisible();
    await expect(tuiles).toHaveCount(EXTENSION.cartes);
    // Hors ligne, la galerie demande d'abord la normale, qui manque : la grande prend sa place.
    await toutesChargees();
    for (const image of await tuiles.all()) {
      await expect(image).toHaveAttribute('src', /\/display\//);
    }
    if (captures) await page.screenshot({ path: `${captures}/galerie-hors-ligne-cran-5.png` });

    // Aux crans serrés aussi (la petite image manque) : aucune image cassée.
    await page.getByRole('slider', { name: 'Taille des cartes' }).fill('1');
    await expect(grille).toHaveAttribute('data-zoom', '1');
    await toutesChargees();
  });

  test('galerie : sans la grande image, la normale prend sa place', async ({ page, context }) => {
    await simulerScryfall(context);
    // Le réseau refuse les grandes images, comme hors ligne (elles n'y sont pas gardées).
    await context.route('https://cards.scryfall.io/display/**', (route) => route.abort());
    await page.goto(`./#/extensions/${EXTENSION.code}`);
    const plus = page.getByRole('button', { name: 'Cartes plus grandes' });
    await plus.click();
    // À 1440 px, le cran 5 est le dernier : la grande image y est demandée.
    await expect(plus).toBeDisabled();
    await expect(page.locator('.gallery__grid')).toHaveAttribute('data-zoom', '5');
    const tuiles = page.locator('.gallery__grid img');
    await expect(tuiles).toHaveCount(EXTENSION.cartes);
    // Les cartes s'affichent dès la première page : on attend la liste définitive (le compte
    // « sur » ne paraît qu'à la fin), sans quoi les tuiles anglaises seraient remplacées par
    // leurs jumelles françaises pendant qu'on les regarde une à une.
    await expect(page.getByText(`${String(EXTENSION.cartes)} cartes sur`)).toBeVisible();
    for (const image of await tuiles.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveAttribute('src', /\/grid\//);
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
  await expect(grille.locator('img').first()).toHaveAttribute('src', /\/thumb\//);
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
