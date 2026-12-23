import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PoolCard } from '../../domain/collection/pool';
import type { DeckAnalyzer, DeckProposal } from '../../domain/recommendation/deck-proposals';
import { fictionalPool } from '../../test/fictional-pool';
import { afterNextPaint, lazyAnalyzer, useProposals } from './use-reserve';

afterEach(() => {
  // Dans cet ordre : les globales d'abord (elles rendent `requestAnimationFrame` tel qu'il était
  // au moment du test, donc celui des fausses minuteries), puis les vraies minuteries.
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('lazyAnalyzer', () => {
  it('ne construit l’analyseur qu’au premier appel, et une seule fois', () => {
    const analyze = vi.fn<DeckAnalyzer['analyze']>();
    const swapOptions = vi.fn<DeckAnalyzer['swapOptions']>(() => []);
    const vrai: DeckAnalyzer = { analyze, reserve: vi.fn(() => []), swapOptions };
    const make = vi.fn(() => vrai);
    const analyzer = lazyAnalyzer(make);
    expect(make).not.toHaveBeenCalled();

    analyzer.reserve([]);
    analyzer.swapOptions([], 'ours', 3);
    analyzer.analyze([]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(swapOptions).toHaveBeenCalledWith([], 'ours', 3);
    expect(analyze).toHaveBeenCalledWith([]);
  });
});

describe('afterNextPaint', () => {
  it('attend l’image suivante, puis la tâche d’après', () => {
    vi.useFakeTimers();
    const images: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => images.push(cb));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const run = vi.fn();

    afterNextPaint(run);
    vi.runAllTimers();
    expect(run).not.toHaveBeenCalled();
    images[0]?.(0);
    expect(run).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('s’annule avant l’image comme après', () => {
    vi.useFakeTimers();
    const images: FrameRequestCallback[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => images.push(cb));
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const run = vi.fn();

    afterNextPaint(run)();
    expect(cancel).toHaveBeenCalledWith(1);

    const stop = afterNextPaint(run);
    images[1]?.(0);
    stop();
    vi.runAllTimers();
    expect(run).not.toHaveBeenCalled();
  });

  it('se contente d’un setTimeout sans requestAnimationFrame', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', undefined);
    const run = vi.fn();
    afterNextPaint(run);
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(1);

    const autre = vi.fn();
    afterNextPaint(autre)();
    vi.runAllTimers();
    expect(autre).not.toHaveBeenCalled();
  });
});

describe('useProposals', () => {
  // Le calcul prend une fraction de seconde ; chaque test a de la marge au-delà de ses attentes.
  const attente = { timeout: 3000 };
  const DELAI = 10_000;
  // Les cartes de l'appareil, puis les fraîches : mêmes identifiants, mêmes quantités, mais
  // d'autres objets (ici renommés, pour les reconnaître).
  const anciennes: PoolCard[] = fictionalPool().map(({ card, qty }) => ({
    card: { ...card, name: `Vieille ${card.name}` },
    qty,
  }));
  const fraiches: PoolCard[] = anciennes.map(({ card, qty }) => ({
    card: { ...card, name: card.name.replace('Vieille', 'Fraîche') },
    qty,
  }));
  const noms = (proposals: DeckProposal[] | null) =>
    (proposals ?? []).flatMap((p) => [...p.spells, ...p.nonbasicLands].map((c) => c.card.name));

  it(
    'recalcule les decks quand des cartes fraîches remplacent celles de l’appareil',
    async () => {
      const { result, rerender } = renderHook(
        ({ reserve }) => useProposals(reserve, 'tst:renouvellement', true),
        { initialProps: { reserve: anciennes } },
      );
      await waitFor(() => {
        expect(result.current).not.toBeNull();
      }, attente);
      const avant = result.current;
      expect(noms(avant).every((nom) => nom.startsWith('Vieille'))).toBe(true);

      // Les cartes fraîches arrivent, sous les mêmes identifiants.
      rerender({ reserve: fraiches });
      // Pas de retour à « Calcul en cours » : les decks déjà montrés restent le temps du calcul.
      expect(result.current).toBe(avant);
      await waitFor(() => {
        expect(result.current).not.toBe(avant);
      }, attente);
      const apres = result.current;
      expect(noms(apres)).not.toHaveLength(0);
      expect(noms(apres).every((nom) => nom.startsWith('Fraîche'))).toBe(true);
      // Les mêmes decks (même graine, mêmes cartes), refaits avec les cartes fraîches.
      expect(apres?.map((p) => p.id)).toEqual(avant?.map((p) => p.id));
    },
    DELAI,
  );

  it(
    'ne recalcule rien pour les mêmes cartes, d’un écran à l’autre',
    async () => {
      const premier = renderHook(() => useProposals(fraiches, 'tst:ecrans', true));
      await waitFor(() => {
        expect(premier.result.current).not.toBeNull();
      }, attente);
      const calcules = premier.result.current;
      premier.unmount();

      // Un autre écran refait sa réserve : une autre liste, les mêmes cartes.
      const second = renderHook(() =>
        useProposals(
          fraiches.map((p) => ({ ...p })),
          'tst:ecrans',
          true,
        ),
      );
      expect(second.result.current).toBe(calcules);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(second.result.current).toBe(calcules);
    },
    DELAI,
  );

  it('ne propose rien tant que ce n’est pas demandé', () => {
    const { result } = renderHook(() => useProposals(fraiches, 'tst:attente', false));
    expect(result.current).toBeNull();
  });
});
