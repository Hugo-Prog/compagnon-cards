import { expect, test } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot, semerUnDeck } from './outils.ts';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Chaque lot a sa poubelle au bout de sa ligne : un clic supprime tout de suite, et un bandeau
 * propose « Annuler » pendant 8 secondes (maquette « Supprimer », choix A).
 */

test.describe('sur ordinateur', () => {
  test.use(ORDINATEUR);

  test('poubelle : supprime tout de suite, « Annuler » remet le lot tel quel', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2', '2']);
    await saisirUnLot(page, EXTENSION, 'Boosters entre amis', ['5']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);

    const lot = page.locator('.my-cards__list > li').filter({ hasText: 'Avant-première' });
    const detail = await lot.locator('.ligne__meta').innerText();
    expect(detail).toMatch(/^3 cartes · créé le /);
    const adresse = await lot.getByRole('link').getAttribute('href');
    const poubelle = lot.getByRole('button', { name: 'Supprimer le lot « Avant-première »' });
    // Elle rougit au survol.
    const avantSurvol = await poubelle.evaluate((b) => getComputedStyle(b).borderColor);
    await poubelle.hover();
    await expect
      .poll(() => poubelle.evaluate((b) => getComputedStyle(b).borderColor))
      .not.toBe(avantSurvol);

    // Un clic : le lot part, sans s'ouvrir ; le bandeau l'annonce, le focus est sur « Annuler ».
    await poubelle.click();
    await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION.code}/mes-cartes$`));
    await expect(lot).toHaveCount(0);
    await expect(page.getByText('1 carte', { exact: true })).toBeVisible();
    const bandeau = page.getByRole('status').filter({ hasText: 'supprimé' });
    await expect(bandeau).toHaveText(/Lot « Avant-première » supprimé \(3 cartes\)/);
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeFocused();
    // À 1440 px, la place libre à droite de la colonne suffit : le bandeau s'y pose, en bas à
    // droite de la fenêtre. Il ne recouvre rien de la colonne (lots, tuiles, import).
    const boiteBandeau = await boite(page.locator('.annulation__boite'));
    expect(boiteBandeau.width).toBeGreaterThanOrEqual(320);
    expect(boiteBandeau.width).toBeLessThanOrEqual(448.5);
    expect(boiteBandeau.y + boiteBandeau.height).toBeLessThanOrEqual(900);
    expect(boiteBandeau.droite).toBeLessThanOrEqual(1440 - 17);
    expect(boiteBandeau.droite).toBeGreaterThan(1440 - 40);
    for (const contenu of [
      '.my-cards__list',
      '.my-cards__entete',
      '.nouveau-lot__tuiles',
      '.my-cards__import',
    ]) {
      const colonne = await boite(page.locator(contenu));
      expect(colonne.droite).toBeLessThanOrEqual(1016.5);
      expect(boiteBandeau.gauche).toBeGreaterThan(colonne.droite + 8);
    }
    // Il garde sa barre de temps, et ne déplace rien : la page n'est pas plus haute avec lui.
    await expect(page.locator('.annulation__duree')).toBeVisible();
    expect((await boite(page.locator('.annulation'))).height).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    if (captures) await page.screenshot({ path: `${captures}/lot-supprime.png` });

    // Entrée remet le lot exactement : même adresse (son identifiant), mêmes cartes, même date.
    await page.keyboard.press('Enter');
    await expect(lot).toHaveCount(1);
    await expect(lot.locator('.ligne__meta')).toHaveText(detail);
    await expect(lot.getByRole('link')).toHaveAttribute('href', adresse ?? '');
    await expect(lot.getByRole('link')).toBeFocused();
    await expect(annuler).toHaveCount(0);
    // Il est bien revenu dans la mémoire de l'appareil : un rechargement le retrouve entier.
    await page.reload();
    await expect(lot.locator('.ligne__meta')).toHaveText(detail);
    await lot.getByRole('link').click();
    await expect(page.locator('.pool__resume')).toHaveText(/^3 cartes/);
    await page.goBack();

    // Sans « Annuler », le bandeau part au bout de 8 secondes : la suppression est définitive.
    await page.clock.install();
    await poubelle.click();
    await expect(annuler).toBeVisible();
    await page.clock.fastForward(7000);
    await expect(annuler).toBeVisible();
    await page.clock.fastForward(1500);
    await expect(annuler).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.my-cards__list > li')).toHaveCount(1);
    await expect(lot).toHaveCount(0);
  });

  test('bandeau « Annuler » : en bas à droite sans rien recouvrir, sinon en bas au centre', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2', '2']);
    await saisirUnLot(page, EXTENSION, 'Boosters entre amis', ['5']);
    await saisirUnLot(page, EXTENSION, 'Scellé du vendredi', ['3', '4']);
    const cartes = [1, 2, 3, 4].map(
      (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
    );
    for (const id of ['deck-a', 'deck-b', 'deck-c']) {
      await semerUnDeck(page, { id, nom: `Deck ${id}`, extension: EXTENSION.code, cartes });
    }
    await page.reload();
    const bandeau = page.locator('.annulation__boite');
    const annuler = page.getByRole('button', { name: 'Annuler' });
    const supprimer = page.getByRole('button', { name: /^Supprimer le (lot|deck) « / }).first();
    /** Vrai si le bandeau passe sur un de ces éléments. */
    const recouvre = async (selecteur: string) => {
      const b = await boite(bandeau);
      for (const element of await page.locator(selecteur).all()) {
        const e = await boite(element);
        if (
          e.gauche < b.droite &&
          e.droite > b.gauche &&
          e.y < b.y + b.height &&
          e.y + e.height > b.y
        )
          return true;
      }
      return false;
    };

    // Les deux écrans à une colonne de 720 px (Mes cartes et Decks d'une extension) : dès que
    // la place à droite suffit, le bandeau est en bas à droite de la fenêtre, hors de la colonne.
    for (const largeur of [1440, 1920, 2560]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      for (const [onglet, colonne] of [
        [
          'mes-cartes',
          '.my-cards__list, .my-cards__entete, .nouveau-lot__tuiles, .my-cards__import',
        ],
        ['decks', '.my-cards__list, .decks__vers-proposes a'],
      ] as const) {
        await page.goto(`./#/extensions/${EXTENSION.code}/${onglet}`);
        await supprimer.click();
        await expect(annuler).toBeFocused();
        const b = await boite(bandeau);
        expect(b.gauche).toBeGreaterThan(1016 + 8);
        expect(largeur - b.droite).toBeGreaterThanOrEqual(17);
        expect(largeur - b.droite).toBeLessThan(40);
        expect(b.width).toBeGreaterThanOrEqual(320);
        expect(b.y + b.height).toBeLessThanOrEqual(900);
        expect(await recouvre(colonne)).toBe(false);
        // Ni sur le pied de page : la mention « contenu de fan non officiel » reste lisible.
        expect(await recouvre('.layout__footer')).toBe(false);
        await annuler.click();
        await expect(annuler).toHaveCount(0);
      }
    }

    // Plus à l'étroit (1024 et 1280 px), la place à droite manque : en bas au centre, à la
    // taille de son texte, dans la largeur de l'écran.
    for (const largeur of [1024, 1280]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
      const zone = await boite(page.locator('.my-cards'));
      await supprimer.click();
      await expect(annuler).toBeFocused();
      const b = await boite(bandeau);
      expect(Math.abs(b.gauche + b.width / 2 - (zone.gauche + zone.width / 2))).toBeLessThan(1);
      expect(b.width).toBeLessThan(600);
      expect(b.gauche).toBeGreaterThanOrEqual(zone.gauche);
      expect(b.droite).toBeLessThanOrEqual(zone.droite);
      expect(b.y + b.height).toBeLessThanOrEqual(800);
      expect(await recouvre('.layout__footer')).toBe(false);
      await annuler.click();
      await expect(annuler).toHaveCount(0);
    }

    // Les écrans qui prennent toute la largeur (Mes cartes, Decks, « Tous mes decks ») n'ont
    // pas de place libre à droite : en bas au centre, à toutes les largeurs.
    for (const largeur of [1024, 1440, 2560]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      for (const [adresse, vue, zoneDe] of [
        ['./#/mes-cartes', null, '.collection'],
        ['./#/decks', null, '.all-decks'],
        ['./#/decks', 'Tous mes decks', '.all-decks'],
      ] as const) {
        await page.goto(adresse);
        if (vue !== null) await page.getByRole('button', { name: vue }).click();
        const zone = await boite(page.locator(zoneDe));
        await supprimer.click();
        await expect(annuler).toBeFocused();
        const b = await boite(bandeau);
        expect(Math.abs(b.gauche + b.width / 2 - (zone.gauche + zone.width / 2))).toBeLessThan(1);
        expect(b.width).toBeLessThan(600);
        expect(b.y + b.height).toBeLessThanOrEqual(900);
        expect(await recouvre('.layout__footer')).toBe(false);
        // La croix est là, à côté de « Annuler ».
        await expect(
          page.locator('.annulation').getByRole('button', { name: 'Fermer' }),
        ).toBeVisible();
        await annuler.click();
        await expect(annuler).toHaveCount(0);
      }
    }
  });

  test('double clic sur une poubelle : un seul lot part ; « Annuler » remet tout ce qui est parti', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2', '2']);
    await saisirUnLot(page, EXTENSION, 'Boosters entre amis', ['5']);
    await saisirUnLot(page, EXTENSION, 'Scellé du vendredi', ['3', '4']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    const lignes = page.locator('.my-cards__list > li');
    await expect(lignes).toHaveCount(3);
    const noms = () => page.locator('.my-cards__list .ligne__nom').allInnerTexts();
    const avant = await noms();
    const details = await page.locator('.my-cards__list .ligne__meta').allInnerTexts();

    // Deux clics au même endroit, à 180 ms : la ligne suivante remonte sous le curseur, mais
    // le second clic ne la supprime pas.
    const poubelle = await boite(lignes.first().getByRole('button', { name: /^Supprimer le lot/ }));
    const x = poubelle.x + poubelle.width / 2;
    const y = poubelle.y + poubelle.height / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(180);
    await page.mouse.click(x, y);
    const bandeau = page.getByRole('status').filter({ hasText: 'supprimé' });
    await expect(bandeau).toHaveText(new RegExp(`Lot « ${avant[0] ?? ''} » supprimé`));
    await page.waitForTimeout(400);
    await expect(lignes).toHaveCount(2);
    expect(await noms()).toEqual(avant.slice(1));

    // Une seconde suppression, voulue celle-là, pendant que le bandeau est encore là : il
    // compte les deux lots, et « Annuler » les remet tous les deux.
    await page.waitForTimeout(300);
    await page.mouse.click(x, y);
    await expect(lignes).toHaveCount(1);
    await expect(bandeau).toHaveText(/2 lots supprimés/);
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(lignes).toHaveCount(3);
    expect(await noms()).toEqual(avant);
    expect(await page.locator('.my-cards__list .ligne__meta').allInnerTexts()).toEqual(details);
    await expect(annuler).toHaveCount(0);
    // Tout est bien revenu dans la mémoire de l'appareil.
    await page.reload();
    await expect(lignes).toHaveCount(3);
    expect(await noms()).toEqual(avant);
  });

  test('le bandeau qui part tout seul ne fait pas remonter la page', async ({ page, context }) => {
    await simulerScryfall(context);
    for (const nom of ['Lot 1', 'Lot 2', 'Lot 3', 'Lot 4', 'Lot 5', 'Lot 6', 'Lot 7', 'Lot 8']) {
      await saisirUnLot(page, EXTENSION, nom, ['1']);
    }
    // Une fenêtre basse : la liste des lots dépasse l'écran.
    await page.setViewportSize({ width: 1440, height: 420 });
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    const lignes = page.locator('.my-cards__list > li');
    await expect(lignes).toHaveCount(8);
    await page.clock.install();
    await lignes
      .first()
      .getByRole('button', { name: /^Supprimer le lot/ })
      .click();
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeFocused();

    // On lit la suite : la première ligne est sortie de l'écran (sans aller tout en bas, où
    // le départ du bandeau raccourcirait la page).
    const premiere = await boite(lignes.first());
    const deja = await page.evaluate(() => scrollY);
    const defilement = Math.round(deja + premiere.y + premiere.height + 40);
    await page.mouse.wheel(0, defilement - deja);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(defilement);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY),
    ).toBeGreaterThan(150);
    await expect(lignes.first()).not.toBeInViewport();
    await expect(annuler).toBeFocused();

    // Huit secondes : le bandeau part, le focus passe à la ligne voisine, la page ne bouge pas.
    await page.clock.fastForward(8500);
    await expect(annuler).toHaveCount(0);
    await expect(lignes.first().getByRole('link')).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(defilement);
    await expect(lignes.first()).not.toBeInViewport();
  });
});

test('sur téléphone : les poubelles sont là aussi, « Annuler » au-dessus du menu', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2']);

  // Onglet « Mes cartes » : la tuile « Mes vraies cartes » en pleine largeur ; dedans, le champ
  // et le bouton la remplissent, l'un sous l'autre.
  await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
  const nouveau = page.getByRole('region', { name: 'Nouveau lot' });
  const tuile = await boite(nouveau.locator('.nouveau-lot__tuile').first());
  const champ = await boite(nouveau.getByLabel('Nom du lot'));
  const creer = await boite(nouveau.getByRole('button', { name: 'Créer le lot' }));
  expect(tuile.width).toBeGreaterThan(370);
  expect(champ.width).toBeGreaterThan(tuile.width - 32);
  expect(creer.width).toBeCloseTo(champ.width, 0);
  expect(creer.y).toBeGreaterThan(champ.y + champ.height - 1);
  // Les deux tuiles restent l'une sous l'autre, de la même largeur (rien ne change ici).
  const scelle = await boite(nouveau.locator('.nouveau-lot__tuile').nth(1));
  expect(scelle.width).toBeCloseTo(tuile.width, 0);
  expect(Math.abs(scelle.gauche - tuile.gauche)).toBeLessThan(0.5);
  expect(scelle.y).toBeGreaterThan(tuile.y + tuile.height);
  // « Decks proposés » a la largeur des tuiles et des lignes de lots (demande de Hugo).
  const ligne = await boite(page.locator('.my-cards__list > li').first());
  const proposes = await boite(
    page.locator('.my-cards').getByRole('link', { name: 'Decks proposés' }),
  );
  expect(ligne.width).toBeCloseTo(tuile.width, 0);
  expect(proposes.width).toBeCloseTo(tuile.width, 0);
  expect(Math.abs(proposes.gauche - tuile.gauche)).toBeLessThan(0.5);
  if (captures) await page.screenshot({ path: `${captures}/mes-cartes-extension-telephone.png` });
  // Dans l'onglet Decks, le bloc « Voir les decks proposés » aussi : la largeur des lignes.
  await semerUnDeck(page, {
    id: 'deck-telephone',
    nom: 'Blanc-vert de contrôle',
    extension: EXTENSION.code,
    cartes: [1, 2].map((n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`),
  });
  await page.goto(`./#/extensions/${EXTENSION.code}/decks`);
  await page.reload();
  const deck = await boite(page.locator('.my-cards__list > li').first());
  const voir = await boite(page.getByRole('link', { name: /^Voir les decks proposés/ }));
  expect(deck.width).toBeCloseTo(tuile.width, 0);
  expect(voir.width).toBeCloseTo(deck.width, 0);
  expect(Math.abs(voir.gauche - deck.gauche)).toBeLessThan(0.5);
  if (captures) await page.screenshot({ path: `${captures}/decks-extension-telephone.png` });
  await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
  // La poubelle, au bout de la ligne : une cible de 44 px.
  const poubelle = page.getByRole('button', { name: 'Supprimer le lot « Avant-première »' });
  const cible = await boite(poubelle);
  expect(cible.width).toBeGreaterThanOrEqual(44);
  expect(cible.height).toBeGreaterThanOrEqual(44);

  // Mes cartes, toutes extensions : la poubelle supprime, « Annuler » remet, au-dessus du menu.
  await page.goto('./#/mes-cartes');
  await page.getByRole('button', { name: 'Supprimer le lot « Avant-première »' }).click();
  await expect(page.getByText(/Tu n'as encore saisi aucune carte/)).toBeVisible();
  const annuler = page.getByRole('button', { name: 'Annuler' });
  await expect(annuler).toBeFocused();
  const bandeau = await boite(page.locator('.annulation__boite'));
  const menu = await boite(page.getByRole('navigation', { name: 'Menu principal' }));
  expect(bandeau.y + bandeau.height).toBeLessThanOrEqual(menu.y);
  // Sur téléphone, il garde toute la largeur de l'écran, marges comprises (rien ne change).
  expect(bandeau.width).toBeCloseTo(tuile.width, 0);
  expect(Math.abs(bandeau.gauche - tuile.gauche)).toBeLessThan(0.5);
  if (captures) await page.screenshot({ path: `${captures}/lot-supprime-telephone.png` });
  await annuler.click();
  await expect(page.getByRole('link', { name: /Avant-première/ })).toBeVisible();
  await expect(page.getByText('2 cartes · 1 lot · 1 extension')).toBeVisible();
});

test('sur téléphone : « + Nouveau lot » amène le champ du nom à l’écran, au-dessus du menu', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Trois lots : sans défilement, le champ du nom serait sous le bas de l'écran.
  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1']);
  await saisirUnLot(page, EXTENSION, 'Boosters du samedi', ['2']);
  await saisirUnLot(page, EXTENSION, 'Booster bonus', ['5']);

  await page.goto('./#/mes-cartes');
  const aube = page.getByRole('region', { name: EXTENSION.nom });
  await aube.getByRole('link', { name: '+ Nouveau lot' }).click();
  await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION.code}/mes-cartes$`));
  const champ = page.getByRole('region', { name: 'Nouveau lot' }).getByLabel('Nom du lot');
  await expect(champ).toBeFocused();
  // Le champ où l'on va taper est à l'écran, en entier, et pas sous le menu du bas.
  await expect(champ).toBeInViewport({ ratio: 1 });
  const saisie = await boite(champ);
  const menu = await boite(page.getByRole('navigation', { name: 'Menu principal' }));
  expect(saisie.y).toBeGreaterThan(0);
  expect(saisie.y + saisie.height).toBeLessThanOrEqual(menu.y);
  if (captures) await page.screenshot({ path: `${captures}/nouveau-lot-telephone.png` });
  // Il n'y a plus qu'à taper.
  await page.keyboard.type('Scellé du dimanche');
  await expect(champ).toHaveValue('Scellé du dimanche');

  // Ouvert par l'onglet, l'écran ne défile pas tout seul : il reste en haut.
  await page.goto(`./#/extensions/${EXTENSION.code}`);
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await expect(page.getByRole('heading', { name: /^Mes cartes de / })).toBeVisible();
  await expect(champ).not.toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
