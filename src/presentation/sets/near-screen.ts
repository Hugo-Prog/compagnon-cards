/*
 * La lecture des cartes des blocs, seulement près de l'écran et un bloc à la fois. Un seul
 * IntersectionObserver suit toute la liste : des centaines de blocs s'affichent d'un coup, mais
 * seuls ceux qu'on va voir lisent les cartes de leur extension et demandent leur image.
 *
 * L'attente suit l'écran : ceux qui viennent d'y arriver passent devant, et un bloc qui s'en
 * éloigne avant son tour rend sa place (il la reprendra s'il revient). Après un défilement
 * rapide, les blocs à l'écran n'attendent donc pas tous ceux qu'on a passés.
 */

/** Marge autour de l'écran où un bloc est dit « proche » : son illustration arrive en avance. */
const NEAR_MARGIN = '500px 0px';

let observer: IntersectionObserver | undefined;
/** Les blocs qui ont des cartes à lire, près de l'écran ou non. */
const waiting = new Map<Element, () => Promise<void>>();
/** Ceux qui sont près de l'écran, dans l'ordre où ils seront lus. */
let near: Element[] = [];
let reading = false;

/** Lit un bloc à la fois : ses centaines de cartes ne figent pas le défilement. */
async function readNext(): Promise<void> {
  if (reading) return;
  reading = true;
  for (let next = near[0]; next; next = near[0]) {
    const read = waiting.get(next);
    stop(next);
    await read?.().catch(() => undefined);
  }
  reading = false;
}

/**
 * Appelle `read` une fois, quand l'élément est près de l'écran et que son tour vient. Rend la
 * fonction qui y renonce. Sans IntersectionObserver (vieux navigateur), tout bloc est dit proche.
 */
export function readNearScreen(element: Element, read: () => Promise<void>): () => void {
  waiting.set(element, read);
  if (typeof IntersectionObserver === 'undefined') {
    near.push(element);
    void readNext();
  } else {
    observer ??= new IntersectionObserver(
      (entries) => {
        const moved = new Set(entries.map((e) => e.target));
        const arrived = entries.filter((e) => e.isIntersecting).map((e) => e.target);
        near = [...arrived, ...near.filter((e) => !moved.has(e))];
        void readNext();
      },
      { rootMargin: NEAR_MARGIN },
    );
    observer.observe(element);
  }
  return () => {
    stop(element);
  };
}

function stop(element: Element) {
  if (!waiting.delete(element)) return;
  near = near.filter((e) => e !== element);
  observer?.unobserve(element);
  if (waiting.size > 0) return;
  // Plus personne n'attend : l'observateur est rendu, le prochain écran en créera un autre.
  observer?.disconnect();
  observer = undefined;
}
