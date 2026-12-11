/**
 * Racine de composition : le seul endroit qui branche les adaptateurs
 * (infrastructure) sur les cas d'usage (application) et les stores (présentation).
 */
import { createLoadSetCards } from './application/cards/load-set-cards';
import { systemClock } from './application/ports/clock';
import { createLoadSets } from './application/sets/load-sets';
import { createLoadSymbols } from './application/symbols/load-symbols';
import { loadKeywordGlossary } from './infrastructure/content/keyword-glossary';
import { CompagnonDatabase } from './infrastructure/db/database';
import { DexieCardStore } from './infrastructure/db/dexie-card-store';
import { DexieSetCache } from './infrastructure/db/dexie-set-cache';
import { DexieSymbolStore } from './infrastructure/db/dexie-symbol-store';
import {
  ScryfallCardCatalog,
  ScryfallClient,
  ScryfallSetCatalog,
  ScryfallSymbolCatalog,
} from './infrastructure/scryfall';
import type { AppServices } from './presentation/app/services';
import { createCardsStore } from './presentation/cards/cards-store';
import { createSymbolsStore } from './presentation/cards/symbols-store';
import { createSetsStore } from './presentation/sets/sets-store';

export function createAppServices(): AppServices {
  const db = new CompagnonDatabase();
  // Pas de User-Agent personnalisé : dans le navigateur, c'est le navigateur qui l'envoie.
  // Un seul client, donc une seule file d'attente pour tous les appels à Scryfall.
  const scryfall = new ScryfallClient();
  const clock = systemClock;

  const loadSets = createLoadSets({
    catalog: new ScryfallSetCatalog(scryfall),
    cache: new DexieSetCache(db),
    clock,
  });
  const loadSetCards = createLoadSetCards({
    catalog: new ScryfallCardCatalog(scryfall),
    store: new DexieCardStore(db),
    clock,
  });
  const loadSymbols = createLoadSymbols({
    catalog: new ScryfallSymbolCatalog(scryfall),
    store: new DexieSymbolStore(db),
    clock,
  });

  return {
    setsStore: createSetsStore(loadSets),
    cardsStore: createCardsStore(loadSetCards),
    symbolsStore: createSymbolsStore(loadSymbols),
    keywords: loadKeywordGlossary(),
  };
}
