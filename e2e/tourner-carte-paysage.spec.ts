import { expect, test, type Page } from '@playwright/test';
import { boite, captures, ORDINATEUR } from './outils.ts';
import { EXTENSION_CURIOSITES, simulerScryfall } from './scryfall-simule.ts';

/**
 * La fiche d'une carte sur un téléphone tenu en paysage (idée de Hugo) : une carte dont le sens
 * de lecture est connu (carte partagée, plan, face avant d'une bataille, carte à « Aftermath »)
 * arrive couchée dans ce sens, sans appui. Pour qui a tourné son téléphone, elle « n'a pas
 * tourné » et se lit. Les cartes d'art et les cartes « flip » restent droites ; de retour en
 * portrait, la carte revient droite ; sur tablette et sur ordinateur, rien ne change.
 */

test.use({ reducedMotion: 'reduce' });

/** Les cartes de « Curiosités des Brumes », par leur numéro. */
const CARTE = { art: 1, bataille: 3, partagee: 4, plan: 5, flip: 6, suite: 7 };
const PORTRAIT = 488 / 680;
const COUCHEE = 680 / 488;
/** Deux téléphones couchés : un grand et le plus petit que l'appli vise. */
const TELEPHONES_COUCHES = [
  { width: 844, height: 390 },
  { width: 568, height: 320 },
] as const;

const fiche = (numero: number) =>
  `./#/extensions/${EXTENSION_CURIOSITES.code}/cartes/${String(numero)}`;
const image = (page: Page) => page.locator('.card-details__image img');
const cadre = (page: Page) => page.locator('.card-details__cadre');
const gauche = (page: Page) => page.getByRole('button', { name: 'Tourner à gauche', exact: true });
const droite = (page: Page) => page.getByRole('button', { name: 'Tourner à droite', exact: true });
const retablir = (page: Page) => page.getByRole('button', { name: 'Rétablir', exact: true });
const retourner = (page: Page) => page.getByRole('button', { name: 'Retourner la carte' });
const rotation = (page: Page) => image(page).evaluate((img) => getComputedStyle(img).rotate);
const proportions = async (page: Page) => {
  const b = await boite(image(page));
  return b.width / b.height;
};
const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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

/** Ouvre la fiche d'une carte et attend son image. */
async function ouvrir(page: Page, numero: number) {
  await page.goto(fiche(numero));
  await expect(image(page)).toBeVisible();
}

for (const ecran of TELEPHONES_COUCHES) {
  const taille = `${String(ecran.width)} × ${String(ecran.height)}`;

  test(`téléphone couché (${taille}) : une carte au sens connu arrive couchée, entière et lisible`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.setViewportSize(ecran);

    // Carte partagée et plan : vers la droite. Carte à « Aftermath » : vers la gauche.
    for (const [numero, sens] of [
      [CARTE.partagee, '90deg'],
      [CARTE.plan, '90deg'],
      [CARTE.suite, '-90deg'],
    ] as const) {
      const etape = `carte ${String(numero)}`;
      await ouvrir(page, numero);
      expect(await rotation(page), etape).toBe(sens);
      // Rien n'a été tourné à la main : « Rétablir » est éteint, rien n'est annoncé.
      await expect(retablir(page)).toBeDisabled();
      await expect(page.locator('.card-details__image [role="status"]')).toHaveText('');

      // L'image est entière, à ses proportions, exactement dans son cadre et dans l'écran.
      const carte = await boite(image(page));
      const place = await boite(cadre(page));
      expect(carte.width / carte.height, etape).toBeCloseTo(COUCHEE, 2);
      for (const cote of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(carte[cote] - place[cote]), `${etape} : ${cote}`).toBeLessThan(1);
      }
      expect(carte.gauche, etape).toBeGreaterThanOrEqual(0);
      expect(carte.droite, etape).toBeLessThanOrEqual(ecran.width);
      expect(await debordement(page), etape).toBeLessThanOrEqual(0);

      // Elle tient entière dans la hauteur de l'écran, au-dessus de la barre d'onglets : on la
      // fait défiler jusqu'en haut de l'écran, et elle se voit d'un coup.
      await cadre(page).evaluate((c) => {
        window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 8);
      });
      const visible = await boite(image(page));
      const onglets = await boite(page.locator('.main-nav'));
      expect(visible.y, etape).toBeGreaterThanOrEqual(0);
      expect(visible.y + visible.height, etape).toBeLessThanOrEqual(onglets.y);
      // Pas minuscule pour autant : au moins les deux tiers de la hauteur libre.
      expect(visible.height, etape).toBeGreaterThanOrEqual(onglets.y * 0.66);
      if (captures) {
        const nom = `paysage-${String(ecran.width)}-carte-${String(numero)}.png`;
        await page.screenshot({ path: `${captures}/${nom}` });
      }

      // Le texte est à côté ou dessous, sans toucher la carte ; les trois boutons sont sur une
      // ligne, d'au moins 44 px, dans l'écran, et s'atteignent (le clic vise leur centre).
      const texte = await boite(page.locator('.card-details__text'));
      expect(seChevauchent(await boite(image(page)), texte), etape).toBe(false);
      const boutons = [gauche(page), droite(page), retablir(page)];
      for (const bouton of boutons) await bouton.scrollIntoViewIfNeeded();
      const boites = [];
      for (const bouton of boutons) boites.push(await boite(bouton));
      for (const b of boites) {
        expect(b.width, etape).toBeGreaterThanOrEqual(44);
        expect(b.height, etape).toBeGreaterThanOrEqual(44);
        expect(b.gauche, etape).toBeGreaterThanOrEqual(0);
        expect(b.droite, etape).toBeLessThanOrEqual(ecran.width);
        expect(Math.abs(b.y - (boites[0]?.y ?? 0)), etape).toBeLessThan(1);
        expect(seChevauchent(await boite(image(page)), b), etape).toBe(false);
      }

      // Les boutons tournent depuis cette position, et « Rétablir » y ramène.
      await gauche(page).click();
      expect(await rotation(page), etape).toBe(sens === '90deg' ? '0deg' : '-180deg');
      expect(await proportions(page), etape).toBeCloseTo(PORTRAIT, 2);
      await expect(retablir(page)).toBeEnabled();
      await retablir(page).click();
      expect(await rotation(page), etape).toBe(sens);
      expect(await proportions(page), etape).toBeCloseTo(COUCHEE, 2);
      await expect(retablir(page)).toBeDisabled();
      expect(await debordement(page), etape).toBeLessThanOrEqual(0);
    }
  });

  test(`téléphone couché (${taille}) : la face avant d’une bataille arrive couchée, son verso droit`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.setViewportSize(ecran);
    await ouvrir(page, CARTE.bataille);
    await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
    expect(await rotation(page)).toBe('90deg');
    expect(await proportions(page)).toBeCloseTo(COUCHEE, 2);

    // « Retourner la carte » : le verso, en portrait, arrive droit et sans boutons.
    await retourner(page).click();
    await expect(image(page)).toHaveAttribute('src', /cur-302\.webp/);
    expect(await rotation(page)).toBe('none');
    expect(await proportions(page)).toBeCloseTo(PORTRAIT, 2);
    await expect(droite(page)).toHaveCount(0);
    // De retour au recto : couché de nouveau, rien à rétablir.
    await retourner(page).click();
    await expect(image(page)).toHaveAttribute('src', /couchee-cur-301\.webp/);
    expect(await rotation(page)).toBe('90deg');
    await expect(retablir(page)).toBeDisabled();
    expect(await debordement(page)).toBeLessThanOrEqual(0);
  });

  test(`téléphone couché (${taille}) : une carte d’art et une carte « flip » restent droites`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.setViewportSize(ecran);
    // Leur sens n'est pas connu (carte d'art) ou n'est pas un quart de tour (carte « flip »).
    for (const numero of [CARTE.art, CARTE.flip]) {
      await ouvrir(page, numero);
      expect(await rotation(page), String(numero)).toBe('none');
      expect(await proportions(page), String(numero)).toBeCloseTo(PORTRAIT, 2);
      await expect(retablir(page)).toBeDisabled();
      expect(await debordement(page), String(numero)).toBeLessThanOrEqual(0);
    }
    // Les boutons restent là : la carte d'art se couche à la main, entière dans l'écran.
    await ouvrir(page, CARTE.art);
    await droite(page).click();
    expect(await rotation(page)).toBe('90deg');
    await cadre(page).evaluate((c) => {
      window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 8);
    });
    const carte = await boite(image(page));
    expect(carte.y + carte.height).toBeLessThanOrEqual((await boite(page.locator('.main-nav'))).y);
    // Une carte ordinaire n'a toujours pas de boutons.
    await page.goto('./#/extensions/bbb/cartes/1');
    await expect(image(page)).toBeVisible();
    expect(await rotation(page)).toBe('none');
    await expect(page.getByRole('group', { name: 'Tourner la carte' })).toHaveCount(0);
  });
}

test('l’écran tourne : la carte suit, sauf si elle a été tournée à la main', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const droit = { width: 390, height: 844 };
  const couche = { width: 844, height: 390 };
  // Téléphone tenu droit : la carte partagée arrive droite, comme toutes les cartes.
  await page.setViewportSize(droit);
  await ouvrir(page, CARTE.partagee);
  expect(await rotation(page)).toBe('none');
  expect(await proportions(page)).toBeCloseTo(PORTRAIT, 2);

  // Le téléphone est couché : la carte l'est aussi, dans son sens de lecture, sans appui.
  await page.setViewportSize(couche);
  await expect.poll(() => rotation(page)).toBe('90deg');
  expect(await proportions(page)).toBeCloseTo(COUCHEE, 2);
  await expect(retablir(page)).toBeDisabled();
  if (captures) await page.screenshot({ path: `${captures}/paysage-ecran-couche.png` });
  // Redressé : elle revient droite.
  await page.setViewportSize(droit);
  await expect.poll(() => rotation(page)).toBe('none');
  expect(await proportions(page)).toBeCloseTo(PORTRAIT, 2);
  await expect(retablir(page)).toBeDisabled();

  // Tournée à la main : ce choix tient quand l'écran tourne.
  await gauche(page).click();
  expect(await rotation(page)).toBe('-90deg');
  await page.setViewportSize(couche);
  await expect(retablir(page)).toBeEnabled();
  expect(await rotation(page)).toBe('-90deg');
  // « Rétablir » remet la position d'arrivée de l'écran tel qu'il est tenu : couchée, dans le
  // sens de lecture.
  await retablir(page).click();
  expect(await rotation(page)).toBe('90deg');
  await expect(retablir(page)).toBeDisabled();
  // Et la carte suit de nouveau l'écran.
  await page.setViewportSize(droit);
  await expect.poll(() => rotation(page)).toBe('none');
  expect(await proportions(page)).toBeCloseTo(PORTRAIT, 2);
  expect(await debordement(page)).toBeLessThanOrEqual(0);
});

test('l’écran tourne après un appui : la carte suit d’un coup, sans rejouer la rotation', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Animations actives : c'est la transition de la rotation qui pouvait rejouer.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const droit = { width: 390, height: 844 };
  const couche = { width: 844, height: 390 };
  const annonce = page.locator('.card-details__image [role="status"]');
  /** Compte, dans la page, les transitions lancées sur l'image à partir de maintenant. */
  const compterLesTransitions = () =>
    image(page).evaluate((img) => {
      const compte = { lancees: 0 };
      img.addEventListener('transitionrun', () => {
        compte.lancees += 1;
      });
      Object.assign(window, { transitionsDeLaCarte: compte });
    });
  const transitions = () =>
    page.evaluate(
      () =>
        (window as unknown as { transitionsDeLaCarte: { lancees: number } }).transitionsDeLaCarte
          .lancees,
    );

  // Téléphone tenu droit : un aller-retour par les boutons, à vue, ramène la carte droite.
  await page.setViewportSize(droit);
  await ouvrir(page, CARTE.partagee);
  await compterLesTransitions();
  await droite(page).click();
  await expect.poll(() => rotation(page)).toBe('90deg');
  await gauche(page).click();
  await expect.poll(() => rotation(page)).toBe('0deg');
  await expect(annonce).toHaveText('Carte droite');
  expect(await transitions(), 'les boutons tournent la carte à vue').toBe(2);

  // Le téléphone est couché : personne n'a appuyé. La carte est couchée d'un coup, sans
  // transition, et rien n'est annoncé.
  await page.setViewportSize(couche);
  await expect(cadre(page)).toHaveClass(/card-details__cadre--couchee/);
  expect(await rotation(page)).toBe('90deg');
  await expect(image(page)).not.toHaveClass(/card-details__quart-de-tour/);
  await expect(annonce).toHaveText('');
  expect(await transitions(), 'couchée sans transition').toBe(2);
  // Redressé : elle revient droite d'un coup elle aussi.
  await page.setViewportSize(droit);
  await expect(cadre(page)).not.toHaveClass(/card-details__cadre--couchee/);
  expect(await rotation(page)).toBe('none');
  await expect(annonce).toHaveText('');
  expect(await transitions(), 'redressée sans transition').toBe(2);
  // Un appui tourne de nouveau la carte à vue.
  await droite(page).click();
  await expect.poll(() => rotation(page)).toBe('90deg');
  await expect(annonce).toHaveText('Carte couchée vers la droite');
  expect(await transitions()).toBe(3);
});

test('tablette et ordinateur : toutes les cartes arrivent droites, même en paysage', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  for (const ecran of [
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 2560, height: 1300 },
  ]) {
    await page.setViewportSize(ecran);
    for (const numero of [CARTE.partagee, CARTE.suite, CARTE.bataille]) {
      const etape = `carte ${String(numero)} à ${String(ecran.width)} × ${String(ecran.height)}`;
      await ouvrir(page, numero);
      expect(await rotation(page), etape).toBe('none');
      expect(await proportions(page), etape).toBeCloseTo(PORTRAIT, 2);
      await expect(retablir(page)).toBeDisabled();
    }
  }
});

test.describe('fenêtre d’ordinateur basse', () => {
  // Large et basse comme un téléphone couché, mais à la souris : une fenêtre réduite, ou un
  // petit écran d'ordinateur très zoomé. Ce n'est pas un téléphone que l'on tourne dans sa main.
  for (const viewport of [
    { width: 1280, height: 480 },
    { width: 911, height: 430 },
  ]) {
    test.describe(`${String(viewport.width)} × ${String(viewport.height)}`, () => {
      test.use({ ...ORDINATEUR, viewport });

      test('les cartes arrivent droites, comme sur tout ordinateur', async ({ page, context }) => {
        await simulerScryfall(context);
        for (const numero of [CARTE.partagee, CARTE.plan, CARTE.suite, CARTE.bataille]) {
          const etape = `carte ${String(numero)}`;
          await ouvrir(page, numero);
          expect(await rotation(page), etape).toBe('none');
          expect(await proportions(page), etape).toBeCloseTo(PORTRAIT, 2);
          await expect(retablir(page)).toBeDisabled();
        }
        // Les boutons la tournent toujours, et « Rétablir » la remet droite.
        await droite(page).click();
        expect(await rotation(page)).toBe('90deg');
        await retablir(page).click();
        expect(await rotation(page)).toBe('0deg');
        expect(await debordement(page)).toBeLessThanOrEqual(0);
      });
    });
  }
});
