import { expect, test } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot, semerUnDeck } from './outils.ts';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Chaque lot a sa poubelle au bout de sa ligne : un clic supprime tout de suite, et un message
 * propose « Annuler » pendant 8 secondes (maquette « Supprimer », choix A), en bas au centre de
 * la fenêtre (choix de Hugo, 22 décembre 2026).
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
    // Le message est en bas au centre de la fenêtre (et non de l'écran, que le menu décale), à
    // la taille de son texte : il n'est pas étiré sur la colonne des lots (720 px).
    const boiteBandeau = await boite(page.locator('.annulation__boite'));
    expect(Math.abs(boiteBandeau.gauche + boiteBandeau.width / 2 - 1440 / 2)).toBeLessThan(1);
    expect(boiteBandeau.width).toBeGreaterThanOrEqual(320);
    expect(boiteBandeau.width).toBeLessThan(600);
    // En bas : à 18 px au moins du bas de la fenêtre (sur sa rangée si la fin de l'écran se voit).
    expect(900 - (boiteBandeau.y + boiteBandeau.height)).toBeGreaterThan(17.5);
    expect(boiteBandeau.y).toBeGreaterThan(900 / 2);
    // Il garde sa barre de temps, et n'élargit pas la page.
    await expect(page.locator('.annulation__duree')).toBeVisible();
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

  test('message « Annuler » : toujours en bas au centre de la fenêtre, jamais sur le pied de page', async ({
    page,
    context,
  }) => {
    test.slow();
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
    const message = page.locator('.annulation__boite');
    const annuler = page.getByRole('button', { name: 'Annuler' });
    const supprimer = page.getByRole('button', { name: /^Supprimer le (lot|deck) « / }).first();
    /** Vrai si le message passe sur un de ces éléments (les siens exceptés). */
    const recouvre = async (selecteur: string) => {
      const b = await boite(message);
      for (const element of await page.locator(selecteur).all()) {
        if (await element.evaluate((e) => e.closest('.annulation') !== null)) continue;
        const e = await element.boundingBox();
        if (
          e &&
          e.x < b.droite &&
          e.x + e.width > b.gauche &&
          e.y < b.y + b.height &&
          e.y + e.height > b.y
        )
          return true;
      }
      return false;
    };
    const BOUTONS = 'button, .button-like, input, select';
    /** Ce qui vaut partout où le message se pose, que la page ait défilé ou non. */
    const verifier = async (largeur: number, hauteur: number) => {
      const b = await boite(message);
      // Au centre de la fenêtre, à la taille de son texte, sans passer sur le menu de gauche.
      expect(Math.abs(b.gauche + b.width / 2 - largeur / 2)).toBeLessThan(1);
      expect(b.width).toBeLessThan(600);
      expect(b.gauche).toBeGreaterThanOrEqual(256 + 8 - 0.5);
      // En bas : à 18 px du bas de la fenêtre, ou sur sa rangée, juste au-dessus du pied de page.
      const sousLui = hauteur - (b.y + b.height);
      expect(sousLui).toBeGreaterThan(17.5);
      const pied = await boite(page.locator('.layout__footer'));
      if (sousLui > 18.5) {
        expect(pied.y).toBeGreaterThanOrEqual(b.y + b.height);
        expect(pied.y - (b.y + b.height)).toBeLessThan(40);
      }
      // Jamais sur le pied de page : la mention « contenu de fan non officiel » reste lisible.
      expect(await recouvre('.layout__footer')).toBe(false);
      await expect(page.locator('.layout__footer')).toContainText('non officiel');
      return { b, pied };
    };

    const ecrans = [
      [`./#/extensions/${EXTENSION.code}/mes-cartes`, null],
      [`./#/extensions/${EXTENSION.code}/decks`, null],
      ['./#/mes-cartes', null],
      ['./#/decks', null],
      ['./#/decks', 'Tous mes decks'],
    ] as const;
    for (const [largeur, hauteur] of [
      [1024, 768],
      [1440, 900],
      [1920, 1080],
      [2560, 1300],
    ] as const) {
      await page.setViewportSize({ width: largeur, height: hauteur });
      for (const [adresse, vue] of ecrans) {
        await page.goto(adresse);
        if (vue !== null) await page.getByRole('button', { name: vue }).click();
        await supprimer.click();
        await expect(annuler).toBeFocused();
        const { b, pied } = await verifier(largeur, hauteur);
        const defilable = await page.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        );
        const position = await page
          .locator('.annulation')
          .evaluate((e) => getComputedStyle(e).position);
        if (position === 'fixed') {
          // La page est plus courte que la fenêtre : le message est tout en bas, sous le pied
          // de page, où rien d'autre ne se trouve.
          expect(defilable).toBe(false);
          expect(hauteur - (b.y + b.height)).toBeCloseTo(18, 0);
          expect(pied.y + pied.height).toBeLessThanOrEqual(b.y);
          expect(await recouvre(BOUTONS)).toBe(false);
        }
        // La croix est là, à côté de « Annuler ».
        await expect(
          page.locator('.annulation').getByRole('button', { name: 'Fermer' }),
        ).toBeVisible();

        // Tout en bas de la page, il est sur sa propre rangée : ni sur le pied de page, ni sur
        // un bouton.
        await page.evaluate(() => {
          scrollTo(0, document.documentElement.scrollHeight);
        });
        await verifier(largeur, hauteur);
        expect(await recouvre(BOUTONS)).toBe(false);
        await annuler.click();
        await expect(annuler).toHaveCount(0);
      }
    }

    // Sur un grand écran, ces pages sont plus courtes que la fenêtre : le message n'est pas
    // resté au milieu, à la fin du contenu, il est au bas de la fenêtre.
    await page.goto(`./#/extensions/${EXTENSION.code}/decks`);
    await supprimer.click();
    await expect(annuler).toBeFocused();
    await expect(page.locator('.annulation')).toHaveCSS('position', 'fixed');
    const grand = await boite(message);
    expect(1300 - (grand.y + grand.height)).toBeCloseTo(18, 0);
    // La fenêtre rétrécit, la page ne tient plus : il rentre dans son écran, sans passer sur le
    // pied de page.
    await page.setViewportSize({ width: 1440, height: 600 });
    await expect(page.locator('.annulation')).toHaveCSS('position', 'sticky');
    await verifier(1440, 600);
    await annuler.click();

    // Page longue (1024 × 768) : le message flotte au bas de la fenêtre. Autour de lui, sa
    // rangée laisse passer les clics : ce qui est dessous reste cliquable.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    await supprimer.click();
    await expect(annuler).toBeFocused();
    await expect(page.locator('.annulation')).toHaveCSS('position', 'sticky');
    const flottant = await boite(message);
    expect(768 - (flottant.y + flottant.height)).toBeCloseTo(18, 0);
    const dessous = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.closest('.annulation') == null,
      [flottant.gauche + flottant.width / 2, flottant.y - 8],
    );
    expect(dessous).toBe(true);
    if (captures) await page.screenshot({ path: `${captures}/lot-supprime-1024.png` });

    // Ce qu'il cache à cet instant (une tuile de « Nouveau lot ») n'y reste pas quand on y vient
    // au clavier : la page défile pour l'amener au-dessus du message, qui ne bouge pas.
    const caches = await page.evaluate(async () => {
      const sous = (element: Element) => {
        const m = document.querySelector('.annulation__boite')?.getBoundingClientRect();
        const e = element.getBoundingClientRect();
        return (
          m !== undefined &&
          e.width > 0 &&
          e.left < m.right &&
          e.right > m.left &&
          e.top < m.bottom &&
          e.bottom > m.top
        );
      };
      const resultats: { nom: string; encoreDessous: boolean }[] = [];
      const controles = [
        ...document.querySelectorAll<HTMLElement>('button, a, input, select, summary'),
      ].filter((e) => e.closest('.annulation') === null && sous(e));
      for (const controle of controles) {
        const depart = scrollY;
        controle.focus();
        await new Promise((suite) => requestAnimationFrame(suite));
        resultats.push({
          nom: (controle.getAttribute('aria-label') ?? controle.textContent).trim().slice(0, 30),
          encoreDessous: sous(controle),
        });
        scrollTo(0, depart);
      }
      return resultats;
    });
    expect(caches.length).toBeGreaterThan(0);
    expect(caches.filter((c) => c.encoreDessous)).toEqual([]);
    // « Annuler » reprend le focus sans que la page défile : le message est déjà à sa place.
    const avant = await page.evaluate(() => scrollY);
    await annuler.focus();
    await expect(annuler).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(avant);
    const apres = await boite(message);
    expect(768 - (apres.y + apres.height)).toBeCloseTo(18, 0);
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
  // Sur téléphone aussi, il est au centre de la fenêtre ; son texte est plus long que l'écran,
  // il en prend donc toute la largeur, marges comprises, et passe à la ligne.
  const fenetre = page.viewportSize() ?? { width: 0, height: 0 };
  expect(Math.abs(bandeau.gauche + bandeau.width / 2 - fenetre.width / 2)).toBeLessThan(1);
  expect(bandeau.width).toBeCloseTo(tuile.width, 0);
  // Il ne reste plus qu'un texte sur cette page, plus courte que la fenêtre : le message est
  // fixé juste au-dessus du menu (à 80 px du bas : 68 px de menu et 12 px), sous le pied de page.
  await expect(page.locator('.annulation')).toHaveCSS('position', 'fixed');
  expect(fenetre.height - (bandeau.y + bandeau.height)).toBeCloseTo(80, 0);
  const pied = await boite(page.locator('.layout__footer'));
  expect(pied.y + pied.height).toBeLessThanOrEqual(bandeau.y);
  if (captures) await page.screenshot({ path: `${captures}/lot-supprime-telephone.png` });
  await annuler.click();
  await expect(page.getByRole('link', { name: /Avant-première/ })).toBeVisible();
  await expect(page.getByText('2 cartes · 1 lot · 1 extension')).toBeVisible();
});

test('sur téléphone : un message court garde la taille de son texte, au centre', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2']);
  await saisirUnLot(page, EXTENSION, 'Boosters', ['5']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
  const lignes = page.locator('.my-cards__list > li');
  await expect(lignes).toHaveCount(2);
  const ecran = await boite(page.locator('.my-cards'));
  const supprimer = page.getByRole('button', { name: /^Supprimer le lot « / }).first();
  const annuler = page.getByRole('button', { name: 'Annuler' });
  const message = page.locator('.annulation__boite');
  const menu = await boite(page.getByRole('navigation', { name: 'Menu principal' }));

  // Un lot : le texte est plus long que l'écran, le message en prend la largeur.
  await supprimer.click();
  await expect(annuler).toBeFocused();
  const long = await boite(message);
  expect(long.width).toBeCloseTo(ecran.width, 0);
  expect(long.y + long.height).toBeLessThanOrEqual(menu.y);

  // Deux lots : « 2 lots supprimés » est court. Le message a la taille de son texte, au centre
  // de la fenêtre, toujours au-dessus du menu : il n'est pas étiré sur la largeur de l'écran.
  await page.waitForTimeout(600);
  await supprimer.click();
  await expect(page.getByRole('status').filter({ hasText: 'supprimé' })).toHaveText(
    /2 lots supprimés/,
  );
  const court = await boite(message);
  expect(court.width).toBeLessThan(ecran.width - 40);
  expect(Math.abs(court.gauche + court.width / 2 - 390 / 2)).toBeLessThan(1);
  expect(court.y + court.height).toBeLessThanOrEqual(menu.y);
  expect(844 - (court.y + court.height)).toBeCloseTo(80, 0);
  if (captures) await page.screenshot({ path: `${captures}/lots-supprimes-telephone.png` });
  await annuler.click();
  await expect(lignes).toHaveCount(2);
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
