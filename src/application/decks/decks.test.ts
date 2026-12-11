import { describe, expect, it } from 'vitest';
import { MemoryDeckStore } from '../../test/memory-deck-store';
import { sequentialIds } from '../../test/memory-pool-store';
import { createDeckUseCases, DeckNotFoundError } from './decks';

function setup() {
  let now = new Date('2026-12-11T10:00:00Z');
  const store = new MemoryDeckStore();
  const decks = createDeckUseCases({
    store,
    clock: { now: () => now },
    ids: sequentialIds('deck'),
  });
  const later = () => {
    now = new Date(now.getTime() + 60_000);
  };
  return { store, decks, later };
}

describe('decks', () => {
  it('garde un deck avec ses identifiants de cartes seulement', async () => {
    const { decks, store } = setup();
    const deck = await decks.create({
      set: 'TST',
      name: '  Rouge-vert agressif ',
      poolIds: ['lot-1'],
      cards: [
        { cardId: 'a', qty: 2 },
        { cardId: 'b', qty: 0 },
        { cardId: 'c', qty: 1.7 },
      ],
    });
    expect(deck).toMatchObject({
      id: 'deck-1',
      set: 'tst',
      name: 'Rouge-vert agressif',
      schemaVersion: 1,
      cards: [
        { cardId: 'a', qty: 2 },
        { cardId: 'c', qty: 1 },
      ],
    });
    expect(store.decks.get('deck-1')).toEqual(deck);
  });

  it('renomme, change les cartes, liste du plus récent au plus ancien et supprime', async () => {
    const { decks, later } = setup();
    const first = await decks.create({ set: 'tst', name: '', poolIds: [], cards: [] });
    later();
    await decks.create({ set: 'tst', name: 'Second', poolIds: [], cards: [] });
    await decks.create({ set: 'abc', name: 'Ailleurs', poolIds: [], cards: [] });
    expect(first.name).toBe('Deck sans nom');

    later();
    const renamed = await decks.rename(first.id, 'Premier');
    expect(renamed.name).toBe('Premier');
    expect(renamed.updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime());
    expect((await decks.setCards(first.id, [{ cardId: 'x', qty: 1 }])).cards).toEqual([
      { cardId: 'x', qty: 1 },
    ]);
    expect((await decks.list('TST')).map((d) => d.name)).toEqual(['Second', 'Premier']);
    expect(await decks.list()).toHaveLength(3);

    await decks.remove(first.id);
    await expect(decks.rename(first.id, 'x')).rejects.toBeInstanceOf(DeckNotFoundError);
  });
});
