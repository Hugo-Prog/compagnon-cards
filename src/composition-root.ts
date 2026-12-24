/**
 * Racine de composition : le seul endroit qui branche les adaptateurs
 * (infrastructure) sur les cas d'usage (application) et les stores (présentation).
 */
import { createListDeviceSets } from './application/cards/list-device-sets';
import { createLoadSetCards } from './application/cards/load-set-cards';
import { createReadDeviceCards } from './application/cards/read-device-cards';
import { withCardsSeen } from './application/cards/with-cards-seen';
import { createOpenSealed } from './application/boosters/open-sealed';
import { createSealedUseCases } from './application/boosters/sealed';
import { createPoolUseCases } from './application/collection/pools';
import { createDeckUseCases } from './application/decks/decks';
import { randomIds } from './application/ports/id-generator';
import { systemClock } from './application/ports/clock';
import { createGetOfflineOverview } from './application/offline/get-offline-overview';
import { createKeepSetOffline } from './application/offline/keep-set-offline';
import { createRemoveOfflineSet } from './application/offline/remove-offline-set';
import { createRemoveUnusedImages } from './application/offline/remove-unused-images';
import { createRenewOfflineSet, withOfflineRenewal } from './application/offline/renew-offline-set';
import { createLoadSets } from './application/sets/load-sets';
import { createLoadSymbols } from './application/symbols/load-symbols';
import { jsonPoolFiles } from './infrastructure/collection/pool-file';
import { loadKeywordGlossary } from './infrastructure/content/keyword-glossary';
import { CompagnonDatabase } from './infrastructure/db/database';
import { DexieCardStore } from './infrastructure/db/dexie-card-store';
import { DexieDeckStore } from './infrastructure/db/dexie-deck-store';
import { DexieOfflineSetStore } from './infrastructure/db/dexie-offline-set-store';
import { DexiePoolStore } from './infrastructure/db/dexie-pool-store';
import { DexieSetCache } from './infrastructure/db/dexie-set-cache';
import { DexieSymbolStore } from './infrastructure/db/dexie-symbol-store';
import { canDownloadNow } from './infrastructure/offline/browser-connection';
import { createBrowserDeviceStorage } from './infrastructure/offline/browser-device-storage';
import { CacheStorageImageCache } from './infrastructure/offline/cache-storage-image-cache';
import {
  localStoragePauseStore,
  ScryfallCardCatalog,
  ScryfallClient,
  ScryfallSetCatalog,
  ScryfallSymbolCatalog,
} from './infrastructure/scryfall';
import type { AppServices } from './presentation/app/services';
import { createCardsStore } from './presentation/cards/cards-store';
import { createSymbolsStore } from './presentation/cards/symbols-store';
import { createCollectionStore } from './presentation/collection/collection-store';
import { createDecksStore } from './presentation/decks/decks-store';
import { createOfflineStore } from './presentation/offline/offline-store';
import { createSetsStore } from './presentation/sets/sets-store';
import { createScanCards } from './application/scan/scan-cards';
import { createBackgroundImages } from './application/game/background-images';
import { DexieBackgroundImageStore } from './infrastructure/db/dexie-background-image-store';
import { createTesseractReader } from './infrastructure/ocr/tesseract-reader';
import { bundledSetStyleSheets } from './infrastructure/ambiances/set-style-sheets';
import { bundledBoosterProfiles } from './infrastructure/boosters/booster-profiles';

export function createAppServices(): AppServices {
  const db = new CompagnonDatabase();
  // Pas de User-Agent personnalisé : dans le navigateur, c'est le navigateur qui l'envoie.
  // Un seul client, donc une seule file d'attente pour tous les appels à Scryfall. L'arrêt
  // qui suit un 429 est gardé dans localStorage : il vaut après un rechargement et pour
  // tous les onglets.
  const scryfall = new ScryfallClient({ pauseStore: localStoragePauseStore() });
  const clock = systemClock;

  const loadSets = createLoadSets({
    catalog: new ScryfallSetCatalog(scryfall),
    cache: new DexieSetCache(db),
    clock,
  });
  // Images gardées hors ligne, dans le Cache Storage (avec leur propre file, 10 par seconde au plus).
  const images = new CacheStorageImageCache();
  const cardStore = new DexieCardStore(db);
  const loadSetCards = createLoadSetCards({
    catalog: new ScryfallCardCatalog(scryfall),
    store: cardStore,
    clock,
    // Pour charger avec une extension ses cartes bonus (« Marvel Universe » pour Spider-Man…).
    listSets: async () => (await loadSets()).sets,
    // Tout téléchargement de cartes, quel que soit l'écran qui le lance (galerie, scellé
    // simulé, « Garder hors ligne »…), dit où il en est au même endroit : une seule barre.
    onDownloadProgress: (setCode, progress) => {
      cardsStore.getState().noteDownload(setCode, progress);
    },
  });
  const loadSymbols = createLoadSymbols({
    catalog: new ScryfallSymbolCatalog(scryfall),
    store: new DexieSymbolStore(db),
    clock,
  });

  // Hors ligne : liste des extensions gardées dans IndexedDB.
  const offlineSets = new DexieOfflineSetStore(db);
  const storage = createBrowserDeviceStorage(navigator.storage);
  // Images JPEG d'avant, ou de cartes disparues : supprimées quand plus aucune carte ne les affiche.
  const removeUnusedImages = createRemoveUnusedImages({ cardStore, images });

  const offlineStore = createOfflineStore({
    keepSetOffline: createKeepSetOffline({
      loadSetCards,
      loadSymbols,
      images,
      offlineSets,
      storage,
      clock,
      removeUnusedImages,
    }),
    removeOfflineSet: createRemoveOfflineSet({
      cardStore,
      images,
      offlineSets,
      removeUnusedImages,
    }),
    getOfflineOverview: createGetOfflineOverview({ offlineSets, storage }),
    // Les cartes ont pu être rechargées pendant le téléchargement : les écrans les relisent.
    onKept: (setCode) => cardsStore.getState().refresh(setCode),
  });
  // Les écrans chargent les cartes par ici : une extension gardée hors ligne avec d'anciennes
  // images (JPEG) est alors remise à jour toute seule, sans attendre que le joueur le demande.
  // Chaque liste de cartes remise à un écran passe d'abord par les lots et les decks : ceux qui
  // tenaient l'identifiant d'une anglaise que sa française remplace prennent le sien.
  const cardsStore = createCardsStore(
    withCardsSeen(
      withOfflineRenewal(
        loadSetCards,
        createRenewOfflineSet({
          offlineSets,
          canDownload: () => canDownloadNow(navigator),
          startDownload: (setCode) => {
            void offlineStore.getState().keep(setCode);
          },
        }),
      ),
      (cards) => {
        collectionStore.getState().adoptCardIds(cards);
        decksStore.getState().adoptCardIds(cards);
      },
    ),
  );

  const pools = createPoolUseCases({ store: new DexiePoolStore(db), clock, ids: randomIds });
  const collectionStore = createCollectionStore(pools);
  const decksStore = createDecksStore(
    createDeckUseCases({ store: new DexieDeckStore(db), clock, ids: randomIds }),
  );
  // Scellé simulé : profils de boosters livrés avec l'appli (`booster-profiles/<code>.json`).
  const boosterProfiles = bundledBoosterProfiles();
  const sealed = createSealedUseCases({
    openSealed: createOpenSealed({
      profileOf: (code) => boosterProfiles.get(code),
      // Les cartes de l'extension et celles que cite son profil, par la politique de cache.
      loadCards: async (code) => (await loadSetCards(code)).cards,
      newSeed: () => randomIds.next(),
    }),
    hasProfile: (code) => boosterProfiles.has(code),
    sourceOf: (code) => boosterProfiles.get(code)?.source,
    pools,
    clock,
  });

  return {
    setsStore: createSetsStore(loadSets),
    cardsStore,
    symbolsStore: createSymbolsStore(loadSymbols),
    offlineStore,
    collectionStore,
    decksStore,
    poolFiles: jsonPoolFiles,
    keywords: loadKeywordGlossary(),
    // Scan de cartes : le lecteur de texte se charge au premier scan, depuis le dossier ocr/.
    scanCards: createScanCards(createTesseractReader(`${import.meta.env.BASE_URL}ocr/`)),
    backgroundImages: createBackgroundImages(new DexieBackgroundImageStore(db)),
    setStyles: bundledSetStyleSheets(),
    sealed,
    listDeviceSets: createListDeviceSets({ store: cardStore }),
    readDeviceCards: createReadDeviceCards({ store: cardStore }),
  };
}
