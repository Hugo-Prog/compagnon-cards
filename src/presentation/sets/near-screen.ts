/*
 * Savoir quand un bloc approche de l'écran, avec un seul IntersectionObserver pour toute la
 * liste : des centaines de blocs s'affichent d'un coup, mais seuls ceux qu'on va voir lisent les
 * cartes de leur extension et demandent leur image.
 */

/** Marge autour de l'écran où un bloc est dit « proche » : son illustration arrive en avance. */
const NEAR_MARGIN = '500px 0px';

let observer: IntersectionObserver | undefined;
const waiting = new Map<Element, () => void>();

/**
 * Appelle `onNear` une fois, dès que l'élément est à l'écran ou proche. Rend la fonction qui
 * cesse d'attendre. Sans IntersectionObserver (vieux navigateur), tout bloc est dit proche.
 */
export function whenNearScreen(element: Element, onNear: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onNear();
    return () => undefined;
  }
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        const call = waiting.get(target);
        stop(target);
        call?.();
      }
    },
    { rootMargin: NEAR_MARGIN },
  );
  waiting.set(element, onNear);
  observer.observe(element);
  return () => {
    stop(element);
  };
}

function stop(element: Element) {
  if (!waiting.delete(element)) return;
  observer?.unobserve(element);
  if (waiting.size > 0) return;
  // Plus personne n'attend : l'observateur est rendu, le prochain écran en créera un autre.
  observer?.disconnect();
  observer = undefined;
}
