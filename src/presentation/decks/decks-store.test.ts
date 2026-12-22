import { describe, expect, it } from 'vitest';
import { createDeckUseCases } from '../../application/decks/decks';
import { MemoryDeckStore } from '../../test/memory-deck-store';
import { sequentialIds } from '../../test/memory-pool-store';
import { createDecksStore } from './decks-store';

function setup(memoire = new MemoryDeckStore()) {
  let minute = 0;
  const clock = { now: () => new Date(2026, 11, 11, 10, minute++) };
  return createDecksStore(
    createDeckUseCases({ store: memoire, clock, ids: sequentialIds('deck') }),
  );
}

describe('decks-store', () => {
  it('supprime un deck, puis le remet à sa place tel qu’il était', async () => {
    const memoire = new MemoryDeckStore();
    const store = setup(memoire);
    await store.getState().load();
    await store.getState().create({ set: 'tst', name: 'Ancien', poolIds: [], cards: [] });
    const deck = await store.getState().create({
      set: 'tst',
      name: 'Rouge-bleu tempo',
      poolIds: ['lot-1'],
      cards: [
        { cardId: 'ours', qty: 2 },
        { cardId: 'loup', qty: 1 },
      ],
    });
    await store.getState().create({ set: 'tst', name: 'Récent', poolIds: [], cards: [] });
    await store.getState().toggleGathered(deck.id, 'ours', 2);
    await store.getState().setGatheredBasic(deck.id, 'R', true);
    const avant = store.getState().decks.find((d) => d.id === deck.id);
    if (!avant) throw new Error('deck absent');
    const copie = structuredClone(avant);
    expect(copie.gathered).toEqual([{ cardId: 'ours', qty: 2 }]);

    await store.getState().remove(deck.id);
    expect(store.getState().decks.map((d) => d.name)).toEqual(['Récent', 'Ancien']);
    expect(memoire.decks.has(deck.id)).toBe(false);

    await store.getState().restore(avant);
    // Même place (par date), même identifiant, mêmes cartes, mêmes cases cochées, mêmes dates.
    expect(store.getState().decks.map((d) => d.name)).toEqual([
      'Récent',
      'Rouge-bleu tempo',
      'Ancien',
    ]);
    expect(store.getState().decks.find((d) => d.id === deck.id)).toEqual(copie);
    expect(memoire.decks.get(deck.id)).toEqual(copie);
  });

  it('charge les decks déjà gardés une seule fois, et signale une erreur', async () => {
    const memoire = new MemoryDeckStore();
    await setup(memoire).getState().create({ set: 'tst', name: 'Gardé', poolIds: [], cards: [] });
    const store = setup(memoire);
    await Promise.all([store.getState().load(), store.getState().load()]);
    expect(store.getState()).toMatchObject({ status: 'ready', decks: [{ name: 'Gardé' }] });

    memoire.list = () => Promise.reject(new Error('IndexedDB'));
    const enPanne = setup(memoire);
    await enPanne.getState().load();
    expect(enPanne.getState().status).toBe('error');
  });
});
