/**
 * Racine de composition : le seul endroit qui branche les adaptateurs
 * (infrastructure) sur les cas d'usage (application) et les stores (présentation).
 */
import { systemClock } from './application/ports/clock';
import { createLoadSets } from './application/sets/load-sets';
import { CompagnonDatabase } from './infrastructure/db/database';
import { DexieSetCache } from './infrastructure/db/dexie-set-cache';
import { ScryfallClient, ScryfallSetCatalog } from './infrastructure/scryfall';
import { createSetsStore } from './presentation/sets/sets-store';

export function createAppDependencies() {
  const db = new CompagnonDatabase();
  // Pas de User-Agent personnalisé : dans le navigateur, c'est le navigateur qui l'envoie.
  const scryfall = new ScryfallClient();

  const loadSets = createLoadSets({
    catalog: new ScryfallSetCatalog(scryfall),
    cache: new DexieSetCache(db),
    clock: systemClock,
  });

  return { setsStore: createSetsStore(loadSets) };
}
