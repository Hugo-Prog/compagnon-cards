import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { captures, ORDINATEUR } from './outils.ts';
import {
  BONUS_AVANT,
  EXTENSION,
  EXTENSION_BONUS,
  EXTENSION_SCELLEE,
  GRANDE_EXTENSION,
  simulerScryfall,
  type OptionsSimulation,
  type RechercheSimulee,
} from './scryfall-simule.ts';

/**
 * La barre de chargement des cartes, sur l'appli construite et un Scryfall simulé ralenti
 * (maquette v21, décision de Hugo du 24 décembre 2026) : la fenêtre au centre avec « Le
 * savais-tu ? », les cartes qui arrivent derrière, la fermeture par la croix ou par un clic en
 * dehors, la barre fine qui prend le relais, la fin ; puis ce qui ne doit pas clignoter (bon
 * réseau, cartes déjà sur l'appareil), le mode hors ligne, l'arrêt en route, la recherche
 * pendant le chargement et les autres écrans.
 *
 * Aucune requête de plus qu'avant : les pages demandées sont comptées.
 */

const TOTAL = EXTENSION_SCELLEE.cartes;
const TOUTES = `${String(TOTAL)} cartes sur ${String(TOTAL)}`;
/** « Contrée Scellée » par pages de 15 : trois pages anglaises, puis trois françaises. */
const PAGES = ['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2', 'fr 3'];
const GALERIE = `./#/extensions/${EXTENSION_SCELLEE.code}`;

async function installer(context: BrowserContext, options: OptionsSimulation = {}) {
  // Garde-fou : rien ne sort vers un vrai serveur, même si une route manquait.
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await simulerScryfall(context, options);
}

const demandees = (recherches: RechercheSimulee[]) =>
  recherches.map((r) => `${r.langue} ${String(r.page)}`);
const fenetre = (page: Page) =>
  page.getByRole('dialog', { name: `Chargement de ${EXTENSION_SCELLEE.nom}` });
const barreFine = (page: Page) => page.locator('.chargement-fin').getByRole('progressbar');
const tuiles = (page: Page) => page.locator('.gallery__grid > li');
const hautDeLaGrille = async (page: Page) =>
  (await page.locator('.gallery__grid').boundingBox())?.y ?? Number.NaN;

/**
 * Note, dès le chargement de la page, tout ce qui paraît à l'écran du chargement : la fenêtre,
 * la barre fine (avec l'instant où elle paraît et celui où elle part), le message de fin.
 */
async function surveiller(page: Page) {
  await page.addInitScript(() => {
    const vus = { fenetre: 0, barreDebut: 0, barreFin: 0, fin: 0 };
    (window as unknown as { vus: typeof vus }).vus = vus;
    new MutationObserver(() => {
      if (document.querySelector('.chargement-fenetre')) vus.fenetre += 1;
      const barre = document.querySelector('.chargement-fin [role="progressbar"]');
      if (barre && vus.barreDebut === 0) vus.barreDebut = performance.now();
      if (!barre && vus.barreDebut > 0 && vus.barreFin === 0) vus.barreFin = performance.now();
      if (document.body.textContent.includes('Toutes les cartes sont là')) vus.fin += 1;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
const vus = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          vus: { fenetre: number; barreDebut: number; barreFin: number; fin: number };
        }
      ).vus,
  );

test('réseau lent : la fenêtre paraît, les cartes arrivent derrière, la croix la ferme, la barre fine va jusqu’au bout', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500, recherches });
  await page.goto(GALERIE);

  // Écran vide depuis une seconde : la fenêtre, avec sa barre et « Le savais-tu ? ».
  const boite = fenetre(page);
  await expect(boite).toBeVisible();
  await expect(boite.getByRole('progressbar')).toBeVisible();
  await expect(boite.getByText('Le savais-tu ?')).toBeVisible();
  await expect(boite.locator('.savais-tu__phrase')).not.toBeEmpty();
  // Elle ne se ferme pas encore (rien à voir derrière), mais ne retient personne : la mention
  // de fan, les onglets et le menu de l'appli sont là, et rien ne les couvre.
  await expect(tuiles(page)).toHaveCount(0);
  await expect(boite.getByRole('button', { name: 'Fermer' })).toHaveCount(0);
  await expect(boite).toHaveAttribute('aria-modal', 'false');
  await expect(page.getByText(/contenu de fan non officiel/)).toBeVisible();
  for (const lien of [
    page.locator('.extension-onglets').getByRole('link', { name: 'Decks' }),
    page.locator('.main-nav').getByRole('link', { name: 'Réglages' }),
    page
      .locator('.extension')
      .getByRole('link', { name: /Extensions/ })
      .first(),
  ]) {
    await expect(lien).toBeVisible();
    // Un clic d'essai : Playwright vérifie que rien ne recouvre le lien.
    await lien.click({ trial: true });
  }
  if (captures) await page.screenshot({ path: `${captures}/chargement-fenetre-vide.png` });

  // La première page : les cartes derrière la fenêtre, intactes, et de quoi la fermer.
  await expect(tuiles(page)).toHaveCount(15);
  await expect(boite).toBeVisible();
  await expect(boite.getByText('Étape 1/2')).toBeVisible();
  await expect(boite.getByRole('progressbar')).toHaveAttribute(
    'aria-valuetext',
    `Étape 1 sur 2, cartes en anglais : 15 reçues sur ${String(TOTAL)}`,
  );
  await expect(boite.locator('.petite-carte--recue')).toHaveCount(1);
  await expect(page.getByText('Pour l’instant')).toBeVisible();
  const image = tuiles(page).first().locator('img');
  expect(
    await image.evaluate((img) => {
      const style = getComputedStyle(img);
      return [style.filter, style.opacity, style.clipPath, style.mixBlendMode];
    }),
  ).toEqual(['none', '1', 'none', 'normal']);
  if (captures) await page.screenshot({ path: `${captures}/chargement-fenetre-cartes.png` });

  // La croix : la fenêtre s'en va, la barre fine sous les onglets prend le relais.
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(boite).toHaveCount(0);
  await expect(barreFine(page)).toBeVisible();
  await expect(page.locator('.chargement-fin').getByText(/Étape [12]\/2/)).toBeVisible();
  await expect(page.locator('.extension-onglets [aria-current="page"]')).toBeFocused();
  if (captures) await page.screenshot({ path: `${captures}/chargement-barre-fine.png` });

  // La suite arrive toute seule ; la fenêtre ne revient pas.
  await expect(tuiles(page)).toHaveCount(TOTAL, { timeout: 20_000 });
  await expect(boite).toHaveCount(0);

  // La fin : la barre pleine un instant, puis elle s'efface sans que la grille bouge.
  await expect(page.getByText('✓ Toutes les cartes sont là')).toBeVisible({ timeout: 20_000 });
  await expect(barreFine(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByText(TOUTES)).toBeVisible();
  const avant = await hautDeLaGrille(page);
  await expect(page.locator('.chargement-fin--gone')).toBeAttached();
  await expect(barreFine(page)).toHaveCount(0);
  await expect(page.getByText('✓ Toutes les cartes sont là')).toHaveCount(0);
  expect(await hautDeLaGrille(page)).toBe(avant);

  // Les mêmes requêtes qu'avant ce chantier, pas une de plus.
  expect(demandees(recherches)).toEqual(PAGES);
});

test.describe('sur ordinateur', () => {
  test.use(ORDINATEUR);

  test('un clic en dehors ferme la fenêtre sans ouvrir la carte touchée', async ({
    page,
    context,
  }) => {
    await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500 });
    await page.goto(GALERIE);
    const boite = fenetre(page);
    await expect(boite).toBeVisible();
    await expect(tuiles(page)).toHaveCount(15);

    // Une carte visible derrière la fenêtre : on la touche à côté du panneau.
    const panneau = await boite.boundingBox();
    const carte = await tuiles(page).first().boundingBox();
    if (!panneau || !carte) throw new Error('fenêtre ou carte absente');
    const cible = { x: carte.x + 40, y: Math.min(carte.y + carte.height / 2, 860) };
    expect(cible.x).toBeLessThan(panneau.x);
    expect(cible.y).toBeGreaterThan(carte.y);
    await page.mouse.click(cible.x, cible.y);
    await expect(boite).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION_SCELLEE.code}$`));
    await expect(barreFine(page)).toBeVisible();
    // La fenêtre fermée, la même carte s'ouvre d'un clic.
    await page.mouse.click(cible.x, cible.y);
    await expect(page).toHaveURL(/#\/extensions\/hob\/cartes\//);

    // Retour à la galerie pendant le chargement : la barre fine, pas de fenêtre.
    await page.goBack();
    await expect(barreFine(page)).toBeVisible();
    await expect(boite).toHaveCount(0);
  });

  test('au clavier, le focus ne se cache pas derrière la fenêtre : elle se ferme quand il arrive sur une carte couverte', async ({
    page,
    context,
  }) => {
    await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500 });
    await page.goto(GALERIE);
    const boite = fenetre(page);
    await expect(boite).toBeVisible();
    await expect(tuiles(page)).toHaveCount(15);
    /** L'élément qui a le focus est-il hors du panneau de la fenêtre (ou dedans, à lui) ? */
    const focusVisible = () =>
      page.evaluate(() => {
        const actif = document.activeElement;
        const panneau = document.querySelector('.chargement-fenetre__panneau');
        if (!actif || actif === document.body || !panneau || panneau.contains(actif)) return true;
        const a = actif.getBoundingClientRect();
        const p = panneau.getBoundingClientRect();
        return !(a.left < p.right && a.right > p.left && a.top < p.bottom && a.bottom > p.top);
      });
    // On tabule depuis la fenêtre jusque dans les cartes : à chaque pas, le focus se voit.
    for (let pas = 0; pas < 40; pas += 1) {
      await page.keyboard.press('Tab');
      expect(await focusVisible(), `focus caché au pas ${String(pas + 1)}`).toBe(true);
      if (await page.evaluate(() => document.activeElement?.closest('.gallery__grid') !== null)) {
        break;
      }
    }
    await expect(page.locator('.gallery__grid a:focus')).toHaveCount(1);
    // La fenêtre couvrait les premières cartes : elle s'est fermée, la barre fine a pris le relais.
    await expect(boite).toHaveCount(0);
    await expect(barreFine(page)).toBeVisible();
  });

  test('Échap ferme la fenêtre dès que des cartes sont là, pas avant', async ({
    page,
    context,
  }) => {
    await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500 });
    await page.goto(GALERIE);
    const boite = fenetre(page);
    await expect(boite).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(boite).toBeVisible();
    await expect(tuiles(page)).toHaveCount(15);
    if (captures) await page.screenshot({ path: `${captures}/chargement-fenetre-ordinateur.png` });
    await page.keyboard.press('Escape');
    await expect(boite).toHaveCount(0);
    await expect(barreFine(page)).toBeVisible();
  });
});

for (const ecran of [
  { nom: 'petit téléphone (320 × 568)', viewport: { width: 320, height: 568 } },
  { nom: 'téléphone couché (844 × 390)', viewport: { width: 844, height: 390 } },
]) {
  test.describe(ecran.nom, () => {
    test.use({ viewport: ecran.viewport });

    test('la fenêtre tient entre le haut de l’écran et le menu, croix comprise', async ({
      page,
      context,
    }) => {
      await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500 });
      await page.goto(GALERIE);
      const boite = fenetre(page);
      await expect(boite).toBeVisible();
      /** La fenêtre et le menu du bas, une fois la page posée. */
      const mesurer = () =>
        page.evaluate(() => {
          const panneau = document.querySelector('.chargement-fenetre__panneau');
          const menu = document.querySelector('.main-nav');
          if (!panneau || !menu) throw new Error('fenêtre ou menu absent');
          const p = panneau.getBoundingClientRect();
          return {
            haut: p.top,
            bas: p.bottom,
            menu: menu.getBoundingClientRect().top,
            deborde: document.documentElement.scrollWidth > window.innerWidth,
          };
        });
      // Écran vide : la page a défilé d'elle-même pour montrer la fenêtre entière.
      await expect
        .poll(async () => {
          const m = await mesurer();
          return m.haut >= 0 && m.bas <= m.menu && !m.deborde;
        })
        .toBe(true);
      // Elle ne piège pas : le menu de l'appli reste à portée de doigt.
      await page.getByRole('link', { name: 'Guides', exact: true }).click({ trial: true });

      // Les premières cartes : elle reste entière, et la croix se touche.
      await expect(tuiles(page)).toHaveCount(15);
      await expect
        .poll(async () => {
          const m = await mesurer();
          return m.haut >= 0 && m.bas <= m.menu && !m.deborde;
        })
        .toBe(true);
      const croix = boite.getByRole('button', { name: 'Fermer' });
      await expect(croix).toBeInViewport({ ratio: 1 });
      await croix.click();
      await expect(boite).toHaveCount(0);
      await expect(barreFine(page)).toBeVisible();
    });
  });
}

for (const ecran of [
  { nom: 'petit téléphone (320 × 568)', largeur: 320, hauteur: 568, texte: 100 },
  { nom: 'téléphone étroit (360 × 640)', largeur: 360, hauteur: 640, texte: 100 },
  {
    nom: 'téléphone en gros caractères (390 × 844, texte à 125 %)',
    largeur: 390,
    hauteur: 844,
    texte: 125,
  },
]) {
  test.describe(ecran.nom, () => {
    test.use({ viewport: { width: ecran.largeur, height: ecran.hauteur } });

    test('la grille ne bouge pas, d’une page à l’autre ni à la fin, même quand la ligne de la barre passe sur deux lignes', async ({
      page,
      context,
    }) => {
      await installer(context, { cartesParPage: 15, delaiRechercheMs: 700 });
      if (ecran.texte !== 100) {
        await page.addInitScript((taille) => {
          const grossir = () => {
            document.documentElement.style.fontSize = `${String(taille)}%`;
          };
          grossir();
          document.addEventListener('DOMContentLoaded', grossir);
        }, ecran.texte);
      }
      await page.goto(GALERIE);
      await expect(tuiles(page)).toHaveCount(15);
      await page.keyboard.press('Escape');
      await expect(fenetre(page)).toHaveCount(0);
      await expect(barreFine(page)).toBeVisible();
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
      await expect(page.getByText(TOUTES)).toBeVisible();
      expect(await haut()).toBe(debut);
      await expect(page.locator('.chargement-fin--gone')).toBeAttached();
      expect(await haut()).toBe(debut);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
    });
  });
}

test.describe('cartes bonus servies les premières, comme le fait Scryfall quand leur code passe avant', () => {
  /** 30 cartes bonus « bba », puis les 60 de « bbb » et les 2 de « bbx », par pages de 15. */
  const BONUS = 30;
  const EN_TOUT = BONUS + GRANDE_EXTENSION.cartes + EXTENSION_BONUS.cartes;
  const OPTIONS = { cartesParPage: 15, delaiRechercheMs: 700, bonusDAbord: BONUS };
  const lienDe = (page: Page, rang: number) =>
    tuiles(page).nth(rang).locator('a').getAttribute('href');
  const tuileVers = (page: Page, lien: string) =>
    page.locator(`.gallery__grid > li:has(a[href="${lien}"])`);
  const hautDe = async (page: Page, lien: string) =>
    (await tuileVers(page, lien).boundingBox())?.y ?? Number.NaN;

  test('en haut de la galerie : les cartes déjà affichées ne descendent pas quand celles de l’extension arrivent', async ({
    page,
    context,
  }) => {
    await installer(context, OPTIONS);
    await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
    await expect(tuiles(page)).toHaveCount(15);
    // La fenêtre, si elle s'est ouverte : fermée, pour regarder la grille.
    await page.keyboard.press('Escape');
    await expect(fenetre(page)).toHaveCount(0);
    const premiere = (await lienDe(page, 0)) ?? '';
    expect(premiere).toContain(BONUS_AVANT.code.toUpperCase());
    // La page est posée avant la mesure : polices chargées (un changement de police déplace la
    // grille d'une fraction de pixel) et animations d'entrée des tuiles finies.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
          .map((animation) => animation.finished.catch(() => undefined)),
      );
    });
    const haut = await hautDe(page, premiere);

    // Les deux pages du bonus, puis deux pages de l'extension : elles se rangent à la suite.
    await expect(tuiles(page)).toHaveCount(BONUS + 30);
    expect(await lienDe(page, 0)).toBe(premiere);
    expect(await lienDe(page, BONUS)).toMatch(/\/cartes\/1$/);
    expect(await hautDe(page, premiere)).toBeCloseTo(haut, 0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // La liste complète prend son ordre définitif : l'extension d'abord, ses bonus ensuite.
    await expect(page.getByText(`${String(EN_TOUT)} cartes sur ${String(EN_TOUT)}`)).toBeVisible({
      timeout: 20_000,
    });
    expect(await lienDe(page, 0)).toMatch(/\/cartes\/1$/);
    expect(await lienDe(page, GRANDE_EXTENSION.cartes)).toBe(premiere);
  });

  // Chromium garde de lui-même sa place à ce qu'on regarde (l'ancrage du défilement), Safari
  // non : le second passage le coupe, pour que l'appli fasse le travail seule.
  for (const ancrage of [true, false]) {
    test(`après avoir fait défiler, ${ancrage ? 'avec' : 'sans'} l’ancrage du navigateur : la carte regardée reste sous le doigt jusqu’au rangement final`, async ({
      page,
      context,
    }) => {
      await installer(context, OPTIONS);
      await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
      if (!ancrage) {
        await page.evaluate(() => {
          document.documentElement.style.setProperty('overflow-anchor', 'none');
          document.body.style.setProperty('overflow-anchor', 'none');
        });
      }
      await expect(tuiles(page)).toHaveCount(BONUS);
      await page.keyboard.press('Escape');
      await expect(fenetre(page)).toHaveCount(0);
      // La treizième carte bonus amenée à 100 px du haut de l'écran : on est dans la grille.
      const regardee = (await lienDe(page, 12)) ?? '';
      await tuileVers(page, regardee).evaluate((tuile) => {
        window.scrollBy(0, tuile.getBoundingClientRect().top - 100);
      });
      const haut = await hautDe(page, regardee);
      expect(haut).toBeCloseTo(100, 0);
      const defilement = await page.evaluate(() => window.scrollY);

      // Les cartes de l'extension arrivent : à la suite, rien ne bouge.
      await expect(tuiles(page)).toHaveCount(BONUS + 30);
      expect(Math.abs((await hautDe(page, regardee)) - haut)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => window.scrollY)).toBe(defilement);

      // Le rangement final met 60 cartes au-dessus d'elle : la page défile d'autant, et la
      // carte est toujours au même endroit de l'écran.
      await expect(page.getByText(`${String(EN_TOUT)} cartes sur ${String(EN_TOUT)}`)).toBeVisible({
        timeout: 20_000,
      });
      expect(await lienDe(page, GRANDE_EXTENSION.cartes + 12)).toBe(regardee);
      expect(Math.abs((await hautDe(page, regardee)) - haut)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(defilement + 1000);
    });
  }
});

test('bon réseau : aucune fenêtre, et la barre ne paraît pas pour disparaître aussitôt', async ({
  page,
  context,
}) => {
  await installer(context);
  await surveiller(page);
  await page.goto(GALERIE);
  await expect(page.getByText(TOUTES)).toBeVisible();
  // Le temps que tout ce qui devait paraître ait paru, puis soit parti.
  await page.waitForTimeout(2500);
  const notes = await vus(page);
  expect(notes.fenetre).toBe(0);
  // Deux requêtes espacées de 600 ms : la barre a pu paraître à 0,4 s. Alors elle est restée
  // le temps d'être lue, jamais un éclair.
  if (notes.barreDebut > 0) {
    expect(notes.barreFin - notes.barreDebut).toBeGreaterThanOrEqual(500);
  }
  await expect(barreFine(page)).toHaveCount(0);
});

test('cartes déjà sur l’appareil : aucune barre, aucune fenêtre, aucune requête', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { recherches });
  await page.goto(GALERIE);
  await expect(page.getByText(TOUTES)).toBeVisible();
  const premieres = recherches.length;

  await surveiller(page);
  await page.reload();
  await expect(page.getByText(TOUTES)).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await vus(page)).toEqual({ fenetre: 0, barreDebut: 0, barreFin: 0, fin: 0 });
  await expect(page.locator('.chargement-fin')).toHaveCount(0);
  expect(recherches).toHaveLength(premieres);
});

test('hors ligne, extension jamais ouverte : le message habituel, ni barre ni fenêtre', async ({
  page,
  context,
}) => {
  await installer(context);
  // Une autre extension a déjà été ouverte : l'appli est là, pas les cartes de celle-ci.
  await page.goto(`./#/extensions/${EXTENSION.code}`);
  await expect(page.getByText(`${String(EXTENSION.cartes)} cartes sur`)).toBeVisible();
  await page
    .locator('.extension')
    .getByRole('link', { name: /Extensions/ })
    .first()
    .click();
  const lien = page.getByRole('link', { name: new RegExp(EXTENSION_SCELLEE.nom) });
  await expect(lien).toBeVisible();
  await context.route(/scryfall/, (route) => route.abort('internetdisconnected'));
  await context.setOffline(true);

  await lien.click();
  await expect(page.getByRole('alert')).toContainText('Tu es hors ligne');
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(fenetre(page)).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.locator('.chargement-fin')).toHaveCount(0);
  if (captures) await page.screenshot({ path: `${captures}/chargement-hors-ligne.png` });
});

test('connexion perdue en route : les cartes reçues restent, la barre se fige, « Réessayer » finit le travail', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 300, recherches });
  await page.goto(GALERIE);
  await expect(tuiles(page)).toHaveCount(15);

  // Le réseau tombe : la page suivante ne part pas.
  const couper = (route: Parameters<Parameters<BrowserContext['route']>[1]>[0]) =>
    route.abort('internetdisconnected');
  await context.route('https://api.scryfall.com/cards/search**', couper);
  await context.setOffline(true);

  const alerte = page.getByRole('alert');
  await expect(alerte).toContainText(
    'Le chargement s’est arrêté en route : la connexion a été perdue.',
  );
  await expect(alerte).toContainText(/Les \d+ cartes déjà affichées restent là\./);
  const recues = await tuiles(page).count();
  expect(recues).toBeGreaterThanOrEqual(15);
  expect(recues).toBeLessThan(TOTAL);
  await expect(page.getByText('Pour l’instant')).toBeVisible();
  await expect(page.locator('.chargement__piste--stopped')).toBeVisible();
  await expect(barreFine(page)).toHaveAttribute(
    'aria-valuetext',
    `Chargement arrêté : ${String(recues)} cartes reçues sur ${String(TOTAL)}`,
  );
  await expect(fenetre(page)).toHaveCount(0);
  if (captures) await page.screenshot({ path: `${captures}/chargement-connexion-perdue.png` });
  // Rien ne repart tout seul.
  const avant = recherches.length;
  await page.waitForTimeout(1500);
  expect(recherches).toHaveLength(avant);

  // Le réseau revient : « Réessayer » ne redemande que la suite, les cartes restent à l'écran.
  await context.unroute('https://api.scryfall.com/cards/search**', couper);
  await context.setOffline(false);
  await alerte.getByRole('button', { name: 'Réessayer' }).click();
  await expect(alerte).toHaveCount(0);
  expect(await tuiles(page).count()).toBeGreaterThanOrEqual(recues);
  await expect(page.getByText(TOUTES)).toBeVisible({ timeout: 20_000 });
  expect(demandees(recherches)).toEqual(PAGES);
});

test('un 429 pendant l’étape 1 : alerte, barre figée, rien ne repart seul, puis « Réessayer »', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  let refusee = false;
  await installer(context, {
    cartesParPage: 15,
    recherches,
    // La deuxième page des anglaises est refusée, une fois.
    refuser: (r) => {
      if (r.numero !== 2 || refusee) return false;
      refusee = true;
      return true;
    },
  });
  await page.clock.install();
  await page.goto(GALERIE);

  const alerte = page.getByRole('alert');
  await expect(alerte).toContainText('Le chargement s’est arrêté en route');
  await expect(alerte).toContainText('demande de ralentir');
  await expect(alerte).toContainText('Les 15 cartes déjà affichées restent là.');
  await expect(tuiles(page)).toHaveCount(15);
  await expect(page.getByText('Pour l’instant')).toBeVisible();
  await expect(barreFine(page)).toHaveAttribute(
    'aria-valuetext',
    `Chargement arrêté : 15 cartes reçues sur ${String(TOTAL)}`,
  );
  if (captures) await page.screenshot({ path: `${captures}/chargement-arret-429.png` });

  // L'arrêt demandé par Scryfall (40 secondes) est respecté : rien ne part, même à la main.
  await page.clock.fastForward(20_000);
  expect(recherches).toHaveLength(2);
  await alerte.getByRole('button', { name: 'Réessayer' }).click();
  await expect(alerte).toContainText('demande de ralentir');
  await expect(tuiles(page)).toHaveCount(15);
  expect(recherches).toHaveLength(2);

  // L'arrêt fini : la page refusée et les suivantes, pas la première.
  await page.clock.fastForward(21_000);
  await alerte.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByText(TOUTES)).toBeVisible({ timeout: 20_000 });
  expect(demandees(recherches).slice(2)).toEqual(PAGES.slice(1));
});

test('recherche pendant le chargement : la loupe ferme la fenêtre, et le résultat partiel est dit', async ({
  page,
  context,
}) => {
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 1500 });
  await page.goto(GALERIE);
  await expect(fenetre(page)).toBeVisible();
  const loupe = page.getByRole('button', { name: 'Recherche et filtres', exact: true });
  await expect(loupe).toBeDisabled();
  await expect(tuiles(page)).toHaveCount(15);

  // La loupe est en dehors de la fenêtre : la toucher la ferme, et ouvre la recherche.
  await loupe.click();
  await expect(fenetre(page)).toHaveCount(0);
  const champ = page.getByRole('searchbox');
  await expect(champ).toBeVisible();
  await expect(page.getByText(/^Recherche parmi les \d+ cartes déjà reçues\./)).toBeVisible();

  const noms = await page
    .locator('.gallery__grid > li img')
    .evaluateAll((images: HTMLImageElement[]) => images.map((image) => image.alt));
  const nom = noms[3] ?? '';
  await champ.fill(nom);
  await expect(tuiles(page)).toHaveCount(noms.filter((n) => n.includes(nom)).length);
  await expect(page.getByText('Pour l’instant')).toBeVisible();
  await expect(page.locator('.gallery__count--partiel')).toContainText(/carte sur \d+/);
  if (captures) await page.screenshot({ path: `${captures}/chargement-recherche.png` });

  // Étape 2 : toutes les cartes sont là, certaines encore sous leur nom anglais.
  await expect(
    page.getByText('Certaines cartes sont encore en anglais : leur nom français arrive.'),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Recherche parmi/)).toHaveCount(0);

  // À la fin, le compte est celui de l'extension entière, et les précisions s'en vont.
  await expect(page.getByText('Pour l’instant')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('.gallery__count')).toHaveText(new RegExp(`sur ${String(TOTAL)}$`));
  await expect(page.getByText(/encore en anglais/)).toHaveCount(0);
  await expect(champ).toHaveValue(nom);
});

test('fiche ouverte pendant le chargement : retournée, elle le reste quand le français arrive', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 700, recherches });
  // La première carte de « Contrée Scellée » est une commune recto verso.
  await page.goto(`${GALERIE}/cartes/1`);
  const image = page.locator('.card-details__image img');
  const retourner = page.getByRole('button', { name: 'Retourner la carte' });
  // Elle s'ouvre dès la première page, sans attendre les cinq autres.
  await expect(image).toHaveAttribute('src', /hob-101\.webp/);
  expect(recherches.length).toBeLessThan(PAGES.length);
  await retourner.click();
  await expect(image).toHaveAttribute('src', /hob-102\.webp/);

  // Le chargement va au bout (la dernière réponse met 0,7 s à venir) : la carte française
  // prend la place de sa jumelle anglaise sous la même adresse, la fiche garde la face choisie.
  await expect.poll(() => demandees(recherches), { timeout: 20_000 }).toEqual(PAGES);
  await page.waitForTimeout(1500);
  await expect(image).toHaveAttribute('src', /hob-102\.webp/);
  await expect(page.getByRole('heading', { level: 3, name: 'Revers 1' })).toBeVisible();
  await retourner.click();
  await expect(image).toHaveAttribute('src', /hob-101\.webp/);
});

test('scellé simulé sur un réseau lent : la barre dans la tuile, « Le savais-tu ? », puis les boosters', async ({
  page,
  context,
}) => {
  const recherches: RechercheSimulee[] = [];
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 900, recherches });
  await page.goto(`${GALERIE}/mes-cartes`);
  const tuile = page.locator('.nouveau-lot__tuile--scelle');
  await tuile.getByRole('button', { name: /Scellé simulé/ }).click();
  await expect(tuile.getByRole('progressbar')).toBeVisible();
  await expect(tuile.getByText(/Étape [12]\/2/)).toBeVisible();
  await expect(tuile.getByText('Le savais-tu ?')).toBeVisible({ timeout: 10_000 });
  if (captures) await page.screenshot({ path: `${captures}/chargement-scelle.png` });
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible({
    timeout: 30_000,
  });
  // Un seul téléchargement, partagé entre l'écran et la tuile.
  expect(demandees(recherches)).toEqual(PAGES);
});

test('decks proposés sur un réseau lent : le panneau d’attente et sa barre', async ({
  page,
  context,
}) => {
  await installer(context, { cartesParPage: 15, delaiRechercheMs: 900 });
  await page.goto(`${GALERIE}/decks/propositions`);
  await expect(page.getByRole('heading', { name: 'Préparation de tes decks' })).toBeVisible();
  const panneau = page.locator('.chargement-panneau');
  await expect(panneau.getByRole('progressbar')).toBeVisible();
  await expect(panneau.getByText('Le savais-tu ?')).toBeVisible({ timeout: 10_000 });
  if (captures) await page.screenshot({ path: `${captures}/chargement-decks.png` });
  // À la fin, le panneau laisse la place à l'écran habituel.
  await expect(panneau).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});
