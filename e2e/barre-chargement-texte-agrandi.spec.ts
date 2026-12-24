import { test } from '@playwright/test';
import { verifierGrilleImmobile } from './chargement-outils.ts';

/*
 * La barre de chargement avec un texte agrandi : police par défaut du navigateur à 20 px au lieu
 * de 16, soit un texte à 125 %. La ligne de la barre y change de hauteur selon ce qu'elle dit :
 * sans sa place gardée d'avance, la grille saute de 26 px à 360 et 390 px de large, de 51 à 320.
 *
 * Ce réglage se donne au lancement du navigateur : il vaut pour tout ce fichier, d'où un fichier
 * à part de `barre-chargement.spec.ts`. Une première version agrandissait le texte par un script
 * posé avant la page : il échouait sans bruit, et le test passait à la taille normale.
 */
test.use({ launchOptions: { args: ['--blink-settings=defaultFontSize=20'] } });

for (const [largeur, hauteur] of [
  [320, 568],
  [360, 640],
  [390, 844],
] as const) {
  test.describe(`texte à 125 % (${String(largeur)} × ${String(hauteur)})`, () => {
    test.use({ viewport: { width: largeur, height: hauteur } });

    test('la grille ne bouge pas, d’une page à l’autre ni à la fin, même quand la ligne de la barre change de hauteur', async ({
      page,
      context,
    }) => {
      await verifierGrilleImmobile(page, context, '20px');
    });
  });
}
