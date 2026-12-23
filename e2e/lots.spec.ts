import { expect, test, type Page } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot, semerUnDeck } from './outils.ts';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Chaque lot a sa poubelle au bout de sa ligne : un clic supprime tout de suite, et un message
 * propose « Annuler » pendant 8 secondes (maquette « Supprimer », choix A), en bas au centre de
 * la fenêtre (choix de Hugo, 22 décembre 2026), dans une bande opaque qui ne cache rien à moitié.
 */

/** Un nom de lot presque aussi long que la saisie le permet (79 caractères sur 80). */
const NOM_LONG = 'Avant-première du samedi chez Camille avec six boosters et deux cartes promo !!';

/**
 * Ce qu'on verrait ou toucherait à travers la bande du message : rien. Elle est opaque et prend
 * les clics sur toute sa surface : ce qui défile dessous est coupé net, jamais caché à moitié.
 */
async function aTraversLaBande(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bande = document.querySelector('.annulation');
    if (!bande) return ['bande absente'];
    const fond = getComputedStyle(bande).backgroundColor;
    const vus = fond.startsWith('rgb(') ? [] : [`fond ${fond}`];
    const b = bande.getBoundingClientRect();
    for (let x = b.left + 4; x < b.right; x += 24) {
      for (const y of [b.top + 2, (b.top + b.bottom) / 2, b.bottom - 2]) {
        const element = document.elementFromPoint(x, y);
        // Sur téléphone, le menu du bas passe devant le bas de la bande, sans jour entre eux.
        if (element?.closest('.annulation, .main-nav') == null) {
          vus.push(`${element?.tagName ?? 'rien'} en ${String(x)}, ${String(y)}`);
        }
      }
    }
    return vus;
  });
}

/**
 * Ouvre un écran et recharge la page : l'écran précédent a disparu pour de bon. Sans cela, le
 * temps que le code du nouvel écran se charge, une poubelle de l'ancien pourrait prendre le clic.
 */
async function ouvrir(page: Page, adresse: string) {
  await page.goto(adresse);
  await page.reload();
}

/** Les boutons, liens et champs de l'écran, menus exceptés (le message a les siens). */
const CONTROLES = 'a, button, input:not(.visually-hidden), select, textarea, summary';

/** Les boutons, liens et champs qui se trouvent, même en partie, sous la bande du message. */
async function sousLaBande(page: Page): Promise<string[]> {
  return page.evaluate((selecteur) => {
    const haut = document.querySelector('.annulation')?.getBoundingClientRect().top ?? 0;
    return [...document.querySelectorAll<HTMLElement>(selecteur)]
      .filter((e) => e.closest('.annulation, .main-nav, .layout__side') === null)
      .filter((e) => {
        const c = e.getBoundingClientRect();
        return c.height > 0 && c.top < innerHeight && c.bottom > haut + 0.5;
      })
      .map((e) => (e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 30));
  }, CONTROLES);
}

/**
 * Donne le focus à chaque bouton, lien et champ de l'écran, tour à tour, et rend ceux qui ne
 * sont alors pas à l'écran en entier, au-dessus de la bande du message.
 */
async function cachesAuFocus(page: Page): Promise<{ nombre: number; caches: string[] }> {
  return page.evaluate(async (selecteur) => {
    const bande = document.querySelector('.annulation');
    const controles = [...document.querySelectorAll<HTMLElement>(selecteur)].filter(
      (e) =>
        e.closest('.annulation, .main-nav, .layout__side') === null &&
        e.getClientRects().length > 0,
    );
    const caches: string[] = [];
    for (const controle of controles) {
      controle.focus();
      await new Promise((suite) => requestAnimationFrame(suite));
      const haut = bande?.getBoundingClientRect().top ?? 0;
      const c = controle.getBoundingClientRect();
      if (c.bottom > haut + 0.5 || c.top < -0.5) {
        const nom = (controle.getAttribute('aria-label') ?? controle.textContent).trim();
        caches.push(`${nom.slice(0, 30)} : ${String(Math.round(c.bottom - haut))} px dessous`);
      }
    }
    return { nombre: controles.length, caches };
  }, CONTROLES);
}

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

  test('message « Annuler » : sa bande au bas de la fenêtre, au centre, sans rien cacher à moitié', async ({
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
    const bande = page.locator('.annulation');
    const pied = page.locator('.layout__footer');
    const annuler = page.getByRole('button', { name: 'Annuler' });
    const supprimer = page.getByRole('button', { name: /^Supprimer le (lot|deck) « / }).first();
    /** Ce qui vaut partout où le message se pose, que la page ait défilé ou non. */
    const verifier = async (largeur: number, hauteur: number) => {
      const b = await boite(message);
      // Au centre de la fenêtre, à la taille de son texte, sans passer sur le menu de gauche.
      expect(Math.abs(b.gauche + b.width / 2 - largeur / 2)).toBeLessThan(1);
      expect(b.width).toBeLessThan(600);
      expect(b.gauche).toBeGreaterThanOrEqual(256 + 8 - 0.5);
      // En bas : toujours à 18 px du bas de la fenêtre.
      expect(hauteur - (b.y + b.height)).toBeCloseTo(18, 0);
      // Sa bande va du bord du menu de gauche au bord droit, jusqu'au bas de la fenêtre.
      const zone = await boite(bande);
      expect(zone.gauche).toBeCloseTo(256, 0);
      expect(zone.droite).toBeCloseTo(largeur, 0);
      expect(zone.y + zone.height).toBeCloseTo(hauteur, 0);
      expect(b.y - zone.y).toBeGreaterThan(8);
      expect(b.y - zone.y).toBeLessThan(20);
      // Opaque : rien ne se voit ni ne se clique à moitié à travers elle.
      expect(await aTraversLaBande(page)).toEqual([]);
      return zone;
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
        await ouvrir(page, adresse);
        if (vue !== null) await page.getByRole('button', { name: vue }).click();
        await supprimer.click();
        await expect(annuler).toBeFocused();
        await verifier(largeur, hauteur);
        // La croix est là, à côté de « Annuler ».
        await expect(bande.getByRole('button', { name: 'Fermer' })).toBeVisible();

        // Tout en bas de la page, la fin de l'écran et le pied de page sont remontés au-dessus
        // de la bande : la mention « contenu de fan non officiel » se lit, aucun bouton n'est
        // dessous.
        await page.evaluate(() => {
          scrollTo(0, document.documentElement.scrollHeight);
        });
        const zone = await verifier(largeur, hauteur);
        const finDePage = await boite(pied);
        expect(finDePage.y + finDePage.height).toBeLessThanOrEqual(zone.y + 0.5);
        await expect(pied).toContainText('non officiel');
        expect(await sousLaBande(page)).toEqual([]);
        await annuler.click();
        await expect(annuler).toHaveCount(0);
        // Le message parti, la bande et la place qu'elle réservait en fin de page aussi.
        expect(await boite(bande).then((b) => b.height)).toBe(0);
        expect(
          await page.evaluate(() =>
            document.documentElement.style.getPropertyValue('--hauteur-annulation'),
          ),
        ).toBe('');
      }
    }

    // La fenêtre rétrécit pendant que le message est là : sa bande reste au bas de la fenêtre.
    await ouvrir(page, `./#/extensions/${EXTENSION.code}/decks`);
    await supprimer.click();
    await expect(annuler).toBeFocused();
    await verifier(2560, 1300);
    // Sur ce grand écran, la page est plus courte que la fenêtre : la bande se pose dans le vide
    // du bas, sous le pied de page, et la page ne se met pas à défiler pour autant.
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    ).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1440, height: 600 });
    await verifier(1440, 600);
    await annuler.click();

    // Page longue (1024 × 768) : la bande coupe net ce qui défile dessous.
    await page.setViewportSize({ width: 1024, height: 768 });
    await ouvrir(page, `./#/extensions/${EXTENSION.code}/mes-cartes`);
    await supprimer.click();
    await expect(annuler).toBeFocused();
    await verifier(1024, 768);
    expect((await sousLaBande(page)).length).toBeGreaterThan(0);
    if (captures) await page.screenshot({ path: `${captures}/lot-supprime-1024.png` });

    // Au clavier, ce qui prend le focus remonte au-dessus de la bande, en entier : la page
    // défile, la bande ne bouge pas.
    const { nombre, caches } = await cachesAuFocus(page);
    expect(nombre).toBeGreaterThan(5);
    expect(caches).toEqual([]);
    await verifier(1024, 768);
    // « Annuler » puis « Fermer » prennent le focus sans que la page défile.
    const avant = await page.evaluate(() => scrollY);
    await annuler.focus();
    await expect(annuler).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(bande.getByRole('button', { name: 'Fermer' })).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(avant);
    await verifier(1024, 768);
  });

  test('le cas de Hugo : un seul lot supprimé, le message ne recouvre plus « Créer le lot »', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.setViewportSize({ width: 1363, height: 913 });
    await saisirUnLot(page, EXTENSION, 'Lot sans nom', ['1', '2', '5']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    const nouveau = page.getByRole('region', { name: 'Nouveau lot' });
    const creer = nouveau.getByRole('button', { name: 'Créer le lot' });
    const bande = page.locator('.annulation');
    await page.getByRole('button', { name: 'Supprimer le lot « Lot sans nom »' }).click();
    await expect(page.getByRole('button', { name: 'Annuler' })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'supprimé' })).toHaveText(
      /Lot « Lot sans nom » supprimé \(3 cartes\)/,
    );
    if (captures) await page.screenshot({ path: `${captures}/lot-supprime-cas-hugo.png` });

    // Le message a sa bande, opaque : aucune tuile, aucun bouton ne dépasse à moitié de sous lui.
    expect(await aTraversLaBande(page)).toEqual([]);
    const zone = await boite(bande);
    expect(zone.gauche).toBeCloseTo(256, 0);
    expect(zone.droite).toBeCloseTo(1363, 0);
    expect(zone.y + zone.height).toBeCloseTo(913, 0);
    // La page a gagné la hauteur de la bande : tout « Nouveau lot » remonte au-dessus d'elle…
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 5000);
    await expect
      .poll(async () => {
        const b = await boite(creer);
        return b.y + b.height;
      })
      .toBeLessThanOrEqual(zone.y);
    expect(await sousLaBande(page)).toEqual([]);
    // … et au clavier, « Créer le lot » y vient tout seul, en entier.
    await page.evaluate(() => {
      scrollTo(0, 0);
    });
    await creer.focus();
    const bouton = await boite(creer);
    expect(bouton.y + bouton.height).toBeLessThanOrEqual(zone.y);
    expect(bouton.y).toBeGreaterThanOrEqual(0);
  });

  test('Échap ferme le message : la suppression reste, le focus va à la ligne voisine', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2']);
    await saisirUnLot(page, EXTENSION, 'Boosters entre amis', ['5']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    const lignes = page.locator('.my-cards__list > li');
    await expect(lignes).toHaveCount(2);
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await lignes
      .first()
      .getByRole('button', { name: /^Supprimer le lot/ })
      .click();
    await expect(annuler).toBeFocused();
    const defilement = await page.evaluate(() => scrollY);

    await page.keyboard.press('Escape');
    await expect(annuler).toHaveCount(0);
    await expect(lignes).toHaveCount(1);
    await expect(lignes.first().getByRole('link')).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(defilement);
    // La suppression est définitive : un rechargement ne ramène pas le lot.
    await page.reload();
    await expect(lignes).toHaveCount(1);

    // Le focus ailleurs dans la page : Échap ferme quand même, sans déplacer le focus.
    await saisirUnLot(page, EXTENSION, 'Scellé du vendredi', ['3']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    await lignes
      .first()
      .getByRole('button', { name: /^Supprimer le lot/ })
      .click();
    await expect(annuler).toBeFocused();
    const champ = page.getByLabel('Nom du lot');
    await champ.focus();
    await page.keyboard.press('Escape');
    await expect(annuler).toHaveCount(0);
    await expect(champ).toBeFocused();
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
  await ouvrir(page, './#/mes-cartes');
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
  // Il est juste au-dessus du menu (à 80 px du bas : 68 px pour le menu et 12 px), dans sa
  // bande, qui va d'un bord à l'autre de l'écran et descend derrière le menu.
  expect(fenetre.height - (bandeau.y + bandeau.height)).toBeCloseTo(80, 0);
  const bande = await boite(page.locator('.annulation'));
  expect(bande.gauche).toBeCloseTo(0, 0);
  expect(bande.droite).toBeCloseTo(fenetre.width, 0);
  expect(bande.y + bande.height).toBeCloseTo(fenetre.height, 0);
  expect(bande.y).toBeLessThan(bandeau.y);
  expect(await aTraversLaBande(page)).toEqual([]);
  // Il ne reste plus qu'un texte sur cette page, plus courte que la fenêtre : le pied de page
  // est au-dessus de la bande.
  const pied = await boite(page.locator('.layout__footer'));
  expect(pied.y + pied.height).toBeLessThanOrEqual(bande.y);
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

test('sur téléphone : un nom très long ne cache aucun bouton sous le message, même à 320 px', async ({
  page,
  context,
}) => {
  test.slow();
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, NOM_LONG, ['1', '2']);
  await saisirUnLot(page, EXTENSION, 'Boosters', ['5']);
  await saisirUnLot(page, EXTENSION, 'Scellé du vendredi', ['3']);
  const supprimer = page.getByRole('button', { name: `Supprimer le lot « ${NOM_LONG} »` });
  const annuler = page.getByRole('button', { name: 'Annuler' });
  const message = page.locator('.annulation__boite');
  const texte = page.locator('.annulation__texte');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });

  for (const [largeur, hauteur] of [
    [320, 568],
    [360, 740],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    for (const adresse of [`./#/extensions/${EXTENSION.code}/mes-cartes`, './#/mes-cartes']) {
      await ouvrir(page, adresse);
      await supprimer.click();
      await expect(annuler).toBeFocused();
      // Le nom entier se lit, sur plusieurs lignes ; le message tient dans la fenêtre, au-dessus
      // du menu, dans sa bande opaque.
      await expect(texte).toContainText(NOM_LONG);
      const b = await boite(message);
      const haut = (await boite(menu)).y;
      expect(b.y).toBeGreaterThan(0);
      expect(b.gauche).toBeGreaterThanOrEqual(0);
      expect(b.droite).toBeLessThanOrEqual(largeur);
      expect(b.y + b.height).toBeLessThanOrEqual(haut);
      expect(await aTraversLaBande(page)).toEqual([]);
      // Il laisse plus de la moitié de l'écran à la page.
      const bande = await boite(page.locator('.annulation'));
      expect(bande.y).toBeGreaterThan(hauteur / 2);
      // Sous 360 px, « Annuler » et la croix passent sous le texte, qui garde toute la largeur.
      const t = await boite(texte);
      const a = await boite(annuler);
      if (largeur < 360) expect(a.y).toBeGreaterThanOrEqual(t.y + t.height);
      else expect(a.gauche).toBeGreaterThanOrEqual(t.droite);
      if (captures && adresse !== './#/mes-cartes') {
        await page.screenshot({ path: `${captures}/lot-supprime-nom-long-${String(largeur)}.png` });
      }

      // Chaque bouton, lien ou champ qui prend le focus remonte en entier au-dessus de la bande,
      // dont la hauteur est mesurée : aucun ne reste dessous, même d'un pixel.
      const { nombre, caches } = await cachesAuFocus(page);
      expect(nombre).toBeGreaterThan(3);
      expect(caches).toEqual([]);
      // Tout en bas de la page, plus rien n'est sous la bande, pied de page compris.
      await page.evaluate(() => {
        scrollTo(0, document.documentElement.scrollHeight);
      });
      expect(await sousLaBande(page)).toEqual([]);
      const pied = await boite(page.locator('.layout__footer'));
      expect(pied.y + pied.height).toBeLessThanOrEqual(
        (await boite(page.locator('.annulation'))).y + 0.5,
      );
      await annuler.click();
      await expect(annuler).toHaveCount(0);
    }
  }
});

test('fenêtre basse : le message reste dans la fenêtre, jamais sous le menu du téléphone', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, NOM_LONG, ['1', '2']);
  await semerUnDeck(page, {
    id: 'deck-long',
    nom: NOM_LONG,
    extension: EXTENSION.code,
    cartes: [1, 2].map((n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`),
  });
  await page.reload();
  const annuler = page.getByRole('button', { name: 'Annuler' });
  const message = page.locator('.annulation__boite');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });

  for (const [largeur, hauteur] of [
    [390, 560],
    [360, 520],
    [844, 390],
    [1024, 500],
  ] as const) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    for (const [onglet, quoi] of [
      ['decks', 'deck'],
      ['mes-cartes', 'lot'],
    ] as const) {
      // La poubelle de cet onglet-ci est là : l'onglet précédent a bien laissé la place.
      await page.goto(`./#/extensions/${EXTENSION.code}/${onglet}`);
      const poubelle = page.getByRole('button', { name: `Supprimer le ${quoi} « ${NOM_LONG} »` });
      await expect(poubelle).toBeVisible();
      await expect(page.locator('.my-cards__list > li')).toHaveCount(1);
      // La page tout en haut (l'écran commence à peine, le message n'a pas à le suivre), et un
      // clic qui ne la fait pas défiler jusqu'à la poubelle.
      await page.evaluate(() => {
        scrollTo(0, 0);
      });
      await poubelle.dispatchEvent('click');
      await expect(annuler).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBe(0);
      const b = await boite(message);
      // Sur ordinateur, le menu est à gauche : le bas de la fenêtre est libre.
      const plafond = largeur < 1024 ? (await boite(menu)).y : hauteur;
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(plafond);
      expect(await aTraversLaBande(page)).toEqual([]);
      if (captures && largeur === 390 && onglet === 'decks') {
        await page.screenshot({ path: `${captures}/deck-supprime-fenetre-basse.png` });
      }
      // Revenu en haut après avoir défilé : il n'a pas bougé.
      await page.evaluate(() => {
        scrollTo(0, document.documentElement.scrollHeight);
        scrollTo(0, 0);
      });
      const apres = await boite(message);
      expect(apres.y).toBeCloseTo(b.y, 0);
      await annuler.click();
      await expect(annuler).toHaveCount(0);
    }
  }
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
