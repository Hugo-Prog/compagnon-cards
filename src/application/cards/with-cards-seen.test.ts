import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { fakeProgress, fakeStage } from '../../test/manual-catalog';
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

  describe('pendant un téléchargement au fil des pages', () => {
    const partielles = [makeCard({ id: 'page-1' })];
    const enCours = { ...fakeProgress(fakeStage(1, 2, 1, 2)), state: 'running' as const };

    it('montre les cartes des pages reçues avant qu’elles soient remises à l’écran', async () => {
      const journal: string[] = [];
      const interne: LoadSetCards = (_setCode, options) => {
        options?.onProgress?.({ progress: enCours, cards: partielles });
        return Promise.resolve(resultat);
      };
      const load = withCardsSeen(interne, (cards) => {
        journal.push(`vues : ${cards.map((c) => c.id).join(',')}`);
      });

      await load('tst', {
        onProgress: ({ cards }) => {
          journal.push(`remises : ${(cards ?? []).map((c) => c.id).join(',')}`);
        },
      });

      expect(journal).toEqual(['vues : page-1', 'remises : page-1', 'vues : fraiche']);
    });

    it('sans liste partielle (l’appareil a ses cartes), rien à montrer : l’avancement passe tel quel', async () => {
      const etat = { progress: enCours, cards: undefined };
      const interne: LoadSetCards = (_setCode, options) => {
        options?.onProgress?.(etat);
        return Promise.resolve(resultat);
      };
      const seen = vi.fn();
      const onProgress = vi.fn();

      await withCardsSeen(interne, seen)('tst', { onProgress });

      expect(onProgress).toHaveBeenCalledExactlyOnceWith(etat);
      expect(seen.mock.calls).toEqual([[fraiches]]);
    });

    it('sans rappel d’avancement, n’en ajoute pas', async () => {
      const interne = vi.fn<LoadSetCards>(() => Promise.resolve(resultat));

      await withCardsSeen(interne, vi.fn())('tst', { onDeviceCards: vi.fn() });

      expect(interne.mock.calls[0]?.[1]?.onProgress).toBeUndefined();
      expect(interne.mock.calls[0]?.[1]?.onDeviceCards).toBeTypeOf('function');
    });

    it('un arrêt en route : les cartes déjà vues le restent, l’erreur passe', async () => {
      const interne: LoadSetCards = (_setCode, options) => {
        options?.onProgress?.({ progress: enCours, cards: partielles });
        options?.onProgress?.({ progress: { ...enCours, state: 'stopped' }, cards: partielles });
        return Promise.reject(new Error('réseau coupé'));
      };
      const seen = vi.fn();
      const onProgress = vi.fn();

      await expect(withCardsSeen(interne, seen)('tst', { onProgress })).rejects.toThrow(
        'réseau coupé',
      );
      expect(onProgress).toHaveBeenCalledTimes(2);
      expect(seen.mock.calls).toEqual([[partielles], [partielles]]);
    });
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
