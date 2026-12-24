import { expect, test, type Page } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';
import { boite, captures, ORDINATEUR, saisirUnLot } from './outils.ts';

/*
 * L'en-tête commun des cinq onglets et les écrans vides (maquette v20, planches A, B et C),
 * mesurés dans le navigateur.
 */

const ONGLETS = [
  { adresse: './#/', titre: 'Extensions', telephone: 132, ordinateur: 184 },
  { adresse: './#/mes-cartes', titre: 'Mes cartes', telephone: 280, ordinateur: 352 },
  { adresse: './#/decks', titre: 'Decks', telephone: 280, ordinateur: 352 },
  { adresse: './#/guides', titre: 'Guides', telephone: 132, ordinateur: 184 },
  { adresse: './#/reglages', titre: 'Réglages', telephone: 132, ordinateur: 184 },
] as const;

/** La page est posée : écran affiché, polices chargées, apparitions finies. */
async function pagePosee(page: Page, titre: string) {
  await expect(page.getByRole('heading', { level: 1, name: titre, exact: true })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
  });
}

const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Les mesures de l'en-tête qui doivent être les mêmes sur les cinq onglets. */
const pile = (page: Page) =>
  page.evaluate(() => {
    const mesure = (selecteur: string) => {
      const element = document.querySelector(selecteur);
      if (!element) throw new Error(`absent : ${selecteur}`);
      return { boite: element.getBoundingClientRect(), style: getComputedStyle(element) };
    };
    const pastille = mesure('.bandeau__symbole');
    const titre = mesure('.bandeau__titre');
    const bandeau = mesure('.bandeau');
    return {
      pastille: [pastille.boite.x, pastille.boite.width, pastille.boite.height].map(Math.round),
      titreTaille: titre.style.fontSize,
      titreGauche: Math.round(titre.boite.x),
      titreCouleur: titre.style.color,
      // Le titre est à la même distance du bas de l'en-tête.
      sousLeTitre: Math.round(bandeau.boite.bottom - titre.boite.bottom),
    };
  });

test('téléphone : le même en-tête sur les cinq onglets, la mention collée en haut', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const piles = [];
  for (const onglet of ONGLETS) {
    await page.goto(onglet.adresse);
    await pagePosee(page, onglet.titre);
    // Un seul titre de page, et le nom de l'appli dans la petite ligne.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const ligne = page.locator('.layout__side');
    await expect(ligne).toContainText('Compagnon Cards · contenu de fan non officiel');
    expect((await boite(ligne)).y).toBe(0);
    // Deux hauteurs, petite ligne comprise : la place du bandeau, ou l'en-tête court.
    const entete = await boite(page.locator('.bandeau'));
    expect(entete.y + entete.height).toBeCloseTo(onglet.telephone, 0);
    piles.push(await pile(page));
    expect(await debordement(page)).toBe(0);
    if (captures) await page.screenshot({ path: `${captures}/onglet-${onglet.titre}-tel.png` });
  }
  for (const p of piles) expect(p).toEqual(piles[0]);

  // La liste défile : la petite ligne reste en haut, sur un fond plein.
  await page.goto('./#/guides');
  await pagePosee(page, 'Guides');
  await page.evaluate(() => {
    window.scrollTo(0, 200);
  });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  const ligne = await boite(page.locator('.layout__side'));
  expect(ligne.y).toBe(0);
  const dessus = await page.evaluate(
    (y) => document.elementFromPoint(100, y)?.closest('.layout__side') !== null,
    ligne.height / 2,
  );
  expect(dessus).toBe(true);
  await expect(page.locator('.layout__mention')).toBeInViewport({ ratio: 1 });
});

test('téléphone : sur un bandeau illustré, la mention est posée dessus puis reprend son fond', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2', '3']);
  await page.goto('./#/mes-cartes');
  await page.reload();
  await pagePosee(page, 'Mes cartes');
  await expect(page.locator('.bandeau__piste img').first()).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  // Le bandeau monte jusqu'en haut de l'écran, à sa hauteur d'aujourd'hui.
  const bandeau = await boite(page.locator('.bandeau'));
  expect([bandeau.y, bandeau.height]).toEqual([0, 280]);
  const cadre = page.locator('.layout');
  const ligne = page.locator('.layout__side');
  await expect(cadre).not.toHaveAttribute('data-defile');
  await expect(ligne).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // La loupe est dans l'angle, à 12 px du haut, à côté du texte de la petite ligne et entière sous
  // le doigt ; sur un écran trop étroit, elle passe sous la ligne.
  const bouton = page.getByRole('button', { name: 'Recherche' });
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const loupe = await boite(bouton);
    const mention = await boite(ligne);
    const texte = await boite(page.locator('.layout__nom'));
    if (width >= 360) {
      expect(loupe.y).toBe(12);
      expect(texte.droite).toBeLessThan(loupe.gauche);
    } else expect(loupe.y).toBeGreaterThanOrEqual(mention.y + mention.height);
    const atteinte = await bouton.evaluate((b) => {
      const { left, right, top, bottom } = b.getBoundingClientRect();
      return [top + 3, bottom - 3].every((y) =>
        b.contains(document.elementFromPoint((left + right) / 2, y)),
      );
    });
    expect(atteinte, `${String(width)} px`).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.evaluate(() => {
    window.scrollTo(0, 120);
  });
  await expect(cadre).toHaveAttribute('data-defile');
  await expect(ligne).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect((await boite(ligne)).y).toBe(0);
});

test('Decks vide : sans carte vers les Extensions et leur rappel, avec des cartes vers Mes cartes', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./#/decks');
  await pagePosee(page, 'Decks');
  const ecran = page.getByRole('main');
  await expect(ecran.getByRole('link')).toHaveCount(1);
  const choisir = ecran.getByRole('link', { name: 'Choisir une extension' });
  expect((await boite(choisir)).height).toBeGreaterThanOrEqual(44);
  await choisir.click();
  await pagePosee(page, 'Extensions');
  await expect(page.getByText(/^Choisis d’abord l’extension de tes cartes/)).toBeVisible();
  // Le menu dit la même chose que le titre de l'écran.
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await expect(menu.locator('[aria-current="page"]')).toHaveText('Extensions');
  // L'extension choisie s'ouvre là où l'on saisit ses cartes.
  await ecran.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION.code}/mes-cartes$`));

  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1']);
  await page.goto('./#/decks');
  await pagePosee(page, 'Decks');
  await expect(ecran.getByRole('link', { name: 'Choisir une extension' })).toHaveCount(0);
  await ecran.getByRole('link', { name: 'Voir mes cartes' }).click();
  await pagePosee(page, 'Mes cartes');
});

test('l’écran Extensions ne demande à l’API que la liste et les symboles', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const demandes: string[] = [];
  page.on('request', (requete) => {
    const adresse = new URL(requete.url());
    if (adresse.hostname === 'api.scryfall.com') demandes.push(adresse.pathname);
  });
  await page.goto('./');
  await expect(page.getByRole('link', { name: new RegExp(EXTENSION.nom) })).toBeVisible();
  await expect.poll(() => demandes.length).toBe(2);
  // Une recherche de cartes partirait dans les secondes qui suivent (600 ms entre deux).
  await page.waitForTimeout(1500);
  expect([...demandes].sort()).toEqual(['/sets', '/symbology']);
});

test('du plus petit téléphone au grand écran, texte agrandi compris : rien ne déborde', async ({
  page,
  context,
}) => {
  test.slow();
  await simulerScryfall(context);
  // Le style à la police la plus large, étendu à toute l'appli.
  await context.addInitScript(() => {
    localStorage.setItem(
      'compagnon-cards.apparence',
      JSON.stringify({ mode: 'sombre', ambiance: 'fiche', fiche: 'trk/espace' }),
    );
  });
  for (const [largeur, hauteur, texte] of [
    [320, 568, 16],
    [320, 568, 20],
    [768, 1024, 16],
    [1024, 768, 20],
    [2560, 1300, 16],
  ] as const) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    for (const onglet of ONGLETS) {
      await page.goto(onglet.adresse);
      await page.evaluate((taille) => {
        document.documentElement.style.fontSize = `${String(taille)}px`;
      }, texte);
      await pagePosee(page, onglet.titre);
      const cas = `${onglet.titre}, ${String(largeur)} px, texte ${String(texte)}`;
      expect(await debordement(page), cas).toBeLessThanOrEqual(0);
      // Le titre tient dans l'écran, sans être coupé.
      const titre = await page.locator('.bandeau__titre').evaluate((el) => {
        const texte = document.createRange();
        texte.selectNodeContents(el);
        return texte.getBoundingClientRect().right;
      });
      expect(titre, cas).toBeLessThanOrEqual(largeur);
      // La petite ligne ne recouvre jamais l'en-tête, même quand elle passe sur deux lignes.
      if (largeur < 1024) {
        const ligne = await boite(page.locator('.layout__side'));
        const pastille = await boite(page.locator('.bandeau__symbole'));
        expect(pastille.y, cas).toBeGreaterThanOrEqual(ligne.y + ligne.height);
      }
    }
  }
});

test.describe('ordinateur', () => {
  test.use(ORDINATEUR);

  test('le même en-tête sur les cinq onglets, la mention sous le menu de gauche', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    const piles = [];
    for (const onglet of ONGLETS) {
      await page.goto(onglet.adresse);
      await pagePosee(page, onglet.titre);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const entete = await boite(page.locator('.bandeau'));
      expect([entete.y, entete.height]).toEqual([0, onglet.ordinateur]);
      await expect(page.locator('.layout__fan')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.layout__mention')).toBeHidden();
      piles.push(await pile(page));
      if (captures) await page.screenshot({ path: `${captures}/onglet-${onglet.titre}-pc.png` });
    }
    for (const p of piles) expect(p).toEqual(piles[0]);

    // Réglages : aucun onglet plus étroit que « Toutes » et « Favorites » (150 px).
    const largeurs = await page
      .locator('.reglages__onglet')
      .evaluateAll((liste) => liste.map((o) => Math.round(o.getBoundingClientRect().width)));
    expect(Math.min(...largeurs), largeurs.join(', ')).toBe(150);

    // Guides : trois cartes par ligne, puis deux ; de la même largeur.
    await page.goto('./#/guides');
    await pagePosee(page, 'Guides');
    const cartes = await page
      .locator('.guides__list > li')
      .evaluateAll((liste) => liste.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(cartes).toHaveLength(5);
    expect(cartes.filter((c) => c.y === cartes[0]?.y)).toHaveLength(3);
    expect(new Set(cartes.map((c) => Math.round(c.width))).size).toBe(1);
  });
});
