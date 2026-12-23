import { describe, expect, it } from 'vitest';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { randomIds } from '../ports/id-generator';
import { createPoolUseCases, PoolNotFoundError } from './pools';

function setup() {
  let now = new Date('2026-12-11T10:00:00Z');
  const store = new MemoryPoolStore();
  const pools = createPoolUseCases({ store, clock: { now: () => now }, ids: sequentialIds() });
  const later = (minutes: number) => {
    now = new Date(now.getTime() + minutes * 60_000);
  };
  return { pools, store, later };
}

describe('pools', () => {
  it('crée un lot vide de cartes réelles, nom nettoyé et extension en minuscules', async () => {
    const { pools } = setup();
    const lot = await pools.create({ set: 'SPM', name: '  Avant-première  ' });
    expect(lot).toEqual({
      schemaVersion: 3,
      id: 'lot-1',
      name: 'Avant-première',
      set: 'spm',
      extraSets: [],
      origin: 'real',
      createdAt: new Date('2026-12-11T10:00:00Z'),
      updatedAt: new Date('2026-12-11T10:00:00Z'),
      cards: [],
    });
    expect((await pools.create({ set: 'spm', name: '   ' })).name).toBe('Lot sans nom');
  });

  it('ajoute, retire et fixe les quantités, en datant la modification', async () => {
    const { pools, store, later } = setup();
    const { id } = await pools.create({ set: 'spm', name: 'Lot' });
    later(5);

    await pools.add(id, 'ours');
    await pools.add(id, 'ours', 2);
    await pools.add(id, 'eclair');
    await pools.add(id, 'eclair', -1);
    const lot = await pools.setQuantity(id, 'golem', 4);

    expect(lot.cards).toEqual([
      { cardId: 'ours', qty: 3 },
      { cardId: 'golem', qty: 4 },
    ]);
    expect(lot.updatedAt).toEqual(new Date('2026-12-11T10:05:00Z'));
    expect(store.pools.get(id)).toEqual(lot);
  });

  it('ne perd aucun ajout quand la saisie est très rapide', async () => {
    const { pools } = setup();
    const lot = await pools.create({ set: 'spm', name: 'Rapide' });
    // Huit ajouts lancés sans attendre : chacun doit voir le résultat du précédent.
    await Promise.all(
      ['a', 'b', 'a', 'c', 'b', 'a', 'd', 'c'].map((cardId) => pools.add(lot.id, cardId)),
    );
    const [saved] = await pools.list('spm');
    expect(saved?.cards).toEqual([
      { cardId: 'a', qty: 3 },
      { cardId: 'b', qty: 2 },
      { cardId: 'c', qty: 2 },
      { cardId: 'd', qty: 1 },
    ]);
  });

  it('renomme et supprime un lot', async () => {
    const { pools } = setup();
    const { id } = await pools.create({ set: 'spm', name: 'Lot' });

    expect((await pools.rename(id, 'Boosters de Noël')).name).toBe('Boosters de Noël');
    await pools.remove(id);
    expect(await pools.list('spm')).toEqual([]);
  });

  it('remet un lot supprimé exactement comme il était', async () => {
    const { pools, store, later } = setup();
    const ancien = await pools.create({ set: 'spm', name: 'Ancien' });
    later(10);
    const { id } = await pools.create({ set: 'spm', name: 'Avant-première' });
    later(5);
    await pools.addExtraSet(id, 'mar');
    await pools.add(id, 'ours', 3);
    later(5);
    const lot = await pools.setQuantity(id, 'eclair', 2);
    const copie = structuredClone(lot);

    await pools.remove(id);
    expect((await pools.list('spm')).map((p) => p.id)).toEqual([ancien.id]);

    // Le temps passe et un autre lot est créé : rien de tout cela ne doit toucher le lot remis.
    later(60);
    const remis = await pools.restore(lot);
    expect(remis).toEqual(copie);
    expect(store.pools.get(id)).toEqual({
      schemaVersion: 3,
      id: 'lot-2',
      name: 'Avant-première',
      set: 'spm',
      extraSets: ['mar'],
      origin: 'real',
      createdAt: new Date('2026-12-11T10:10:00Z'),
      updatedAt: new Date('2026-12-11T10:20:00Z'),
      cards: [
        { cardId: 'ours', qty: 3 },
        { cardId: 'eclair', qty: 2 },
      ],
    });
    // Il reprend sa place (le plus récent d'abord), et le prochain lot a bien un nouvel
    // identifiant : la remise n'en a consommé aucun.
    expect((await pools.list('spm')).map((p) => p.id)).toEqual([id, ancien.id]);
    expect((await pools.create({ set: 'spm', name: 'Suivant' })).id).toBe('lot-3');
    // Remis, il se modifie de nouveau comme avant.
    expect((await pools.add(id, 'ours')).cards[0]).toEqual({ cardId: 'ours', qty: 4 });
  });

  it('remet le lot après une modification encore en cours, sans la perdre de vue', async () => {
    const { pools, store } = setup();
    const lot = await pools.create({ set: 'spm', name: 'Lot' });
    // L'ajout est lancé, la remise suit sans attendre : elle passe après lui, dans l'ordre.
    const ajout = pools.add(lot.id, 'ours');
    const remise = pools.restore(lot);
    await Promise.all([ajout, remise]);
    expect(store.pools.get(lot.id)).toEqual(lot);
  });

  it('liste les lots d’une extension, le plus récent d’abord', async () => {
    const { pools, later } = setup();
    await pools.create({ set: 'spm', name: 'Ancien' });
    later(60);
    await pools.create({ set: 'spm', name: 'Récent' });
    await pools.create({ set: 'fdn', name: 'Autre extension' });

    expect((await pools.list('SPM')).map((p) => p.name)).toEqual(['Récent', 'Ancien']);
    expect(await pools.list()).toHaveLength(3);
  });

  it('refuse de modifier un lot disparu', async () => {
    const { pools } = setup();
    await expect(pools.add('absent', 'ours')).rejects.toBeInstanceOf(PoolNotFoundError);
  });

  it('importe un lot sous un nouvel identifiant, doublons regroupés', async () => {
    const { pools } = setup();
    const lot = await pools.importPool({
      set: 'spm',
      name: 'Importé',
      origin: 'real',
      cards: [
        { cardId: 'ours', qty: 1 },
        { cardId: 'ours', qty: 2 },
        { cardId: 'vide', qty: 0 },
      ],
    });
    expect(lot.id).toBe('lot-1');
    expect(lot.cards).toEqual([{ cardId: 'ours', qty: 3 }]);
  });

  it('donne un nom distinct à un lot importé deux fois', async () => {
    const { pools } = setup();
    const fichier = { set: 'spm', name: 'Export', origin: 'real' as const, cards: [] };
    await pools.importPool(fichier);
    expect((await pools.importPool(fichier)).name).toBe('Export (2)');
    expect((await pools.importPool(fichier)).name).toBe('Export (3)');
    // Dans une autre extension, le nom reste libre.
    expect((await pools.importPool({ ...fichier, set: 'fdn' })).name).toBe('Export');
  });

  it('fabrique des identifiants uniques dans le navigateur', () => {
    expect(randomIds.next()).not.toBe(randomIds.next());
  });

  it('ajoute et retire des extensions complémentaires, sans doublon ni extension principale', async () => {
    const { pools } = setup();
    const lot = await pools.create({ set: 'spm', name: 'Lot' });
    await pools.addExtraSet(lot.id, 'MAR');
    await pools.addExtraSet(lot.id, 'mar');
    await pools.addExtraSet(lot.id, 'spm');
    expect((await pools.addExtraSet(lot.id, 'spg')).extraSets).toEqual(['mar', 'spg']);
    expect((await pools.removeExtraSet(lot.id, 'MAR')).extraSets).toEqual(['spg']);
  });

  it('importe un lot avec ses extensions complémentaires', async () => {
    const { pools } = setup();
    const lot = await pools.importPool({
      set: 'SPM',
      extraSets: ['mar', 'spm', 'mar'],
      name: 'Importé',
      origin: 'real',
      cards: [],
    });
    expect(lot.extraSets).toEqual(['mar']);
  });

  it('relit un lot, et signale un lot disparu', async () => {
    const { pools } = setup();
    const lot = await pools.create({ set: 'spm', name: 'Lot' });
    expect(await pools.get(lot.id)).toEqual(lot);
    await expect(pools.get('absent')).rejects.toBeInstanceOf(PoolNotFoundError);
  });

  it('enregistre un lot simulé avec sa graine, sous un nom libre dans l’extension', async () => {
    const { pools } = setup();
    const entree = {
      set: 'SPM',
      extraSets: ['mar'],
      name: 'Scellé simulé du 21/12',
      cards: [
        { cardId: 'ours', qty: 1 },
        { cardId: 'ours', qty: 1 },
      ],
      seed: 'graine-1',
    };
    const lot = await pools.createSimulated(entree);
    expect(lot).toMatchObject({
      schemaVersion: 3,
      set: 'spm',
      extraSets: ['mar'],
      origin: 'virtual',
      seed: 'graine-1',
      name: 'Scellé simulé du 21/12',
      cards: [{ cardId: 'ours', qty: 2 }],
    });
    expect((await pools.createSimulated(entree)).name).toBe('Scellé simulé du 21/12 (2)');
    // Un lot réel n'a pas de graine.
    expect(await pools.create({ set: 'spm', name: 'Réel' })).not.toHaveProperty('seed');
  });

  describe('adoptCardIds', () => {
    const remplaces = new Map([['en-sonde', 'fr-sonde']]);

    it('range le lot sous les identifiants d’aujourd’hui, sans toucher à sa date', async () => {
      const { pools, store, later } = setup();
      const { id } = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(id, 'en-sonde', 2);
      await pools.add(id, 'ours');
      await pools.add(id, 'fr-sonde');
      const avant = await pools.get(id);
      later(60);

      const lot = await pools.adoptCardIds(id, remplaces);

      expect(lot.cards).toEqual([
        { cardId: 'fr-sonde', qty: 3 },
        { cardId: 'ours', qty: 1 },
      ]);
      // Ce n'est pas une modification du joueur : « Mes cartes » garde son ordre.
      expect(lot.updatedAt).toEqual(avant.updatedAt);
      expect(store.pools.get(id)).toEqual(lot);
    });

    it('n’écrit rien si le lot ne tient aucun identifiant remplacé', async () => {
      const { pools, store } = setup();
      const { id } = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(id, 'ours');
      const garde = store.pools.get(id);

      expect(await pools.adoptCardIds(id, remplaces)).toBe(garde);
      expect(store.pools.get(id)).toBe(garde);
    });

    it('passe dans la file du lot : une saisie lancée juste avant n’est pas perdue', async () => {
      const { pools } = setup();
      const { id } = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(id, 'en-sonde');

      const [, lot] = await Promise.all([
        pools.add(id, 'en-sonde'),
        pools.adoptCardIds(id, remplaces),
        pools.add(id, 'fr-sonde'),
      ]);

      expect(lot.cards).toEqual([{ cardId: 'fr-sonde', qty: 2 }]);
      expect((await pools.get(id)).cards).toEqual([{ cardId: 'fr-sonde', qty: 3 }]);
    });

    it('un lot supprimé entre-temps : PoolNotFoundError', async () => {
      const { pools } = setup();
      await expect(pools.adoptCardIds('absent', remplaces)).rejects.toBeInstanceOf(
        PoolNotFoundError,
      );
    });
  });
});
