import {
  POOL_SCHEMA_VERSION,
  uniquePoolName,
  withAdded,
  withCurrentIds,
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
  /** Un lot ; lève PoolNotFoundError s'il n'existe plus. */
  get(id: string): Promise<Pool>;
  create(input: { set: string; name: string; origin?: PoolOrigin }): Promise<Pool>;
  rename(id: string, name: string): Promise<Pool>;
  /** Ajoute `count` exemplaires (1 par défaut ; négatif pour en retirer). */
  add(id: string, cardId: string, count?: number): Promise<Pool>;
  setQuantity(id: string, cardId: string, qty: number): Promise<Pool>;
  /** Ajoute une extension complémentaire au lot (« Marvel Universe »…). */
  addExtraSet(id: string, setCode: string): Promise<Pool>;
  /** Retire une extension complémentaire du lot. */
  removeExtraSet(id: string, setCode: string): Promise<Pool>;
  /**
   * Range les cartes du lot sous leurs identifiants d'aujourd'hui (`replacedCardIds`) : une
   * carte montrée en français à la place de sa jumelle anglaise garde ses exemplaires. Ce
   * n'est pas une modification du joueur : la date du lot ne change pas, et rien n'est écrit
   * si le lot ne tient aucun identifiant remplacé.
   */
  adoptCardIds(id: string, replaced: ReadonlyMap<string, string>): Promise<Pool>;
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
  /**
   * Enregistre un lot simulé (scellé), avec la graine de son ouverture. Un nom déjà pris dans
   * l'extension devient « Nom (2) », « Nom (3) »…
   */
  createSimulated(input: {
    set: string;
    extraSets?: string[];
    name: string;
    cards: PoolEntry[];
    seed: string;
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
  /** Le nom, ou « Nom (2) », « Nom (3) »… s'il est déjà pris dans l'extension. */
  const freeName = async (set: string, name: string) => {
    const taken = (await deps.store.list(set.toLowerCase())).map((p) => p.name);
    return uniquePoolName(cleanName(name), taken);
  };
  /** Les cartes rangées une fois chacune, quantités cumulées. */
  const merged = (cards: readonly PoolEntry[]) =>
    cards.reduce<PoolEntry[]>((acc, e) => withAdded(acc, e.cardId, e.qty), []);
  const newPool = (input: {
    set: string;
    extraSets?: string[];
    name: string;
    origin: PoolOrigin;
    cards: PoolEntry[];
    seed?: string | undefined;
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
      ...(input.seed === undefined ? {} : { seed: input.seed }),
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
    // Dans la file du lot, comme toute modification : une saisie en cours passe avant ou après.
    adoptCardIds: (id, replaced) =>
      enqueue(id, async () => {
        const pool = await load(id);
        const cards = withCurrentIds(pool.cards, replaced);
        if (cards === pool.cards) return pool;
        const next: Pool = { ...pool, cards };
        await deps.store.save(next);
        return next;
      }),
    remove: (id) => deps.store.remove(id),
    get: load,
    // Dans la file du lot : une modification encore en cours ne passe pas après la remise.
    restore: (pool) =>
      enqueue(pool.id, async () => {
        await deps.store.save(pool);
        return pool;
      }),
    async importPool(input) {
      // Un fichier importé deux fois : le second lot prend le nom « Nom (2) ».
      const name = await freeName(input.set, input.name);
      const pool = newPool({ ...input, name, cards: merged(input.cards) });
      await deps.store.save(pool);
      return pool;
    },
    async createSimulated(input) {
      const name = await freeName(input.set, input.name);
      const pool = newPool({ ...input, origin: 'virtual', name, cards: merged(input.cards) });
      await deps.store.save(pool);
      return pool;
    },
  };
}
