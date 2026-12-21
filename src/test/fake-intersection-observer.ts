import { vi } from 'vitest';

/*
 * Faux IntersectionObserver pour jsdom, qui n'en a pas : le test dit lui-même quels éléments
 * sont visibles ou proches de l'écran.
 */
export class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly observed = new Set<Element>();
  disconnected = false;

  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.instances.push(this);
  }

  observe(element: Element) {
    this.observed.add(element);
  }

  unobserve(element: Element) {
    this.observed.delete(element);
  }

  disconnect() {
    this.observed.clear();
    this.disconnected = true;
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  /** Annonce que ces éléments (observés) sont proches de l'écran, ou ne le sont plus. */
  report(elements: readonly Element[], isIntersecting = true) {
    const entries = elements
      .filter((element) => this.observed.has(element))
      .map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry);
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

/** Installe le faux IntersectionObserver (à défaire avec vi.unstubAllGlobals). */
export function stubIntersectionObserver() {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
}

/** Le faux observateur créé en dernier. */
export function lastObserver(): FakeIntersectionObserver {
  const observer = FakeIntersectionObserver.instances.at(-1);
  if (!observer) throw new Error('aucun IntersectionObserver créé');
  return observer;
}

/** Donne une position à l'écran à un élément (jsdom n'a pas de mise en page). */
export function placeAt(element: Element, top: number, left: number) {
  element.getBoundingClientRect = () =>
    ({
      top,
      left,
      bottom: top + 100,
      right: left + 100,
      width: 100,
      height: 100,
      x: left,
      y: top,
    }) as DOMRect;
}
