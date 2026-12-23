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
  await page.getByLabel('Nom du lot').fill(nom);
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

/**
 * Rend périmé le cache des cartes d'une extension, écrit directement dans la mémoire de
 * l'appareil (IndexedDB) : il passe à un ancien format (6 : celui de la v0.5 avant les images
 * WebP), ses cartes reprennent des adresses d'images JPEG, et celles de `renommer` (numéro → nom)
 * changent de nom, pour voir à l'écran quand les cartes fraîches les remplacent. L'appli doit
 * déjà avoir ouvert l'extension.
 */
export async function perimerLeCache(
  page: Page,
  extension: { code: string },
  renommer: Readonly<Record<string, string>> = {},
) {
  await page.evaluate(
    async ({ code, renommer }) => {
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
        const ecriture = base.transaction(['cards', 'meta'], 'readwrite');
        ecriture.objectStore('meta').put({ key: `cards.${code}.format`, value: '6' });
        // L'adresse JPEG d'avant, à la place de l'adresse WebP (« …/thumb/….webp » → « …/small/….jpg »).
        const enJpeg = (adresse: string) =>
          adresse
            .replace('/thumb/', '/small/')
            .replace('/grid/', '/normal/')
            .replace('/display/', '/large/')
            .replace('/art/', '/art_crop/')
            .replace('.webp?', '.jpg?');
        const cartes = ecriture.objectStore('cards');
        const lecture = cartes.index('set').getAll(code);
        lecture.onsuccess = () => {
          const lues = lecture.result as {
            collectorNumber: string;
            name: string;
            images?: Record<string, string>;
          }[];
          for (const carte of lues) {
            for (const [usage, adresse] of Object.entries(carte.images ?? {})) {
              if (carte.images) carte.images[usage] = enJpeg(adresse);
            }
            carte.name = renommer[carte.collectorNumber] ?? carte.name;
            cartes.put(carte);
          }
        };
        ecriture.oncomplete = () => {
          resolve();
        };
        ecriture.onerror = () => {
          reject(new Error('cache non modifié'));
        };
      });
      base.close();
    },
    { code: extension.code, renommer },
  );
}

/**
 * Remet le cache des cartes d'une extension dans l'état du format 7, écrit directement dans la
 * mémoire de l'appareil (IndexedDB) : la carte française `francaise` y est encore à côté de sa
 * jumelle anglaise, sous le numéro `numero` et l'identifiant `anglaise`, comme deux cartes ; et
 * aucune carte ne dit l'identifiant qu'elle remplace. L'appli doit déjà avoir ouvert l'extension.
 */
export async function revenirAuFormat7(
  page: Page,
  extension: { code: string },
  jumelle: { francaise: string; anglaise: string; numero: string; nom: string },
) {
  await page.evaluate(
    async ({ code, jumelle }) => {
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
        const ecriture = base.transaction(['cards', 'meta'], 'readwrite');
        ecriture.objectStore('meta').put({ key: `cards.${code}.format`, value: '7' });
        const cartes = ecriture.objectStore('cards');
        const lecture = cartes.index('set').getAll(code);
        lecture.onsuccess = () => {
          const lues = lecture.result as Record<string, unknown>[];
          for (const carte of lues) {
            delete carte.englishId;
            cartes.put(carte);
            if (carte.id !== jumelle.francaise) continue;
            cartes.put({
              ...carte,
              id: jumelle.anglaise,
              lang: 'en',
              collectorNumber: jumelle.numero,
              name: jumelle.nom,
              printedName: undefined,
            });
          }
        };
        ecriture.oncomplete = () => {
          resolve();
        };
        ecriture.onerror = () => {
          reject(new Error('cache non modifié'));
        };
      });
      base.close();
    },
    { code: extension.code, jumelle },
  );
}

/** Les cartes d'un lot ou d'un deck (`table`), telles que l'appareil les garde (IndexedDB). */
export async function cartesGardees(
  page: Page,
  table: 'pools' | 'decks',
): Promise<{ cardId: string; qty: number }[][]> {
  return page.evaluate(async (table) => {
    const base = await new Promise<IDBDatabase>((resolve, reject) => {
      const ouverture = indexedDB.open('compagnon-cards');
      ouverture.onsuccess = () => {
        resolve(ouverture.result);
      };
      ouverture.onerror = () => {
        reject(new Error('base de l’appli illisible'));
      };
    });
    const lus = await new Promise<{ cards: { cardId: string; qty: number }[] }[]>(
      (resolve, reject) => {
        const lecture = base.transaction(table, 'readonly').objectStore(table).getAll();
        lecture.onsuccess = () => {
          resolve(lecture.result as { cards: { cardId: string; qty: number }[] }[]);
        };
        lecture.onerror = () => {
          reject(new Error('lots ou decks illisibles'));
        };
      },
    );
    base.close();
    return lus.map((element) => element.cards);
  }, table);
}

/**
 * Rend périmée la liste des extensions gardée sur l'appareil (IndexedDB) : sa date recule de
 * huit jours, un de plus que la durée du cache. L'appli la redemande alors à Scryfall à la
 * prochaine ouverture. L'appli doit déjà avoir chargé la liste.
 */
export async function perimerLaListe(page: Page) {
  await page.evaluate(async () => {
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
      const ecriture = base.transaction('meta', 'readwrite');
      const meta = ecriture.objectStore('meta');
      const lecture = meta.get('sets.fetchedAt');
      lecture.onsuccess = () => {
        if (!lecture.result) throw new Error('liste des extensions absente de l’appareil');
        const ilYaHuitJours = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
        meta.put({ key: 'sets.fetchedAt', value: ilYaHuitJours.toISOString() });
      };
      ecriture.oncomplete = () => {
        resolve();
      };
      ecriture.onerror = () => {
        reject(new Error('liste non modifiée'));
      };
      ecriture.onabort = () => {
        reject(new Error('liste non modifiée'));
      };
    });
    base.close();
  });
}

/** Le format des cartes gardées pour une extension, tel qu'il est noté sur l'appareil. */
export async function formatDuCache(page: Page, extension: { code: string }): Promise<string> {
  return page.evaluate(async (code) => {
    const base = await new Promise<IDBDatabase>((resolve, reject) => {
      const ouverture = indexedDB.open('compagnon-cards');
      ouverture.onsuccess = () => {
        resolve(ouverture.result);
      };
      ouverture.onerror = () => {
        reject(new Error('base de l’appli illisible'));
      };
    });
    const format = await new Promise<string>((resolve, reject) => {
      const lecture = base
        .transaction('meta', 'readonly')
        .objectStore('meta')
        .get(`cards.${code}.format`);
      lecture.onsuccess = () => {
        resolve((lecture.result as { value?: string } | undefined)?.value ?? '');
      };
      lecture.onerror = () => {
        reject(new Error('format illisible'));
      };
    });
    base.close();
    return format;
  }, extension.code);
}
