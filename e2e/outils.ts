import { expect, type Locator, type Page } from '@playwright/test';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
export const captures = process.env.CAPTURES_DIR;

/** Un ordinateur : grand écran de densité 1, souris, sans écran tactile. */
export const ORDINATEUR = {
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
};

/** Un lot saisi comme le fait une personne : créé dans l'onglet de l'extension, puis rempli. */
export async function saisirUnLot(
  page: Page,
  extension: { code: string },
  nom: string,
  numeros: readonly string[],
) {
  await page.goto(`./#/extensions/${extension.code}/mes-cartes`);
  await page.getByLabel('Nouveau lot').fill(nom);
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: nom })).toBeVisible();
  const numero = page.getByLabel(/son numéro ou son nom/);
  for (const n of numeros) {
    await numero.fill(n);
    await expect(page.locator('.entry__preview strong')).toBeVisible();
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
}

/** La boîte d'un élément, bords gauche et droit compris. */
export async function boite(element: Locator) {
  const b = await element.boundingBox();
  if (!b) throw new Error('élément absent de l’écran');
  return { ...b, gauche: b.x, droite: b.x + b.width };
}

/**
 * Un deck gardé, écrit directement dans la mémoire de l'appareil (IndexedDB) : le garder à la
 * main demande un lot de quarante cartes et le calcul des trois propositions. L'appli doit déjà
 * être ouverte (sa base existe) ; un rechargement le fait apparaître.
 */
export async function semerUnDeck(
  page: Page,
  deck: { id: string; nom: string; extension: string; cartes: readonly string[] },
) {
  await page.evaluate(async ({ id, nom, extension, cartes }) => {
    const base = await new Promise<IDBDatabase>((resolve, reject) => {
      const ouverture = indexedDB.open('compagnon-cards');
      ouverture.onsuccess = () => {
        resolve(ouverture.result);
      };
      ouverture.onerror = () => {
        reject(new Error('base de l’appli illisible'));
      };
    });
    await new Promise<void>((resolve, reject) => {
      const ecriture = base.transaction('decks', 'readwrite');
      const date = new Date().toISOString();
      ecriture.objectStore('decks').put({
        schemaVersion: 2,
        id,
        name: nom,
        set: extension,
        poolIds: [],
        createdAt: date,
        updatedAt: date,
        cards: cartes.map((cardId) => ({ cardId, qty: 1 })),
        gathered: [],
        gatheredBasics: [],
      });
      ecriture.oncomplete = () => {
        resolve();
      };
      ecriture.onerror = () => {
        reject(new Error('deck non écrit'));
      };
    });
    base.close();
  }, deck);
}
