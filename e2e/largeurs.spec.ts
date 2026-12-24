import { expect, test } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot, semerUnDeck } from './outils.ts';
import {
  EXTENSION,
  EXTENSION_SCELLEE,
  GRANDE_EXTENSION,
  simulerScryfall,
} from './scryfall-simule.ts';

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
  const nouveau = page.getByRole('region', { name: 'Nouveau lot' });
  const champ = nouveau.getByLabel('Nom du lot');
  await expect(champ).toBeFocused();
  // Et il est à l'écran, en entier : la page ne reste pas en haut, le champ sous son bord.
  await expect(champ).toBeInViewport({ ratio: 1 });

  // Dans l'onglet : la liste des lots fait 720 px au plus, alignée à gauche.
  const liste = await boite(page.locator('.my-cards__list'));
  const titre = await boite(page.getByRole('heading', { name: /^Mes cartes de / }));
  expect(liste.width).toBeCloseTo(720, 0);
  expect(Math.abs(liste.gauche - titre.gauche)).toBeLessThan(1);
  // « Nouveau lot » réunit deux tuiles (mes vraies cartes, scellé simulé), côte à côte et de
  // même hauteur (demande de Hugo) : deux tuiles de 352 px et 16 px entre elles, exactement la
  // largeur des lots. Aucune ne court jusqu'au bord droit.
  const tuilesLot = nouveau.locator('.nouveau-lot__tuile');
  await expect(tuilesLot).toHaveCount(2);
  const vraies = await boite(tuilesLot.nth(0));
  const scelle = await boite(tuilesLot.nth(1));
  expect(vraies.width).toBeCloseTo(352, 0);
  expect(scelle.width).toBeCloseTo(352, 0);
  expect(Math.abs(vraies.y - scelle.y)).toBeLessThan(0.5);
  expect(Math.abs(vraies.height - scelle.height)).toBeLessThan(0.5);
  expect(Math.abs(vraies.gauche - liste.gauche)).toBeLessThan(1);
  expect(scelle.gauche - vraies.droite).toBeCloseTo(16, 0);
  expect(Math.abs(scelle.droite - liste.droite)).toBeLessThan(1);
  // Leur contenu s'aligne : les deux titres sur une même ligne, de la même taille.
  const titreVraies = await boite(tuilesLot.nth(0).getByText('Mes vraies cartes'));
  const titreScelle = await boite(tuilesLot.nth(1).getByText('Scellé simulé'));
  expect(Math.abs(titreVraies.y - titreScelle.y)).toBeLessThan(0.5);
  expect(Math.abs(titreVraies.height - titreScelle.height)).toBeLessThan(0.5);
  // Dans une tuile de 352 px, le champ et son bouton ne tiennent pas côte à côte : le bouton
  // passe sous le champ, et tous deux remplissent la tuile.
  const saisie = await boite(champ);
  const creer = await boite(page.getByRole('button', { name: 'Créer le lot' }));
  expect(saisie.width).toBeGreaterThan(vraies.width - 32);
  expect(saisie.droite).toBeLessThan(vraies.droite);
  expect(creer.width).toBeCloseTo(saisie.width, 0);
  expect(Math.abs(creer.gauche - saisie.gauche)).toBeLessThan(0.5);
  expect(creer.y).toBeGreaterThan(saisie.y + saisie.height - 1);
  expect(creer.y + creer.height).toBeLessThan(vraies.y + vraies.height);
  // L'indication du champ se lit en entier.
  expect(await champ.evaluate((c: HTMLInputElement) => c.scrollWidth <= c.clientWidth)).toBe(true);
  // Cette extension n'a pas de boosters décrits : la raison reste sous le texte de la tuile.
  const raison = await boite(tuilesLot.nth(1).locator('.nouveau-lot__indisponible'));
  expect(raison.y + raison.height).toBeLessThan(scelle.y + scelle.height);
  expect(raison.droite).toBeLessThan(scelle.droite);
  if (captures) await page.screenshot({ path: `${captures}/nouveau-lot-ordinateur.png` });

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

test('Nouveau lot : deux tuiles côte à côte et de même hauteur, le badge en bas de la sienne', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Une extension dont les boosters sont décrits : la tuile du scellé a son badge et sa source.
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/mes-cartes`);
  const nouveau = page.getByRole('region', { name: 'Nouveau lot' });
  const tuiles = nouveau.locator('.nouveau-lot__tuile');
  await expect(tuiles).toHaveCount(2);
  // Le total (« 0 carte dans 0 lot ») arrive avec la collection : après lui, plus rien ne bouge.
  await expect(page.locator('.my-cards__total')).toBeVisible();
  const mesurer = async () => ({
    vraies: await boite(tuiles.nth(0)),
    scelle: await boite(tuiles.nth(1)),
    creer: await boite(nouveau.getByRole('button', { name: 'Créer le lot' })),
    simulation: await boite(nouveau.locator('.nouveau-lot__simulation')),
  });

  // À 1440 px (comme à 1920 et 2560) : 352 px chacune, 16 px entre elles, 720 px en tout.
  for (const largeur of [1440, 1920, 2560]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const { vraies, scelle, creer, simulation } = await mesurer();
    expect(vraies.width).toBeCloseTo(352, 0);
    expect(scelle.width).toBeCloseTo(352, 0);
    expect(scelle.gauche - vraies.droite).toBeCloseTo(16, 0);
    expect(scelle.droite - vraies.gauche).toBeCloseTo(720, 0);
    expect(Math.abs(vraies.y - scelle.y)).toBeLessThan(0.5);
    expect(Math.abs(vraies.height - scelle.height)).toBeLessThan(0.5);
    // « Simulation approximative » et « Source des taux » en bas de la tuile, à la hauteur de
    // « Créer le lot ».
    expect(simulation.y).toBeGreaterThan(creer.y - 1);
    expect(simulation.y + simulation.height).toBeLessThanOrEqual(creer.y + creer.height + 1);
    await expect(nouveau.getByText('Simulation approximative')).toBeVisible();
    await expect(nouveau.getByRole('link', { name: /^Source des taux/ })).toBeVisible();
  }
  if (captures) await page.screenshot({ path: `${captures}/nouveau-lot-scelle-ordinateur.png` });

  // À 1024 px, la colonne est plus étroite que 720 px : les deux tuiles se la partagent, toujours
  // côte à côte et de même hauteur, sans déborder.
  await page.setViewportSize({ width: 1024, height: 768 });
  const etroit = await mesurer();
  const zone = await boite(page.locator('.nouveau-lot'));
  expect(etroit.vraies.width).toBeCloseTo(etroit.scelle.width, 0);
  expect(etroit.vraies.width).toBeGreaterThan(300);
  expect(Math.abs(etroit.vraies.y - etroit.scelle.y)).toBeLessThan(0.5);
  expect(Math.abs(etroit.vraies.height - etroit.scelle.height)).toBeLessThan(0.5);
  expect(etroit.scelle.droite).toBeLessThanOrEqual(zone.droite + 0.5);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  // Le scellé simulé reste à un clic.
  await nouveau.getByRole('button', { name: /Scellé simulé/ }).click();
  await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION_SCELLEE.code}/scelle/`));
});

test('un nom de 80 caractères est coupé : il n’élargit ni la ligne ni la page', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // La longueur que permettent les champs (80 caractères) : avec des espaces, et d'un seul tenant.
  const LONG =
    'Avant-première du samedi avec les amis du club, boosters ouverts tard le soir, lot 1';
  const nomLong = LONG.slice(0, 80);
  const nomSansEspace = 'Avantpremieredusamedi'.repeat(4).slice(0, 80);
  expect(nomLong).toHaveLength(80);
  expect(nomSansEspace).toHaveLength(80);
  await saisirUnLot(page, EXTENSION, nomLong, ['1', '2']);
  await saisirUnLot(page, EXTENSION, nomSansEspace, ['3']);
  await saisirUnLot(page, EXTENSION, 'Booster bonus', ['5']);
  const cartes = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`);
  await semerUnDeck(page, { id: 'deck-long', nom: nomLong, extension: EXTENSION.code, cartes });
  await semerUnDeck(page, {
    id: 'deck-tenant',
    nom: nomSansEspace,
    extension: EXTENSION.code,
    cartes,
  });
  // Les decks écrits dans la mémoire de l'appareil sont lus au démarrage de l'appli.
  await page.reload();

  /** Aucune ligne ne dépasse sa liste ni 720 px, et chaque poubelle reste dans sa ligne. */
  const lignesBornees = async (liste: string, attendues: number, borne: number) => {
    const lignes = page.locator(`${liste} > li.ligne`);
    await expect(lignes).toHaveCount(attendues);
    const cadre = await boite(page.locator(liste).first());
    for (const ligne of await lignes.all()) {
      const b = await boite(ligne);
      expect(b.width).toBeLessThanOrEqual(borne + 0.5);
      expect(b.droite).toBeLessThanOrEqual(cadre.droite + 0.5);
      const poubelle = await boite(ligne.getByRole('button', { name: /^Supprimer l/ }));
      expect(poubelle.gauche).toBeGreaterThanOrEqual(b.gauche);
      expect(poubelle.droite).toBeLessThanOrEqual(b.droite + 0.5);
      expect(poubelle.width).toBeGreaterThanOrEqual(40);
    }
  };
  const sansDefilementHorizontal = async () => {
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  };

  for (const largeur of [1440, 1024]) {
    await page.setViewportSize({ width: largeur, height: 900 });

    // Onglet « Mes cartes » de l'extension : le nom tient sur une ligne et finit par « … ».
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
    await lignesBornees('.my-cards__list', 3, 720);
    expect((await boite(page.locator('.my-cards__list'))).width).toBeLessThanOrEqual(720.5);
    await sansDefilementHorizontal();
    const nom = page.locator('.my-cards__list .ligne__nom', { hasText: nomLong });
    expect(await nom.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true);
    expect(await nom.evaluate((n) => getComputedStyle(n).textOverflow)).toBe('ellipsis');
    // Un nom court garde la même largeur de ligne que les noms longs.
    const largeurs = await Promise.all(
      (await page.locator('.my-cards__list > li').all()).map(async (l) => (await boite(l)).width),
    );
    expect(Math.max(...largeurs) - Math.min(...largeurs)).toBeLessThan(0.5);
    if (captures) {
      await page.screenshot({ path: `${captures}/nom-long-lots-${String(largeur)}.png` });
    }

    // Onglet « Decks » de l'extension : même règle pour les decks gardés.
    await page.goto(`./#/extensions/${EXTENSION.code}/decks`);
    await lignesBornees('.my-cards__list', 2, 720);
    await sansDefilementHorizontal();
    if (captures) {
      await page.screenshot({ path: `${captures}/nom-long-decks-${String(largeur)}.png` });
    }

    // Mes cartes et Decks, toutes extensions : dans une tuile, le nom passe à la ligne (même
    // sans espace) et la poubelle reste dans la tuile.
    for (const [adresse, liste, attendues] of [
      ['./#/mes-cartes', '.collection__lots', 3],
      ['./#/decks', '.collection__lots', 2],
      ['./#/decks?vue=tous', '.all-decks__liste', 2],
    ] as const) {
      await page.goto(adresse);
      await lignesBornees(liste, attendues, 352);
      await sansDefilementHorizontal();
      const tenant = page.locator(`${liste} .collection__lot-name`, { hasText: nomSansEspace });
      expect(await tenant.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
    }
    if (captures) {
      await page.screenshot({ path: `${captures}/nom-long-tous-decks-${String(largeur)}.png` });
    }
  }
});

test('Réglages : alignés à gauche, des blocs de 720 px, les colonnes à la largeur de l’écran', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./#/reglages');
  const titre = await boite(page.getByRole('heading', { name: 'Réglages', level: 1 }));
  const pied = await boite(page.locator('.layout__footer p').first());
  // L'écran part du bord gauche de la page, comme le pied de page : il n'est plus centré.
  expect(Math.abs(titre.gauche - pied.gauche)).toBeLessThan(1);

  // Apparence (mode, extensions, animations) : trois blocs de lignes de 720 px, et leurs choix dedans.
  const blocs = page.locator('.reglages__panneau > .reglages__bloc');
  await expect(blocs).toHaveCount(3);
  for (const bloc of await blocs.all()) {
    const mesure = await boite(bloc);
    expect(mesure.width).toBeCloseTo(720, 0);
    expect(Math.abs(mesure.gauche - titre.gauche)).toBeLessThan(1);
    for (const choix of await bloc.locator('.choix').all()) {
      const ligne = await boite(choix);
      expect(ligne.gauche + ligne.width).toBeLessThanOrEqual(mesure.gauche + mesure.width);
    }
  }
  // Le texte hors des blocs : 640 px au plus.
  const note = await boite(page.locator('.reglages__panneau > .reglages__note'));
  expect(note.width).toBeLessThanOrEqual(640);

  // Hors ligne : mêmes blocs ; les chiffres du stockage vont jusqu'au bout de leur barre.
  await page.getByRole('tab', { name: 'Hors ligne' }).click();
  await expect(blocs).toHaveCount(2);
  for (const bloc of await blocs.all()) {
    expect((await boite(bloc)).width).toBeCloseTo(720, 0);
  }
  const barre = page.locator('.stockage__barre');
  await expect(barre).toBeVisible();
  const chiffres = await boite(page.locator('.stockage__chiffres'));
  expect(chiffres.width).toBeCloseTo((await boite(barre)).width, 0);
  const vide = await boite(page.locator('.reglages__vide'));
  const gardees = await boite(blocs.first());
  // L'état vide remplit son bloc, à ses marges près (il n'est pas coupé à 640 px).
  expect(vide.width).toBeGreaterThan(gardees.width - 40);

  // Ambiance : trois cartes côte à côte, à la largeur de l'écran des Réglages (900 px).
  await page.getByRole('tab', { name: 'Ambiance' }).click();
  const ambiance = await boite(page.locator('.reglages__bloc--large'));
  expect(ambiance.width).toBeCloseTo(900, 0);
  expect(Math.abs(ambiance.gauche - titre.gauche)).toBeLessThan(1);
  const cartes = await Promise.all(
    (await page.locator('.ambiance__carte').all()).map((carte) => boite(carte)),
  );
  expect(cartes).toHaveLength(3);
  expect(new Set(cartes.map((carte) => Math.round(carte.y))).size).toBe(1);

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  if (captures) await page.screenshot({ path: `${captures}/largeurs-reglages.png` });
});
