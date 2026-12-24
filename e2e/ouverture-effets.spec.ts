import { expect, test, type Locator, type Page } from '@playwright/test';
import { ORDINATEUR } from './outils.ts';
import {
  allerJusquA,
  attendreLAppui,
  attendreLaCartePosee,
  carteRevelee,
  carteSuivante,
  contrasteDuTexte,
  ecart,
  lireLesPixels,
  ouvrirJusquALaPile,
  revelation,
  traitSurSonFond,
} from './ouverture-outils.ts';
import { EXTENSION_SCELLEE, simulerScryfall } from './scryfall-simule.ts';

/*
 * Les effets de rareté autour de la carte révélée en grand, regardés tels qu'ils sont peints :
 * ils ne gênent la lecture d'aucun texte (thème clair compris), ne sortent pas de l'écran, et
 * le filet d'une carte fait bien le tour de la carte, pile restante comprise. Et la première
 * carte n'arrive jamais vide : son image est demandée avant qu'on touche la pile.
 */

/** Le thème clair de l'appli (Parchemin), quelle que soit l'extension. */
async function passerEnThemeClair(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'compagnon-cards.apparence',
      JSON.stringify({ mode: 'clair', ambiance: 'classique' }),
    );
  });
}

/** Les textes de l'écran de révélation, ceux qui doivent rester lisibles quoi qu'il arrive. */
const textes = (page: Page) => ({
  'le titre': page.locator('.scelle__titre'),
  '« Résumé »': page.locator('.scelle__entete .scelle__passer'),
  '« Simulation approximative »': page.locator('.scelle__simulation .badge-simulation'),
  'la place de la carte': page.locator('.revelation__position'),
  'l’aide': page.locator('.revelation__aide'),
  '« Contenu de fan non officiel »': page.locator('.scelle__mention'),
});

async function contrastes(page: Page): Promise<Record<string, number>> {
  const sortie: Record<string, number> = {};
  for (const [nom, texte] of Object.entries(textes(page)))
    sortie[nom] = await contrasteDuTexte(page, texte);
  return sortie;
}

/**
 * Arrête les effets qui tournent sans fin au pire instant pour la lecture : le halo au plus
 * large de sa lueur (il respire en 2 s, après 0,3 s d'attente), les rayons à l'instant donné de
 * leur tour. Une mesure prise au vol dépendrait de l'instant où elle tombe.
 */
async function figerLesEffets(page: Page, instantDesRayons: number) {
  await page.evaluate((instant) => {
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSAnimation)) continue;
      if (animation.animationName === 'rev-tourne') {
        animation.pause();
        animation.currentTime = instant;
      }
      if (animation.animationName.startsWith('rev-halo-')) {
        animation.pause();
        animation.currentTime = 1300;
      }
    }
  }, instantDesRayons);
}

/** Le dessin des rayons d'une mythique revient tous les 16 degrés : 6 s le tour, 267 ms. */
const INSTANTS_DES_RAYONS = [0, 67, 133, 200];

/**
 * Une mythique en thème clair : le voile sombre, les rayons et la lueur du halo restent dans
 * la scène, derrière la carte, sans passer sous les textes. Chaque texte garde, à chaque
 * instant, le contraste qu'il a devant une carte commune, et le libellé « Mythique » se lit sur
 * le fond clair. `seuils` : les textes dont on vérifie aussi le contraste en valeur.
 */
async function verifierLaMythiqueEnClair(
  page: Page,
  seuils = ['le titre', '« Contenu de fan non officiel »', 'l’aide'],
) {
  await passerEnThemeClair(page);
  const pile = await ouvrirJusquALaPile(page);
  await pile.click();
  // La référence : une carte sans effet de scène (commune ou peu commune), ici la première.
  await attendreLaCartePosee(page);
  await expect(revelation(page).locator('.fx-rev-scene')).toHaveCount(0);
  const reference = await contrastes(page);
  // La mythique est révélée en dernier.
  while ((await revelation(page).locator('.revelation__reste').count()) > 0)
    await carteSuivante(page);
  await expect(revelation(page)).toHaveAttribute('data-palier', 'mythique');
  await expect(revelation(page).locator('.fx-rev-voile')).toHaveCount(1);
  await expect(revelation(page).locator('.fx-rev-rayons')).toHaveCount(1);
  await attendreLaCartePosee(page);
  for (const instant of INSTANTS_DES_RAYONS) {
    await figerLesEffets(page, instant);
    const mesures = await contrastes(page);
    for (const [nom, contraste] of Object.entries(mesures)) {
      expect(
        contraste,
        `${nom} : aussi lisible que devant une carte commune (rayons à ${String(instant)} ms)`,
      ).toBeGreaterThan((reference[nom] ?? 0) * 0.95);
    }
    for (const nom of seuils)
      expect(mesures[nom], `${nom} : contraste suffisant`).toBeGreaterThan(4.5);
  }
  // Le libellé de rareté, en grandes lettres : au moins 3 pour 1 sur le fond clair.
  const libelle = revelation(page).locator('.revelation__rarete');
  await expect(libelle).toHaveText(/^Mythique/);
  expect(await contrasteDuTexte(page, libelle)).toBeGreaterThan(3);
}

test('Mythique en thème clair, téléphone : les textes et les mentions restent lisibles', async ({
  page,
  context,
}) => {
  await simulerScryfall(context, { mythiques: true });
  await verifierLaMythiqueEnClair(page);
});

test.describe('Mythique en thème clair, ordinateur', () => {
  // Densité 2 : les petits textes ont des lettres pleines, leur contraste se mesure bien.
  test.use({ ...ORDINATEUR, deviceScaleFactor: 2 });

  test('les textes et les mentions restent lisibles', async ({ page, context }) => {
    await simulerScryfall(context, { mythiques: true });
    await verifierLaMythiqueEnClair(page);
  });
});

test.describe('Mythique en thème clair, téléphone couché', () => {
  // La rareté à gauche de la carte, l'aide à droite, la mention juste sous la scène.
  test.use({ viewport: { width: 844, height: 390 } });

  test('les textes et les mentions restent lisibles', async ({ page, context }) => {
    await simulerScryfall(context, { mythiques: true });
    // La mention, en très petites lettres à cette densité, se compare à la carte commune.
    await verifierLaMythiqueEnClair(page, ['le titre', 'l’aide']);
  });
});

interface Boite {
  nom: string;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/**
 * Les éclats d'une carte brillante sont tous à l'écran, à côté de la carte : aucun ne tombe sur
 * un texte, ni ne se cache derrière la carte ou la pile restante.
 */
async function verifierLesEclats(page: Page) {
  await allerJusquA(page, '.revelation .fx-rev-eclat');
  await attendreLaCartePosee(page);
  const mesure = await page.evaluate(() => {
    const boite = (nom: string, r: DOMRect) => ({
      nom,
      x: r.x,
      y: r.y,
      largeur: r.width,
      hauteur: r.height,
    });
    const lettres = (element: Element) => {
      const texte = document.createRange();
      texte.selectNodeContents(element);
      return texte.getBoundingClientRect();
    };
    // Un éclat scintille (il grossit et rétrécit) : sa place est celle de sa taille entière.
    const eclats = [...document.querySelectorAll<HTMLElement>('.revelation .fx-rev-eclat')]
      .filter((e) => getComputedStyle(e).display !== 'none')
      .map((e, i) => {
        const r = e.getBoundingClientRect();
        const [cx, cy] = [r.x + r.width / 2, r.y + r.height / 2];
        return boite(
          `éclat ${String(i + 1)}`,
          new DOMRect(
            cx - e.offsetWidth / 2,
            cy - e.offsetHeight / 2,
            e.offsetWidth,
            e.offsetHeight,
          ),
        );
      });
    const obstacles = [
      ...[
        '.scelle__retour',
        '.scelle__titre',
        '.scelle__entete .scelle__passer',
        '.scelle__tout',
        '.badge-simulation',
        '.revelation__rarete',
        '.revelation__position',
        '.revelation__aide',
        '.scelle__mention',
      ].flatMap((s) => {
        const e = document.querySelector(s);
        return e ? [boite(s, lettres(e))] : [];
      }),
      ...[
        '.revelation__carte',
        '.revelation__reste-compte',
        '.revelation__faces',
        '.revelation__points',
        '.revelation__reste .paquet__carte',
      ].flatMap((s) =>
        [...document.querySelectorAll(s)].map((e) => boite(s, e.getBoundingClientRect())),
      ),
    ];
    return { eclats, obstacles, fenetre: { largeur: innerWidth, hauteur: innerHeight } };
  });
  expect(mesure.eclats.length, 'des éclats sont affichés').toBeGreaterThanOrEqual(3);
  const croise = (a: Boite, b: Boite) =>
    a.x < b.x + b.largeur &&
    b.x < a.x + a.largeur &&
    a.y < b.y + b.hauteur &&
    b.y < a.y + a.hauteur;
  for (const eclat of mesure.eclats) {
    expect(eclat.x, `${eclat.nom} : bord gauche à l’écran`).toBeGreaterThanOrEqual(0);
    expect(eclat.y, `${eclat.nom} : bord haut à l’écran`).toBeGreaterThanOrEqual(0);
    expect(eclat.x + eclat.largeur, `${eclat.nom} : bord droit à l’écran`).toBeLessThanOrEqual(
      mesure.fenetre.largeur,
    );
    expect(eclat.y + eclat.hauteur, `${eclat.nom} : bord bas à l’écran`).toBeLessThanOrEqual(
      mesure.fenetre.hauteur,
    );
    for (const obstacle of mesure.obstacles)
      expect(croise(eclat, obstacle), `${eclat.nom} ne croise pas ${obstacle.nom}`).toBe(false);
  }
}

for (const [nom, format] of Object.entries({
  'téléphone (390 × 844)': {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
  'téléphone court (360 × 640)': {
    viewport: { width: 360, height: 640 },
    isMobile: true,
    hasTouch: true,
  },
  'téléphone couché (844 × 390)': {
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  },
  'ordinateur (1440 × 900)': ORDINATEUR,
  'écran 2K (2560 × 1300)': { ...ORDINATEUR, viewport: { width: 2560, height: 1300 } },
})) {
  test.describe(`Carte brillante, ${nom}`, () => {
    test.use(format);

    test('les éclats restent à l’écran, hors des textes, de la carte et de la pile', async ({
      page,
      context,
    }) => {
      await simulerScryfall(context);
      await ouvrirJusquALaPile(page).then((pile) => pile.click());
      await verifierLesEclats(page);
    });
  });
}

/**
 * Le texte se lit à 4,5 pour 1 au moins, une fois l'écran posé. Le contraste se mesure sur une
 * capture : prise pendant que l'écran arrive en fondu (220 ms), elle donnait de temps en temps
 * 4,18 ou 4,47 pour un badge qui fait 5,1 à 5,8 une fois posé. On mesure donc jusqu'à ce que la
 * valeur y soit, au lieu d'une seule fois juste après l'ouverture de l'écran.
 */
async function attendreLeContraste(page: Page, texte: Locator, quoi: string) {
  await expect
    .poll(() => contrasteDuTexte(page, texte), { message: quoi, timeout: 5000 })
    .toBeGreaterThanOrEqual(4.5);
}

/*
 * « Simulation approximative » : la mention se lit partout où un booster est simulé, dans les
 * deux thèmes. En thème clair, l'or de la charte sur son propre voile ne fait que 2,5 pour 1 :
 * le texte du badge prend un or plus soutenu (`--or-texte`).
 */
for (const theme of ['sombre', 'clair'] as const) {
  test(`Thème ${theme} : le badge « Simulation approximative » se lit, devant la pile et pendant la révélation`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    if (theme === 'clair') await passerEnThemeClair(page);
    const badge = page.locator('.badge-simulation');
    const lisible = async (ou: string) => {
      await expect(badge, ou).toHaveCount(1);
      await badge.scrollIntoViewIfNeeded();
      await expect(badge, ou).toBeVisible();
      await attendreLeContraste(page, badge, `${ou} : contraste du badge`);
    };
    // La tuile « Scellé simulé » de « Mes cartes » : son fond est déjà teinté de l'accent.
    await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/mes-cartes`);
    await lisible('tuile du scellé');
    // L'écran d'ouverture : devant la pile, puis pendant la révélation.
    const pile = await ouvrirJusquALaPile(page);
    await lisible('devant la pile');
    await pile.click();
    await attendreLaCartePosee(page);
    await lisible('pendant la révélation');
  });
}

/*
 * Le badge de la tuile « Scellé simulé » est posé sur une surface déjà teintée de l'accent. En
 * sombre (thème de l'appli ou style d'une extension), son or est éclairci pour s'y lire ; en
 * clair, il garde le bronze des autres badges (`--or-texte`), validé par Hugo.
 */
for (const [nom, apparence] of [
  ['thème sombre de l’appli', { mode: 'sombre', ambiance: 'classique' }],
  ['style sombre de l’extension', null],
  ['thème clair de l’appli', { mode: 'clair', ambiance: 'classique' }],
] as const) {
  test(`Tuile « Scellé simulé », ${nom} : le badge se lit à 4,5 pour 1 au moins`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.addInitScript((choix) => {
      if (choix) localStorage.setItem('compagnon-cards.apparence', JSON.stringify(choix));
    }, apparence);
    await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/mes-cartes`);
    const badge = page.locator('.nouveau-lot__tuile--scelle .badge-simulation');
    await expect(badge).toHaveText('Simulation approximative');
    await badge.scrollIntoViewIfNeeded();
    await attendreLeContraste(page, badge, 'contraste du badge de la tuile');
    // La couleur du texte, comparée à celle des autres badges (`--or-texte`).
    const couleurs = await badge.evaluate((element) => {
      const temoin = document.createElement('span');
      temoin.style.color = 'var(--or-texte)';
      element.after(temoin);
      const lues = [getComputedStyle(element).color, getComputedStyle(temoin).color];
      temoin.remove();
      return lues;
    });
    if (apparence?.mode === 'clair') expect(couleurs[0]).toBe(couleurs[1]);
    else expect(couleurs[0]).not.toBe(couleurs[1]);
  });
}

const proche = (a: readonly number[], b: readonly number[], ecart: number) =>
  a.every((canal, i) => Math.abs(canal - (b[i] ?? 0)) <= ecart);

for (const theme of ['sombre', 'clair'] as const) {
  test(`Téléphone, thème ${theme} : le filet de rareté fait le tour de la carte, par-dessus la pile restante`, async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    if (theme === 'clair') await passerEnThemeClair(page);
    await ouvrirJusquALaPile(page).then((pile) => pile.click());
    // Une peu commune (ni brillante ni rare : le filet seul), avec des cartes encore en pile.
    await allerJusquA(
      page,
      '.revelation[data-palier="peu-commune"]:not(:has(.fx-rev-arc)):has(.revelation__reste)',
    );
    await attendreLaCartePosee(page);
    // Le halo respire : on l'arrête pour comparer des couleurs.
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) animation.pause();
    });
    const carte = await carteRevelee(page).boundingBox();
    if (!carte) throw new Error('carte absente');
    // Trois bandes de 6 px juste hors de la carte, en travers du filet : à gauche, la page est
    // derrière lui ; en haut et à droite, la pile restante.
    const large = 6;
    const bandes = {
      gauche: [
        {
          x: Math.floor(carte.x) - large,
          y: carte.y + carte.height * 0.3,
          width: large,
          height: 1,
        },
        'debut',
      ],
      haut: [
        { x: carte.x + carte.width * 0.6, y: Math.floor(carte.y) - large, width: 1, height: large },
        'debut',
      ],
      droite: [
        {
          x: Math.ceil(carte.x + carte.width),
          y: carte.y + carte.height * 0.3,
          width: large,
          height: 1,
        },
        'fin',
      ],
    } as const;
    for (const [cote, [zone, loin]] of Object.entries(bandes)) {
      const { trait, fond } = await traitSurSonFond(page, zone, loin);
      // Le filet se détache de ce qui est derrière lui : de la page comme des dos de la pile,
      // sur fond sombre comme sur fond clair.
      expect(
        ecart(trait, fond),
        `filet ${cote} (${trait.join(' ')}) sur son fond (${fond.join(' ')})`,
      ).toBeGreaterThan(75);
      // Sur fond sombre, le filet argenté est clair ; le dos des cartes de la pile est sombre.
      if (theme === 'sombre')
        expect(Math.min(...trait), `filet ${cote} : ${trait.join(' ')}`).toBeGreaterThan(110);
    }
    // Et rien n'est posé sur la carte : ni le filet ni le halo ne sont dans son bouton.
    await expect(carteRevelee(page).locator('[class*="fx-rev"]')).toHaveCount(0);
  });
}

test('La première carte : son image est demandée avant qu’on touche la pile, et la carte n’est jamais transparente', async ({
  page,
  context,
}) => {
  const imagesServies = await simulerScryfall(context);
  // Un réseau lent pour les images des cartes : 1,5 s chacune.
  const demandees: string[] = [];
  await context.route('https://cards.scryfall.io/**', async (route) => {
    demandees.push(route.request().url());
    await new Promise((fin) => setTimeout(fin, 1500));
    await route.fallback();
  });
  const pile = await ouvrirJusquALaPile(page);
  // Devant la pile, l'image de la première carte est déjà en route (une seule : pas tout le
  // booster), en grand format.
  await expect
    .poll(() => demandees.filter((url) => /\/(display|grid)\//.test(url)).length)
    .toBeGreaterThan(0);
  const avant = demandees.filter((url) => /\/(display|grid)\//.test(url));
  expect(avant).toHaveLength(1);
  await pile.click();
  const image = revelation(page).locator('.carte-image');
  await expect(image).toBeVisible();
  // Tant que l'image n'est pas arrivée, la carte retournée est opaque : on ne voit pas la
  // pile restante à travers elle.
  await attendreLaCartePosee(page);
  const carte = await carteRevelee(page).boundingBox();
  if (!carte) throw new Error('carte absente');
  if (!(await image.evaluate((img) => (img as HTMLImageElement).complete))) {
    const fond = await page
      .locator('.carte3d__recto')
      .evaluate((recto) => getComputedStyle(recto).backgroundColor);
    expect(fond).toMatch(/^rgb\(/);
    const { points } = await lireLesPixels(page, {
      x: carte.x + carte.width * 0.25,
      y: carte.y + carte.height * 0.1,
      width: carte.width * 0.5,
      height: 4,
    });
    const [premier] = points;
    if (!premier) throw new Error('capture vide');
    // Une surface unie : ni le dos ni les rayures d'une carte de la pile.
    expect(points.every((p) => proche(p, premier, 6))).toBe(true);
  }
  // L'image affichée est bien celle qui avait été demandée d'avance.
  await expect(image).toHaveJSProperty('complete', true);
  const affichee = await image.evaluate((img) => (img as HTMLImageElement).currentSrc);
  expect(avant).toContain(affichee);
  expect(imagesServies).toContain(affichee);
  // Ensuite, comme avant : l'image de la carte suivante se charge pendant qu'on regarde.
  await attendreLAppui(page);
  await expect
    .poll(() => demandees.filter((url) => /\/(display|grid)\//.test(url)).length)
    .toBeGreaterThan(1);
});

test('Le dos dessiné « CC » : les lettres sont au centre de leur médaillon', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Sans image de dos (hors ligne, carte sans dos connu), l'appli dessine le sien.
  await context.route('https://backs.scryfall.io/**', (route) => route.abort());
  await ouvrirJusquALaPile(page);
  const dos = page.locator('.pile__cartes .paquet__carte:last-child .dos__dessin');
  await expect(dos).toBeVisible();
  const carte = await dos.boundingBox();
  const lettres = await dos.locator('span').boundingBox();
  if (!carte || !lettres) throw new Error('dos dessiné absent');
  // Le médaillon, lu sur une colonne de points à gauche des lettres : là où la couleur change
  // du fond rayé au disque uni.
  const x = lettres.x - (lettres.x - carte.x) * 0.15;
  const colonne = await lireLesPixels(page, { x, y: carte.y, width: 1, height: carte.height });
  const lignes = colonne.points.filter((_, i) => i % colonne.largeur === 0);
  const disque = lignes.map((p) => proche(p, [44, 53, 102], 8));
  const [debut, fin] = [disque.indexOf(true), disque.lastIndexOf(true)];
  expect(debut, 'le médaillon est visible').toBeGreaterThan(0);
  const centreDisque = (debut + fin) / 2 / lignes.length;
  const centreLettres = (lettres.y + lettres.height / 2 - carte.y) / carte.height;
  expect(Math.abs(centreDisque - centreLettres)).toBeLessThan(0.015);
});
