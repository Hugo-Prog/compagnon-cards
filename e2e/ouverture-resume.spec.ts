import { expect, test, type Page } from '@playwright/test';
import { captures } from './outils.ts';
import { attendreLaPile, attendreLeResume, ouvrirJusquALaPile } from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * Le résumé d'un booster tient dans l'écran (retour de Hugo, 24 décembre 2026 : sur son
 * téléphone la page défilait, et les deux boutons du bas ne se voyaient pas). Mesuré à l'écran,
 * avec un booster de 14 cartes, le plus long que les profils livrés produisent : la page ne
 * défile pas, les deux boutons et les mentions sont en vue, toutes les cartes aussi, entières
 * et à leurs proportions. Du plus petit téléphone à l'ordinateur, debout et couché.
 */

/** Les proportions d'une carte : sa largeur pour une hauteur de 1. */
const PROPORTIONS = 63 / 88;
/** La plus petite largeur d'une carte du résumé : une cible tactile. */
const LARGEUR_MINIMALE = 44;

const resume = (page: Page) => page.getByRole('region', { name: /^Les \d+ cartes du booster$/ });

/** Ouvre le premier booster du scellé simulé (14 cartes) et va droit à son résumé. */
async function allerAuResume(page: Page) {
  await ouvrirJusquALaPile(page);
  await attendreLaPile(page);
  await page.getByRole('button', { name: /^Tout dévoiler/ }).click();
  await attendreLeResume(page);
  // La cascade des cartes est finie : elles sont à leur place.
  await resume(page).evaluate((zone) =>
    Promise.all(
      zone
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished),
    ),
  );
}

/** Ce que l'écran montre du résumé, mesuré dans la page. */
async function mesurer(page: Page) {
  return page.evaluate(() => {
    const boite = (element: Element | Range) => {
      const r = element.getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        largeur: r.width,
        hauteur: r.height,
        bas: r.bottom,
        droite: r.right,
      };
    };
    const un = (selecteur: string) => {
      const element = document.querySelector(selecteur);
      if (!element) throw new Error(`« ${selecteur} » absent de l’écran`);
      return element;
    };
    const tous = (selecteur: string) => [...document.querySelectorAll(selecteur)];
    const grille = un('.resume__grille');
    const titre = document.createRange();
    titre.selectNodeContents(un('.scelle__titre'));
    return {
      fenetre: { largeur: window.innerWidth, hauteur: window.innerHeight },
      page: {
        largeur: document.documentElement.scrollWidth,
        hauteur: document.documentElement.scrollHeight,
        defilement: window.scrollY,
      },
      rangement: grille.getAttribute('data-rangement'),
      grille: {
        ...boite(grille),
        visible: grille.clientHeight,
        contenu: grille.scrollHeight,
        colonnes: getComputedStyle(grille).gridTemplateColumns.split(' ').length,
      },
      cartes: tous('.resume__cadre').map(boite),
      images: tous('.resume__image .carte-image').map((image) => ({
        ...boite(image),
        ajustement: getComputedStyle(image).objectFit,
        // Rien n'est posé sur l'image : ni filtre, ni transparence, ni rognage.
        filtre: getComputedStyle(image).filter,
        opacite: getComputedStyle(image).opacity,
      })),
      autresFaces: tous('.resume__autre-face').map(boite),
      boutons: tous('.resume__actions button').map(boite),
      actions: boite(un('.resume__actions')),
      mention: boite(un('.scelle__mention')),
      aide: boite(un('.resume__aide')),
      badge: boite(un('.scelle__entete .badge-simulation')),
      titre: boite(titre),
    };
  });
}

type Mesure = Awaited<ReturnType<typeof mesurer>>;

/** La page ne défile pas, et les boutons et les mentions sont entiers dans l'écran. */
function verifierLEcran(mesure: Mesure) {
  const { fenetre } = mesure;
  expect(mesure.page.hauteur, 'la page ne défile pas en hauteur').toBeLessThanOrEqual(
    fenetre.hauteur,
  );
  expect(mesure.page.largeur, 'la page ne défile pas en largeur').toBeLessThanOrEqual(
    fenetre.largeur,
  );
  expect(mesure.page.defilement).toBe(0);
  expect(mesure.boutons).toHaveLength(2);
  for (const dans of [...mesure.boutons, mesure.mention, mesure.badge]) {
    expect(dans.y).toBeGreaterThanOrEqual(0);
    expect(dans.x).toBeGreaterThanOrEqual(0);
    expect(dans.bas).toBeLessThanOrEqual(fenetre.hauteur + 0.5);
    expect(dans.droite).toBeLessThanOrEqual(fenetre.largeur + 0.5);
  }
  // Des boutons faciles à toucher, sur une ligne de texte chacun.
  for (const bouton of mesure.boutons) {
    expect(bouton.hauteur).toBeGreaterThanOrEqual(44);
    expect(bouton.hauteur).toBeLessThan(60);
  }
  // Le badge « Simulation approximative » ne passe pas sur le titre.
  const cote = mesure.badge.x >= mesure.titre.droite - 0.5;
  const dessous = mesure.badge.y >= mesure.titre.bas - 0.5;
  expect(cote || dessous, 'le badge est à côté du titre, ou dessous').toBe(true);
}

/** Les cartes gardent leurs proportions, entières, sans rien posé sur leur image. */
function verifierLesCartes(mesure: Mesure, cartes: number) {
  expect(mesure.cartes).toHaveLength(cartes);
  expect(mesure.images).toHaveLength(cartes);
  const [premiere] = mesure.cartes;
  if (!premiere) throw new Error('aucune carte');
  expect(premiere.largeur).toBeGreaterThanOrEqual(LARGEUR_MINIMALE);
  mesure.cartes.forEach((carte, i) => {
    expect(carte.largeur).toBeCloseTo(premiere.largeur, 1);
    expect(carte.largeur / carte.hauteur).toBeCloseTo(PROPORTIONS, 2);
    // L'image remplit son cadre sans être déformée ni rognée.
    const image = mesure.images[i];
    if (!image) throw new Error('image absente');
    expect(image.largeur).toBeCloseTo(carte.largeur, 0);
    expect(image.hauteur).toBeCloseTo(carte.hauteur, 0);
    expect(image.ajustement).toBe('contain');
    expect(image.filtre).toBe('none');
    expect(image.opacite).toBe('1');
  });
}

/** Tout le booster est en vue : aucune carte coupée, cachée par les boutons ou hors de l'écran. */
function verifierToutEnVue(mesure: Mesure) {
  expect(mesure.rangement).toBe('ajuste');
  expect(mesure.grille.contenu, 'la grille ne défile pas').toBeLessThanOrEqual(
    mesure.grille.visible,
  );
  for (const element of [...mesure.cartes, ...mesure.autresFaces]) {
    expect(element.y).toBeGreaterThanOrEqual(mesure.grille.y - 0.5);
    expect(element.bas).toBeLessThanOrEqual(mesure.grille.bas + 0.5);
    expect(element.x).toBeGreaterThanOrEqual(0);
    expect(element.droite).toBeLessThanOrEqual(mesure.fenetre.largeur + 0.5);
    // Jamais sous les boutons du bas (ni derrière ceux de droite, téléphone couché).
    const auDessus = element.bas <= mesure.actions.y + 0.5;
    const aGauche = element.droite <= mesure.actions.x + 0.5;
    expect(auDessus || aGauche, 'aucune carte derrière les boutons').toBe(true);
  }
}

/**
 * La ligne d'aide (« Touche une carte pour la voir en grand… ») : sur un écran de 672 px de
 * haut ou moins, elle laisse sa place aux cartes (réduite à un point, toujours lue par un
 * lecteur d'écran) ; au-dessus, elle se lit sous les cartes.
 */
function verifierLAide(mesure: Mesure) {
  if (mesure.fenetre.hauteur <= 672) {
    expect(mesure.aide.largeur, 'aide masquée à l’œil sur un écran bas').toBeLessThanOrEqual(1);
    expect(mesure.aide.hauteur).toBeLessThanOrEqual(1);
  } else {
    expect(mesure.aide.hauteur, 'aide en vue sur un écran haut').toBeGreaterThan(12);
    expect(mesure.aide.largeur).toBeGreaterThan(100);
    expect(mesure.aide.y).toBeGreaterThanOrEqual(mesure.grille.bas - 0.5);
    expect(mesure.aide.bas).toBeLessThanOrEqual(mesure.actions.y + 0.5);
  }
}

/**
 * Les écrans mesurés. `rectoVerso` : l'écran est aussi mesuré avec des cartes recto verso, dont
 * le bouton « autre face » prend de la place sous la carte ; sa valeur dit si la grille peut
 * alors défiler, elle seule : `false`, jamais ; un nombre, à partir de ce nombre de cartes recto
 * verso (une par rangée au moins : les cartes ne passent pas sous leur largeur minimale).
 */
const ECRANS = [
  { nom: 'téléphone de Hugo', largeur: 445, hauteur: 815, rectoVerso: false },
  { nom: 'téléphone récent', largeur: 390, hauteur: 844 },
  { nom: 'petit téléphone', largeur: 360, hauteur: 640, rectoVerso: false },
  // Trois rangées : la grille défile quand chacune porte un bouton « autre face ».
  { nom: 'plus petit téléphone', largeur: 320, hauteur: 568, rectoVerso: 3 },
  { nom: 'téléphone couché', largeur: 844, hauteur: 390, rectoVerso: false },
  { nom: 'petit téléphone couché', largeur: 640, hauteur: 360 },
  // Deux rangées : la grille défile quand les deux portent un bouton « autre face ».
  { nom: 'plus petit téléphone couché', largeur: 568, hauteur: 320, rectoVerso: 2 },
  // Téléphone couché dont le navigateur garde ses barres : moins de 320 px de haut. Les cartes
  // sans bouton « autre face » y tiennent tout juste ; un seul bouton, et la grille défile.
  { nom: 'téléphone couché, barres du navigateur', largeur: 640, hauteur: 280, rectoVerso: 1 },
  { nom: 'petit téléphone couché, barres du navigateur', largeur: 568, hauteur: 250 },
  { nom: 'tablette', largeur: 768, hauteur: 1024 },
  { nom: 'ordinateur', largeur: 1440, hauteur: 900, rectoVerso: false },
] as const;

for (const ecran of ECRANS) {
  const taille = `${String(ecran.largeur)} × ${String(ecran.hauteur)}`;
  test.describe(`Résumé d’un booster, ${ecran.nom} (${taille})`, () => {
    const telephone = Math.min(ecran.largeur, ecran.hauteur) < 600;
    test.use({
      viewport: { width: ecran.largeur, height: ecran.hauteur },
      isMobile: telephone,
      hasTouch: telephone,
    });

    test('tout tient dans l’écran, sans défiler, boutons du bas en vue', async ({
      page,
      context,
    }) => {
      // Un booster comme ceux des extensions réelles : 14 cartes, aucune recto verso.
      await simulerScryfall(context, { terrain: true, sansRectoVerso: true });
      await allerAuResume(page);
      await expect(page.getByRole('heading', { name: 'Les 14 cartes du booster' })).toBeAttached();

      const mesure = await mesurer(page);
      verifierLEcran(mesure);
      verifierLesCartes(mesure, 14);
      verifierToutEnVue(mesure);
      verifierLAide(mesure);
      expect(mesure.autresFaces).toHaveLength(0);
      if (captures) {
        await page.screenshot({
          path: `${captures}/resume-${String(ecran.largeur)}x${String(ecran.hauteur)}.png`,
        });
      }

      // Les deux boutons répondent là où ils sont, sans faire défiler quoi que ce soit.
      await page.getByRole('button', { name: 'Revoir une à une' }).click();
      await expect(page.getByRole('region', { name: 'Révélation des cartes' })).toBeVisible();
    });

    if (!('rectoVerso' in ecran)) return;
    test('tient aussi avec des cartes recto verso et leur bouton « autre face »', async ({
      page,
      context,
    }) => {
      // « Contrée Scellée » a une commune recto verso sur huit : bien plus que les extensions
      // réelles. Le tirage est au hasard : le booster en a de zéro à cinq.
      await simulerScryfall(context, { terrain: true });
      await allerAuResume(page);
      const mesure = await mesurer(page);
      verifierLEcran(mesure);
      verifierLesCartes(mesure, 14);
      for (const bouton of mesure.autresFaces) expect(bouton.hauteur).toBeGreaterThanOrEqual(44);
      if (mesure.rangement === 'defile') {
        // Seuls cas admis : les plus petits écrans, quand chaque rangée porte un bouton « autre
        // face ». Les cartes ne passent pas sous leur largeur minimale : la grille défile, elle
        // seule, et les boutons du bas (ou de droite, téléphone couché) restent en vue.
        expect(ecran.rectoVerso, `la grille ne défile pas à ${taille}`).not.toBe(false);
        expect(mesure.autresFaces.length).toBeGreaterThanOrEqual(Number(ecran.rectoVerso));
        expect(mesure.grille.contenu).toBeGreaterThan(mesure.grille.visible);
        const auDessus = mesure.grille.bas <= mesure.actions.y + 0.5;
        const aGauche = mesure.grille.droite <= mesure.actions.x + 0.5;
        expect(auDessus || aGauche, 'la grille ne passe pas derrière les boutons').toBe(true);
      } else {
        verifierToutEnVue(mesure);
      }
      if (captures) {
        await page.screenshot({
          path: `${captures}/resume-recto-verso-${String(ecran.largeur)}x${String(ecran.hauteur)}.png`,
        });
      }
    });
  });
}

test.describe('Résumé d’un booster, thème clair et téléphone qui tourne', () => {
  test.use({ viewport: { width: 445, height: 815 }, isMobile: true, hasTouch: true });

  test('tient aussi dans l’écran en thème clair, et après avoir tourné le téléphone', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context, { terrain: true });
    await page.addInitScript(() => {
      localStorage.setItem(
        'compagnon-cards.apparence',
        JSON.stringify({ mode: 'clair', ambiance: 'classique' }),
      );
    });
    await allerAuResume(page);
    const debout = await mesurer(page);
    verifierLEcran(debout);
    verifierLesCartes(debout, 14);
    verifierToutEnVue(debout);

    // Le téléphone se couche : les cartes se rangent sur moins de rangées, dans la hauteur
    // qui reste, et les boutons passent à droite.
    await page.setViewportSize({ width: 815, height: 445 });
    await expect
      .poll(async () => (await mesurer(page)).grille.colonnes)
      .toBeGreaterThan(debout.grille.colonnes);
    const couche = await mesurer(page);
    verifierLEcran(couche);
    verifierLesCartes(couche, 14);
    verifierToutEnVue(couche);
    const [bouton] = couche.boutons;
    const [carte] = couche.cartes;
    if (!bouton || !carte) throw new Error('écran vide');
    expect(bouton.x).toBeGreaterThan(couche.grille.droite - 1);

    // Et se relève : le rangement d'origine revient.
    await page.setViewportSize({ width: 445, height: 815 });
    await expect
      .poll(async () => (await mesurer(page)).grille.colonnes)
      .toBe(debout.grille.colonnes);
    verifierToutEnVue(await mesurer(page));
  });
});
