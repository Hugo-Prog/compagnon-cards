import {
  POOL_SCHEMA_VERSION,
  uniquePoolName,
  withAdded,
  withExtraSet,
  withoutExtraSet,
  withQuantity,
  type Pool,
  type PoolEntry,
  type PoolOrigin,
} from '../../domain/collection/pool';
import type { Clock } from '../ports/clock';
import { createKeyedQueue } from '../shared/keyed-queue';
import type { IdGenerator } from '../ports/id-generator';
import type { PoolStore } from '../ports/pool-store';

/** Le lot demandé n'existe plus (supprimé dans un autre onglet, par exemple). */
export class PoolNotFoundError extends Error {
  constructor(id: string) {
    super(`Lot introuvable : ${id}`);
    this.name = 'PoolNotFoundError';
  }
}

export interface PoolUseCases {
  /** Lots d'une extension (ou tous), le plus récent d'abord. */
  list(setCode?: string): Promise<Pool[]>;
  create(input: { set: string; name: string; origin?: PoolOrigin }): Promise<Pool>;
  rename(id: string, name: string): Promise<Pool>;
  /** Ajoute `count` exemplaires (1 par défaut ; négatif pour en retirer). */
  add(id: string, cardId: string, count?: number): Promise<Pool>;
  setQuantity(id: string, cardId: string, qty: number): Promise<Pool>;
  /** Ajoute une extension complémentaire au lot (« Marvel Universe »…). */
  addExtraSet(id: string, setCode: string): Promise<Pool>;
  /** Retire une extension complémentaire du lot. */
  removeExtraSet(id: string, setCode: string): Promise<Pool>;
  remove(id: string): Promise<void>;
  /**
   * Remet un lot supprimé exactement comme il était (« Annuler » après la poubelle) : même
   * identifiant, mêmes dates, mêmes cartes, mêmes extensions complémentaires. Rien n'est
   * recalculé : les decks gardés qui citent ce lot le retrouvent sous le même identifiant.
   */
  restore(pool: Pool): Promise<Pool>;
  /** Enregistre un lot importé d'un fichier, sous un nouvel identifiant. */
  importPool(input: {
    set: string;
    extraSets?: string[];
    name: string;
    origin: PoolOrigin;
    cards: PoolEntry[];
  }): Promise<Pool>;
}

/** Cas d'usage des lots de cartes (« Mes cartes »). */
export function createPoolUseCases(deps: {
  store: PoolStore;
  clock: Clock;
  ids: IdGenerator;
}): PoolUseCases {
  const load = async (id: string) => {
    const pool = await deps.store.get(id);
    if (!pool) throw new PoolNotFoundError(id);
    return pool;
  };
  // Les modifications d'un même lot passent l'une après l'autre : sans cela, deux ajouts
  // rapprochés (saisie rapide) liraient le même lot et le second effacerait le premier.
  const enqueue = createKeyedQueue();
  const update = (id: string, change: (pool: Pool) => Partial<Pool>): Promise<Pool> => {
    const run = async () => {
      const pool = await load(id);
      const next: Pool = { ...pool, ...change(pool), updatedAt: deps.clock.now() };
      await deps.store.save(next);
      return next;
    };
    return enqueue(id, run);
  };
  const cleanName = (name: string) => name.trim() || 'Lot sans nom';
  const newPool = (input: {
    set: string;
    extraSets?: string[];
    name: string;
    origin: PoolOrigin;
    cards: PoolEntry[];
  }): Pool => {
    const now = deps.clock.now();
    return {
      schemaVersion: POOL_SCHEMA_VERSION,
      id: deps.ids.next(),
      name: cleanName(input.name),
      set: input.set.toLowerCase(),
      extraSets: (input.extraSets ?? []).reduce<string[]>(
        (codes, code) => withExtraSet({ set: input.set.toLowerCase(), extraSets: codes }, code),
        [],
      ),
      origin: input.origin,
      createdAt: now,
      updatedAt: now,
      cards: input.cards,
    };
  };

  return {
    async list(setCode) {
      const pools = await deps.store.list(setCode?.toLowerCase());
      return pools.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async create({ set, name, origin = 'real' }) {
      const pool = newPool({ set, name, origin, cards: [] });
      await deps.store.save(pool);
      return pool;
    },
    rename: (id, name) => update(id, () => ({ name: cleanName(name) })),
    add: (id, cardId, count = 1) =>
      update(id, (p) => ({ cards: withAdded(p.cards, cardId, count) })),
    setQuantity: (id, cardId, qty) =>
      update(id, (p) => ({ cards: withQuantity(p.cards, cardId, qty) })),
    addExtraSet: (id, setCode) => update(id, (p) => ({ extraSets: withExtraSet(p, setCode) })),
    removeExtraSet: (id, setCode) =>
      update(id, (p) => ({ extraSets: withoutExtraSet(p, setCode) })),
    remove: (id) => deps.store.remove(id),
    // Dans la file du lot : une modification encore en cours ne passe pas après la remise.
    restore: (pool) =>
      enqueue(pool.id, async () => {
        await deps.store.save(pool);
        return pool;
      }),
    async importPool(input) {
      const cards = input.cards.reduce<PoolEntry[]>(
        (acc, e) => withAdded(acc, e.cardId, e.qty),
        [],
      );
      // Un fichier importé deux fois : le second lot prend le nom « Nom (2) ».
      const taken = (await deps.store.list(input.set.toLowerCase())).map((p) => p.name);
      const name = uniquePoolName(cleanName(input.name), taken);
      const pool = newPool({ ...input, name, cards });
      await deps.store.save(pool);
      return pool;
    },
  };
}
