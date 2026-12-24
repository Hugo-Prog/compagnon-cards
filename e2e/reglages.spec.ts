import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXTENSION, EXTENSION_SCELLEE, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/** Ouvre une fois les deux extensions fictives : leurs cartes sont alors sur l'appareil. */
async function ouvrirLesExtensions(page: Page) {
  await page.goto(`./#/extensions/${EXTENSION.code}`);
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}`);
  await expect(page.getByText('40 cartes sur 40')).toBeVisible();
}

/** De combien la page dépasse de l'écran en largeur (0 : elle ne déborde pas). */
const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * La zone d'un petit bouton qui répond au doigt (elle dépasse de son dessin), en pixels :
 * la taille de son pseudo-élément, ou celle du bouton s'il n'en a pas.
 */
async function zoneDeToucher(bouton: Locator): Promise<{ largeur: number; hauteur: number }> {
  return bouton.evaluate((el) => {
    const zone = getComputedStyle(el, '::after');
    const boite = el.getBoundingClientRect();
    return {
      largeur: Math.max(boite.width, Number.parseFloat(zone.width) || 0),
      hauteur: Math.max(boite.height, Number.parseFloat(zone.height) || 0),
    };
  });
}

/** L'en-tête d'une extension, dans l'onglet « Cartes représentatives ». */
const tete = (page: Page, nom: string) =>
  page.getByRole('button', { name: new RegExp(`^${nom}\\s*\\d+ mots?$`) });

/** Le détail déplié d'une extension. */
const motsDe = (page: Page, nom: string) => page.getByRole('region', { name: `Mots de ${nom}` });

/** Vrai si l'image est montrée dans ses proportions à elle (ni étirée, ni rognée). */
async function proportionsGardees(image: Locator): Promise<boolean> {
  return image.evaluate(async (img: HTMLImageElement) => {
    await img.decode().catch(() => undefined);
    const boite = img.getBoundingClientRect();
    const naturel = img.naturalWidth / img.naturalHeight;
    const style = getComputedStyle(img);
    return (
      Math.abs(boite.width / boite.height - naturel) < 0.02 &&
      style.objectFit === 'fill' &&
      style.filter === 'none'
    );
  });
}

test('réglages : quatre onglets, et les mots des cartes représentatives', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);
  await ouvrirLesExtensions(page);

  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Réglages' })
    .click();
  await expect(page.getByRole('heading', { name: 'Réglages', level: 1 })).toBeVisible();
  const rangee = page.getByRole('tablist', { name: 'Rubriques des réglages' });
  await expect(rangee.getByRole('tab')).toHaveText([
    'Apparence',
    'Ambiance',
    'Cartes représentatives',
    'Hors ligne',
  ]);
  const onglet = (nom: string) => rangee.getByRole('tab', { name: nom });
  await expect(onglet('Apparence')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('group', { name: 'Mode' })).toBeVisible();

  // Sur téléphone, les quatre rubriques se voient d'un coup, sur deux rangées de deux (maquette
  // v20, planche D) : rien ne défile de côté, ni la rangée ni la page.
  expect(await rangee.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await debordement(page)).toBe(0);
  const boites = await rangee.getByRole('tab').evaluateAll((liste) =>
    liste.map((el) => {
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), l: b.width, h: b.height };
    }),
  );
  expect(new Set(boites.map((b) => b.y)).size).toBe(2);
  expect(new Set(boites.map((b) => b.x)).size).toBe(2);
  for (const b of boites) {
    // Les onglets rectangulaires des autres écrans : 44 px de haut, la moitié de la largeur.
    expect(b.h).toBeCloseTo(44, 0);
    expect(b.l).toBeGreaterThan(180);
  }
  for (const o of await rangee.getByRole('tab').all()) {
    await expect(o).toBeInViewport({ ratio: 1 });
  }
  if (captures) await page.screenshot({ path: `${captures}/reglages-apparence.png` });

  // Le dernier onglet : tout entier dans la vue, et gardé dans l'adresse.
  await onglet('Hors ligne').click();
  await expect(page).toHaveURL(/#\/reglages\?onglet=hors-ligne$/);
  await expect(onglet('Hors ligne')).toHaveAttribute('aria-selected', 'true');
  await expect(onglet('Hors ligne')).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/Aucune extension gardée hors ligne/)).toBeVisible();
  await expect(page.getByText(/Sur iPhone et iPad/)).toBeVisible();
  expect(await debordement(page)).toBe(0);

  // Le retour arrière revient à l'onglet d'avant ; le pied de page n'a pas bougé.
  await page.goBack();
  await expect(onglet('Apparence')).toHaveAttribute('aria-selected', 'true');
  // La mention se lit dans la petite ligne du haut et, en toutes lettres, au pied de page.
  await expect(page.locator('.layout__mention')).toHaveText(/contenu de fan non officiel/);
  await expect(page.locator('.layout__mention')).toBeVisible();
  await expect(page.getByText(/est un contenu de fan non officiel/)).toBeVisible();

  // Ambiance : trois choix, chacun avec son aperçu dessiné (aucune illustration de carte).
  await onglet('Ambiance').click();
  const ambiance = page.getByRole('group', { name: 'Ambiance' });
  await expect(ambiance.getByRole('radio')).toHaveCount(3);
  await expect(ambiance.locator('.ambiance__apercu')).toHaveCount(3);
  await expect(ambiance.locator('img')).toHaveCount(0);
  expect(await debordement(page)).toBe(0);
  if (captures) await page.screenshot({ path: `${captures}/reglages-ambiance.png` });

  // Cartes représentatives : un accordéon, la première extension dépliée.
  await onglet('Cartes représentatives').click();
  await expect(page).toHaveURL(/#\/reglages\?onglet=cartes$/);
  const aube = motsDe(page, EXTENSION.nom);
  await expect(aube.getByText('Cartes trouvées · 1')).toBeVisible();
  await expect(tete(page, EXTENSION.nom)).toHaveAttribute('aria-expanded', 'true');
  await expect(tete(page, EXTENSION_SCELLEE.nom)).toHaveAttribute('aria-expanded', 'false');
  // Chaque en-tête est un titre : les intertitres du détail se rangent dessous.
  await expect(page.getByRole('heading', { level: 2 }).getByRole('button')).toHaveCount(2);
  await expect(aube.getByRole('heading', { level: 3 }).first()).toHaveText(
    'Trouvés automatiquement',
  );
  // La carte trouvée : entière, en petit, jamais déformée ; son artiste et le copyright dessous.
  const carte = aube.getByRole('link', { name: 'Bête des Cendres' });
  await expect(carte.locator('img')).toHaveAttribute('src', /\/thumb\/.+\/aaa-1\.webp/);
  expect(await proportionsGardees(carte.locator('img'))).toBe(true);
  await expect(
    aube.getByText('Illustrations : Artiste Fictif · ™ & © Wizards of the Coast'),
  ).toBeVisible();

  // Retirer un mot trouvé : il passe dans « Retirés », et ne trouve plus de carte ; le remettre.
  // La croix est petite (24 px), mais le doigt n'a pas à viser juste : on touche 8 px au-dessus.
  const croix = await aube.getByRole('button', { name: 'Retirer « Cendres »' }).boundingBox();
  if (!croix) throw new Error('croix de « Cendres » absente');
  expect(croix.width).toBeLessThan(30);
  const zone = await zoneDeToucher(aube.getByRole('button', { name: 'Retirer « Cendres »' }));
  expect(zone.largeur).toBeGreaterThanOrEqual(44);
  expect(zone.hauteur).toBeGreaterThanOrEqual(44);
  await page.mouse.click(croix.x + croix.width / 2, croix.y - 8);
  await expect(aube.getByText('Cartes trouvées · 0')).toBeVisible();
  await expect(tete(page, EXTENSION.nom)).toContainText('1 mot');
  const remettre = aube.getByRole('button', { name: 'Remettre « Cendres »' });
  await expect(remettre).toBeFocused();
  expect((await zoneDeToucher(remettre)).hauteur).toBeGreaterThanOrEqual(44);
  await remettre.click();
  await expect(aube.getByText('Cartes trouvées · 1')).toBeVisible();
  await expect(aube.getByRole('button', { name: 'Retirer « Cendres »' })).toBeFocused();

  // Déplier l'autre extension replie la première, sans faire remonter la page tout en haut.
  await page.evaluate(() => {
    window.scrollTo(0, 200);
  });
  await tete(page, EXTENSION_SCELLEE.nom).click();
  const scellee = motsDe(page, EXTENSION_SCELLEE.nom);
  await expect(scellee.getByText('Cartes trouvées · 0')).toBeVisible();
  await expect(aube).toBeHidden();
  await expect(page).toHaveURL(/#\/reglages\?onglet=cartes&extension=hob$/);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(tete(page, EXTENSION_SCELLEE.nom)).toBeInViewport();

  // Ajouter un mot : les cartes qui le portent dans leur nom arrivent, avec leur crédit commun.
  const champ = scellee.getByRole('textbox', { name: /Ajouter un mot/ });

  // Un mot très long, d'un seul tenant (le maximum accepté) : il se plie dans sa puce, et la
  // page ne déborde pas.
  const long = 'x'.repeat(60);
  await champ.fill(long);
  await champ.press('Enter');
  const puce = scellee.getByRole('listitem').filter({ hasText: long });
  await expect(puce).toBeVisible();
  expect(await debordement(page)).toBe(0);
  const [boitePuce, boiteDetail] = await Promise.all([puce.boundingBox(), scellee.boundingBox()]);
  if (!boitePuce || !boiteDetail) throw new Error('puce ou détail absent');
  expect(boitePuce.x + boitePuce.width).toBeLessThanOrEqual(boiteDetail.x + boiteDetail.width);
  // Le retirer du doigt : le focus ne va pas au champ (le clavier du téléphone surgirait à
  // chaque retrait), mais au bouton « + » à côté.
  await scellee.getByRole('button', { name: `Retirer « ${long} »` }).tap();
  await expect(puce).toHaveCount(0);
  await expect(scellee.getByRole('button', { name: 'Ajouter ce mot' })).toBeFocused();
  await expect(champ).not.toBeFocused();

  const mots = await tete(page, EXTENSION_SCELLEE.nom).textContent();
  await champ.fill('loup');
  await champ.press('Enter');
  await expect(scellee.getByRole('status')).toHaveText('« loup » est ajouté.');
  await expect(champ).toHaveValue('');
  await expect(scellee.getByText('Cartes trouvées · 4')).toBeVisible();
  await expect(tete(page, EXTENSION_SCELLEE.nom)).not.toHaveText(mots ?? '');
  const trouvees = scellee.getByRole('list', {
    name: `Cartes trouvées pour ${EXTENSION_SCELLEE.nom}`,
  });
  await expect(trouvees.getByRole('link')).toHaveCount(4);
  await expect(trouvees.locator('img').first()).toHaveAttribute(
    'src',
    /\/thumb\/.+\/hob-\d+\.webp/,
  );
  await expect(
    scellee.getByText(/^Illustrations : Artiste Fictif · .*Wizards of the Coast$/),
  ).toBeVisible();
  // Le même mot une seconde fois, en majuscules : refusé.
  await champ.fill('LOUP');
  await champ.press('Enter');
  await expect(scellee.getByRole('status')).toHaveText('« LOUP » est déjà dans la liste.');
  await champ.fill('');
  expect(await debordement(page)).toBe(0);
  if (captures) await page.screenshot({ path: `${captures}/reglages-cartes.png`, fullPage: true });

  // Le mot est gardé sur l'appareil : il est encore là après rechargement, extension dépliée.
  await page.reload();
  await expect(scellee.getByRole('button', { name: 'Retirer « loup »' })).toBeVisible();
  await expect(scellee.getByText('Cartes trouvées · 4')).toBeVisible();

  // Toucher une petite carte ouvre sa fiche ; le retour arrière retrouve l'onglet et l'extension.
  await trouvees.getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/extensions\/hob\/cartes\/\d+$/);
  await page.goBack();
  await expect(onglet('Cartes représentatives')).toHaveAttribute('aria-selected', 'true');
  await expect(scellee.getByText('Cartes trouvées · 4')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('réglages : seule l’extension dépliée est rechargée, les autres sont lues sur l’appareil', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);
  await ouvrirLesExtensions(page);

  // Huit jours plus tard, dans une nouvelle visite : les cartes gardées ont dépassé leurs sept
  // jours, et chaque extension qu'on ouvre est retéléchargée.
  await page.clock.setFixedTime(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));
  await page.goto('./#/reglages?onglet=cartes');
  await page.reload();
  const recherches: string[] = [];
  page.on('request', (requete) => {
    const url = new URL(requete.url());
    if (url.hostname === 'api.scryfall.com' && url.pathname === '/cards/search') {
      recherches.push(url.searchParams.get('q') ?? '');
    }
  });
  const de = (code: string) => recherches.filter((q) => q.includes(`set:${code}`));

  // L'extension dépliée est chargée comme quand on l'ouvre : ses cartes sont renouvelées.
  const aube = motsDe(page, EXTENSION.nom);
  await expect(aube.getByText('Cartes trouvées · 1')).toBeVisible();
  await expect.poll(() => de(EXTENSION.code).length).toBeGreaterThan(0);
  // L'autre, repliée, a son compte de mots, lu sur l'appareil : rien n'est téléchargé pour elle.
  await expect(tete(page, EXTENSION_SCELLEE.nom)).toHaveAttribute('aria-expanded', 'false');
  await page.waitForTimeout(1000);
  expect(de(EXTENSION_SCELLEE.code)).toEqual([]);

  // La déplier la charge à son tour.
  await tete(page, EXTENSION_SCELLEE.nom).click();
  await expect(motsDe(page, EXTENSION_SCELLEE.nom).getByText('Cartes trouvées · 0')).toBeVisible();
  await expect.poll(() => de(EXTENSION_SCELLEE.code).length).toBeGreaterThan(0);
  expect(erreurs).toEqual([]);
});

test('réglages : une extension gardée hors ligne se retire dans l’onglet « Hors ligne »', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);

  // Garder l'extension fictive hors ligne ; le lien de sa fenêtre mène droit au bon onglet.
  await page.goto(`./#/extensions/${EXTENSION.code}`);
  await expect(page.getByText('8 cartes sur 8')).toBeVisible();
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  await page.getByRole('button', { name: 'Garder hors ligne' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Gérer dans les réglages' }).click();
  await expect(page).toHaveURL(/#\/reglages\?onglet=hors-ligne$/);
  await expect(page.getByRole('tab', { name: 'Hors ligne' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Sa ligne : le nom (un lien vers l'extension), ce qu'elle pèse et sa date ; pas d'état vide.
  const gardees = page.getByRole('region', { name: 'Extensions gardées hors ligne' });
  const ligne = gardees.getByRole('listitem').filter({ hasText: EXTENSION.nom });
  await expect(ligne.getByRole('link', { name: EXTENSION.nom })).toHaveAttribute(
    'href',
    `#/extensions/${EXTENSION.code}`,
  );
  await expect(ligne).toContainText(/\d+ images · .+ · gardée le \d{1,2}(er)? \S+ \d{4}/);
  await expect(gardees.getByText(/^Place occupée : /)).toBeVisible();
  await expect(page.getByText(/Aucune extension gardée hors ligne/)).toHaveCount(0);
  // Le stockage de l'appareil, avec sa jauge.
  const stockage = page.getByRole('region', { name: 'Stockage de l’appareil' });
  await expect(stockage.getByText(/^Données utilisées : /)).toBeVisible();
  await expect(stockage.getByRole('meter', { name: 'Part du plafond utilisée' })).toBeVisible();
  expect(await debordement(page)).toBe(0);
  if (captures) await page.screenshot({ path: `${captures}/reglages-hors-ligne.png` });

  // « Retirer » : un bouton discret, mais de 44 px de haut sous le doigt. La ligne disparaît,
  // l'état vide revient, et le focus n'est pas perdu : il passe au titre de la liste.
  const retirer = ligne.getByRole('button', { name: `Retirer ${EXTENSION.nom} du hors ligne` });
  expect((await zoneDeToucher(retirer)).hauteur).toBeGreaterThanOrEqual(44);
  await retirer.click();
  await expect(page.getByText(/Aucune extension gardée hors ligne/)).toBeVisible();
  await expect(gardees.getByRole('listitem')).toHaveCount(0);
  await expect(gardees.getByText(/^Place occupée : /)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Extensions gardées hors ligne' })).toBeFocused();

  // Les cartes, elles, restent sur l'appareil : l'extension garde ses mots.
  await page.getByRole('tab', { name: 'Cartes représentatives' }).click();
  await expect(motsDe(page, EXTENSION.nom).getByText('Cartes trouvées · 1')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test.describe('réglages sur ordinateur', () => {
  // Ordinateur : grand écran (au-delà de 64rem), souris, sans écran tactile.
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('les onglets tiennent sur une ligne, et les mots se rangent en deux colonnes', async ({
    page,
    context,
  }) => {
    const erreurs: string[] = [];
    page.on('pageerror', (erreur) => erreurs.push(erreur.message));
    await simulerScryfall(context);
    await ouvrirLesExtensions(page);

    await page.goto('./#/reglages');
    const rangee = page.getByRole('tablist', { name: 'Rubriques des réglages' });
    // Toute la rangée est visible, sur une ligne : rien à faire défiler.
    expect(await rangee.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    const hauts = await rangee
      .getByRole('tab')
      .evaluateAll((liste) => liste.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(hauts).toHaveLength(4);
    expect(new Set(hauts).size).toBe(1);

    // Au clavier : la flèche droite ouvre l'onglet suivant, qui prend le focus.
    await rangee.getByRole('tab', { name: 'Apparence' }).focus();
    await page.keyboard.press('ArrowRight');
    const ambiance = rangee.getByRole('tab', { name: 'Ambiance' });
    await expect(ambiance).toHaveAttribute('aria-selected', 'true');
    await expect(ambiance).toBeFocused();
    await expect(page).toHaveURL(/#\/reglages\?onglet=ambiance$/);
    // Le focus se voit : un contour de 3 px, que rien ne rogne autour de lui (la rangée ne
    // défile plus) et que l'en-tête ni le panneau ne recouvrent.
    await expect(ambiance).toHaveCSS('outline-style', 'solid');
    await expect(ambiance).toHaveCSS('outline-width', '3px');
    const contour = await ambiance.evaluate((el) => {
      const style = getComputedStyle(el);
      const marge = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset);
      const boite = el.getBoundingClientRect();
      const titre = document.querySelector('.bandeau__titre')?.getBoundingClientRect();
      const panneau = document.querySelector('[role="tabpanel"]')?.getBoundingClientRect();
      const rogneurs: string[] = [];
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflow !== 'visible') rogneurs.push(p.className);
      }
      return titre && panneau
        ? {
            haut: boite.top - marge - titre.bottom,
            bas: panneau.top - boite.bottom - marge,
            rogneurs,
          }
        : null;
    });
    expect(contour?.haut).toBeGreaterThanOrEqual(0);
    expect(contour?.bas).toBeGreaterThanOrEqual(0);
    expect(contour?.rogneurs).toEqual([]);
    // Les trois choix côte à côte.
    const cartes = page.locator('.ambiance__carte');
    await expect(cartes).toHaveCount(3);
    const boites = await cartes.evaluateAll((liste) =>
      liste.map((el) => el.getBoundingClientRect().top),
    );
    expect(new Set(boites.map((y) => Math.round(y))).size).toBe(1);
    if (captures) await page.screenshot({ path: `${captures}/reglages-ambiance-pc.png` });

    await page.keyboard.press('End');
    await expect(rangee.getByRole('tab', { name: 'Hors ligne' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(rangee.getByRole('tab', { name: 'Cartes représentatives' })).toBeFocused();
    await expect(page).toHaveURL(/#\/reglages\?onglet=cartes$/);

    // La liste des extensions à gauche, le détail de celle qui est choisie à droite.
    const aube = motsDe(page, EXTENSION.nom);
    await expect(aube.getByRole('heading', { level: 2, name: EXTENSION.nom })).toBeVisible();
    await expect(aube.getByText('Cartes trouvées · 1')).toBeVisible();
    const [liste, detail] = await Promise.all([
      tete(page, EXTENSION_SCELLEE.nom).boundingBox(),
      aube.boundingBox(),
    ]);
    if (!liste || !detail) throw new Error('liste ou détail absent');
    expect(liste.x + liste.width).toBeLessThanOrEqual(detail.x);
    expect(liste.y).toBeLessThan(detail.y + detail.height);

    await tete(page, EXTENSION_SCELLEE.nom).click();
    const scellee = motsDe(page, EXTENSION_SCELLEE.nom);
    await expect(
      scellee.getByRole('heading', { level: 2, name: EXTENSION_SCELLEE.nom }),
    ).toBeVisible();
    await expect(aube).toBeHidden();
    // Un mot qui trouve beaucoup de cartes : une rangée de six, et la tuile « + N ».
    const champ = scellee.getByRole('textbox', { name: /Ajouter un mot/ });
    await champ.fill('hob');
    await champ.press('Enter');
    await expect(scellee.getByText('Cartes trouvées · 40')).toBeVisible();
    const trouvees = scellee.getByRole('list', {
      name: `Cartes trouvées pour ${EXTENSION_SCELLEE.nom}`,
    });
    await expect(trouvees.getByRole('link')).toHaveCount(6);
    const hautes = await trouvees
      .getByRole('listitem')
      .evaluateAll((items) => items.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(hautes).size).toBe(1);
    await scellee.getByRole('button', { name: 'Voir les 34 autres cartes trouvées' }).click();
    await expect(trouvees.getByRole('link')).toHaveCount(40);
    if (captures) await page.screenshot({ path: `${captures}/reglages-cartes-pc.png` });
    await scellee.getByRole('button', { name: 'Montrer moins de cartes' }).click();
    await expect(trouvees.getByRole('link')).toHaveCount(6);
    expect(await debordement(page)).toBe(0);

    // Petit portable, tablette en paysage (juste au-dessus de 64rem) : le détail est étroit,
    // les six cartes et la tuile rétrécissent et restent sur une seule rangée.
    for (const largeur of [1024, 1100]) {
      await page.setViewportSize({ width: largeur, height: 768 });
      await expect(scellee.getByRole('heading', { level: 2 })).toBeVisible();
      const rangees = await trouvees
        .getByRole('listitem')
        .evaluateAll((items) => items.map((el) => Math.round(el.getBoundingClientRect().top)));
      expect(rangees).toHaveLength(7);
      expect(new Set(rangees).size, `à ${String(largeur)} px`).toBe(1);
      expect(await proportionsGardees(trouvees.locator('img').first())).toBe(true);
    }
    // Là aussi, un mot très long se plie dans sa puce.
    await champ.fill('y'.repeat(60));
    await champ.press('Enter');
    await expect(scellee.getByRole('button', { name: /^Retirer « y+ »$/ })).toBeVisible();
    expect(await debordement(page)).toBe(0);
    expect(erreurs).toEqual([]);
  });
});
