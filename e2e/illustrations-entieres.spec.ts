import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ORDINATEUR, saisirUnLot } from './outils.ts';
import { attendreLeResume, contrasteDuTexte, ouvrirLeBooster } from './ouverture-outils.ts';
import { EXTENSION_SCELLEE, GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/*
 * Sur ordinateur, une illustration seule se montre entière (demande de Hugo, 24 décembre 2026) :
 * chaque écran qui en montre une est mesuré à cinq tailles de fenêtre, avec des illustrations
 * fictives aux formes de celles de Scryfall. Sur téléphone, rien n'a changé.
 */

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/** Les tailles de fenêtre d'un ordinateur. */
const FENETRES = [
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1300],
] as const;

/** Des fenêtres basses, comme un portable de 1366 × 768 où la page est agrandie à 150 %. */
const FENETRES_BASSES = [
  [911, 433],
  [960, 500],
  [1093, 512],
  [1280, 500],
] as const;

/** Les formes relevées chez Scryfall : haute, presque carrée, courante, large. */
const FORMES = [
  { nom: 'haute (0,84)', largeur: 626, hauteur: 745 },
  { nom: 'presque carrée (1,20)', largeur: 684, hauteur: 570 },
  { nom: 'courante (1,37)', largeur: 626, hauteur: 457 },
  { nom: 'large (1,60)', largeur: 736, hauteur: 460 },
] as const;
type Forme = (typeof FORMES)[number];

/** Une illustration fictive : un aplat, bordé d'un trait vif qui trahit le moindre rognage. */
const illustration = ({ largeur, hauteur }: { largeur: number; hauteur: number }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${String(largeur)}" height="${String(hauteur)}" viewBox="0 0 ${String(largeur)} ${String(hauteur)}"><rect width="100%" height="100%" fill="#2a7f8f"/><circle cx="50%" cy="50%" r="35%" fill="#c98f3a"/><rect x="8" y="8" width="${String(largeur - 16)}" height="${String(hauteur - 16)}" fill="none" stroke="#ff2fd0" stroke-width="16"/></svg>`;

/** Scryfall simulé, où la carte n° n a la forme n (en boucle) parmi `formes`. */
async function simuler(context: BrowserContext, formes: readonly Forme[], delai?: number) {
  await simulerScryfall(context);
  await context.route(/cards\.scryfall\.io\/art\//, async (route) => {
    const n = Number(/(\d+)\.webp/.exec(route.request().url())?.[1] ?? 1);
    const forme = formes[(n - 1) % formes.length];
    if (!forme) throw new Error('aucune forme');
    // Avec un délai, les premières cartes arrivent les dernières : l'ordre le plus défavorable.
    if (delai !== undefined) await new Promise((suite) => setTimeout(suite, delai * (5 - (n % 5))));
    return route.fulfill({
      body: illustration(forme),
      contentType: 'image/svg+xml',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
}

const BANDEAUX = 'compagnon-cards.bandeaux';
/** Le bandeau de la grande extension réglé d'avance, comme un réglage déjà gardé. */
async function reglerLeBandeau(
  page: Page,
  reglage: { source: string; display: string; speed?: string },
) {
  await page.evaluate(
    ([cle, valeur]) => {
      localStorage.setItem(cle, valeur);
    },
    [
      BANDEAUX,
      JSON.stringify({
        schemaVersion: 1,
        sets: { [GRANDE_EXTENSION.code]: { card: 'bbb/1', seed: 0.5, ...reglage } },
      }),
    ] as const,
  );
}

/**
 * Ouvre une adresse de l'appli en relisant les réglages gardés. Par une page vide, et non par un
 * rechargement : il couperait la recherche des cartes en route, que l'appli prendrait pour une
 * panne de Scryfall (une minute d'arrêt).
 */
async function ouvrir(page: Page, adresse: string) {
  await page.goto('about:blank');
  await page.goto(`./#${adresse}`);
}

/** Ce qu'on voit d'une image : sa part visible en hauteur et en largeur, et sa taille peinte. */
interface Vue {
  hauteur: number;
  largeur: number;
  /** Où l'image est peinte, à l'écran, et ses proportions par rapport au fichier. */
  gauche: number;
  droite: number;
  deformation: number;
}

/**
 * Pour chaque image du sélecteur, la boîte réellement peinte (selon `object-fit` et
 * `object-position`), croisée avec sa propre boîte, les ancêtres qui coupent et la fenêtre. Une
 * zone qui défile en hauteur ne coupe pas : on y vient.
 */
async function vues(page: Page, selecteur: string): Promise<Vue[]> {
  await expect
    .poll(() =>
      page
        .locator(selecteur)
        .evaluateAll(
          (images: HTMLImageElement[]) =>
            images.length > 0 && images.slice(0, 30).every((i) => i.complete && i.naturalWidth > 0),
        ),
    )
    .toBe(true);
  return page.locator(selecteur).evaluateAll((images: HTMLImageElement[]) =>
    images
      .filter((image) => image.naturalWidth > 0)
      .map((image) => {
        const style = getComputedStyle(image);
        const boite = image.getBoundingClientRect();
        // La bande a un filet de chaque côté des images : il n'est pas dans l'image.
        const filet = Number.parseFloat(style.borderLeftWidth);
        const [l, h] = [boite.width - 2 * filet, boite.height];
        const [nl, nh] = [image.naturalWidth, image.naturalHeight];
        let [pl, ph] = [l, h];
        if (style.objectFit === 'cover' || style.objectFit === 'contain') {
          const echelle =
            style.objectFit === 'cover' ? Math.max(l / nl, h / nh) : Math.min(l / nl, h / nh);
          [pl, ph] = [nl * echelle, nh * echelle];
        }
        const [px = '50%', py = '50%'] = style.objectPosition.split(' ');
        const place = (v: string, libre: number) =>
          v.endsWith('%') ? (Number.parseFloat(v) / 100) * libre : Number.parseFloat(v);
        let x = boite.left + filet + place(px, l - pl);
        let y = boite.top + place(py, h - ph);
        // La moitié de l'adversaire est retournée.
        if (image.closest('.partie__joueur--face')) {
          x = boite.right - filet - place(px, l - pl) - pl;
          y = boite.bottom - place(py, h - ph) - ph;
        }
        const vu = {
          gauche: Math.max(x, boite.left, 0),
          droite: Math.min(x + pl, boite.right, window.innerWidth),
          haut: Math.max(y, boite.top),
          bas: Math.min(y + ph, boite.bottom),
        };
        let defile = false;
        for (let a = image.parentElement; a && a !== document.body; a = a.parentElement) {
          const s = getComputedStyle(a);
          if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
          const r = a.getBoundingClientRect();
          defile ||= /auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight;
          vu.gauche = Math.max(vu.gauche, r.left);
          vu.droite = Math.min(vu.droite, r.right);
          if (defile) continue;
          vu.haut = Math.max(vu.haut, r.top);
          vu.bas = Math.min(vu.bas, r.bottom);
        }
        return {
          hauteur: Math.max(0, vu.bas - vu.haut) / ph,
          largeur: Math.max(0, vu.droite - vu.gauche) / pl,
          gauche: x,
          droite: x + pl,
          deformation: pl / ph / (nl / nh),
        };
      }),
  );
}

/** Vérifie à chaque taille de fenêtre que les images du sélecteur se voient en entier. */
async function verifierEntieres(
  page: Page,
  ecran: string,
  selecteur: string,
  {
    bande = false,
    fenetres = FENETRES,
  }: { bande?: boolean; fenetres?: readonly (readonly [number, number])[] } = {},
) {
  for (const [width, height] of fenetres) {
    await page.setViewportSize({ width, height });
    for (const vue of await vues(page, selecteur)) {
      const ou = `${ecran}, fenêtre ${String(width)} × ${String(height)}`;
      expect(vue.hauteur, `${ou} : part visible en hauteur`).toBeGreaterThan(0.99);
      // Dans une bande, entrer ou sortir par le côté, c'est le défilement.
      if (!bande) expect(vue.largeur, `${ou} : part visible en largeur`).toBeGreaterThan(0.99);
      expect(vue.deformation, `${ou} : proportions`).toBeCloseTo(1, 1);
    }
  }
}

/** Le bandeau a sa hauteur, avec ou sans son illustration, et son crédit se lit par-dessus. */
async function verifierLeBandeau(page: Page, hauteur?: number) {
  for (const [width, height] of FENETRES) {
    await page.setViewportSize({ width, height });
    const bandeau = page.locator('.bandeau');
    const mesure = () => bandeau.evaluate((b) => b.getBoundingClientRect().height);
    const avec = await mesure();
    if (hauteur !== undefined) expect(avec).toBeCloseTo(hauteur, 0);
    const images = page.locator('.bandeau__image, .bandeau__piste');
    await images.evaluate((i) => {
      (i as HTMLElement).style.display = 'none';
    });
    expect(await mesure()).toBe(avec);
    await images.evaluate((i) => {
      (i as HTMLElement).style.display = '';
    });
    const credit = page.locator('.bandeau__credit');
    await expect(credit).toBeInViewport({ ratio: 1 });
    await expect(credit).toContainText('Wizards of the Coast');
    expect(await contrasteDuTexte(page, credit)).toBeGreaterThan(4.5);
  }
}

/** Le bandeau d'ordinateur : 22rem de haut, comme avant. */
const HAUTEUR_DU_BANDEAU = 352;
const partie = (cartes: readonly [number, number]) =>
  JSON.stringify({
    game: {
      players: [
        { life: 20, poison: 0 },
        { life: 20, poison: 0 },
      ],
      history: [],
    },
    sides: cartes.map((n, i) => ({
      name: i === 0 ? 'Moi' : 'Adversaire',
      color: i === 0 ? 'R' : 'U',
      set: GRANDE_EXTENSION.code,
      seed: 0,
      card: `${GRANDE_EXTENSION.code}/${String(n)}`,
      chosen: true,
      source: 'all',
    })),
    showPoison: false,
    wins: [0, 0],
  });

test.describe('ordinateur', () => {
  test.use({ ...ORDINATEUR, contextOptions: { reducedMotion: 'reduce' } });

  for (const forme of FORMES) {
    test(`Illustration ${forme.nom} : entière sur chaque écran, à chaque taille de fenêtre`, async ({
      page,
      context,
    }) => {
      // Une quinzaine d'écrans, chacun à cinq tailles de fenêtre.
      test.slow();
      await simuler(context, [forme]);
      await page.goto('./');
      await saisirUnLot(page, GRANDE_EXTENSION, 'Avant-première', ['1', '2']);
      const lot = new URL(page.url()).hash.slice(1);
      await reglerLeBandeau(page, { source: 'chosen', display: 'one' });

      // La galerie, son bandeau et le menu du bandeau, puis le choix d'une carte.
      const galerie = `/extensions/${GRANDE_EXTENSION.code}`;
      await ouvrir(page, galerie);
      await verifierEntieres(page, 'galerie', '.bandeau__image');
      await verifierLeBandeau(page, HAUTEUR_DU_BANDEAU);
      if (captures) await page.screenshot({ path: `${captures}/entiere-galerie.png` });
      await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
      await verifierEntieres(page, 'menu du bandeau', '.bandeau-menu__vignette img');
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /galerie \(aperçu/ })
        .click();
      await verifierEntieres(page, 'choix d’une carte', '.illustrations__cadre img');

      // Le lot, et Mes cartes : la bande, et le bandeau de chaque extension.
      await ouvrir(page, lot);
      await verifierEntieres(page, 'lot', '.bandeau__image');
      await verifierLeBandeau(page);
      await ouvrir(page, '/mes-cartes');
      await verifierEntieres(page, 'Mes cartes, bandeau d’une extension', '.ext-bandeau__image');
      await verifierEntieres(page, 'Mes cartes, bande', '.bandeau__piste img', { bande: true });
      await verifierLeBandeau(page, HAUTEUR_DU_BANDEAU);

      // La bande des marquantes remplit la fenêtre jusqu'à droite, même toutes hautes.
      await reglerLeBandeau(page, { source: 'emblematic', display: 'scroll' });
      await ouvrir(page, galerie);
      await verifierEntieres(page, 'bande', '.bandeau__piste img', { bande: true });
      const bande = await vues(page, '.bandeau__piste img');
      expect(bande.at(-1)?.droite).toBeGreaterThan(2560);
      await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
      await verifierEntieres(page, 'menu, bande de trois', '.bandeau-menu__vignette img');

      // La Partie, menu fermé puis ouvert, et sa galerie.
      await page.evaluate(
        (valeur) => {
          localStorage.setItem('compagnon-cards.partie', valeur);
        },
        partie([1, 2]),
      );
      await ouvrir(page, '/partie');
      await verifierEntieres(page, 'Partie, fenêtre basse', '.partie__illustration img', {
        fenetres: FENETRES_BASSES,
      });
      await verifierEntieres(page, 'Partie', '.partie__illustration img');
      await expect(page.locator('.partie__credit').last()).toBeInViewport({ ratio: 1 });
      if (captures) await page.screenshot({ path: `${captures}/entiere-partie.png` });
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Réglages de Moi' }).click();
      await verifierEntieres(page, 'Partie, menu ouvert', '.partie__illustration img');
      await page.getByRole('button', { name: 'Choisir l’illustration de Moi' }).click();
      await verifierEntieres(page, 'galerie de la Partie', '.illustrations__cadre img');
    });
  }
});

test.describe('ordinateur, « Mon image »', () => {
  test.use(ORDINATEUR);

  test('La vignette de « Mon image » reste remplie : ce n’est pas une illustration de carte', async ({
    page,
    context,
  }) => {
    await simuler(context, [FORMES[2]]);
    await page.goto('./');
    await expect(page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) })).toBeVisible();
    await ouvrir(page, `/extensions/${GRANDE_EXTENSION.code}`);
    await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
    const menu = page.getByRole('dialog', { name: /^Bandeau de/ });
    await menu.getByRole('button', { name: 'Mon image', exact: true }).click();
    // Une image haute, faite d'un morceau de la page : aucun fichier dans le dépôt.
    const haute = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 300 } });
    await menu
      .getByLabel('Image à importer')
      .setInputFiles({ name: 'haute.png', mimeType: 'image/png', buffer: haute });
    const cadrer = page.getByRole('dialog', { name: 'Cadrer mon image' });
    await cadrer.getByRole('radio', { name: 'Remplir' }).click();
    await cadrer.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(cadrer).toBeHidden();
    await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
    await expect(menu.locator('.bandeau-menu__resume')).toContainText('Remplir');
    const vignette = await menu.locator('.bandeau-menu__vignette img').evaluate((image) => {
      const cadre = image.parentElement?.getBoundingClientRect();
      const boite = image.getBoundingClientRect();
      if (!cadre) throw new Error('cadre absent');
      return {
        remplissage: getComputedStyle(image).objectFit,
        largeur: boite.width / cadre.width,
        hauteur: boite.height / cadre.height,
        forme: cadre.width / cadre.height,
      };
    });
    expect(vignette.remplissage).toBe('cover');
    expect(vignette.largeur).toBeCloseTo(1, 2);
    // Plus haute que son cadre, qui la coupe : elle le remplit, comme avant.
    expect(vignette.hauteur).toBeGreaterThan(0.99);
    expect(vignette.forme).toBeCloseTo(4 / 3, 2);
  });
});

test.describe('ordinateur, bilan du scellé', () => {
  test.use(ORDINATEUR);

  test('Bilan du scellé : l’illustration du bandeau est entière', async ({ page, context }) => {
    // Les six boosters s'ouvrent un à un.
    test.slow();
    await simuler(context, FORMES);
    await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/mes-cartes`);
    await page.getByRole('button', { name: /Scellé simulé/ }).click();
    for (let n = 1; n <= 6; n += 1) {
      await expect(page.getByRole('heading', { name: `Booster ${String(n)} sur 6` })).toBeVisible();
      await (await ouvrirLeBooster(page)).click();
      await page.getByRole('button', { name: 'Résumé', exact: true }).click();
      await attendreLeResume(page);
      await page
        .getByRole('button', { name: n < 6 ? `Booster ${String(n + 1)} sur 6` : 'Voir le bilan' })
        .click();
    }
    await verifierEntieres(page, 'bilan', '.bilan__image');
    await expect(page.locator('.bilan__credit')).toContainText('Artiste Fictif');
    expect(await page.locator('.bilan__bandeau').evaluate((b) => b.clientHeight)).toBe(112);
  });
});

test.describe('ordinateur, bande qui défile', () => {
  test.use({ ...ORDINATEUR, viewport: { width: 2560, height: 1300 } });

  test('La bande de formes mêlées : ni saut, ni trou, une vitesse constante', async ({
    page,
    context,
  }) => {
    // Les illustrations arrivent en désordre, une par une.
    await simuler(context, FORMES, 150);
    await page.goto('./');
    await expect(page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) })).toBeVisible();
    // Les cartes d'abord (leur arrivée changerait l'ordre du tapis en route), sous une seule
    // illustration ; puis la bande, dont aucune illustration n'est encore sur l'appareil.
    await reglerLeBandeau(page, { source: 'chosen', display: 'one' });
    await ouvrir(page, `/extensions/${GRANDE_EXTENSION.code}`);
    await expect(page.getByText(/^\d+ cartes sur \d+$/)).toBeVisible();
    await reglerLeBandeau(page, { source: 'all', display: 'scroll', speed: 'rapide' });
    await page.reload();
    await expect(page.locator('.bandeau__piste img').first()).toBeAttached();

    // Le défilement, jusqu'à la sortie d'une illustration : à chaque image peinte, la place de chaque illustration vue.
    const releve = await page.evaluate(async () => {
      const piste = document.querySelector('.bandeau__piste');
      const bandeau = piste?.closest('.bandeau')?.getBoundingClientRect();
      if (!piste || !bandeau) throw new Error('bande absente');
      const debut = performance.now();
      let avant = new Map<Element, number>();
      let quand = debut;
      const vitesses: number[] = [];
      const sauts: number[] = [];
      let sorties = 0;
      let premiere = piste.firstElementChild;
      let pleine = 0;
      let trous = 0;
      let fin = debut + 12_000;
      while (performance.now() < fin) {
        const t = await new Promise<number>((suite) => requestAnimationFrame(suite));
        const places = new Map<Element, number>();
        for (const image of piste.querySelectorAll('img')) {
          const boite = image.getBoundingClientRect();
          const peinte = image.naturalWidth > 0 && getComputedStyle(image).visibility === 'visible';
          if (peinte && boite.left < bandeau.right) places.set(image, boite.left);
        }
        const pas = [...places].flatMap(([image, x]) => {
          const ancien = avant.get(image);
          return ancien === undefined ? [] : [ancien - x];
        });
        const [un] = pas;
        if (un !== undefined && t > quand) {
          // Toutes avancent du même pas : aucune n'est poussée par une autre.
          sauts.push(Math.max(...pas) - Math.min(...pas), Math.abs(un));
          // Au-delà de 100 ms sans rien peindre, l'appli borne le pas : ce n'est plus la vitesse.
          if (t - quand <= 100) vitesses.push(un, t - quand);
        }
        // Une fois pleine, la bande couvre le bandeau jusqu'à droite (à l'écart de 4 px près).
        const droite = Math.max(
          0,
          ...[...places.keys()].map((image) => image.getBoundingClientRect().right),
        );
        if (droite >= bandeau.right - 5) pleine += 1;
        else if (pleine > 0) trous += 1;
        if (piste.firstElementChild !== premiere) {
          sorties += 1;
          fin = Math.min(fin, performance.now() + 500);
        }
        premiere = piste.firstElementChild;
        avant = places;
        quand = t;
      }
      const somme = (rang: number) =>
        vitesses.reduce((total, v, i) => (i % 2 === rang ? total + v : total), 0);
      return {
        ecarts: Math.max(...sauts.filter((_, i) => i % 2 === 0)),
        pas: Math.max(...sauts.filter((_, i) => i % 2 === 1)),
        vitesse: (somme(0) / somme(1)) * 1000,
        sorties,
        pleine,
        trous,
      };
    });
    expect(releve.ecarts).toBeLessThan(0.5);
    // Un pas de plus de 20 px serait un saut (à cette vitesse, 100 ms en font 10).
    expect(releve.pas).toBeLessThan(20);
    expect(releve.sorties).toBeGreaterThanOrEqual(1);
    expect(releve.pleine).toBeGreaterThan(0);
    expect(releve.trous).toBe(0);
    // Une illustration au format courant (482 px et l'écart) toutes les 5 secondes.
    expect(releve.vitesse).toBeGreaterThan(90);
    expect(releve.vitesse).toBeLessThan(104);
  });
});

/** Les illustrations peintes dans le bandeau, avec leur place par rapport à la première. */
const peintes = (page: Page) =>
  page.locator('.bandeau__piste').evaluate((piste) => {
    const droite = piste.closest('.bandeau')?.getBoundingClientRect().right ?? 0;
    const images = [...piste.querySelectorAll('img')];
    const origine = images[0]?.getBoundingClientRect().left ?? 0;
    return images
      .map((image) => ({ image, boite: image.getBoundingClientRect() }))
      .filter(
        ({ image, boite }) =>
          image.naturalWidth > 0 &&
          getComputedStyle(image).visibility === 'visible' &&
          boite.left < droite,
      )
      .map(({ image, boite }) => ({
        src: image.src,
        place: boite.left - origine,
        finit: boite.right >= droite - 5,
      }));
  });

for (const immobile of [false, true]) {
  test.describe(`ordinateur, illustration bloquée${immobile ? ', animations réduites' : ''}`, () => {
    test.use({
      ...ORDINATEUR,
      viewport: { width: 2560, height: 1300 },
      contextOptions: { reducedMotion: immobile ? 'reduce' : 'no-preference' },
      // Les illustrations viennent toujours du réseau simulé, jamais d'un passage précédent.
      serviceWorkers: 'block',
    });

    test('Une illustration qui n’arrive pas ne vide pas la bande, et n’y pousse rien', async ({
      page,
      context,
    }) => {
      await simuler(context, FORMES);
      await page.goto('./');
      await expect(
        page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) }),
      ).toBeVisible();
      await ouvrir(page, `/extensions/${GRANDE_EXTENSION.code}`);
      await expect(page.getByText(/^\d+ cartes sur \d+$/)).toBeVisible();
      await reglerLeBandeau(page, { source: 'all', display: 'scroll' });
      await page.reload();
      const premiere = page.locator('.bandeau__piste img').first();
      const src = await premiere.getAttribute('src');
      if (!src) throw new Error('bande vide');

      // La première illustration de la bande reste sans réponse, jusqu'à nouvel ordre.
      let repondre: () => void = () => undefined;
      const attente = new Promise<void>((suite) => {
        repondre = suite;
      });
      await context.route(src, async (route) => {
        await attente;
        // Une illustration haute : à ses proportions, elle prendrait moins de place.
        return route.fulfill({
          body: illustration(FORMES[0]),
          contentType: 'image/svg+xml',
          headers: { 'access-control-allow-origin': '*' },
        });
      });
      await page.reload({ waitUntil: 'commit' });
      await expect(premiere).toHaveAttribute('src', src);

      // Les autres se montrent sans elle, jusqu'au bord droit.
      await expect
        .poll(async () => (await peintes(page)).at(-1)?.finit ?? false, { timeout: 4000 })
        .toBe(true);
      const avant = await peintes(page);
      expect(avant.length).toBeGreaterThanOrEqual(3);
      expect(avant.map((i) => i.src)).not.toContain(src);
      if (captures) {
        await page.screenshot({
          path: `${captures}/bloquee-${immobile ? 'immobile' : 'bouge'}.png`,
        });
      }

      // Elle arrive enfin : entière, à la place gardée, sans déplacer les autres.
      repondre();
      await expect.poll(async () => (await peintes(page))[0]?.src).toBe(src);
      const apres = new Map((await peintes(page)).map((i) => [i.src, i.place]));
      for (const image of avant) expect(apres.get(image.src)).toBeCloseTo(image.place, 0);
      const [vue] = await vues(page, '.bandeau__piste img');
      expect(vue?.hauteur).toBeGreaterThan(0.99);
      expect(vue?.deformation).toBeCloseTo(1, 1);
    });
  });
}

test.describe('téléphone', () => {
  test('Rien ne change sur téléphone : l’illustration couvre toujours sa zone', async ({
    page,
    context,
  }) => {
    await simuler(context, [FORMES[2]]);
    await page.goto('./');
    await saisirUnLot(page, GRANDE_EXTENSION, 'Avant-première', ['1']);
    await reglerLeBandeau(page, { source: 'chosen', display: 'one' });
    /** La boîte d'une image rapportée à celle de son cadre, et la façon de la remplir. */
    const cadrage = async (selecteur: string, cadre: string) => {
      await vues(page, selecteur);
      return page
        .locator(selecteur)
        .first()
        .evaluate((image, cadre) => {
          const zone = image.closest(cadre)?.getBoundingClientRect();
          if (!zone) throw new Error('cadre absent');
          const boite = image.getBoundingClientRect();
          const part = (n: number) => Math.round(n * 100);
          const style = getComputedStyle(image);
          return [
            part(boite.width / zone.width),
            part(boite.height / zone.height),
            style.objectFit,
            style.objectPosition,
          ];
        }, cadre);
    };

    await ouvrir(page, `/extensions/${GRANDE_EXTENSION.code}`);
    expect(page.viewportSize()?.width).toBe(412);
    expect(await cadrage('.bandeau__image', '.bandeau')).toEqual([100, 100, 'cover', '50% 30%']);
    await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
    const vignette = '.bandeau-menu__vignette';
    expect(await cadrage(`${vignette} img`, vignette)).toEqual([100, 100, 'cover', '50% 50%']);
    expect(
      await page.locator(vignette).evaluate((v) => v.clientWidth / v.clientHeight),
    ).toBeCloseTo(4 / 3, 1);
    await page.goto('./#/mes-cartes');
    expect(await cadrage('.ext-bandeau__image', '.ext-bandeau')).toEqual([
      78,
      100,
      'cover',
      '50% 30%',
    ]);
    expect((await cadrage('.bandeau__piste img', '.bandeau')).slice(0, 3)).toEqual([
      33,
      100,
      'cover',
    ]);
    await page.evaluate(
      (valeur) => {
        localStorage.setItem('compagnon-cards.partie', valeur);
      },
      partie([1, 2]),
    );
    await page.goto('./#/partie');
    expect(await cadrage('.partie__illustration img', '.partie__joueur')).toEqual([
      100,
      100,
      'cover',
      '50% 50%',
    ]);
    // Couché, le téléphone garde aussi son fond de Partie, sur la scène (36rem).
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await cadrage('.partie__illustration img', '.partie__joueur')).toEqual([
      68,
      100,
      'cover',
      '50% 30%',
    ]);
  });
});
