import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DeckAnalyzer } from '../../domain/recommendation/deck-proposals';
import { afterNextPaint, lazyAnalyzer } from './use-reserve';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
