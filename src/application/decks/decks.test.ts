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
      schemaVersion: 2,
      gathered: [],
      gatheredBasics: [],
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

  it('remet un deck supprimé exactement comme il était', async () => {
    const { decks, store, later } = setup();
    const { id } = await decks.create({
      set: 'tst',
      name: 'Rouge-bleu tempo',
      poolIds: ['lot-1', 'lot-2'],
      cards: [
        { cardId: 'ours', qty: 2 },
        { cardId: 'loup', qty: 1 },
      ],
    });
    later();
    await decks.toggleGathered(id, 'ours', 2);
    later();
    const deck = await decks.setGatheredBasic(id, 'R', true);
    const copie = structuredClone(deck);

    await decks.remove(id);
    expect(await decks.list()).toEqual([]);

    later();
    const remis = await decks.restore(deck);
    expect(remis).toEqual(copie);
    expect(store.decks.get(id)).toEqual({
      schemaVersion: 2,
      id: 'deck-1',
      name: 'Rouge-bleu tempo',
      set: 'tst',
      poolIds: ['lot-1', 'lot-2'],
      createdAt: new Date('2026-12-11T10:00:00Z'),
      updatedAt: new Date('2026-12-11T10:02:00Z'),
      cards: [
        { cardId: 'ours', qty: 2 },
        { cardId: 'loup', qty: 1 },
      ],
      gathered: [{ cardId: 'ours', qty: 2 }],
      gatheredBasics: ['R'],
    });
    // La remise n'a pas consommé d'identifiant, et le deck remis se modifie comme avant.
    expect((await decks.create({ set: 'tst', name: 'Suivant', poolIds: [], cards: [] })).id).toBe(
      'deck-2',
    );
    expect((await decks.rename(id, 'Tempo')).name).toBe('Tempo');
  });

  it('coche les cartes mises de côté, et les oublie quand elles quittent le deck', async () => {
    const { decks } = setup();
    const deck = await decks.create({
      set: 'tst',
      name: 'Deck',
      poolIds: [],
      cards: [
        { cardId: 'ours', qty: 2 },
        { cardId: 'loup', qty: 1 },
      ],
    });

    // Cocher le 2ᵉ exemplaire coche aussi le 1ᵉʳ ; le décocher laisse le 1ᵉʳ.
    expect((await decks.toggleGathered(deck.id, 'ours', 2)).gathered).toEqual([
      { cardId: 'ours', qty: 2 },
    ]);
    expect((await decks.toggleGathered(deck.id, 'ours', 2)).gathered).toEqual([
      { cardId: 'ours', qty: 1 },
    ]);
    // Une carte absente du deck ne se coche pas.
    expect((await decks.toggleGathered(deck.id, 'absente', 1)).gathered).toEqual([
      { cardId: 'ours', qty: 1 },
    ]);
    await decks.toggleGathered(deck.id, 'loup', 1);

    expect((await decks.setGatheredBasic(deck.id, 'G', true)).gatheredBasics).toEqual(['G']);
    expect((await decks.setGatheredBasic(deck.id, 'R', true)).gatheredBasics).toEqual(['G', 'R']);
    expect((await decks.setGatheredBasic(deck.id, 'G', false)).gatheredBasics).toEqual(['R']);

    // Échange : le loup sort du deck, il n'est plus « mis de côté ».
    const apres = await decks.setCards(deck.id, [{ cardId: 'ours', qty: 2 }]);
    expect(apres.gathered).toEqual([{ cardId: 'ours', qty: 1 }]);

    const remis = await decks.resetGathered(deck.id);
    expect(remis.gathered).toEqual([]);
    expect(remis.gatheredBasics).toEqual([]);
  });

  describe('adoptCardIds', () => {
    const remplaces = new Map([['en-sonde', 'fr-sonde']]);

    it('range le deck et ses cartes mises de côté sous les identifiants d’aujourd’hui, sans toucher à sa date', async () => {
      const { decks, store, later } = setup();
      const { id } = await decks.create({
        set: 'tst',
        name: 'Deck',
        poolIds: [],
        cards: [
          { cardId: 'en-sonde', qty: 2 },
          { cardId: 'ours', qty: 1 },
        ],
      });
      const coche = await decks.toggleGathered(id, 'en-sonde', 2);
      later();

      const deck = await decks.adoptCardIds(id, remplaces);

      expect(deck.cards).toEqual([
        { cardId: 'fr-sonde', qty: 2 },
        { cardId: 'ours', qty: 1 },
      ]);
      expect(deck.gathered).toEqual([{ cardId: 'fr-sonde', qty: 2 }]);
      expect(deck.updatedAt).toEqual(coche.updatedAt);
      expect(store.decks.get(id)).toEqual(deck);
    });

    it('n’écrit rien si le deck ne tient aucun identifiant remplacé', async () => {
      const { decks, store } = setup();
      const { id } = await decks.create({
        set: 'tst',
        name: 'Deck',
        poolIds: [],
        cards: [{ cardId: 'ours', qty: 1 }],
      });
      const garde = store.decks.get(id);

      expect(await decks.adoptCardIds(id, remplaces)).toBe(garde);
      expect(store.decks.get(id)).toBe(garde);
    });

    it('un deck supprimé entre-temps : DeckNotFoundError', async () => {
      const { decks } = setup();
      await expect(decks.adoptCardIds('absent', remplaces)).rejects.toBeInstanceOf(
        DeckNotFoundError,
      );
    });
  });
});
