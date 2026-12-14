import { describe, expect, it } from 'vitest';
import { createPoolUseCases } from '../../application/collection/pools';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import {
  cardCountBySet,
  collectionOfSet,
  createCollectionStore,
  poolsOfSet,
} from './collection-store';

function setup(store = new MemoryPoolStore()) {
  let minute = 0;
  const clock = { now: () => new Date(2026, 11, 11, 10, minute++) };
  return createCollectionStore(createPoolUseCases({ store, clock, ids: sequentialIds() }));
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
});
