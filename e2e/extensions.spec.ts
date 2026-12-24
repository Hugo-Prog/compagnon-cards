import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  EXTENSION,
  EXTENSION_SCELLEE,
  GRANDE_EXTENSION,
  simulerScryfall,
} from './scryfall-simule.ts';
import { boite, captures, ORDINATEUR, perimerLeCache, saisirUnLot, semerUnDeck } from './outils.ts';

/*
 * L'écran Extensions (maquette v20, planches E, F et G), mesuré dans le navigateur : les blocs en
 * tuiles ou en bandeaux, l'onglet « Favorites », la recherche, et les états de la liste.
 */

/** Un nom de 82 caractères, plus long que tous les vrais : il est coupé dans son bloc. */
const NOM_LONG =
  'Chroniques des Royaumes engloutis : l’Appel des profondeurs et le Retour des Marées';

/** Remplace la liste des extensions par une longue liste fictive (les vraies cartes simulées restent). */
async function longueListe(context: BrowserContext) {
  const extension = (code: string, name: string, released_at: string, set_type = 'expansion') => ({
    object: 'set',
    code,
    name,
    released_at,
    set_type,
    card_count: 286,
    digital: false,
    icon_svg_uri: `https://svgs.scryfall.io/sets/${code}.svg`,
  });
  const data = [
    extension('xtr', NOM_LONG, '2027-02-05'),
    extension(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.nom, '2026-09-26'),
    extension(EXTENSION.code, 'Aube des Cendres : les Récits de la Terre inventée', '2026-08-30'),
    extension(
      'txx',
      'Jetons des Chroniques des Royaumes engloutis et des Marées',
      '2026-08-29',
      'token',
    ),
    ...Array.from({ length: 40 }, (_, i) =>
      extension(
        `z${String(10 + i)}`,
        `Extension inventée n° ${String(i + 1)}`,
        `20${String(25 - Math.floor(i / 4))}-0${String(9 - (i % 4) * 2)}-12`,
      ),
    ),
  ];
  await context.route('https://api.scryfall.com/sets', (route) =>
    route.fulfill({
      json: { object: 'list', has_more: false, data },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
}

/** Ouvre une fois une extension fictive : ses cartes sont alors sur l'appareil. */
async function ouvrir(page: Page, extension: { code: string; cartes: number }) {
  await page.goto(`./#/extensions/${extension.code}`);
  await expect(
    page.getByText(`${String(extension.cartes)} cartes sur ${String(extension.cartes)}`),
  ).toBeVisible({ timeout: 15_000 });
}

/** L'écran est posé : liste affichée, polices chargées, apparitions finies. */
async function ecranPose(page: Page) {
  await expect(page.locator('.sets__liste .ext-bloc__lien').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
  });
}

const afficherEn = (page: Page, setsDisplay: 'tuiles' | 'bandeaux') =>
  page.evaluate((forme) => {
    localStorage.setItem(
      'compagnon-cards.apparence',
      JSON.stringify({
        mode: 'sombre',
        ambiance: 'extension',
        fiche: null,
        motion: 'reduites',
        setsDisplay: forme,
      }),
    );
  }, setsDisplay);

const bloc = (page: Page, code: string) => page.locator(`.ext-bloc[data-code="${code}"]`);
const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Les défauts de mise en page des blocs : un texte qui dépasse, ou deux morceaux l'un sur l'autre. */
const defauts = (page: Page) =>
  page.evaluate(() => {
    const trouves: string[] = [];
    // Les deux onglets, au nom entier, l'un à côté ou en dessous de l'autre.
    for (const onglet of document.querySelectorAll('.sets__onglets button')) {
      if (onglet.scrollWidth > onglet.clientWidth + 1)
        trouves.push(`onglet coupé : ${onglet.textContent}`);
    }
    for (const element of document.querySelectorAll('.ext-bloc')) {
      const code = element.getAttribute('data-code') ?? '?';
      const cadre = element.getBoundingClientRect();
      /** Les lignes de texte dessinées, plus justes que la boîte de leur bloc. */
      const lignes = (selecteur: string) =>
        [...element.querySelectorAll(selecteur)].flatMap((e) => {
          const plage = document.createRange();
          plage.selectNodeContents(e);
          return [...plage.getClientRects()].filter((r) => r.width > 0);
        });
      const boites = (selecteur: string) =>
        [...element.querySelectorAll(selecteur)].map((e) => e.getBoundingClientRect());
      const morceaux: Record<string, DOMRect[]> = {
        surtitre: lignes('.ext-bloc__surtitre > span:last-child'),
        nom: boites('.ext-bloc__nom').length > 0 ? lignes('.ext-bloc__nom') : [],
        bas: lignes('.ext-bloc__credit, .ext-bloc__message'),
        pastilles: boites('.ext-bloc__pastille'),
        etoile: boites('.ext-bloc__etoile svg'),
      };
      for (const [nom, rects] of Object.entries(morceaux)) {
        for (const r of rects) {
          if (
            r.left < cadre.left ||
            r.right > cadre.right ||
            r.top < cadre.top - 1 ||
            r.bottom > cadre.bottom + 1
          )
            trouves.push(`${code} : ${nom} dépasse du bloc`);
        }
      }
      const paires = [
        ['pastilles', 'surtitre'],
        ['pastilles', 'nom'],
        ['pastilles', 'bas'],
        ['pastilles', 'etoile'],
        ['etoile', 'surtitre'],
        ['etoile', 'nom'],
        ['etoile', 'bas'],
      ] as const;
      for (const [a, b] of paires) {
        for (const x of morceaux[a] ?? []) {
          for (const y of morceaux[b] ?? []) {
            const large = Math.min(x.right, y.right) - Math.max(x.left, y.left);
            const haut = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
            if (large > 1 && haut > 2) trouves.push(`${code} : ${a} sur ${b}`);
          }
        }
      }
    }
    return trouves;
  });

test('des tuiles illustrées et créditées, sans une requête de plus à l’API', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const api: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.hostname === 'api.scryfall.com') api.push(url.pathname);
  });
  await page.goto('./');
  await ecranPose(page);
  await expect(bloc(page, EXTENSION.code)).toContainText(
    'Ouvre l’extension pour voir son illustration ici.',
  );
  // La liste et les symboles, comme avant : aucune recherche de cartes pour illustrer les blocs.
  expect(api.sort()).toEqual(['/sets', '/symbology']);

  await ouvrir(page, EXTENSION);
  await page.goto('./#/');
  await page.reload();
  await ecranPose(page);
  api.length = 0;
  const tuile = bloc(page, EXTENSION.code);
  await expect(tuile).toHaveClass(/ext-bloc--tuile/);
  await expect(tuile.locator('.ext-bloc__voile')).toBeAttached();
  await expect(tuile.locator('.ext-bloc__credit')).toBeVisible();
  await expect(tuile.locator('.ext-bloc__credit')).toContainText(
    /Illustration : Artiste Fictif · ™ & © Wizards of the Coast/,
  );
  // L'illustration elle-même n'est ni filtrée ni transparente.
  const style = await tuile.locator('.ext-bloc__image').evaluate((img) => {
    const { filter, opacity, maskImage, mixBlendMode } = getComputedStyle(img);
    return [filter, opacity, maskImage, mixBlendMode];
  });
  expect(style).toEqual(['none', '1', 'none', 'normal']);
  expect(api.filter((chemin) => chemin.startsWith('/cards'))).toEqual([]);
  if (captures) await page.screenshot({ path: `${captures}/extensions-tuiles.png` });

  // Tout le bloc mène à l'extension, pas seulement son nom.
  await tuile.click({ position: { x: 120, y: 20 } });
  await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();
});

test('des cartes gardées avant les images WebP : aucune ancienne image demandée', async ({
  page,
  context,
}) => {
  const images = await simulerScryfall(context);
  await ouvrir(page, EXTENSION);
  await perimerLeCache(page, EXTENSION);
  images.length = 0;
  await page.goto('./#/');
  await page.reload();
  await ecranPose(page);
  const tuile = bloc(page, EXTENSION.code);
  await expect(tuile).toContainText('Ouvre l’extension pour mettre à jour son illustration.');
  expect(images.filter((adresse) => /art_crop|\.jpg/.test(adresse))).toEqual([]);
  // Ouvrir l'extension suffit : ses images sont celles d'aujourd'hui. On regarde l'écran et non le
  // réseau : une image déjà vue pendant ce test peut sortir du cache du service worker.
  await ouvrir(page, EXTENSION);
  for (const images of ['.gallery img[src*="cards.scryfall.io"]', '.bandeau__image']) {
    await expect(page.locator(images).first()).toHaveAttribute('src', /\.webp/);
    await expect(page.locator(`${images}:not([src*=".webp"])`)).toHaveCount(0);
  }
  await page.goto('./#/');
  await expect(tuile.locator('.ext-bloc__voile')).toBeAttached();
});

test('le réglage « Afficher les extensions » passe aux bandeaux, et reste après un rechargement', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./#/reglages');
  const groupe = page.getByRole('group', { name: 'Afficher les extensions' });
  await expect(groupe.getByRole('radio', { name: /Tuiles/ })).toBeChecked();
  await groupe.getByRole('radio', { name: /Bandeaux/ }).check();
  await page.goto('./#/');
  await expect(bloc(page, EXTENSION.code)).toHaveClass(/ext-bloc--bandeau/);
  await page.reload();
  await expect(bloc(page, EXTENSION.code)).toHaveClass(/ext-bloc--bandeau/);
  await page.goto('./#/reglages');
  await expect(groupe.getByRole('radio', { name: /Bandeaux/ })).toBeChecked();
});

const TAILLES = [
  { width: 320, height: 568, colonnes: 1 },
  { width: 390, height: 844, colonnes: 1 },
  { width: 445, height: 815, colonnes: 1 },
  { width: 844, height: 390, colonnes: 2 },
  { width: 768, height: 1024, colonnes: 2 },
  { width: 1024, height: 768, colonnes: 2 },
  { width: 1440, height: 900, colonnes: 3 },
  { width: 2560, height: 1300, colonnes: 6 },
];

test('de 320 × 568 à 2560 × 1300, en tuiles et en bandeaux : rien ne déborde ni ne se chevauche', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await simulerScryfall(context);
  await longueListe(context);
  await saisirUnLot(page, EXTENSION, 'Lot', ['1', '2']);
  await saisirUnLot(page, EXTENSION_SCELLEE, 'Lot', ['1']);
  await semerUnDeck(page, { id: 'd1', nom: 'Deck', extension: EXTENSION.code, cartes: [] });
  for (const forme of ['tuiles', 'bandeaux'] as const) {
    await afficherEn(page, forme);
    await page.goto('./#/');
    await page.reload();
    await ecranPose(page);
    await page.getByLabel(/Afficher toutes les extensions/).check();
    await expect(bloc(page, EXTENSION.code).locator('.ext-bloc__credit')).toBeVisible();
    await expect(bloc(page, EXTENSION.code).getByRole('img', { name: '2 cartes' })).toBeVisible();
    await expect(
      bloc(page, EXTENSION.code).getByRole('img', { name: '1 deck gardé' }),
    ).toBeVisible();
    for (const { width, height, colonnes } of TAILLES) {
      await page.setViewportSize({ width, height });
      // Le double du texte ordinaire, réglé dans le téléphone, tient aussi.
      for (const taille of width < 640 ? ['100%', '125%', '200%'] : ['100%', '125%']) {
        await page.evaluate((t) => {
          document.documentElement.style.fontSize = t;
        }, taille);
        await ecranPose(page);
        const ou = `${forme}, ${String(width)} × ${String(height)}, texte à ${taille}`;
        expect(await debordement(page), ou).toBe(0);
        expect(await defauts(page), ou).toEqual([]);
        if (taille === '100%') {
          // Sur ordinateur, la recherche et la case s'arrêtent au bord de la dernière colonne.
          if (width >= 1440) {
            const bords = await page.evaluate(
              (n) =>
                ['.sets__recherche', '.sets__toggle', `.ext-ligne:nth-child(${String(n)})`].map(
                  (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().right ?? 0),
                ),
              colonnes,
            );
            expect(new Set(bords).size, `${ou} : ${bords.join(', ')}`).toBe(1);
          }
          const rangee = await page
            .locator('.sets__liste')
            .evaluate((l) => getComputedStyle(l).gridTemplateColumns.split(' ').length);
          expect(rangee, ou).toBe(colonnes);
          // Un produit spécial a la taille d'une tuile dans une grille de tuiles ; sur
          // téléphone, c'est un bloc bas.
          const special = await boite(bloc(page, 'txx'));
          const ordinaire = await boite(bloc(page, 'z30'));
          if (forme === 'tuiles' && colonnes > 1)
            expect(special.height, ou).toBeGreaterThanOrEqual(ordinaire.height);
          else if (colonnes === 1) expect(special.height, ou).toBeLessThan(ordinaire.height);
        }
      }
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '';
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
});

test('étoiler une extension : son onglet, le geste rattrapable, et le souvenir hors ligne', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./');
  await ecranPose(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const etoile = page.getByRole('button', { name: `Favorite : ${EXTENSION.nom}` });
  const zone = await boite(etoile);
  expect([zone.width, zone.height]).toEqual([44, 44]);
  await etoile.click();
  await expect(etoile).toHaveAttribute('aria-pressed', 'true');
  // On est resté dans la liste.
  await expect(page.locator('.sets__liste')).toBeVisible();
  await page.getByRole('button', { name: `Favorite : ${GRANDE_EXTENSION.nom}` }).click();

  // Hors ligne, après un rechargement : la liste vient du cache, les étoiles aussi.
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Favorites (2)' }).click();
  await expect(page.getByText('2 favorites')).toBeVisible();
  await expect(page.locator('.ext-bloc')).toHaveCount(2);
  await expect(page.getByLabel(/Afficher toutes les extensions/)).toHaveCount(0);

  // Une étoile retirée : le bloc ne bouge pas, et l'étoile est encore sous le doigt.
  const avant = await boite(etoile);
  await etoile.click();
  await expect(page.locator('.ext-ligne__note')).toContainText('n’est plus une favorite');
  expect(await boite(etoile)).toEqual(avant);
  await expect(etoile).toHaveAttribute('aria-pressed', 'false');
  if (captures) await page.screenshot({ path: `${captures}/extensions-favorites.png` });
  await page.getByRole('button', { name: 'Toutes' }).click();
  await page.getByRole('button', { name: 'Favorites (1)' }).click();
  await expect(page.locator('.ext-bloc')).toHaveCount(1);
  await expect(bloc(page, GRANDE_EXTENSION.code)).toBeVisible();
});

test('sur ordinateur, retirer une étoile ne déforme pas les blocs voisins', async ({ browser }) => {
  const context = await browser.newContext(ORDINATEUR);
  await simulerScryfall(context);
  await longueListe(context);
  const page = await context.newPage();
  await page.goto('./');
  await ecranPose(page);
  await page.evaluate(() => {
    localStorage.setItem(
      'compagnon-cards.extensions.favorites',
      JSON.stringify({ schemaVersion: 1, codes: ['z10', 'z11', 'z12', 'z13', 'z14'] }),
    );
  });
  await page.goto('./#/?vue=favorites');
  await page.reload();
  await ecranPose(page);
  const boites = () =>
    page.locator('.ext-bloc').evaluateAll((blocs) =>
      blocs.map((b) => {
        const { x, y, width, height } = b.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      }),
    );
  const avant = await boites();
  await page.getByRole('button', { name: 'Favorite : Extension inventée n° 2' }).click();
  // Elles se rangent toujours dans le même ordre, la première rangée au même endroit.
  const apres = await boites();
  expect(apres.slice(0, 3)).toEqual(avant.slice(0, 3));
  expect(apres.map(([, , l, h]) => [l, h])).toEqual(avant.map(([, , l, h]) => [l, h]));
  // La phrase est sous la rangée, sur toute sa largeur.
  const note = await boite(page.locator('.ext-ligne__note'));
  const [gauche = 0, haut = 0, , hauteur = 0] = avant[0] ?? [];
  expect(note.y).toBeGreaterThanOrEqual(haut + hauteur);
  expect(note.y).toBeLessThan(haut + hauteur + 24);
  expect(Math.round(note.gauche)).toBe(gauche);
  expect(Math.round(note.droite)).toBe((avant[2]?.[0] ?? 0) + (avant[2]?.[2] ?? 0));
  await context.close();
});

test('longue liste : la rangée reste en haut, et l’on revient d’une extension où l’on était', async ({
  page,
  context,
}) => {
  const images = await simulerScryfall(context);
  await longueListe(context);
  await ouvrir(page, EXTENSION);
  await page.goto('./#/');
  await page.reload();
  await ecranPose(page);
  await expect(page.locator('.ext-bloc')).toHaveCount(43);
  // La seule extension ouverte est près de l'écran : son illustration arrive d'abord, et une
  // seule fois. Le journal ne se vide qu'ensuite.
  await expect(bloc(page, EXTENSION.code).locator('.ext-bloc__voile')).toBeAttached();
  images.length = 0;
  const cible = bloc(page, 'z30');
  await cible.evaluate((e) => {
    e.scrollIntoView({ block: 'center' });
  });
  await expect(page.locator('.sets__barre')).toHaveAttribute('data-colle');
  const mention = await boite(page.locator('.layout__side'));
  const rangee = await boite(page.locator('.sets__barre'));
  expect(rangee.y).toBeCloseTo(mention.y + mention.height, 0);
  const position = await page.evaluate(() => scrollY);
  // Les blocs passent sous la rangée : un toucher y atteint l'onglet, pas une extension.
  await page.getByRole('button', { name: 'Toutes' }).click({ trial: true });

  await cible.getByRole('link').click();
  await expect(page).toHaveURL(/extensions\/z30/);
  await page.goBack();
  await ecranPose(page);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(position, -1);
  await expect(cible).toBeInViewport();

  // La loupe déplie la recherche sans quitter sa place dans la liste.
  await page.getByRole('button', { name: 'Recherche' }).click();
  const champ = page.getByRole('searchbox', { name: 'Rechercher une extension' });
  await expect(champ).toBeFocused();
  await expect(champ).toBeInViewport({ ratio: 1 });
  await champ.fill('n° 21');
  await expect(page.getByText('1 extension pour « n° 21 »')).toBeInViewport();
  expect(images).toEqual([]);
});

test('au clavier : du bloc à son étoile, et la recherche toujours à l’écran sur ordinateur', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...ORDINATEUR });
  await simulerScryfall(context);
  const page = await context.newPage();
  await page.goto('./');
  await ecranPose(page);
  await expect(page.getByRole('searchbox', { name: 'Rechercher une extension' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recherche' })).toHaveCount(0);
  const premier = page.locator('.ext-bloc').first();
  await page.getByLabel(/Afficher toutes les extensions/).focus();
  await page.keyboard.press('Tab');
  await expect(premier.getByRole('link')).toBeFocused();
  // Le contour entoure le bloc entier.
  await expect(premier).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await expect(premier.getByRole('button')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(premier.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  await expect(premier.getByRole('button')).toBeFocused();
  await context.close();
});

for (const { width, height } of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`la liste arrive sans rien faire sauter (${String(width)} px)`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height });
    await simulerScryfall(context);
    let repondre: () => void = () => undefined;
    const attente = new Promise<void>((resolve) => (repondre = resolve));
    await context.route('https://api.scryfall.com/sets', async (route) => {
      await attente;
      return route.fallback();
    });
    await page.goto('./');
    await expect(page.locator('.ext-bloc--attente')).toHaveCount(6);
    await page.evaluate(() => document.fonts.ready);
    const places = async () => [
      await boite(page.getByRole('button', { name: 'Toutes' })),
      await boite(page.getByRole('button', { name: /Favorites/ })),
      await boite(page.locator('.ext-bloc').first()),
    ];
    const avant = await places();
    // Le message est sous la rangée, au-dessus du premier bloc.
    const message = await boite(page.getByText('Chargement des extensions…'));
    expect(message.y).toBeGreaterThan((avant[0]?.y ?? 0) + (avant[0]?.height ?? 0));
    expect(message.y + message.height).toBeLessThanOrEqual(avant[2]?.y ?? 0);
    repondre();
    await ecranPose(page);
    expect(await places()).toEqual(avant);
  });
}

test('sous l’en-tête court, la rangée et la liste commencent où la maquette les met', async ({
  browser,
}) => {
  for (const { ecran, rangee, liste } of [
    { ecran: { viewport: { width: 390, height: 844 }, hasTouch: true }, rangee: 142, liste: 268 },
    { ecran: ORDINATEUR, rangee: 198, liste: 288 },
  ]) {
    const context = await browser.newContext(ecran);
    await simulerScryfall(context);
    const page = await context.newPage();
    await page.goto('./');
    await ecranPose(page);
    const ou = `${String(ecran.viewport.width)} px`;
    const haut = await boite(page.getByRole('button', { name: 'Toutes' }));
    expect(Math.abs(haut.y - rangee), `rangée, ${ou}`).toBeLessThanOrEqual(1);
    const bloc = await boite(page.locator('.ext-bloc').first());
    expect(Math.abs(bloc.y - liste), `liste, ${ou}`).toBeLessThanOrEqual(2);
    // La case garde 44 px sous le doigt.
    const { height } = await boite(page.locator('.sets__toggle'));
    expect(height, ou).toBeGreaterThanOrEqual(ecran.hasTouch ? 44 : 34);
    await context.close();
  }
});

for (const { width, height } of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`au clavier, le focus reste entre la rangée collée et le menu (${String(width)} px)`, async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await simulerScryfall(context);
    await longueListe(context);
    await page.goto('./');
    await ecranPose(page);
    /** Le focus est-il en vue ? Dit sinon de combien il dépasse, en haut ou en bas. */
    const dehors = () =>
      page.evaluate(() => {
        const focus = document.activeElement;
        const code = focus?.closest('.ext-bloc')?.getAttribute('data-code');
        const barre = document.querySelector('.sets__barre')?.getBoundingClientRect();
        if (!focus || !code || !barre) return null;
        const { top, bottom } = focus.getBoundingClientRect();
        const menu = document.querySelector('.main-nav')?.getBoundingClientRect();
        const bas = menu && menu.top > innerHeight / 2 ? menu.top : innerHeight;
        const trop = Math.round(Math.max(barre.bottom - top, bottom - bas));
        return trop > 0 ? `${code} : ${String(trop)} px` : '';
      });
    for (const forme of ['tuiles', 'bandeaux'] as const) {
      await afficherEn(page, forme);
      await page.reload();
      await ecranPose(page);
      const caches: string[] = [];
      await page.locator('.ext-bloc__lien').first().focus();
      for (const touche of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 60; i += 1) {
          await page.keyboard.press(touche);
          const ou = await dehors();
          if (ou) caches.push(`${forme}, ${touche}, ${ou}`);
        }
      }
      expect(caches).toEqual([]);
    }
  });
}

test('la liste : blocs d’attente à la taille des vrais, erreur, puis nouvel essai', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  let repondre: () => void = () => undefined;
  let essais = 0;
  await context.route('https://api.scryfall.com/sets', async (route) => {
    essais += 1;
    if (essais === 1) return route.fulfill({ status: 500, body: '' });
    await new Promise<void>((resolve) => (repondre = resolve));
    return route.fallback();
  });
  await page.goto('./');
  const alerte = page.getByRole('alert');
  await expect(alerte).toContainText('Impossible de charger la liste des extensions', {
    timeout: 20_000,
  });
  await expect(page.locator('.ext-bloc')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Toutes' })).toHaveCount(0);

  await alerte.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByText('Chargement des extensions…')).toBeVisible();
  await expect(page.locator('.ext-bloc--attente')).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Toutes' })).toBeVisible();
  const attente = await boite(page.locator('.ext-bloc--attente').first());
  await expect.poll(() => essais).toBe(2);
  repondre();
  await ecranPose(page);
  const vrai = await boite(page.locator('.ext-bloc').first());
  expect([vrai.width, vrai.height]).toEqual([attente.width, attente.height]);
});
