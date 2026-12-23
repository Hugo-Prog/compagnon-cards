import { describe, expect, it } from 'vitest';
import { createPoolUseCases } from '../../application/collection/pools';
import { makeCard } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import {
  cardCountBySet,
  collectionOfSet,
  createCollectionStore,
  poolsOfSet,
} from './collection-store';

function setup(store = new MemoryPoolStore(), ids = sequentialIds()) {
  let minute = 0;
  const clock = { now: () => new Date(2026, 11, 11, 10, minute++) };
  return createCollectionStore(createPoolUseCases({ store, clock, ids }));
}

describe('collection-store', () => {
  it('crée des lots, les remplit et calcule la collection d’une extension', async () => {
    const store = setup();
    await store.getState().load();
    const a = await store.getState().create('spm', 'Avant-première');
    const b = await store.getState().create('spm', 'Boosters');
    await store.getState().create('fdn', 'Autre');
    await store.getState().add(a.id, 'ours', 2);
    await store.getState().add(b.id, 'ours');
    await store.getState().setQuantity(b.id, 'eclair', 3);

    const state = store.getState();
    expect(poolsOfSet(state, 'spm').map((p) => p.name)).toEqual(['Boosters', 'Avant-première']);
    expect(collectionOfSet(state, 'spm')).toEqual([
      { cardId: 'ours', qty: 3 },
      { cardId: 'eclair', qty: 3 },
    ]);
    expect(cardCountBySet(state.pools)).toEqual(
      new Map([
        ['spm', 6],
        ['fdn', 0],
      ]),
    );
  });

  it('renomme, importe et supprime', async () => {
    const store = setup();
    const lot = await store.getState().create('spm', 'Lot');
    await store.getState().rename(lot.id, 'Nouveau nom');
    const importe = await store.getState().importPool({
      name: 'Importé',
      set: 'spm',
      extraSets: [],
      origin: 'real',
      cards: [{ cardId: 'x', qty: 1 }],
    });
    await store.getState().remove(lot.id);

    expect(store.getState().pools.map((p) => p.name)).toEqual(['Importé']);
    expect(importe.cards).toEqual([{ cardId: 'x', qty: 1 }]);
  });

  it('range un lot créé ailleurs (scellé simulé), sans doublon', async () => {
    const memoire = new MemoryPoolStore();
    const store = setup(memoire);
    const pools = createPoolUseCases({
      store: memoire,
      clock: { now: () => new Date(2026, 11, 21, 12) },
      ids: sequentialIds('simule'),
    });
    const lot = await pools.createSimulated({ set: 'spm', name: 'Scellé', cards: [], seed: 'g' });
    store.getState().track(lot);
    store.getState().track(lot);
    expect(store.getState().pools).toEqual([lot]);
  });

  it('ne compte pas les cartes d’un lot simulé comme possédées', async () => {
    const store = setup();
    const reel = await store.getState().create('spm', 'Réel');
    await store.getState().add(reel.id, 'ours', 2);
    const simule = await createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 21) },
      ids: sequentialIds('simule'),
    }).createSimulated({
      set: 'spm',
      name: 'Scellé',
      cards: [{ cardId: 'eclair', qty: 84 }],
      seed: 'g',
    });
    store.getState().track(simule);
    const state = store.getState();
    expect(poolsOfSet(state, 'spm')).toHaveLength(2);
    expect(collectionOfSet(state, 'spm')).toEqual([{ cardId: 'ours', qty: 2 }]);
    expect(cardCountBySet(state.pools)).toEqual(new Map([['spm', 2]]));
  });

  it('remet un lot supprimé à sa place, tel qu’il était', async () => {
    const memoire = new MemoryPoolStore();
    const store = setup(memoire);
    const ancien = await store.getState().create('spm', 'Ancien');
    const lot = await store.getState().create('spm', 'Avant-première');
    await store.getState().create('spm', 'Récent');
    await store.getState().addExtraSet(lot.id, 'mar');
    await store.getState().add(lot.id, 'ours', 2);
    const avant = store.getState().pools.find((p) => p.id === lot.id);
    if (!avant) throw new Error('lot absent');
    const copie = structuredClone(avant);

    await store.getState().remove(lot.id);
    expect(store.getState().pools.map((p) => p.name)).toEqual(['Récent', 'Ancien']);
    expect(memoire.pools.has(lot.id)).toBe(false);

    await store.getState().restore(avant);
    // Même place dans la liste (par date de création), mêmes cartes, mêmes dates.
    expect(store.getState().pools.map((p) => p.name)).toEqual([
      'Récent',
      'Avant-première',
      'Ancien',
    ]);
    expect(store.getState().pools.find((p) => p.id === lot.id)).toEqual(copie);
    expect(memoire.pools.get(lot.id)).toEqual(copie);
    expect(collectionOfSet(store.getState(), 'spm')).toEqual([{ cardId: 'ours', qty: 2 }]);
    expect(ancien.id).not.toBe(lot.id);
  });

  it('remet plusieurs lots supprimés, le dernier d’abord, chacun à sa place', async () => {
    const memoire = new MemoryPoolStore();
    const store = setup(memoire);
    for (const nom of ['Ancien', 'Milieu', 'Récent', 'Dernier']) {
      await store.getState().create('spm', nom);
    }
    const avant = structuredClone(store.getState().pools);
    const [, recent, milieu] = store.getState().pools;
    if (!recent || !milieu) throw new Error('lots absents');

    // Deux poubelles l'une après l'autre, puis « Annuler » : dans l'ordre inverse.
    await store.getState().remove(recent.id);
    await store.getState().remove(milieu.id);
    expect(store.getState().pools.map((p) => p.name)).toEqual(['Dernier', 'Ancien']);
    await store.getState().restore(milieu);
    await store.getState().restore(recent);
    expect(store.getState().pools).toEqual(avant);
    expect(store.getState().pools.map((p) => p.name)).toEqual([
      'Dernier',
      'Récent',
      'Milieu',
      'Ancien',
    ]);
    expect(memoire.pools.size).toBe(4);
  });

  it('charge les lots déjà enregistrés une seule fois, et signale une erreur', async () => {
    const memoire = new MemoryPoolStore();
    await setup(memoire).getState().create('spm', 'Ancien');
    const store = setup(memoire);
    await Promise.all([store.getState().load(), store.getState().load()]);
    expect(store.getState()).toMatchObject({ status: 'ready', pools: [{ name: 'Ancien' }] });

    memoire.list = () => Promise.reject(new Error('IndexedDB'));
    const enPanne = setup(memoire);
    await enPanne.getState().load();
    expect(enPanne.getState().status).toBe('error');
  });

  describe('adoptCardIds : une française à la place de sa jumelle anglaise', () => {
    const fraiches = [
      makeCard({ id: 'fr-sonde', collectorNumber: '177†', lang: 'fr', englishId: 'en-sonde' }),
      makeCard({ id: 'fr-ours', collectorNumber: '12', lang: 'fr' }),
    ];
    /** Laisse passer les enregistrements lancés sans être attendus. */
    const enregistrements = () => new Promise((resolve) => setTimeout(resolve, 0));

    it('un lot qui tenait l’anglaise garde ses cartes, à l’écran tout de suite puis sur l’appareil', async () => {
      const memoire = new MemoryPoolStore();
      const store = setup(memoire);
      await store.getState().load();
      const lot = await store.getState().create('tst', 'Avant-première');
      await store.getState().add(lot.id, 'en-sonde', 2);
      await store.getState().add(lot.id, 'fr-ours');
      const date = store.getState().pools[0]?.updatedAt;

      store.getState().adoptCardIds(fraiches);

      // Dans le même tour : aucun rendu ne montre le lot amputé.
      expect(store.getState().pools[0]?.cards).toEqual([
        { cardId: 'fr-sonde', qty: 2 },
        { cardId: 'fr-ours', qty: 1 },
      ]);
      expect(store.getState().pools[0]?.updatedAt).toEqual(date);
      await enregistrements();
      expect(memoire.pools.get(lot.id)?.cards).toEqual([
        { cardId: 'fr-sonde', qty: 2 },
        { cardId: 'fr-ours', qty: 1 },
      ]);
      expect(memoire.pools.get(lot.id)?.updatedAt).toEqual(date);

      // La saisie continue sur la même carte : « 177 » donne maintenant la française.
      await store.getState().add(lot.id, 'fr-sonde');
      expect(store.getState().pools[0]?.cards[0]).toEqual({ cardId: 'fr-sonde', qty: 3 });
    });

    it('ne change rien, ni à l’écran ni sur l’appareil, quand aucun lot n’est concerné', async () => {
      const memoire = new MemoryPoolStore();
      const store = setup(memoire);
      await store.getState().load();
      const lot = await store.getState().create('tst', 'Lot');
      await store.getState().add(lot.id, 'fr-ours');
      const avant = store.getState().pools;
      const garde = memoire.pools.get(lot.id);

      store.getState().adoptCardIds(fraiches);
      store.getState().adoptCardIds(fraiches);
      await enregistrements();

      expect(store.getState().pools).toBe(avant);
      expect(memoire.pools.get(lot.id)).toBe(garde);
    });

    it('les lots chargés, importés ou remis après coup passent par la même table', async () => {
      const memoire = new MemoryPoolStore();
      const ecrit = setup(memoire);
      const ancien = await ecrit.getState().create('tst', 'Ancien');
      await ecrit.getState().add(ancien.id, 'en-sonde');

      // Une autre ouverture de l'appli : les cartes arrivent avant les lots.
      const store = setup(memoire, sequentialIds('suite'));
      store.getState().adoptCardIds(fraiches);
      await store.getState().load();
      expect(store.getState().pools[0]?.cards).toEqual([{ cardId: 'fr-sonde', qty: 1 }]);

      // Un fichier exporté avant, importé maintenant.
      const importe = await store.getState().importPool({
        name: 'Importé',
        set: 'tst',
        extraSets: [],
        origin: 'real',
        cards: [{ cardId: 'en-sonde', qty: 4 }],
      });
      const lu = store.getState().pools.find((p) => p.id === importe.id);
      expect(lu?.cards).toEqual([{ cardId: 'fr-sonde', qty: 4 }]);

      await enregistrements();
      expect([...memoire.pools.values()].flatMap((p) => p.cards.map((e) => e.cardId))).toEqual([
        'fr-sonde',
        'fr-sonde',
      ]);
    });

    it('un enregistrement qui échoue laisse l’écran juste', async () => {
      const memoire = new MemoryPoolStore();
      const store = setup(memoire);
      await store.getState().load();
      const lot = await store.getState().create('tst', 'Lot');
      await store.getState().add(lot.id, 'en-sonde');
      memoire.save = () => Promise.reject(new Error('appareil plein'));

      store.getState().adoptCardIds(fraiches);
      await enregistrements();

      expect(store.getState().pools[0]?.cards).toEqual([{ cardId: 'fr-sonde', qty: 1 }]);
    });
  });
});
