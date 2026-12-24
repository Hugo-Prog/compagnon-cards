import { expect, test, type Page } from '@playwright/test';
import { boite, captures } from './outils.ts';
import { EXTENSION_CURIOSITES, imagesAffichees, simulerScryfall } from './scryfall-simule.ts';

/**
 * Tourner la carte dans sa fiche : « Tourner à gauche », « Tourner à droite » et « Rétablir »,
 * pour une carte qui ne se lit pas droite (carte d'art, carte partagée, plan, face avant d'une
 * bataille, carte « flip »). Toutes les cartes arrivent droites ; chaque appui ajoute un quart
 * de tour, jusqu'à la carte à l'envers. L'image reste entière, et la place qu'elle occupe suit :
 * rien ne se chevauche, du plus petit téléphone au grand écran.
 */

// Sans animation, les mesures sont prises sur la carte arrivée ; l'animation a ses propres tests.
test.use({ reducedMotion: 'reduce' });

/** Les cartes de « Curiosités des Brumes », par leur numéro. */
const CARTE = { art: 1, bataille: 3, partagee: 4, plan: 5, flip: 6, suite: 7 };
const PORTRAIT = 488 / 680;
const COUCHEE = 680 / 488;

const fiche = (numero: number) =>
  `./#/extensions/${EXTENSION_CURIOSITES.code}/cartes/${String(numero)}`;
const image = (page: Page) => page.locator('.card-details__image img');
const cadre = (page: Page) => page.locator('.card-details__cadre');
const gauche = (page: Page) => page.getByRole('button', { name: 'Tourner à gauche', exact: true });
const droite = (page: Page) => page.getByRole('button', { name: 'Tourner à droite', exact: true });
const retablir = (page: Page) => page.getByRole('button', { name: 'Rétablir', exact: true });
const retourner = (page: Page) => page.getByRole('button', { name: 'Retourner la carte' });
/** La position dite à un lecteur d'écran. */
const position = (page: Page) => page.locator('.card-details__image [role="status"]');

interface Boite {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Vrai si les deux boîtes se touchent ou se recouvrent (à un demi-pixel près). */
function seChevauchent(a: Boite, b: Boite) {
  return (
    a.x < b.x + b.width - 0.5 &&
    b.x < a.x + a.width - 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    b.y < a.y + a.height - 0.5
  );
}

/** L'image telle qu'elle est rendue : entière, à ses proportions, sans filtre. */
const rendu = (page: Page) =>
  image(page).evaluate((img: HTMLImageElement) => {
    const style = getComputedStyle(img);
    return {
      proportions: img.clientWidth / img.clientHeight,
      ajustement: style.objectFit,
      filtre: style.filter,
      opacite: style.opacity,
      rotation: style.rotate,
      debordeCache: getComputedStyle(img.parentElement ?? img).overflow,
    };
  });

/** L'angle de l'image en degrés, tel que le navigateur le dessine (0 pour une carte droite). */
const angle = async (page: Page) => {
  const rotation = (await rendu(page)).rotation;
  return rotation === 'none' ? 0 : Number.parseFloat(rotation);
};

/**
 * L'image tournée est entière et à sa place : elle remplit exactement son cadre (qui lui
 * réserve sa place, couchée ou en portrait), à ses proportions, dans la largeur de l'écran.
 */
async function verifierImage(page: Page, proportions: number, etape: string) {
  const carte = await boite(image(page));
  const place = await boite(cadre(page));
  expect(carte.width / carte.height, etape).toBeCloseTo(proportions, 2);
  for (const cote of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(carte[cote] - place[cote]), `${etape} : ${cote} du cadre`).toBeLessThan(1);
  }
  expect(carte.gauche, etape).toBeGreaterThanOrEqual(0);
  expect(carte.droite, etape).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  const dessin = await rendu(page);
  expect(dessin.proportions, etape).toBeCloseTo(PORTRAIT, 2);
  expect(dessin.ajustement, etape).toBe('fill');
  expect(dessin.filtre, etape).toBe('none');
  expect(dessin.opacite, etape).toBe('1');
  expect(dessin.debordeCache, etape).toBe('visible');
  return carte;
}

/** Pas de défilement horizontal de la page. */
const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('carte d’art : droite à l’arrivée, quatre positions, « Rétablir »', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(CARTE.art));
  await expect(image(page)).toBeVisible();
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);

  // À l'arrivée : droite, trois boutons, « Rétablir » éteint, pas de « Retourner la carte ».
  const arrivee = await verifierImage(page, PORTRAIT, 'à l’arrivée');
  expect((await rendu(page)).rotation).toBe('none');
  await expect(page.getByRole('group', { name: 'Tourner la carte' })).toBeVisible();
  await expect(gauche(page)).toBeEnabled();
  await expect(droite(page)).toBeEnabled();
  await expect(retablir(page)).toBeDisabled();
  await expect(retourner(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tourner la carte' })).toHaveCount(0);
  await expect(position(page)).toHaveText('');
  if (captures) await page.screenshot({ path: `${captures}/tourner-arrivee.png` });

  // Un quart de tour à droite : la même image, couchée, entière et à ses proportions.
  await droite(page).click();
  await expect(position(page)).toHaveText('Carte couchée vers la droite');
  expect((await rendu(page)).rotation).toBe('90deg');
  const couchee = await verifierImage(page, COUCHEE, 'couchée vers la droite');
  await expect(retablir(page)).toBeEnabled();
  expect(await imagesAffichees(page, '.card-details__image img')).toEqual([true]);
  // Les boutons et le texte suivent sous la carte couchée, sans la toucher.
  for (const autre of [gauche(page), droite(page), retablir(page)]) {
    expect(seChevauchent(couchee, await boite(autre))).toBe(false);
  }
  expect(seChevauchent(couchee, await boite(page.locator('.card-details__text')))).toBe(false);
  if (captures) await page.screenshot({ path: `${captures}/tourner-couchee.png` });

  // Un deuxième : à l'envers, à la place exacte qu'elle avait à l'arrivée.
  await droite(page).click();
  await expect(position(page)).toHaveText('Carte à l’envers');
  expect((await rendu(page)).rotation).toBe('180deg');
  expect(await verifierImage(page, PORTRAIT, 'à l’envers')).toEqual(arrivee);
  await expect(retablir(page)).toBeEnabled();
  if (captures) await page.screenshot({ path: `${captures}/tourner-envers.png` });

  // Un troisième : couchée de l'autre côté. Un quatrième : droite, plus rien à rétablir.
  await droite(page).click();
  await expect(position(page)).toHaveText('Carte couchée vers la gauche');
  expect((await rendu(page)).rotation).toBe('270deg');
  expect(await verifierImage(page, COUCHEE, 'couchée vers la gauche')).toEqual(couchee);
  await droite(page).click();
  await expect(position(page)).toHaveText('Carte droite');
  expect((await rendu(page)).rotation).toBe('360deg');
  expect(await verifierImage(page, PORTRAIT, 'après un tour complet')).toEqual(arrivee);
  await expect(retablir(page)).toBeDisabled();

  // À gauche : un quart de tour dans l'autre sens, depuis là où elle est.
  await gauche(page).click();
  await expect(position(page)).toHaveText('Carte couchée vers la gauche');
  expect((await rendu(page)).rotation).toBe('270deg');
  await gauche(page).click();
  await gauche(page).click();
  await expect(position(page)).toHaveText('Carte couchée vers la droite');
  expect((await rendu(page)).rotation).toBe('90deg');

  // « Rétablir » : droite, à la même place qu'à l'arrivée, et le bouton s'éteint.
  await retablir(page).click();
  await expect(position(page)).toHaveText('Carte droite');
  expect(await angle(page)).toBe(0);
  expect(await verifierImage(page, PORTRAIT, 'rétablie')).toEqual(arrivee);
  await expect(retablir(page)).toBeDisabled();
  expect(await debordement(page)).toBeLessThanOrEqual(0);

  // Tournée, puis carte suivante : elle arrive droite, « Rétablir » éteint ; la précédente aussi.
  await gauche(page).click();
  await expect(position(page)).toHaveText('Carte couchée vers la gauche');
  expect((await rendu(page)).rotation).toBe('-90deg');
  await page.getByRole('link', { name: /Ash Harbor/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/^Ash Harbor\b/);
  await expect(retablir(page)).toBeDisabled();
  await expect(position(page)).toHaveText('');
  expect((await rendu(page)).rotation).toBe('none');
  await verifierImage(page, PORTRAIT, 'carte suivante');
  await page.getByRole('link', { name: /Mist Ponies/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/^Mist Ponies\b/);
  await expect(retablir(page)).toBeDisabled();
  expect((await rendu(page)).rotation).toBe('none');
});

test('bataille : « Retourner la carte » garde sa place, les trois boutons dessous', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(CARTE.bataille));
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  await expect(retourner(page)).toBeVisible();
  const boutons = [gauche(page), droite(page), retablir(page)];

  // Les quatre boutons ont le même style (« Rétablir » est seulement éteint), et aucun ne touche
  // la carte ni son voisin, la carte droite comme couchée.
  const style = (bouton: ReturnType<typeof retourner>) =>
    bouton.evaluate((b) => {
      const s = getComputedStyle(b);
      return [s.fontFamily, s.fontSize, s.fontWeight, s.borderRadius, s.minHeight, s.paddingBlock];
    });
  for (const bouton of boutons) {
    expect(await style(bouton)).toEqual(await style(retourner(page)));
  }
  const couleurs = (bouton: ReturnType<typeof retourner>) =>
    bouton.evaluate((b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]);
  expect(await couleurs(gauche(page))).toEqual(await couleurs(retourner(page)));
  expect(await couleurs(droite(page))).toEqual(await couleurs(retourner(page)));
  for (const etat of ['droite', 'couchée']) {
    const carte = await boite(image(page));
    const boites = [await boite(retourner(page))];
    for (const bouton of boutons) boites.push(await boite(bouton));
    for (const [i, b] of boites.entries()) {
      expect(seChevauchent(carte, b), etat).toBe(false);
      for (const autre of boites.slice(i + 1)) expect(seChevauchent(b, autre), etat).toBe(false);
    }
    // « Retourner la carte » au-dessus, les trois autres sur une même ligne dessous.
    const [haut, ...ligne] = boites;
    for (const b of ligne) expect(b.y, etat).toBeGreaterThanOrEqual((haut?.y ?? 0) + 44);
    if (etat === 'droite') await droite(page).click();
  }
  expect((await rendu(page)).rotation).toBe('90deg');
  await verifierImage(page, COUCHEE, 'bataille couchée');
  if (captures) await page.screenshot({ path: `${captures}/tourner-bataille.png` });

  // Le verso est en portrait : il arrive droit, et ne se tourne pas.
  await retourner(page).click();
  await expect(image(page)).toHaveAttribute('src', /cur-302\.webp/);
  for (const bouton of boutons) await expect(bouton).toHaveCount(0);
  await expect(position(page)).toHaveCount(0);
  expect((await rendu(page)).rotation).toBe('none');
  await verifierImage(page, PORTRAIT, 'verso');

  // De retour au recto : droit, « Rétablir » éteint.
  await retourner(page).click();
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  await expect(retablir(page)).toBeDisabled();
  expect((await rendu(page)).rotation).toBe('none');
  await verifierImage(page, PORTRAIT, 'recto retrouvé');
});

test('bataille tournée puis retournée : le verso arrive droit, sans se redresser à vue', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Animations actives : c'est la transition de la rotation qui pouvait rejouer sur le verso.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(fiche(CARTE.bataille));
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  expect((await rendu(page)).rotation).toBe('none');
  // À l'envers : le cas le plus voyant si la transition rejouait (un demi-tour sous les yeux).
  await droite(page).click();
  await droite(page).click();
  await expect.poll(async () => (await rendu(page)).rotation).toBe('180deg');
  await expect
    .poll(() => image(page).evaluate((img) => img.getAnimations().length), {
      message: 'la rotation du recto est finie',
    })
    .toBe(0);

  // L'appui et la mesure se font dans la page, sans aller-retour : l'image est lue telle que le
  // verso arrive, avant la fin d'une transition d'un quart de seconde.
  const appuyer = (libelle: string) =>
    page.evaluate(async (nom) => {
      const bouton = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes(nom),
      );
      bouton?.click();
      await new Promise((suite) => setTimeout(suite, 0));
      const img = document.querySelector('.card-details__image img');
      if (!img) return undefined;
      // La lecture du style lance la transition, s'il y en a une.
      return {
        src: img.getAttribute('src') ?? '',
        rotation: getComputedStyle(img).rotate,
        animations: img.getAnimations().length,
      };
    }, libelle);
  const arrivee = await appuyer('Retourner la carte');
  expect(arrivee?.src).toMatch(/cur-302\.webp/);
  expect(arrivee?.rotation).toBe('none');
  expect(arrivee?.animations).toBe(0);
  await verifierImage(page, PORTRAIT, 'verso');
  await expect(droite(page)).toHaveCount(0);

  // Le recto revient droit, d'un coup lui aussi ; puis, sur une même face, la rotation est animée.
  const recto = await appuyer('Retourner la carte');
  expect(recto?.src).toMatch(/couchee-cur-301\.webp/);
  expect(recto?.rotation).toBe('none');
  expect(recto?.animations).toBe(0);
  const enCours = await appuyer('Tourner à droite');
  expect(enCours?.animations).toBe(1);
  await expect.poll(async () => (await rendu(page)).rotation).toBe('90deg');
});

test('appuis répétés au même endroit : le bouton reste sous le doigt quand la carte tourne', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Du plus petit téléphone à l'ordinateur. La place de la carte est réservée : la carte s'y
  // couche sans que rien ne bouge dessous. Les appuis sont donnés à des coordonnées fixes (un
  // `click()` sur le bouton le ferait défiler jusqu'à lui et ne verrait pas qu'il a bougé).
  for (const ecran of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(ecran);
    for (const [numero, bouton, pas] of [
      // La carte « flip » se lit après deux appuis du même côté ; la carte partagée, après un.
      [CARTE.flip, droite, 90],
      [CARTE.partagee, gauche, -90],
    ] as const) {
      const etape = `carte ${String(numero)} à ${String(ecran.width)} px`;
      await page.goto(fiche(numero));
      await expect(image(page)).toBeVisible();
      // Le bouton au milieu de l'écran, loin de la barre d'onglets ; puis le doigt ne bouge plus.
      await bouton(page).evaluate((b) => {
        b.scrollIntoView({ block: 'center' });
      });
      const depart = await boite(bouton(page));
      const doigt = { x: depart.x + depart.width / 2, y: depart.y + depart.height / 2 };
      for (const appui of [1, 2, 3, 4]) {
        await page.mouse.click(doigt.x, doigt.y);
        expect(await angle(page), `${etape}, appui ${String(appui)}`).toBe(appui * pas);
        const apres = await boite(bouton(page));
        expect(Math.abs(apres.x - depart.x), `${etape}, appui ${String(appui)}`).toBeLessThan(1);
        expect(Math.abs(apres.y - depart.y), `${etape}, appui ${String(appui)}`).toBeLessThan(1);
        await verifierImage(page, appui % 2 === 1 ? COUCHEE : PORTRAIT, etape);
      }
    }
  }

  // La bataille tournée : « Retourner la carte », posé sous la même place, ne bouge pas non plus.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fiche(CARTE.bataille));
  await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
  await droite(page).click();
  await retourner(page).evaluate((b) => {
    b.scrollIntoView({ block: 'center' });
  });
  const depart = await boite(retourner(page));
  const doigt = { x: depart.x + depart.width / 2, y: depart.y + depart.height / 2 };
  for (const face of [/cur-302\.webp/, /couchee-cur-301\.webp/, /cur-302\.webp/]) {
    await page.mouse.click(doigt.x, doigt.y);
    await expect(image(page)).toHaveAttribute('src', face);
    expect(Math.abs((await boite(retourner(page))).y - depart.y)).toBeLessThan(1);
  }
});

test('au clavier : « Rétablir » s’éteint sans perdre le focus, qui passe à « Tourner à droite »', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto(fiche(CARTE.art));
  await expect(image(page)).toBeVisible();
  await droite(page).focus();
  await page.keyboard.press('Enter');
  await expect(position(page)).toHaveText('Carte couchée vers la droite');
  await expect(droite(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(retablir(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(position(page)).toHaveText('Carte droite');
  // Un bouton éteint alors qu'il porte le focus le rend au document : une seconde frappe ne
  // ferait plus rien, et un lecteur d'écran perdrait sa place. Le focus est passé au voisin.
  await expect(retablir(page)).toBeDisabled();
  await expect(droite(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(position(page)).toHaveText('Carte couchée vers la droite');
  // Pareil au doigt ou à la souris : après un appui sur « Rétablir », le focus est sur un bouton.
  await retablir(page).click();
  await expect(position(page)).toHaveText('Carte droite');
  await expect(droite(page)).toBeFocused();
});

test('carte partagée, plan, « Aftermath », carte « flip » : elles se tournent ; une carte en portrait n’a pas les boutons', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  for (const [numero, titre] of [
    [CARTE.partagee, /^Mist \/\/ Ash/],
    [CARTE.plan, /^Plateau of Mists/],
    [CARTE.suite, /^Spark of Mists \/\/ Echo of Mists/],
    [CARTE.flip, /^Pupil of Mists \/\/ Master of Mists/],
  ] as const) {
    await page.goto(fiche(numero));
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(titre);
    await expect(image(page)).toBeVisible();
    // Toutes arrivent droites, quel que soit leur sens de lecture.
    expect((await rendu(page)).rotation, String(numero)).toBe('none');
    await expect(retablir(page)).toBeDisabled();
    await expect(retourner(page)).toHaveCount(0);
    await gauche(page).click();
    expect((await rendu(page)).rotation, String(numero)).toBe('-90deg');
    await verifierImage(page, COUCHEE, `carte ${String(numero)} couchée vers la gauche`);
    await droite(page).click();
    await droite(page).click();
    expect((await rendu(page)).rotation, String(numero)).toBe('90deg');
    await verifierImage(page, COUCHEE, `carte ${String(numero)} couchée vers la droite`);
  }

  // La carte « flip » : un demi-tour met sa seconde moitié à l'endroit, la carte reste en portrait.
  await droite(page).click();
  await expect(position(page)).toHaveText('Carte à l’envers');
  expect((await rendu(page)).rotation).toBe('180deg');
  await verifierImage(page, PORTRAIT, 'carte « flip » à l’envers');
  if (captures) await page.screenshot({ path: `${captures}/tourner-flip.png` });

  await page.goto('./#/extensions/bbb/cartes/1');
  await expect(image(page)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Tourner la carte' })).toHaveCount(0);
  await expect(gauche(page)).toHaveCount(0);
  await expect(droite(page)).toHaveCount(0);
  await expect(retablir(page)).toHaveCount(0);
});

test('aux quatre positions : trois boutons sur une ligne, rien ne se chevauche ni ne déborde, de 320 à 2560 px', async ({
  page,
  context,
}) => {
  test.slow();
  await simulerScryfall(context);
  // La bataille : « Retourner la carte » et les trois boutons sous la carte.
  await page.goto(fiche(CARTE.bataille));
  await expect(image(page)).toBeVisible();
  for (const [width, height] of [
    [320, 640],
    [360, 740],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [2560, 1300],
  ] as const) {
    await page.setViewportSize({ width, height });
    // Droite, couchée vers la droite, à l'envers, couchée vers la gauche ; le quatrième appui
    // la remet droite pour la taille suivante.
    for (const [i, etat] of [
      'droite',
      'couchée à droite',
      'à l’envers',
      'couchée à gauche',
    ].entries()) {
      const etape = `à ${String(width)} px, ${etat}`;
      expect((await angle(page)) % 360, etape).toBe(i * 90);
      const carte = await verifierImage(page, i % 2 === 1 ? COUCHEE : PORTRAIT, etape);
      // Jamais plus grande que l'image servie (680 px de long), jamais minuscule.
      expect(Math.max(carte.width, carte.height), etape).toBeLessThanOrEqual(680.5);
      expect(carte.width, etape).toBeGreaterThanOrEqual(Math.min(width - 64, 400) * 0.99);

      // Les trois boutons : sur une même ligne, dans l'ordre, dans l'écran, d'au moins 44 px.
      const boutons = [
        await boite(gauche(page)),
        await boite(droite(page)),
        await boite(retablir(page)),
      ] as const;
      for (const [n, bouton] of boutons.entries()) {
        expect(bouton.width, etape).toBeGreaterThanOrEqual(44);
        expect(bouton.height, etape).toBeGreaterThanOrEqual(44);
        expect(bouton.gauche, etape).toBeGreaterThanOrEqual(0);
        expect(bouton.droite, etape).toBeLessThanOrEqual(width);
        expect(Math.abs(bouton.y - boutons[0].y), etape).toBeLessThan(1);
        expect(Math.abs(bouton.height - boutons[0].height), etape).toBeLessThan(1);
        const precedent = boutons[n - 1];
        if (precedent) expect(bouton.gauche, etape).toBeGreaterThanOrEqual(precedent.droite);
      }
      // Leur libellé tient dans le bouton : aucun texte ne dépasse.
      for (const bouton of [gauche(page), droite(page), retablir(page)]) {
        const depasse = await bouton.evaluate(
          (b) => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight,
        );
        expect(depasse, etape).toBe(false);
      }

      const autres = [
        retourner(page),
        gauche(page),
        droite(page),
        retablir(page),
        page.locator('.card-details__text'),
        page.getByRole('link', { name: '← Galerie' }),
      ];
      for (const autre of autres) {
        expect(seChevauchent(carte, await boite(autre)), etape).toBe(false);
      }
      expect(await debordement(page), etape).toBeLessThanOrEqual(0);
      if (captures && (width === 320 || width === 1440)) {
        await page.screenshot({
          path: `${captures}/tourner-${String(width)}-${String(i)}.png`,
          fullPage: true,
        });
      }
      await droite(page).click();
    }
  }
});

test('animation : la rotation se voit, sauf si les animations sont réduites', async ({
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
  await page.goto(fiche(CARTE.art));
  await expect(image(page)).toBeVisible();
  expect((await transition()).duree).toBe('0s');
  await droite(page).click();
  expect((await rendu(page)).rotation).toBe('90deg');
  expect((await transition()).duree).toBe('0s');

  // Animations acceptées : après un appui, la rotation, et elle seule, dure un quart de seconde.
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
  // Rétablie, puis tournée de nouveau : la carte finit bien son quart de tour.
  const proportions = async () => {
    const b = await boite(image(page));
    return Math.round((b.width / b.height) * 100);
  };
  await retablir(page).click();
  await expect.poll(() => angle(page)).toBe(0);
  await expect.poll(proportions).toBe(Math.round(PORTRAIT * 100));
  await droite(page).click();
  await expect.poll(async () => (await rendu(page)).rotation).toBe('90deg');
  await expect.poll(proportions).toBe(Math.round(COUCHEE * 100));

  // Une carte qui arrive n'a pas encore de transition : elle n'est posée qu'au premier appui.
  await page.goto(fiche(CARTE.partagee));
  await expect(image(page)).toBeVisible();
  expect((await transition()).duree).toBe('0s');
});

test('animation : la rotation prend le chemin court, dans le sens du bouton', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(fiche(CARTE.art));
  await expect(image(page)).toBeVisible();

  /**
   * Appuie sur un bouton et relève l'angle de l'image à chaque image dessinée, jusqu'à la fin de
   * la transition : le chemin que prend la carte sous les yeux.
   */
  const chemin = (libelle: string) =>
    page.evaluate(async (nom) => {
      const bouton = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes(nom),
      );
      const img = document.querySelector('.card-details__image img');
      if (!bouton || !img) return [];
      const lire = () => {
        const rotation = getComputedStyle(img).rotate;
        return rotation === 'none' ? 0 : Number.parseFloat(rotation);
      };
      const angles = [lire()];
      bouton.click();
      const debut = performance.now();
      while (performance.now() - debut < 600) {
        await new Promise((suite) => requestAnimationFrame(suite));
        angles.push(lire());
        if (performance.now() - debut > 100 && img.getAnimations().length === 0) break;
      }
      return angles;
    }, libelle);
  /** Le chemin va de `de` à `a` sans jamais sortir de l'intervalle, et passe entre les deux. */
  const verifier = (angles: number[], de: number, a: number, etape: string) => {
    expect(angles[0], etape).toBe(de);
    expect(angles.at(-1), etape).toBe(a);
    for (const valeur of angles) {
      expect(valeur, etape).toBeGreaterThanOrEqual(Math.min(de, a));
      expect(valeur, etape).toBeLessThanOrEqual(Math.max(de, a));
    }
    expect(
      angles.some((valeur) => valeur > Math.min(de, a) && valeur < Math.max(de, a)),
      `${etape} : la rotation se voit`,
    ).toBe(true);
  };

  // Quatre appuis à droite : toujours vers la droite. Le quatrième va de 270° à 360°, il ne
  // revient pas en arrière de trois quarts de tour.
  verifier(await chemin('Tourner à droite'), 0, 90, 'premier quart de tour à droite');
  verifier(await chemin('Tourner à droite'), 90, 180, 'deuxième');
  verifier(await chemin('Tourner à droite'), 180, 270, 'troisième');
  verifier(await chemin('Tourner à droite'), 270, 360, 'quatrième');
  await expect(position(page)).toHaveText('Carte droite');
  await expect(retablir(page)).toBeDisabled();
  // Un appui à gauche repart de là, vers la gauche.
  verifier(await chemin('Tourner à gauche'), 360, 270, 'un quart de tour à gauche');

  // « Rétablir » revient par le chemin le plus court : de trois quarts de tour à droite, un
  // quart de plus à droite ; d'un quart de tour à gauche, un quart à droite.
  verifier(await chemin('Rétablir'), 270, 360, '« Rétablir » depuis trois quarts de tour');
  await expect(retablir(page)).toBeDisabled();
  verifier(await chemin('Tourner à gauche'), 360, 270, 'de nouveau à gauche');
  verifier(await chemin('Tourner à gauche'), 270, 180, 'à l’envers');
  // À l'envers, les deux chemins se valent : celui qui défait des tours.
  verifier(await chemin('Tourner à droite'), 180, 270, 'retour à trois quarts de tour');
  verifier(await chemin('Tourner à droite'), 270, 360, 'un tour complet');
  verifier(await chemin('Tourner à droite'), 360, 450, 'un quart de tour de plus');
  verifier(await chemin('Tourner à droite'), 450, 540, 'à l’envers, par la droite');
  verifier(await chemin('Rétablir'), 540, 360, '« Rétablir » depuis la carte à l’envers');
  await expect(position(page)).toHaveText('Carte droite');
  await verifierImage(page, PORTRAIT, 'rétablie');
});

test('animation : la page ne s’élargit pas pendant que la carte tourne (téléphone debout)', async ({
  page,
  context,
}) => {
  // Constat de relecture (24 décembre 2026) : à 390 px de large, les coins de la carte en
  // rotation sortaient de l'écran, la page passait de 390 à 500 px de large le temps de la
  // rotation, et un téléphone la gardait parfois dézoomée.
  await simulerScryfall(context);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });

  /**
   * Appuie sur un bouton et relève, à chaque image dessinée jusqu'à la fin de la rotation, la
   * largeur de la page et celle de l'écran. Rend les plus grandes, et dit si la rotation s'est
   * vue (sans quoi la mesure ne prouverait rien).
   */
  const largeurs = (libelle: string) =>
    page.evaluate(async (nom) => {
      const bouton = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes(nom),
      );
      const img = document.querySelector('.card-details__image img');
      if (!bouton || !img) return null;
      const racine = document.documentElement;
      let pageMax = racine.scrollWidth;
      let ecranMax = window.innerWidth;
      let enRoute = false;
      bouton.click();
      const debut = performance.now();
      while (performance.now() - debut < 800) {
        await new Promise((suite) => requestAnimationFrame(suite));
        pageMax = Math.max(pageMax, racine.scrollWidth);
        ecranMax = Math.max(ecranMax, window.innerWidth);
        const anime = img.getAnimations().length > 0;
        enRoute ||= anime;
        if (performance.now() - debut > 100 && !anime) break;
      }
      return { pageMax, ecranMax, enRoute, defilement: window.scrollX };
    }, libelle);

  for (const numero of [CARTE.art, CARTE.suite]) {
    await page.goto(fiche(numero));
    await expect(image(page)).toBeVisible();
    for (const libelle of [
      'Tourner à droite',
      'Tourner à droite',
      'Rétablir',
      'Tourner à gauche',
      'Tourner à gauche',
      'Tourner à gauche',
    ]) {
      const mesure = await largeurs(libelle);
      const etape = `carte ${String(numero)}, « ${libelle} »`;
      expect(mesure, etape).not.toBeNull();
      expect(mesure?.enRoute, `${etape} : la rotation se voit`).toBe(true);
      expect(mesure?.pageMax, `${etape} : largeur de la page`).toBeLessThanOrEqual(390);
      expect(mesure?.ecranMax, `${etape} : largeur de l’écran`).toBe(390);
      expect(mesure?.defilement, `${etape} : défilement de côté`).toBe(0);
    }
    // L'image n'est pas rognée pour autant : son cadre ne coupe rien, et elle tient dans l'écran.
    expect((await rendu(page)).debordeCache).toBe('visible');
    const b = await boite(image(page));
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  }
});
