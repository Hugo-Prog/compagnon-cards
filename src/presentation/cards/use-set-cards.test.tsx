import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import { makeCard } from '../../test/fixtures';
import { makeServices } from '../../test/render-app';
import { ServicesProvider } from '../app/services';
import { createCardsStore } from './cards-store';
import { useSetCards } from './use-set-cards';

describe('useSetCards', () => {
  const cartes = [
    makeCard({ id: 'c2', collectorNumber: '2', name: 'Bolt' }),
    makeCard({ id: 'c1', collectorNumber: '1', name: 'Bear' }),
  ];
  const hier = new Date(2026, 11, 21);

  /** Les cartes de l'appareil remises tout de suite ; la suite du chargement quand on le dit. */
  function appareil() {
    let finir: (result: LoadSetCardsResult) => void = () => undefined;
    let echouer: (error: Error) => void = () => undefined;
    const load: LoadSetCards = (_code, options) => {
      options?.onDeviceCards?.({ cards: cartes, fetchedAt: hier });
      return new Promise((resolve, reject) => {
        finir = resolve;
        echouer = reject;
      });
    };
    const services = makeServices({ cardsStore: createCardsStore(load) });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ServicesProvider services={services}>{children}</ServicesProvider>
    );
    const { result } = renderHook(() => useSetCards('tst'), { wrapper });
    return {
      result,
      finir: (fin: LoadSetCardsResult) => {
        act(() => {
          finir(fin);
        });
      },
      echouer: () => {
        act(() => {
          echouer(new Error('hors ligne'));
        });
      },
    };
  }

  it('ne refait pas la liste montrée quand les cartes de l’appareil sont confirmées à jour', async () => {
    const { result, finir } = appareil();
    await waitFor(() => {
      expect(result.current.entry).toMatchObject({ status: 'ready', refreshing: true });
    });
    const montrees = result.current.visible;
    expect(montrees.map((c) => c.id)).toEqual(['c1', 'c2']);

    // Les mêmes cartes, confirmées : l'état change, la liste montrée reste la même.
    finir({ cards: cartes, fetchedAt: hier, source: 'cache' });
    await waitFor(() => {
      expect(result.current.entry).toMatchObject({ status: 'ready', refreshing: false });
    });
    expect(result.current.visible).toBe(montrees);
  });

  it('ni quand le réseau échoue et qu’elles restent', async () => {
    const { result, echouer } = appareil();
    await waitFor(() => {
      expect(result.current.entry?.refreshing).toBe(true);
    });
    const montrees = result.current.visible;

    echouer();
    await waitFor(() => {
      expect(result.current.entry).toMatchObject({ source: 'stale-cache', refreshing: false });
    });
    expect(result.current.visible).toBe(montrees);
  });

  it('la refait quand des cartes fraîches les remplacent', async () => {
    const { result, finir } = appareil();
    await waitFor(() => {
      expect(result.current.entry?.refreshing).toBe(true);
    });
    const montrees = result.current.visible;

    finir({
      cards: [...cartes, makeCard({ id: 'c3', collectorNumber: '3', name: 'Wolf' })],
      fetchedAt: new Date(2026, 11, 22),
      source: 'network',
    });
    await waitFor(() => {
      expect(result.current.visible.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    });
    expect(result.current.visible).not.toBe(montrees);
  });
});
