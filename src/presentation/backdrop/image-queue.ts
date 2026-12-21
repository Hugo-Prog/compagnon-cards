/*
 * File d'attente des images d'une grille d'illustrations.
 *
 * Une grille demande des dizaines d'images à Scryfall ; derrière certains proxys d'entreprise,
 * trop de connexions à la fois se font couper (net::ERR_CONNECTION_CLOSED) et laissent des
 * tuiles vides. La file ne laisse donc charger que quelques images à la fois (6), dans l'ordre
 * de l'écran : d'abord celles qu'on voit, de haut en bas puis de gauche à droite, puis celles
 * qui en sont proches. Les autres attendent leur tour, sans adresse d'image : le navigateur ne
 * les demande pas encore. Une image qui n'est ni proche ni visible attend qu'on s'en approche.
 *
 * Module de présentation sans React : chaque tuile demande une place pour son cadre, la reçoit
 * par un rappel, puis la rend dès que l'image est chargée ou a échoué.
 */

/** Au plus autant d'images en cours de chargement à la fois. */
export const MAX_LOADING = 6;

/**
 * Une image qui ne répond ni « chargée » ni « échouée » au bout de ce délai est déclarée
 * bloquée : la file prévient sa tuile, qui abandonne l'essai (elle retire l'adresse de l'image,
 * ce qui annule la requête) puis rend sa place. La file ne libère jamais la place d'elle-même :
 * tant que l'image a son adresse, la requête compte parmi les 6, même pendue derrière un proxy.
 */
export const STALL_MS = 15_000;

/** Marge autour de l'écran où une image est dite « proche » : elle se charge en avance. */
const NEAR_MARGIN = '200px 0px';

/** La place d'une image dans la file : à rendre une fois l'image chargée ou échouée. */
export interface ImageSlot {
  /** Rend la place (ou quitte la file si elle attendait encore). Sans effet la seconde fois. */
  release: () => void;
}

export interface ImageQueue {
  /**
   * Demande une place pour l'image affichée dans `element`. `onGrant` est appelé quand c'est
   * son tour : la tuile peut alors donner son adresse à l'image. `onStall`, s'il est donné, est
   * appelé si l'image n'a toujours pas répondu `STALL_MS` après avoir reçu sa place : la tuile
   * doit alors retirer l'adresse de l'image, puis rendre la place (`release`).
   */
  request: (element: Element, onGrant: () => void, onStall?: () => void) => ImageSlot;
  /** Vide la file : plus rien n'attend ni ne se charge. Elle reste utilisable ensuite. */
  dispose: () => void;
}

export interface ImageQueueOptions {
  maxLoading?: number;
  stallMs?: number;
}

interface Ticket {
  element: Element;
  onGrant: () => void;
  onStall?: (() => void) | undefined;
  timer?: ReturnType<typeof setTimeout>;
}

/** La distance d'un rectangle à l'écran : 0 s'il est visible, sinon l'écart en pixels. */
function distanceToViewport(rect: DOMRect): number {
  const height = window.innerHeight;
  if (rect.bottom > 0 && rect.top < height) return 0;
  return rect.top >= height ? rect.top - height : -rect.bottom;
}

/** L'ordre de l'écran : visibles d'abord, puis de haut en bas, de gauche à droite. */
function screenOrder(a: Ticket, b: Ticket): number {
  const ra = a.element.getBoundingClientRect();
  const rb = b.element.getBoundingClientRect();
  return (
    distanceToViewport(ra) - distanceToViewport(rb) ||
    ra.top - rb.top ||
    ra.left - rb.left ||
    // À égalité (ou sans mise en page), l'ordre du document.
    (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
  );
}

export function createImageQueue(options: ImageQueueOptions = {}): ImageQueue {
  const maxLoading = options.maxLoading ?? MAX_LOADING;
  const stallMs = options.stallMs ?? STALL_MS;
  const waiting = new Set<Ticket>();
  const loading = new Set<Ticket>();
  /** Les cadres visibles ou proches de l'écran, d'après l'IntersectionObserver. */
  const near = new Set<Element>();
  let observer: IntersectionObserver | undefined;

  /** Sans IntersectionObserver (vieux navigateur), toute image est dite proche. */
  const canObserve = () => typeof IntersectionObserver !== 'undefined';

  function observe(element: Element) {
    if (!canObserve()) return;
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) near.add(entry.target);
          else near.delete(entry.target);
        }
        pump();
      },
      { rootMargin: NEAR_MARGIN },
    );
    observer.observe(element);
  }

  function unobserve(element: Element) {
    observer?.unobserve(element);
    near.delete(element);
  }

  /** Le prochain ticket à servir, parmi ceux qui attendent près de l'écran. */
  function next(): Ticket | undefined {
    const candidates = [...waiting].filter((t) => !canObserve() || near.has(t.element));
    return candidates.sort(screenOrder)[0];
  }

  /** Donne les places libres aux tickets suivants. */
  function pump() {
    while (loading.size < maxLoading) {
      const ticket = next();
      if (!ticket) return;
      waiting.delete(ticket);
      unobserve(ticket.element);
      loading.add(ticket);
      // Pas de libération ici : seule la tuile, une fois l'adresse retirée, rend la place.
      const { onStall } = ticket;
      if (onStall) ticket.timer = setTimeout(onStall, stallMs);
      ticket.onGrant();
    }
  }

  function free(ticket: Ticket) {
    if (waiting.delete(ticket)) {
      unobserve(ticket.element);
      return;
    }
    if (loading.delete(ticket)) {
      clearTimeout(ticket.timer);
      pump();
    }
  }

  return {
    request(element, onGrant, onStall) {
      const ticket: Ticket = { element, onGrant, onStall };
      waiting.add(ticket);
      observe(element);
      pump();
      return {
        release: () => {
          free(ticket);
        },
      };
    },
    dispose() {
      for (const ticket of loading) clearTimeout(ticket.timer);
      waiting.clear();
      loading.clear();
      near.clear();
      observer?.disconnect();
      observer = undefined;
    },
  };
}
