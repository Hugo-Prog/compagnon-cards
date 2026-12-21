import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  lastObserver,
  placeAt,
  stubIntersectionObserver,
} from '../../test/fake-intersection-observer';
import { createImageQueue, MAX_LOADING, STALL_MS } from './image-queue';

/** Des cadres d'images, dans le document, à la suite. */
function frames(count: number): HTMLElement[] {
  return Array.from({ length: count }, () =>
    document.body.appendChild(document.createElement('span')),
  );
}

describe('file d’attente des images', () => {
  beforeEach(() => {
    stubIntersectionObserver();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('ne charge jamais plus de 6 images à la fois ; une place rendue passe à la suivante', () => {
    expect(MAX_LOADING).toBe(6);
    const queue = createImageQueue();
    const elements = frames(10);
    const granted: number[] = [];
    const slots = elements.map((element, i) =>
      queue.request(element, () => {
        granted.push(i);
      }),
    );
    // Rien ne se charge tant que l'observateur n'a rien dit : aucune image n'est proche.
    expect(granted).toEqual([]);
    lastObserver().report(elements);
    expect(granted).toEqual([0, 1, 2, 3, 4, 5]);

    // Une image chargée (ou échouée) rend sa place : une seule de plus entre.
    slots[2]?.release();
    expect(granted).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // Rendre deux fois la même place ne libère rien de plus.
    slots[2]?.release();
    expect(granted).toHaveLength(7);
    slots[0]?.release();
    slots[1]?.release();
    expect(granted).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('sert d’abord les images visibles, de haut en bas puis de gauche à droite', () => {
    const queue = createImageQueue({ maxLoading: 1 });
    const [a, b, c, d, loin] = frames(5);
    if (!a || !b || !c || !d || !loin) throw new Error('cadres manquants');
    // Deux lignes visibles (b et a à droite l'une de l'autre, puis c et d), une image juste
    // sous l'écran (proche), et une image loin, jamais annoncée proche.
    placeAt(d, 300, 0);
    placeAt(c, 300, 200);
    placeAt(b, 0, 200);
    placeAt(a, 0, 0);
    placeAt(loin, 5000, 0);
    const near = frames(1)[0];
    if (!near) throw new Error('cadre manquant');
    placeAt(near, window.innerHeight + 50, 0);

    const order: string[] = [];
    const slots = new Map<string, { release: () => void }>();
    for (const [name, element] of [
      ['loin', loin],
      ['proche', near],
      ['c', c],
      ['d', d],
      ['b', b],
      ['a', a],
    ] as const) {
      slots.set(
        name,
        queue.request(element, () => {
          order.push(name);
        }),
      );
    }
    lastObserver().report([near, c, d, b, a]);
    for (let i = 0; i < 6; i++) slots.get(order.at(-1) ?? '')?.release();
    expect(order).toEqual(['a', 'b', 'd', 'c', 'proche']);

    // L'image lointaine part quand on s'en approche.
    lastObserver().report([loin]);
    expect(order.at(-1)).toBe('loin');
  });

  it('suit l’ordre du document quand rien ne les départage', () => {
    const queue = createImageQueue({ maxLoading: 1 });
    const elements = frames(3);
    const order: number[] = [];
    const slots = new Map<number, { release: () => void }>();
    for (const i of [2, 0, 1]) {
      const element = elements[i];
      if (!element) throw new Error('cadre manquant');
      slots.set(
        i,
        queue.request(element, () => {
          order.push(i);
        }),
      );
    }
    lastObserver().report(elements);
    // Chaque image servie rend sa place à la suivante.
    for (let n = 0; n < 3; n++) slots.get(order.at(-1) ?? -1)?.release();
    expect(order).toEqual([0, 1, 2]);
  });

  it('une image qui s’éloigne de l’écran avant son tour attend qu’on y revienne', () => {
    const queue = createImageQueue({ maxLoading: 1 });
    const [first, second] = frames(2);
    if (!first || !second) throw new Error('cadres manquants');
    const granted: string[] = [];
    const slot = queue.request(first, () => granted.push('premier'));
    queue.request(second, () => granted.push('second'));
    lastObserver().report([first, second]);
    lastObserver().report([second], false);
    slot.release();
    expect(granted).toEqual(['premier']);
    lastObserver().report([second]);
    expect(granted).toEqual(['premier', 'second']);
  });

  it('une image bloquée prévient sa tuile au bout de 15 s, sans libérer sa place elle-même', () => {
    vi.useFakeTimers();
    const queue = createImageQueue({ maxLoading: 1 });
    const elements = frames(2);
    const granted: number[] = [];
    const stalled: number[] = [];
    const slots = elements.map((element, i) =>
      queue.request(
        element,
        () => granted.push(i),
        () => stalled.push(i),
      ),
    );
    lastObserver().report(elements);
    expect(granted).toEqual([0]);
    vi.advanceTimersByTime(STALL_MS - 1);
    expect(stalled).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(stalled).toEqual([0]);
    // La requête bloquée compte toujours : jamais plus d'images en cours que de places.
    vi.advanceTimersByTime(STALL_MS * 4);
    expect(granted).toEqual([0]);
    expect(stalled).toEqual([0]);
    // La tuile a retiré l'adresse de l'image et rend la place : la suivante passe.
    slots[0]?.release();
    expect(granted).toEqual([0, 1]);
  });

  it('sans rappel de blocage, aucune minuterie ; une image chargée annule la sienne', () => {
    vi.useFakeTimers();
    const queue = createImageQueue({ maxLoading: 2 });
    const elements = frames(2);
    const stalled: number[] = [];
    queue.request(elements[0] as Element, () => undefined);
    const slot = queue.request(
      elements[1] as Element,
      () => undefined,
      () => stalled.push(1),
    );
    lastObserver().report(elements);
    expect(vi.getTimerCount()).toBe(1);
    slot.release();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(STALL_MS);
    expect(stalled).toEqual([]);
  });

  it('quitter la file avant son tour, puis tout vider au démontage', () => {
    vi.useFakeTimers();
    const queue = createImageQueue({ maxLoading: 1 });
    const elements = frames(3);
    const granted: number[] = [];
    const slots = elements.map((element, i) => queue.request(element, () => granted.push(i)));
    const observer = lastObserver();
    observer.report(elements);
    // La deuxième quitte la file : elle n'est plus observée, et la troisième passe avant.
    slots[1]?.release();
    expect(observer.observed.has(elements[1] as Element)).toBe(false);
    slots[0]?.release();
    expect(granted).toEqual([0, 2]);

    queue.dispose();
    expect(observer.disconnected).toBe(true);
    // Plus de minuterie en cours : rien ne se passe ensuite.
    expect(vi.getTimerCount()).toBe(0);
    slots[2]?.release();
    expect(granted).toEqual([0, 2]);

    // La file reste utilisable (mode strict de React) : un nouvel observateur prend le relais.
    const again = frames(1);
    queue.request(again[0] as Element, () => granted.push(9));
    lastObserver().report(again);
    expect(granted).toEqual([0, 2, 9]);
  });

  it('sans IntersectionObserver, toute image est dite proche', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const queue = createImageQueue({ maxLoading: 2 });
    const granted: number[] = [];
    frames(3).forEach((element, i) => queue.request(element, () => granted.push(i)));
    expect(granted).toEqual([0, 1]);
  });
});
