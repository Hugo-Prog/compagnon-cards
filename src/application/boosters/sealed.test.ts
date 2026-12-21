import { describe, expect, it, vi } from 'vitest';
import type { BoosterProfile } from '../../domain/boosters/booster-profile';
import { makeCard } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { createPoolUseCases } from '../collection/pools';
import { createOpenSealed } from './open-sealed';
import { createSealedUseCases, sealedPoolName } from './sealed';

/** Profil fictif : une rare, deux communes et une carte de la feuille bonus « bon ». */
const profil: BoosterProfile = {
  set: 'tst',
  version: 1,
  source: 'https://exemple.test/composition',
  slots: [
    { label: 'Rare', count: 1, options: [{ weight: 1, rarity: ['rare'] }] },
    { label: 'Communes', count: 2, options: [{ weight: 1, rarity: ['common'] }] },
    { label: 'Feuille bonus', count: 1, options: [{ weight: 1, set: 'bon' }] },
  ],
};
const carte = (id: string, set: string, rarity: 'common' | 'rare' | 'uncommon', n: number) =>
  makeCard({ id, oracleId: `oracle-${id}`, set, collectorNumber: String(n), rarity });
const cartes = [
  carte('r1', 'tst', 'rare', 1),
  carte('r2', 'tst', 'rare', 2),
  carte('c1', 'tst', 'common', 3),
  carte('c2', 'tst', 'common', 4),
  carte('c3', 'tst', 'common', 5),
];
const bonus = [carte('b1', 'bon', 'uncommon', 1)];

function preparer() {
  const store = new MemoryPoolStore();
  let graines = 0;
  const newSeed = vi.fn(() => {
    graines += 1;
    return `graine-${String(graines)}`;
  });
  // La liste des cartes chargée à chaque ouverture : un test peut la changer entre deux.
  const chargees = { tst: cartes };
  const openSealed = createOpenSealed({
    profileOf: (code) => (code === 'tst' ? profil : undefined),
    loadCards: (code) => Promise.resolve(code === 'bon' ? bonus : chargees.tst),
    newSeed,
  });
  const clock = { now: () => new Date(2026, 11, 21, 18, 30) };
  const pools = createPoolUseCases({ store, clock, ids: sequentialIds() });
  const sealed = createSealedUseCases({
    openSealed,
    hasProfile: (code) => code === 'tst',
    sourceOf: (code) => (code === 'tst' ? profil.source : undefined),
    pools,
    clock,
  });
  return { sealed, pools, store, newSeed, chargees };
}

describe('scellé simulé', () => {
  it('nomme le lot avec le jour et le mois', () => {
    expect(sealedPoolName(new Date(2026, 0, 5))).toBe('Scellé simulé du 05/01');
    expect(sealedPoolName(new Date(2026, 11, 21))).toBe('Scellé simulé du 21/12');
  });

  it('sait si une extension a un profil de booster', () => {
    const { sealed } = preparer();
    expect(sealed.hasProfile('TST')).toBe(true);
    expect(sealed.hasProfile('zzz')).toBe(false);
  });

  it('donne la source des taux du profil, à citer avec « simulation approximative »', () => {
    const { sealed } = preparer();
    expect(sealed.sourceOf('TST')).toBe('https://exemple.test/composition');
    expect(sealed.sourceOf('zzz')).toBeUndefined();
    // Sans fonction de source, aucune adresse : rien n'est inventé.
    const sansSource = createSealedUseCases({
      openSealed: () => Promise.resolve({ kind: 'no-profile' }),
      hasProfile: () => true,
      pools: {
        get: () => Promise.reject(new Error('inutile')),
        createSimulated: () => Promise.reject(new Error('inutile')),
      },
      clock: { now: () => new Date() },
    });
    expect(sansSource.sourceOf('tst')).toBeUndefined();
  });

  it('ouvre 6 boosters et crée aussitôt le lot simulé, avec sa graine et ses extensions', async () => {
    const { sealed, store } = preparer();
    const result = await sealed.start('TST');
    expect(result.kind).toBe('started');
    if (result.kind !== 'started') return;
    expect(result.opening.boosters).toHaveLength(6);
    expect(result.poolId).toBe('lot-1');
    const lot = store.pools.get('lot-1');
    expect(lot).toMatchObject({
      set: 'tst',
      origin: 'virtual',
      name: 'Scellé simulé du 21/12',
      seed: 'graine-1',
      extraSets: ['bon'],
    });
    // Toutes les cartes des 6 boosters sont dans le lot.
    expect(lot?.cards.reduce((n, e) => n + e.qty, 0)).toBe(24);
    expect(result.pool).toEqual(lot);
  });

  it('donne un nom libre au deuxième scellé du jour, avec une graine neuve', async () => {
    const { sealed } = preparer();
    await sealed.start('tst');
    const second = await sealed.start('tst');
    expect(second.kind === 'started' && second.pool.name).toBe('Scellé simulé du 21/12 (2)');
    expect(second.kind === 'started' && second.pool.seed).toBe('graine-2');
  });

  it('ne crée aucun lot pour une extension sans profil', async () => {
    const { sealed, store } = preparer();
    expect(await sealed.start('zzz')).toEqual({ kind: 'no-profile' });
    expect(store.pools.size).toBe(0);
  });

  it('rejoue les mêmes boosters avec la graine du lot, sans créer de lot', async () => {
    const { sealed, store } = preparer();
    const start = await sealed.start('tst');
    if (start.kind !== 'started') throw new Error('scellé non commencé');
    const replay = await sealed.replay(start.poolId);
    expect(replay.kind).toBe('replayed');
    if (replay.kind !== 'replayed') return;
    expect(replay.opening.boosters).toEqual(start.opening.boosters);
    expect(replay.opening.seed).toBe('graine-1');
    expect(store.pools.size).toBe(1);
  });

  it('ne rejoue pas des boosters qui ne redonnent plus les cartes du lot', async () => {
    const { sealed, chargees } = preparer();
    const start = await sealed.start('tst');
    if (start.kind !== 'started') throw new Error('scellé non commencé');
    // Les impressions françaises remplacent les anglaises : les identifiants changent.
    chargees.tst = cartes.map((c) => ({ ...c, id: `${c.id}-fr` }));
    expect(await sealed.replay(start.poolId)).toEqual({ kind: 'changed', pool: start.pool });
  });

  it('ne rejoue pas un lot modifié à la main depuis l’ouverture', async () => {
    const { sealed, pools } = preparer();
    const start = await sealed.start('tst');
    if (start.kind !== 'started') throw new Error('scellé non commencé');
    const modifie = await pools.add(start.poolId, 'r1', 1);
    expect(await sealed.replay(start.poolId)).toEqual({ kind: 'changed', pool: modifie });
  });

  it('ne rejoue pas un lot sans graine, ni un lot dont l’extension n’a plus de profil', async () => {
    const { sealed, pools } = preparer();
    const reel = await pools.create({ set: 'tst', name: 'Réel' });
    expect(await sealed.replay(reel.id)).toEqual({ kind: 'no-seed', pool: reel });
    const ancien = await pools.createSimulated({
      set: 'zzz',
      name: 'Ancien',
      cards: [],
      seed: 'g',
    });
    expect(await sealed.replay(ancien.id)).toEqual({ kind: 'no-profile', pool: ancien });
  });
});
