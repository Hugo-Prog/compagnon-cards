import { expect, test, type Page } from '@playwright/test';
import { captures } from './outils.ts';
import { attendreLaPile, attendreLeResume, ouvrirJusquALaPile } from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * Le résumé d'un booster avec un texte agrandi (constat de relecture du 24 décembre 2026) :
 * police par défaut du navigateur à 20 px au lieu de 16, soit un texte à 125 %. Le bouton
 * principal sortait alors de l'écran à 320 et 360 px de large (« Booster 2 su… »), sans moyen de
 * l'atteindre : la page ne défile pas de côté. Les deux boutons passent maintenant l'un sous
 * l'autre quand ils ne tiennent plus côte à côte, et rien ne sort de l'écran.
 *
 * Ce réglage se donne au lancement du navigateur : il vaut pour tout ce fichier, d'où un fichier
 * à part de `ouverture-resume.spec.ts`.
 */
test.use({ launchOptions: { args: ['--blink-settings=defaultFontSize=20'] } });

/** Les proportions d'une carte : sa largeur pour une hauteur de 1. */
const PROPORTIONS = 63 / 88;

/** Ce que l'écran montre du résumé : la page, les deux boutons, les cartes. */
async function mesurer(page: Page) {
  return page.evaluate(() => {
    const boite = (element: Element) => {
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
    const tous = (selecteur: string) => [...document.querySelectorAll(selecteur)].map(boite);
    return {
      police: getComputedStyle(document.documentElement).fontSize,
      fenetre: { largeur: window.innerWidth, hauteur: window.innerHeight },
      page: {
        largeur: document.documentElement.scrollWidth,
        hauteur: document.documentElement.scrollHeight,
      },
      boutons: tous('.resume__actions button'),
      cartes: tous('.resume__cadre'),
      mention: tous('.scelle__mention'),
    };
  });
}

for (const [largeur, hauteur] of [
  [320, 568],
  [360, 640],
  [390, 844],
  [568, 320],
] as const) {
  const taille = `${String(largeur)} × ${String(hauteur)}`;
  test.describe(`Résumé d’un booster, texte à 125 % (${taille})`, () => {
    test.use({ viewport: { width: largeur, height: hauteur }, isMobile: true, hasTouch: true });

    test('les deux boutons restent entiers dans l’écran, sans défiler la page', async ({
      page,
      context,
    }) => {
      await simulerScryfall(context, { terrain: true, sansRectoVerso: true });
      await ouvrirJusquALaPile(page);
      await attendreLaPile(page);
      await page.getByRole('button', { name: /^Tout dévoiler/ }).click();
      await attendreLeResume(page);

      const mesure = await mesurer(page);
      expect(mesure.police, 'le texte est bien agrandi').toBe('20px');
      expect(mesure.page.hauteur, 'la page ne défile pas en hauteur').toBeLessThanOrEqual(
        mesure.fenetre.hauteur,
      );
      expect(mesure.page.largeur, 'la page ne défile pas en largeur').toBeLessThanOrEqual(
        mesure.fenetre.largeur,
      );
      expect(mesure.boutons).toHaveLength(2);
      for (const dans of [...mesure.boutons, ...mesure.mention]) {
        expect(dans.x).toBeGreaterThanOrEqual(0);
        expect(dans.y).toBeGreaterThanOrEqual(0);
        expect(dans.droite, 'bord droit').toBeLessThanOrEqual(mesure.fenetre.largeur + 0.5);
        expect(dans.bas, 'bord bas').toBeLessThanOrEqual(mesure.fenetre.hauteur + 0.5);
      }
      for (const bouton of mesure.boutons) expect(bouton.hauteur).toBeGreaterThanOrEqual(44);
      // Les cartes gardent leurs proportions et leur largeur minimale (2,75 fois la police) ;
      // la grille peut défiler, elle seule.
      expect(mesure.cartes).toHaveLength(14);
      for (const carte of mesure.cartes) {
        expect(carte.largeur).toBeGreaterThanOrEqual(55);
        expect(carte.largeur / carte.hauteur).toBeCloseTo(PROPORTIONS, 2);
      }
      if (captures) {
        await page.screenshot({
          path: `${captures}/resume-texte-125-${String(largeur)}x${String(hauteur)}.png`,
        });
      }

      // Le bouton principal répond là où il est.
      await page.getByRole('button', { name: /^Booster 2 sur 6/ }).click();
      await expect(page.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
    });
  });
}
