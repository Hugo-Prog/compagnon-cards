import { expect, test } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot } from './outils.ts';
import { EXTENSION, GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Sur ordinateur, rien ne court jusqu'au bord droit (maquette « Largeurs »). Tout se mesure dans
 * le navigateur : jsdom ne met rien en page.
 */
test.use(ORDINATEUR);

test('Mes cartes : les deux boutons prennent exactement la largeur des lots', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, 'Avant-première du samedi', ['1', '2', '2']);
  await saisirUnLot(page, EXTENSION, 'Booster bonus', ['5']);
  await saisirUnLot(page, GRANDE_EXTENSION, 'Scellé du vendredi', ['1', '2']);

  await page.goto('./#/mes-cartes');
  const tuiles = page.locator('.collection__set');
  await expect(tuiles).toHaveCount(2);
  for (const tuile of await tuiles.all()) {
    // Une tuile de largeur fixe : 352 px, quel que soit l'écran.
    expect((await boite(tuile)).width).toBeCloseTo(352, 0);

    const lots = await Promise.all(
      (await tuile.locator('.collection__lots > li').all()).map((lot) => boite(lot)),
    );
    expect(lots.length).toBeGreaterThan(0);
    const boutons = tuile.locator('.collection__actions > a');
    await expect(boutons).toHaveText([/^Decks proposés/, '+ Nouveau lot']);
    const proposes = await boite(boutons.nth(0));
    const nouveau = await boite(boutons.nth(1));
    // Sur une même rangée, sous les lots…
    expect(Math.abs(proposes.y - nouveau.y)).toBeLessThan(1);
    expect(proposes.y).toBeGreaterThan(Math.max(...lots.map((l) => l.y + l.height)));
    expect(nouveau.gauche).toBeGreaterThan(proposes.droite);
    // … et, à eux deux, exactement la largeur des lignes de lots : le bord gauche du premier
    // sur celui des lignes, le bord droit du second sur celui des lignes.
    for (const lot of lots) {
      expect(Math.abs(proposes.gauche - lot.gauche)).toBeLessThan(0.5);
      expect(Math.abs(nouveau.droite - lot.droite)).toBeLessThan(0.5);
    }
    // Les libellés tiennent sur une ligne, dans leur bouton.
    for (const bouton of await boutons.all()) {
      expect(
        await bouton.evaluate((b) => b.scrollWidth <= b.clientWidth && b.clientHeight < 60),
      ).toBe(true);
    }
    // Chaque lot a sa poubelle au bout de sa ligne, d'au moins 40 px.
    for (const lot of await tuile.locator('.collection__lots > li').all()) {
      const ligne = await boite(lot);
      const poubelle = await boite(lot.getByRole('button', { name: /^Supprimer le lot « / }));
      expect(poubelle.width).toBeGreaterThanOrEqual(40);
      expect(poubelle.height).toBeGreaterThanOrEqual(40);
      expect(ligne.droite - poubelle.droite).toBeLessThan(12);
      expect(poubelle.gauche).toBeGreaterThan((await boite(lot.getByRole('link'))).droite);
    }
  }
  if (captures) await page.screenshot({ path: `${captures}/mes-cartes-ordinateur.png` });

  // « + Nouveau lot » crée un lot dans cette extension : le champ du nom attend la saisie.
  const aube = page.getByRole('region', { name: EXTENSION.nom });
  await aube.getByRole('link', { name: '+ Nouveau lot' }).click();
  await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION.code}/mes-cartes$`));
  const champ = page.getByLabel('Nouveau lot');
  await expect(champ).toBeFocused();

  // Dans l'onglet : la liste des lots fait 720 px au plus, alignée à gauche ; le champ fait
  // 360 px et son bouton, à côté, a la taille de son texte.
  const liste = await boite(page.locator('.my-cards__list'));
  const titre = await boite(page.getByRole('heading', { name: /^Mes cartes de / }));
  expect(liste.width).toBeCloseTo(720, 0);
  expect(Math.abs(liste.gauche - titre.gauche)).toBeLessThan(1);
  const saisie = await boite(champ);
  const creer = await boite(page.getByRole('button', { name: 'Créer le lot' }));
  expect(saisie.width).toBeCloseTo(360, 0);
  expect(creer.gauche).toBeGreaterThan(saisie.droite);
  expect(Math.abs(creer.y + creer.height / 2 - (saisie.y + saisie.height / 2))).toBeLessThan(2);
  expect(creer.width).toBeLessThan(200);

  // « Importer un lot » : un vrai bouton à la taille de son texte ; le champ fichier, masqué,
  // reçoit le focus au clavier et le bouton le montre.
  const importer = page.locator('.my-cards__importer');
  const fichier = page.getByLabel('Importer un lot');
  await expect(importer).toBeVisible();
  await expect(page.getByText("un fichier .json exporté depuis l'appli")).toBeVisible();
  expect((await boite(importer)).width).toBeLessThan(220);
  await fichier.focus();
  await expect(fichier).toBeFocused();
  expect(await importer.evaluate((b) => getComputedStyle(b).outlineStyle)).not.toBe('none');
  await fichier.setInputFiles({
    name: 'lot.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'compagnon-cards/lot',
        version: 1,
        name: 'Lot importé',
        set: EXTENSION.code,
        origin: 'real',
        cards: [{ cardId: '00000000-0000-0000-0000-000000000003', qty: 2 }],
      }),
    ),
  });
  await expect(page.getByRole('heading', { name: 'Lot importé' })).toBeVisible();
  await expect(page.locator('.pool__resume')).toHaveText(/^2 cartes/);
});
