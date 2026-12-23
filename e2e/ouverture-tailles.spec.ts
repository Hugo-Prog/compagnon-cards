import { expect, test, type Page } from '@playwright/test';
import { captures, ORDINATEUR } from './outils.ts';
import {
  allerJusquA,
  attendreLAppui,
  carteSuivante,
  ouvrirJusquALaPile,
  revelation,
} from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * L'ouverture d'un booster « en grand » : la pile face cachée (qui est le bouton) et la carte
 * révélée sont mesurées à l'écran, sur téléphone et sur ordinateur, et rien ne déborde ni ne
 * passe sous l'en-tête, le pied ou la mention, quelle que soit la hauteur de la fenêtre.
 */

interface Boite {
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/**
 * La place à l'écran des éléments (ceux qui existent). `tout` : la boîte qui englobe aussi les
 * descendants (les cartes d'une pile, tournées, dépassent de la boîte de leur parent).
 */
async function boites(page: Page, selecteurs: Record<string, string>, tout: readonly string[]) {
  return page.evaluate(
    ({ selecteurs, tout }) => {
      const boite = (r: DOMRect) => ({ x: r.x, y: r.y, largeur: r.width, hauteur: r.height });
      const sortie: Record<string, Boite> = {};
      for (const [nom, selecteur] of Object.entries(selecteurs)) {
        const element = document.querySelector(selecteur);
        if (!element) continue;
        let r = element.getBoundingClientRect();
        // Le titre : la place de son texte, pas celle de sa ligne (qui va jusqu'au bord).
        if (nom === 'titre') {
          const texte = document.createRange();
          texte.selectNodeContents(element);
          r = texte.getBoundingClientRect();
        }
        if (tout.includes(nom)) {
          for (const enfant of element.querySelectorAll('*')) {
            const e = enfant.getBoundingClientRect();
            if (e.width === 0 || e.height === 0) continue;
            const x = Math.min(r.x, e.x);
            const y = Math.min(r.y, e.y);
            r = new DOMRect(x, y, Math.max(r.right, e.right) - x, Math.max(r.bottom, e.bottom) - y);
          }
        }
        sortie[nom] = boite(r);
      }
      return {
        boites: sortie,
        fenetre: { largeur: window.innerWidth, hauteur: window.innerHeight },
        page: {
          largeur: document.documentElement.scrollWidth,
          hauteur: document.documentElement.scrollHeight,
        },
      };
    },
    { selecteurs, tout },
  );
}

const chevauche = (a: Boite, b: Boite) =>
  a.x < b.x + b.largeur - 0.5 &&
  b.x < a.x + a.largeur - 0.5 &&
  a.y < b.y + b.hauteur - 0.5 &&
  b.y < a.y + a.hauteur - 0.5;

/** Rien ne sort de la fenêtre, la page ne défile pas, et les blocs ne se recouvrent pas. */
function verifierSansDebordement(
  mesure: Awaited<ReturnType<typeof boites>>,
  separes: readonly (readonly [string, string])[],
) {
  const { fenetre, page } = mesure;
  expect(page.largeur, 'la page ne défile pas en largeur').toBeLessThanOrEqual(fenetre.largeur);
  expect(page.hauteur, 'la page ne défile pas en hauteur').toBeLessThanOrEqual(fenetre.hauteur);
  for (const [nom, b] of Object.entries(mesure.boites)) {
    expect(b.x, `${nom} : bord gauche dans la fenêtre`).toBeGreaterThanOrEqual(-0.5);
    expect(b.y, `${nom} : bord haut dans la fenêtre`).toBeGreaterThanOrEqual(-0.5);
    expect(b.x + b.largeur, `${nom} : bord droit dans la fenêtre`).toBeLessThanOrEqual(
      fenetre.largeur + 0.5,
    );
    expect(b.y + b.hauteur, `${nom} : bord bas dans la fenêtre`).toBeLessThanOrEqual(
      fenetre.hauteur + 0.5,
    );
  }
  for (const [a, b] of separes) {
    const [premiere, seconde] = [mesure.boites[a], mesure.boites[b]];
    if (!premiere || !seconde) continue;
    expect(chevauche(premiere, seconde), `${a} ne recouvre pas ${b}`).toBe(false);
  }
}

/** Mesure la pile face cachée : sa carte du dessus, le bouton entier (cartes étalées comprises). */
async function mesurerPile(page: Page) {
  const mesure = await boites(
    page,
    {
      entete: '.scelle__entete',
      titre: '.scelle__titre',
      simulation: '.scelle__simulation',
      carte: '.pile__cartes',
      pile: '.pile__bouton',
      textes: '.pile__textes',
      tout: '.scelle__tout',
      mention: '.scelle__mention',
    },
    ['pile'],
  );
  verifierSansDebordement(mesure, [
    ['pile', 'entete'],
    ['pile', 'simulation'],
    ['titre', 'simulation'],
    ['pile', 'textes'],
    ['pile', 'mention'],
    ['textes', 'mention'],
    // « Tout dévoiler », sous la pile : ni sur elle, ni sur la mention.
    ['pile', 'tout'],
    ['tout', 'mention'],
  ]);
  const carte = mesure.boites.carte;
  if (!carte) throw new Error('pile absente');
  // Une carte entière, à ses proportions (63 × 88).
  expect(carte.largeur / carte.hauteur).toBeCloseTo(63 / 88, 2);
  return {
    hauteur: carte.hauteur / mesure.fenetre.hauteur,
    largeur: carte.largeur / mesure.fenetre.largeur,
  };
}

/** Mesure la carte révélée, la pile des cartes restantes et son compte. */
async function mesurerCarte(page: Page) {
  // La carte arrive et se retourne : on la regarde une fois posée, son image chargée.
  await page
    .locator('.revelation__entree')
    .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await expect(page.locator('.revelation .carte-image')).toHaveJSProperty('complete', true);
  const mesure = await boites(
    page,
    {
      entete: '.scelle__entete',
      titre: '.scelle__titre',
      resume: '.scelle__entete .scelle__passer',
      simulation: '.scelle__simulation',
      tete: '.revelation__tete',
      carte: '.revelation__carte',
      reste: '.revelation__reste',
      dos: '.revelation__reste-cartes',
      compte: '.revelation__reste-compte',
      faces: '.revelation__faces',
      pied: '.revelation__pied',
      tout: '.scelle__tout',
      mention: '.scelle__mention',
    },
    ['reste', 'dos'],
  );
  verifierSansDebordement(mesure, [
    ['carte', 'entete'],
    ['carte', 'simulation'],
    ['carte', 'tete'],
    ['carte', 'pied'],
    ['carte', 'mention'],
    ['reste', 'entete'],
    ['reste', 'simulation'],
    ['reste', 'tete'],
    ['reste', 'pied'],
    ['reste', 'mention'],
    ['compte', 'carte'],
    // Le compte est détaché de la pile : il ne mord pas sur les dos, même étalés.
    ['compte', 'dos'],
    ['compte', 'tete'],
    ['faces', 'carte'],
    ['faces', 'pied'],
    ['faces', 'mention'],
    ['faces', 'tete'],
    ['faces', 'compte'],
    ['tete', 'simulation'],
    ['titre', 'simulation'],
    ['titre', 'resume'],
    ['resume', 'simulation'],
    ['pied', 'mention'],
    // « Tout dévoiler », sous la carte (absent devant la dernière) : sur rien de tout cela.
    ['tout', 'carte'],
    ['tout', 'reste'],
    ['tout', 'faces'],
    ['tout', 'mention'],
  ]);
  const carte = mesure.boites.carte;
  if (!carte) throw new Error('carte absente');
  expect(carte.largeur / carte.hauteur).toBeCloseTo(63 / 88, 2);
  return {
    hauteur: carte.hauteur / mesure.fenetre.hauteur,
    largeur: carte.largeur / mesure.fenetre.largeur,
    reste: mesure.boites.reste,
    carte,
    // Une carte recto verso : « Voir l'autre face » prend un peu de place sous la carte.
    deuxFaces: mesure.boites.faces !== undefined,
  };
}

/** L'image de la carte est entière et telle quelle : ni recadrée, ni filtrée, ni transparente. */
async function verifierImageIntacte(page: Page) {
  const etat = await page.locator('.revelation .carte-image').evaluate((img) => {
    const image = img as HTMLImageElement;
    const style = getComputedStyle(image);
    const boite = image.getBoundingClientRect();
    const carte = image.closest('.revelation__carte')?.getBoundingClientRect();
    // Aucun filtre ni transparence, sur l'image comme sur ce qui la contient.
    const voiles: string[] = [];
    for (let e: Element | null = image; e && e.tagName !== 'MAIN'; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.filter !== 'none' || s.opacity !== '1' || s.mixBlendMode !== 'normal')
        voiles.push(`${e.className}: ${s.filter} ${s.opacity} ${s.mixBlendMode}`);
    }
    return {
      ajustement: style.objectFit,
      voiles,
      chargee: image.naturalWidth > 0,
      // L'image remplit exactement le bouton de la carte : rien n'est coupé.
      ecart: carte
        ? Math.max(
            Math.abs(boite.width - carte.width),
            Math.abs(boite.height - carte.height),
            Math.abs(boite.x - carte.x),
            Math.abs(boite.y - carte.y),
          )
        : Infinity,
      proportions: boite.width / boite.height,
    };
  });
  expect(etat.chargee).toBe(true);
  expect(etat.ajustement).toBe('contain');
  expect(etat.voiles).toEqual([]);
  expect(etat.ecart).toBeLessThan(1);
  expect(etat.proportions).toBeCloseTo(63 / 88, 2);
}

/** Le parcours commun : la pile, la première carte, la cinquième, puis la dernière. */
async function parcourir(page: Page, nom: string) {
  const pile = await ouvrirJusquALaPile(page);
  await expect(page.getByText('Simulation approximative')).toBeVisible();
  await expect(page.getByText('Contenu de fan non officiel')).toBeVisible();
  await expect(page.getByText('Touche la pile pour retourner la première carte')).toBeVisible();
  const taillePile = await mesurerPile(page);
  if (captures) await page.screenshot({ path: `${captures}/ouverture-${nom}-pile.png` });

  await pile.click();
  const revelation = page.getByRole('region', { name: 'Révélation des cartes' });
  const carte = revelation.getByRole('button', { name: /Carte suivante$|Voir le résumé$/ });
  await expect(carte).toBeFocused();
  await expect(page.getByText('Simulation approximative')).toBeVisible();
  await expect(page.getByText('Contenu de fan non officiel')).toBeVisible();
  await expect(revelation.getByText(/^\d+ cartes restantes$/)).toBeVisible();
  // Le dos des cartes de la pile n'est ni filtré ni rendu transparent.
  for (const dos of await revelation.locator('.revelation__reste .dos__image').all()) {
    await expect(dos).toHaveCSS('filter', 'none');
    await expect(dos).toHaveCSS('opacity', '1');
  }

  // Les cinq premières cartes, mesurées une à une.
  const mesures: Awaited<ReturnType<typeof mesurerCarte>>[] = [];
  for (let n = 1; n <= 5; n += 1) {
    await expect(revelation.getByText(new RegExp(`^Carte ${String(n)} sur \\d+$`))).toBeVisible();
    mesures.push(await mesurerCarte(page));
    await verifierImageIntacte(page);
    if (n === 1 && captures)
      await page.screenshot({ path: `${captures}/ouverture-${nom}-carte.png` });
    // La carte suivante : en touchant la carte, ou la pile des cartes restantes (son compte).
    if (n === 2) {
      await attendreLAppui(page);
      await revelation.getByText(/^\d+ cartes restantes$/).click();
    } else if (n < 5) await carteSuivante(page);
  }
  // La taille de référence : celle d'une carte ordinaire (le tirage peut sortir une carte recto
  // verso, qui cède un peu de hauteur à « Voir l'autre face » sur un petit écran).
  const reference = mesures.find((m) => !m.deuxFaces) ?? mesures[0];
  if (!reference) throw new Error('aucune carte mesurée');
  for (const m of mesures) {
    // Une carte ordinaire garde sa taille et sa place d'une carte à l'autre.
    if (!m.deuxFaces) expect(m.carte).toEqual(reference.carte);
    else expect(m.carte.largeur).toBeLessThanOrEqual(reference.carte.largeur + 0.5);
  }

  // Jusqu'à la dernière carte : la pile et son compte ont disparu, la carte n'a pas bougé.
  const total = Number(
    /sur (\d+)$/.exec((await revelation.getByText(/^Carte 5 sur/).textContent()) ?? '')?.[1],
  );
  for (let i = 5; i < total; i += 1) await carteSuivante(page);
  await expect(carte).toHaveAccessibleName(/Voir le résumé$/);
  await expect(revelation.getByText(/restante/)).toHaveCount(0);
  const derniere = await mesurerCarte(page);
  expect(derniere.reste).toBeUndefined();
  if (!derniere.deuxFaces) expect(derniere.carte).toEqual(reference.carte);
  await verifierImageIntacte(page);
  return { pile: taillePile, carte: reference };
}

test('Ouverture en grand, téléphone (Pixel 7) : pile à la moitié de la hauteur, carte sur 87 % de la largeur', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const { pile, carte } = await parcourir(page, 'telephone');
  // La pile : environ la moitié de la hauteur de l'écran (22 % avant).
  expect(pile.hauteur).toBeGreaterThan(0.48);
  expect(pile.hauteur).toBeLessThan(0.58);
  // La carte révélée : 87 % de la largeur (62 % avant) ; la pile restante dépasse derrière elle.
  expect(carte.largeur).toBeGreaterThan(0.85);
  expect(carte.largeur).toBeLessThan(0.89);
  const reste = carte.reste;
  if (!reste) throw new Error('pile restante absente');
  expect(reste.x + reste.largeur).toBeGreaterThan(carte.carte.x + carte.carte.largeur);
  expect(reste.y).toBeLessThan(carte.carte.y);
});

test.describe('Ouverture en grand, ordinateur (1440 × 900)', () => {
  test.use(ORDINATEUR);

  test('pile à 61 % de la hauteur, carte à 72 %, pile restante à côté', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    const { pile, carte } = await parcourir(page, 'ordinateur');
    expect(pile.hauteur).toBeGreaterThan(0.59);
    expect(pile.hauteur).toBeLessThan(0.63);
    expect(carte.hauteur).toBeGreaterThan(0.7);
    expect(carte.hauteur).toBeLessThan(0.74);
    // La pile restante est posée à droite de la carte, sans la toucher.
    const reste = carte.reste;
    if (!reste) throw new Error('pile restante absente');
    expect(reste.x).toBeGreaterThan(carte.carte.x + carte.carte.largeur);
  });
});

test.describe('Ouverture en grand, écran 2K (2560 × 1300)', () => {
  test.use({ ...ORDINATEUR, viewport: { width: 2560, height: 1300 } });

  test('la carte garde 72 % de la hauteur', async ({ page, context }) => {
    await simulerScryfall(context);
    const { pile, carte } = await parcourir(page, '2k');
    expect(pile.hauteur).toBeGreaterThan(0.59);
    expect(pile.hauteur).toBeLessThan(0.63);
    expect(carte.hauteur).toBeGreaterThan(0.7);
    expect(carte.hauteur).toBeLessThan(0.74);
  });
});

test.describe('Ouverture en grand, téléphone court (360 × 640)', () => {
  test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

  test('tout tient à l’écran, la pile et la carte restent grandes', async ({ page, context }) => {
    await simulerScryfall(context);
    const { pile, carte } = await parcourir(page, 'telephone-court');
    expect(pile.hauteur).toBeGreaterThan(0.45);
    expect(carte.hauteur).toBeGreaterThan(0.45);
    expect(carte.largeur).toBeGreaterThan(0.6);
  });
});

test.describe('Ouverture en grand, téléphone couché (844 × 390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('tout tient à l’écran, sans défilement', async ({ page, context }) => {
    await simulerScryfall(context);
    const { pile, carte } = await parcourir(page, 'telephone-couche');
    expect(pile.hauteur).toBeGreaterThan(0.45);
    expect(carte.hauteur).toBeGreaterThan(0.45);
  });
});

test.describe('Ouverture en grand, téléphone couché très court (568 × 320)', () => {
  test.use({ viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true });

  test('carte recto verso : « Voir l’autre face » se touche, la carte garde sa taille', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    const pile = await ouvrirJusquALaPile(page);
    await pile.click();
    // La taille d'une carte ordinaire, puis celle d'une carte recto verso.
    await allerJusquA(page, '.revelation:not(.revelation--deux-faces)');
    const ordinaire = await mesurerCarte(page);
    await allerJusquA(page, '.revelation--deux-faces');
    const rectoVerso = await mesurerCarte(page);
    expect(rectoVerso.deuxFaces).toBe(true);
    expect(rectoVerso.carte.largeur).toBeCloseTo(ordinaire.carte.largeur, 0);
    // Un vrai toucher, au centre du bouton : rien n'est posé dessus (ni la mention, ni le pied).
    await attendreLAppui(page);
    await page.getByRole('button', { name: /Voir l’autre face/ }).click();
    await expect(revelation(page).getByText('Face 2 sur 2')).toBeVisible();
    await expect(page.getByText('Contenu de fan non officiel')).toBeVisible();
  });
});

/** Le style d'une extension, partout dans l'appli (Réglages › Ambiance). */
async function choisirLeStyle(page: Page, fiche: string) {
  await page.addInitScript((style) => {
    localStorage.setItem(
      'compagnon-cards.apparence',
      JSON.stringify({ mode: 'sombre', ambiance: 'fiche', fiche: style }),
    );
  }, fiche);
}

test.describe('Révélation, écran très étroit (320 × 568)', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test('le titre ne passe pas sous « Résumé »', async ({ page, context }) => {
    await simulerScryfall(context);
    const pile = await ouvrirJusquALaPile(page);
    await pile.click();
    await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Résumé' })).toBeVisible();
    await mesurerCarte(page);
  });
});

test.describe('Révélation, écran étroit (360 × 640), titres larges de Star Trek', () => {
  test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

  test('le titre ne passe pas sous « Résumé »', async ({ page, context }) => {
    await simulerScryfall(context);
    await choisirLeStyle(page, 'trk/espace');
    const pile = await ouvrirJusquALaPile(page);
    await pile.click();
    await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
    // La police du style est chargée : c'est elle qu'on mesure.
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() =>
        page.locator('.scelle__titre').evaluate((titre) => getComputedStyle(titre).fontFamily),
      )
      .toContain('Michroma');
    await mesurerCarte(page);
  });
});
