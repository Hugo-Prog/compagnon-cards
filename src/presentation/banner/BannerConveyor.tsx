import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { conveyorAdvance, conveyorWindow } from '../../domain/sets/banner';

/*
 * Le tapis roulant du bandeau (décision de Hugo, 21 décembre 2026) : les illustrations de la
 * source passent l'une après l'autre, de droite à gauche, à vitesse constante. Dès qu'une
 * illustration est entièrement sortie par la gauche, elle quitte la bande et la suivante de
 * l'ordre (voir `conveyorWindow`, dans le domaine) entre au bout : on finit par toutes les voir.
 * Seules celles visibles et les `PRELOADED` suivantes sont dans la page (donc chargées).
 *
 * L'animation : une boucle `requestAnimationFrame` qui pousse la bande par un `transform` (rien
 * à recalculer pour la mise en page, fluide sur téléphone). Quand la première illustration est
 * sortie, la bande la retire et recule d'autant avant d'être peinte (`useLayoutEffect`) : aucun
 * saut visible. La boucle s'arrête quand l'onglet est caché et au démontage.
 *
 * Une image cassée n'est pas retirée de l'ordre (sa longueur ne change pas) : elle est passée.
 * Les illustrations posées avant elle restent où elles sont ; seules celles d'après avancent
 * d'une place si elle était déjà dans la page.
 */

/** Illustrations préchargées après celles visibles, pour ne jamais montrer de trou. */
export const PRELOADED = 3;
/** Places visibles avant la première mesure (ou sans mise en page, comme dans les tests). */
const DEFAULT_VISIBLE = 4;
/** Un long silence (appareil en veille) ne fait pas bondir la bande : au plus ce pas, en ms. */
const MAX_STEP_MS = 100;

export interface ConveyorItem {
  /** L'illustration seule (`art_crop`), telle quelle. */
  image: string;
}

/** La largeur d'une place : la première illustration de la bande et l'écart qui la suit. */
function placeWidth(track: HTMLElement): number {
  const first = track.firstElementChild;
  if (!first) return 0;
  const gap = Number.parseFloat(getComputedStyle(track).columnGap);
  return first.getBoundingClientRect().width + (Number.isFinite(gap) ? gap : 0);
}

/** Pousse la bande de tant de pixels vers la gauche. */
function push(track: HTMLElement, px: number): void {
  track.style.transform = px > 0 ? `translate3d(${String(-px)}px, 0, 0)` : '';
}

export function BannerConveyor({
  items,
  broken,
  secondsPerCard,
  moving,
  onBroken,
}: {
  /** Les illustrations, dans l'ordre du tapis, cassées comprises (l'ordre reste stable). */
  items: readonly ConveyorItem[];
  /** Les images qui n'ont pas pu se charger : le tapis les passe. */
  broken: ReadonlySet<string>;
  /** Le temps qu'une illustration met à parcourir sa propre largeur (la vitesse choisie). */
  secondsPerCard: number;
  /** Faux quand les animations sont réduites : la bande reste immobile. */
  moving: boolean;
  onBroken: (image: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  // La position, sur le tapis, de la première illustration de la bande (un compteur sans fin).
  const [head, setHead] = useState(0);
  // Les places des illustrations cassées, que le tapis passe.
  const skipped = useMemo(() => {
    const places = new Set<number>();
    items.forEach((item, i) => {
      if (broken.has(item.image)) places.add(i);
    });
    return places;
  }, [items, broken]);
  // Pour la boucle d'animation, qui n'est pas relancée quand une image casse.
  const latest = useRef({ skipped, length: items.length });
  useLayoutEffect(() => {
    latest.current = { skipped, length: items.length };
  }, [skipped, items.length]);
  const [visible, setVisible] = useState(DEFAULT_VISIBLE);
  // De combien de pixels la bande est poussée vers la gauche.
  const offset = useRef(0);
  // La largeur de l'illustration sortie, à reprendre sur le décalage quand elle sera retirée.
  const leaving = useRef(0);

  // L'illustration sortie vient d'être retirée de la page : la bande recule d'autant, avant
  // d'être peinte, et celles qui restent ne bougent pas à l'écran.
  useLayoutEffect(() => {
    const el = track.current;
    if (!el || leaving.current === 0) return;
    offset.current = Math.max(0, offset.current - leaving.current);
    leaving.current = 0;
    push(el, offset.current);
  }, [head]);

  // Combien de places remplissent le bandeau : à chaque illustration sortie, et au
  // redimensionnement.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const unit = placeWidth(el);
      const width = el.parentElement?.clientWidth ?? 0;
      if (unit > 0 && width > 0) setVisible(Math.ceil(width / unit) + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [head, items.length]);

  // La boucle d'animation.
  useEffect(() => {
    const el = track.current;
    if (!el || !moving || items.length === 0 || typeof requestAnimationFrame !== 'function') {
      return;
    }
    let frame = 0;
    let last: number | undefined;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const step = last === undefined ? 0 : Math.min(MAX_STEP_MS, Math.max(0, now - last));
      last = now;
      const unit = placeWidth(el);
      if (unit <= 0) return;
      // Vitesse constante : une place tous les `secondsPerCard`.
      offset.current += (unit / secondsPerCard) * (step / 1000);
      if (offset.current >= unit && leaving.current === 0) {
        // Entièrement sortie : elle laisse sa place à la suivante (voir l'effet sur `head`).
        leaving.current = unit;
        const { skipped: passed, length } = latest.current;
        setHead((h) => conveyorAdvance(h, length, passed));
      }
      push(el, offset.current);
    };
    const start = () => {
      last = undefined;
      frame = requestAnimationFrame(tick);
    };
    // Onglet caché : la boucle s'arrête, et reprend là où elle en était.
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (document.visibilityState !== 'hidden') start();
    };
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [moving, secondsPerCard, items.length]);

  const places = conveyorWindow(head, visible + PRELOADED, items.length, skipped);
  return (
    <div ref={track} className="bandeau__piste" aria-hidden="true">
      {places.map(({ position, index }) => {
        const item = items[index];
        if (!item) return null;
        // Clé : la position sur le tapis. Les illustrations déjà posées gardent leur élément
        // (et leur image chargée) quand la première sort ou qu'une suivante casse.
        return (
          <img
            key={position}
            src={item.image}
            alt=""
            onError={() => {
              onBroken(item.image);
            }}
          />
        );
      })}
    </div>
  );
}
