import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { LoadSetCards, LoadSetCardsResult } from './load-set-cards';
import { withCardsSeen } from './with-cards-seen';

const appareil = [makeCard({ id: 'appareil' })];
const fraiches = [makeCard({ id: 'fraiche' })];
const resultat: LoadSetCardsResult = {
  cards: fraiches,
  fetchedAt: new Date('2026-12-23T10:00:00Z'),
  source: 'network',
};

/** Un chargement qui remet d'abord les cartes de l'appareil, puis le résultat. */
const charger: LoadSetCards = (_setCode, options) => {
  options?.onDeviceCards?.({ cards: appareil, fetchedAt: new Date('2026-12-01T10:00:00Z') });
  return Promise.resolve(resultat);
};

describe('withCardsSeen', () => {
  it('montre chaque liste de cartes avant qu’elle soit remise : celles de l’appareil, puis le résultat', async () => {
    const journal: string[] = [];
    const load = withCardsSeen(charger, (cards) => {
      journal.push(`vues : ${cards.map((c) => c.id).join(',')}`);
    });

    const rendu = await load('tst', {
      onDeviceCards: ({ cards }) => {
        journal.push(`remises : ${cards.map((c) => c.id).join(',')}`);
      },
    });
    journal.push(`remises : ${rendu.cards.map((c) => c.id).join(',')}`);

    expect(rendu).toBe(resultat);
    expect(journal).toEqual([
      'vues : appareil',
      'remises : appareil',
      'vues : fraiche',
      'remises : fraiche',
    ]);
  });

  it('sans rappel pour les cartes de l’appareil, n’en ajoute pas : seul le résultat est vu', async () => {
    const interne = vi.fn<LoadSetCards>(() => Promise.resolve(resultat));
    const seen = vi.fn();

    await withCardsSeen(interne, seen)('tst');
    await withCardsSeen(interne, seen)('tst', {});

    expect(interne.mock.calls.map(([, options]) => options?.onDeviceCards)).toEqual([
      undefined,
      undefined,
    ]);
    expect(seen.mock.calls).toEqual([[fraiches], [fraiches]]);
  });

  it('ne fait jamais échouer le chargement', async () => {
    const load = withCardsSeen(charger, () => {
      throw new Error('lots illisibles');
    });
    const remises = vi.fn();

    await expect(load('tst', { onDeviceCards: remises })).resolves.toBe(resultat);
    expect(remises).toHaveBeenCalledTimes(1);
  });

  it('laisse passer l’échec du chargement lui-même, sans rien montrer', async () => {
    const seen = vi.fn();
    const load = withCardsSeen(() => Promise.reject(new Error('réseau coupé')), seen);

    await expect(load('tst')).rejects.toThrow('réseau coupé');
    expect(seen).not.toHaveBeenCalled();
  });
});
