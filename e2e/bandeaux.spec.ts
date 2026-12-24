import { expect, test, type Page } from '@playwright/test';
import { GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/**
 * Les bandeaux de Mes cartes et de Decks ont la mise en page de celui d'une extension (maquette
 * v17, option A) : on les mesure tous les trois dans le navigateur et on compare. Sur téléphone,
 * l'en-tête commun des onglets (maquette v20) a deux écarts voulus, mesurés eux aussi : un titre
 * de 40 px, et la petite ligne « Compagnon Cards · contenu de fan non officiel » de 30 px posée
 * en haut des illustrations, sous laquelle commence la rangée de boutons.
 */

/** Un deck gardé fictif, rangé comme le fait l'appli (identifiants de cartes seulement). */
async function garderUnDeck(page: Page, nom: string, jour: number) {
  await page.evaluate(
    async ({ nom, jour, set }) => {
      const base = await new Promise<IDBDatabase>((resolve, reject) => {
        const ouverture = indexedDB.open('compagnon-cards');
        ouverture.onsuccess = () => {
          resolve(ouverture.result);
        };
        ouverture.onerror = () => {
          reject(new Error('base illisible'));
        };
      });
      const date = new Date(2026, 11, jour, 10).toISOString();
      await new Promise<void>((resolve, reject) => {
        const transaction = base.transaction('decks', 'readwrite');
        transaction.objectStore('decks').put({
          schemaVersion: 2,
          id: `deck-${String(jour)}`,
          name: nom,
          set,
          poolIds: [],
          createdAt: date,
          updatedAt: date,
          cards: Array.from({ length: 23 }, (_, i) => ({
            cardId: `${set}-0000-0000-0000-${String(i + 1).padStart(12, '0')}`,
            qty: 1,
          })),
          gathered: [],
          gatheredBasics: [],
        });
        transaction.oncomplete = () => {
          resolve();
        };
        transaction.onerror = () => {
          reject(new Error('deck non gardé'));
        };
      });
      base.close();
    },
    { nom, jour, set: GRANDE_EXTENSION.code },
  );
}

/** Un lot de deux cartes dans la grande extension, saisi comme le fait une personne. */
async function saisirUnLot(page: Page) {
  await page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nom du lot').fill('Avant-première');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  const numero = page.getByLabel(/son numéro ou son nom/);
  for (const n of ['1', '2']) {
    await numero.fill(n);
    await expect(page.locator('.entry__preview strong')).toBeVisible();
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
}

/** Le bandeau de l'extension en bande défilante : la référence. */
async function ouvrirExtensionEnBande(page: Page) {
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
  await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
  await page.getByRole('button', { name: 'Défilement' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.bandeau__piste img').first()).toBeVisible();
}

/** Les mesures d'un bandeau et des onglets posés dessous, relatives au bandeau. */
async function mesurer(page: Page) {
  await expect(page.locator('.bandeau__piste img').first()).toBeVisible();
  await expect(page.locator('.bandeau__credit')).toBeVisible();
  return page.evaluate(() => {
    const boite = (selecteur: string) => {
      const element = document.querySelector(selecteur);
      if (!element) throw new Error(`absent : ${selecteur}`);
      return element.getBoundingClientRect();
    };
    const style = (selecteur: string) => {
      const element = document.querySelector(selecteur);
      if (!element) throw new Error(`absent : ${selecteur}`);
      return getComputedStyle(element);
    };
    const arrondi = (n: number) => Math.round(n * 10) / 10;
    const bandeau = boite('.bandeau');
    const haut = boite('.bandeau__haut');
    const bloc = boite('.bandeau__bloc');
    const surtitre = boite('.bandeau__surtitre');
    const pastille = boite('.bandeau__symbole');
    const titre = boite('.bandeau__titre');
    const credit = boite('.bandeau__credit');
    const pilule = boite('.bandeau__artistes');
    const onglets = boite('.extension-onglets');
    const onglet = boite('.extension-onglets > *');
    const tuiles = [...document.querySelectorAll('.bandeau__piste img')].map((i) =>
      i.getBoundingClientRect(),
    );
    const [premiere, deuxieme] = tuiles;
    if (!premiere || !deuxieme) throw new Error('bande trop courte');
    return {
      // Le bandeau : bord à bord, à la même hauteur.
      gauche: arrondi(bandeau.left),
      largeur: arrondi(bandeau.width),
      hauteur: arrondi(bandeau.height),
      // La rangée de boutons, en haut.
      hautY: arrondi(haut.top - bandeau.top),
      hautHauteur: arrondi(haut.height),
      hautDroite: arrondi(bandeau.right - haut.right),
      // Le bloc de texte, calé en bas à gauche.
      blocGauche: arrondi(bloc.left - bandeau.left),
      blocBas: arrondi(bandeau.bottom - bloc.bottom),
      pastille: [arrondi(pastille.width), arrondi(pastille.height)],
      pastilleGauche: arrondi(pastille.left - bandeau.left),
      surtitreHauteur: arrondi(surtitre.height),
      surtitreStyle: [
        style('.bandeau__surtitre').fontSize,
        style('.bandeau__surtitre').letterSpacing,
        style('.bandeau__surtitre').textTransform,
      ],
      titreTaille: style('.bandeau__titre').fontSize,
      titreHauteur: arrondi(titre.height),
      titreSousSurtitre: arrondi(titre.top - surtitre.bottom),
      creditSousTitre: arrondi(credit.top - titre.bottom),
      creditTaille: style('.bandeau__credit').fontSize,
      pilule: [arrondi(pilule.height), style('.bandeau__artistes').borderRadius],
      // La bande : mêmes tuiles, même séparation.
      tuileHauteur: arrondi(premiere.height),
      ecartTuiles: arrondi(deuxieme.left - premiere.right),
      // Les onglets (ou pilules) sous le bandeau.
      ongletsSousBandeau: arrondi(onglets.top - bandeau.bottom),
      ongletsGauche: arrondi(onglets.left - bandeau.left),
      ongletHauteurMin: style('.extension-onglets > *').minHeight,
      ongletLargeurMin: style('.extension-onglets > *').minWidth,
      ongletY: arrondi(onglet.top - onglets.top),
      // Ce qui dépend du contenu, à comparer à part.
      tuileLargeur: arrondi(premiere.width),
      creditHauteur: arrondi(credit.height),
      voile: style('.bandeau__voile').backgroundImage.replace(
        /rgba?\([^)]*\)|color\([^)]*\)/g,
        'C',
      ),
    };
  });
}

type Mesures = Awaited<ReturnType<typeof mesurer>>;
/** Les mesures qui ne dépendent pas du contenu (longueur du crédit, tuiles du téléphone). */
const commun = (mesures: Mesures): Partial<Mesures> => ({
  ...mesures,
  tuileLargeur: undefined,
  creditHauteur: undefined,
});

/** La petite ligne du haut des onglets, sur téléphone. */
const HAUTEUR_MENTION = 30;

/** Ce qu'on attend d'un onglet sur téléphone : le bandeau d'une extension, à deux écarts près. */
function attenduSurTelephone(onglet: Mesures, extension: Mesures) {
  // Le grand titre : 40 px au moins, sur une ligne, plus grand que celui d'une extension.
  const taille = Number.parseFloat(onglet.titreTaille);
  expect(taille).toBeGreaterThanOrEqual(40);
  expect(taille).toBeLessThan(42);
  expect(onglet.titreHauteur).toBeCloseTo(taille * 1.02, 0);
  return {
    ...commun(extension),
    hautY: extension.hautY + HAUTEUR_MENTION,
    titreTaille: onglet.titreTaille,
    titreHauteur: onglet.titreHauteur,
  };
}

async function preparer(page: Page) {
  await page.goto('./');
  await saisirUnLot(page);
  await garderUnDeck(page, 'Braise ancienne', 12);
  await garderUnDeck(page, 'Brume récente', 14);
  // Les decks viennent d'être rangés sans passer par l'appli : elle les relit au rechargement.
  await page.reload();
  await ouvrirExtensionEnBande(page);
}

test('téléphone : Mes cartes et Decks ont le bandeau d’une extension, trois illustrations en largeur', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await preparer(page);
  const extension = await mesurer(page);
  if (captures) await page.screenshot({ path: `${captures}/bandeau-extension-tel.png` });

  await page.goto('./#/mes-cartes');
  await expect(page.getByRole('heading', { name: 'Mes cartes' })).toBeVisible();
  const mesCartes = await mesurer(page);
  if (captures) await page.screenshot({ path: `${captures}/bandeau-mes-cartes-tel.png` });
  expect(commun(mesCartes)).toEqual(attenduSurTelephone(mesCartes, extension));
  // Trois illustrations se partagent la largeur de l'écran, séparées comme dans une extension.
  const largeur = page.viewportSize()?.width ?? 0;
  expect(mesCartes.tuileLargeur).toBeCloseTo((largeur - 8) / 3, 0);
  // Le crédit reste entier, sur plusieurs lignes s'il le faut : artistes et copyrights.
  const credit = page.locator('.bandeau__credit');
  await expect(credit).toContainText(
    'Illustrations de tes extensions · ™ & © Wizards of the Coast',
  );
  const boiteCredit = await credit.boundingBox();
  const bandeau = await page.locator('.bandeau').boundingBox();
  if (!boiteCredit || !bandeau) throw new Error('crédit ou bandeau absent');
  expect(boiteCredit.x + boiteCredit.width).toBeLessThanOrEqual(bandeau.x + bandeau.width);
  expect(boiteCredit.y + boiteCredit.height).toBeLessThanOrEqual(bandeau.y + bandeau.height);
  // (Les cartes simulées ont toutes le même artiste fictif.)
  await credit.getByRole('button', { name: '+ 1 artiste' }).click();
  await expect(credit).toContainText('Illustrations : Artiste Fictif');
  await credit.getByRole('button', { name: 'Masquer les artistes' }).click();
  // La loupe : en haut à droite, à la place des boutons d'une extension, sous la petite ligne.
  const loupe = await page.getByRole('button', { name: 'Recherche' }).boundingBox();
  if (!loupe) throw new Error('loupe absente');
  expect(bandeau.x + bandeau.width - (loupe.x + loupe.width)).toBeCloseTo(extension.hautDroite, 0);
  expect(loupe.y - bandeau.y).toBeCloseTo(extension.hautY + HAUTEUR_MENTION, 0);

  await page.goto('./#/decks');
  await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible();
  const decks = await mesurer(page);
  if (captures) await page.screenshot({ path: `${captures}/bandeau-decks-tel.png` });
  expect(commun(decks)).toEqual(attenduSurTelephone(decks, extension));
  expect(decks.tuileLargeur).toBeCloseTo((largeur - 8) / 3, 0);
  await expect(page.locator('.bandeau__surtitre')).toHaveText('2 decks gardés · 1 extension');
  await expect(page.locator('.bandeau__credit')).toContainText('Illustrations de tes decks');

  // « Tous mes decks » : à plat, du plus récent au plus ancien ; le choix reste dans l'adresse.
  await page.getByRole('button', { name: 'Tous mes decks' }).click();
  await expect(page).toHaveURL(/#\/decks\?vue=tous$/);
  await expect(page.locator('.all-decks__liste .collection__lot-name')).toHaveText([
    'Brume récente',
    'Braise ancienne',
  ]);
  await expect(page.locator('.all-decks__liste').getByText(GRANDE_EXTENSION.nom)).toHaveCount(2);
  if (captures) await page.screenshot({ path: `${captures}/decks-tous-tel.png`, fullPage: true });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tous mes decks' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.all-decks__liste .collection__lot-name')).toHaveCount(2);
});

test.describe('ordinateur', () => {
  // Grand écran (au-delà de 64rem), souris, sans écran tactile.
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test('Mes cartes et Decks ont exactement le bandeau d’une extension', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await preparer(page);
    const extension = await mesurer(page);
    if (captures) await page.screenshot({ path: `${captures}/bandeau-extension-pc.png` });

    await page.goto('./#/mes-cartes');
    await expect(page.getByRole('heading', { name: 'Mes cartes' })).toBeVisible();
    const mesCartes = await mesurer(page);
    if (captures) await page.screenshot({ path: `${captures}/bandeau-mes-cartes-pc.png` });
    // Tout est identique, tuiles et crédit (sur une ligne) compris.
    expect(mesCartes).toEqual(extension);
    expect(mesCartes.creditHauteur).toBeLessThan(40);
    const pilule = await page.locator('.bandeau__artistes').boundingBox();
    const credit = await page.locator('.bandeau__credit').boundingBox();
    if (!pilule || !credit) throw new Error('crédit absent');
    expect(pilule.y).toBeGreaterThanOrEqual(credit.y - 1);
    expect(pilule.y + pilule.height).toBeLessThanOrEqual(credit.y + credit.height + 1);

    await page.goto('./#/decks');
    await expect(page.getByRole('heading', { name: 'Decks' })).toBeVisible();
    const decks = await mesurer(page);
    if (captures) await page.screenshot({ path: `${captures}/bandeau-decks-pc.png` });
    expect(decks).toEqual(extension);

    // La bande défile, comme celle d'une extension.
    const piste = page.locator('.bandeau__piste');
    const avant = await piste.evaluate((e) => e.getBoundingClientRect().left);
    await expect
      .poll(() => piste.evaluate((e) => e.getBoundingClientRect().left))
      .toBeLessThan(avant);
  });
});
