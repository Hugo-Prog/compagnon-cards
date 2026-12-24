import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
 * Sur ordinateur, chaque illustration garde ses proportions (aucune n'est rognée) : les largeurs
 * diffèrent, la vitesse en pixels par seconde reste la même. Une illustration ne se montre
 * qu'une fois connues les largeurs de celles qui la précèdent, mais n'attend pas plus de
 * `MAX_WAIT_MS` : au-delà, la retardataire garde la place du format courant, où elle se montrera
 * entière si elle arrive, et les autres passent devant.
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
/** Le temps laissé à une illustration pour se charger avant que les suivantes se montrent. */
export const MAX_WAIT_MS = 1500;

export interface ConveyorItem {
  /** L'illustration seule (`art_crop`), telle quelle. */
  image: string;
}

/** L'écart entre deux illustrations de la bande. */
function gapOf(track: HTMLElement): number {
  const gap = Number.parseFloat(getComputedStyle(track).columnGap);
  return Number.isFinite(gap) ? gap : 0;
}

/** La largeur de la première illustration de la bande et de l'écart qui la suit. */
function firstWidth(track: HTMLElement): number {
  const first = track.firstElementChild;
  return first ? first.getBoundingClientRect().width + gapOf(track) : 0;
}

/**
 * La largeur d'une place courante, qui règle la vitesse. Sur téléphone, toutes les illustrations
 * ont la même : celle de la première. Sur ordinateur, chacune a ses proportions (« auto 626 /
 * 457 » dans la feuille de style) : c'est le format courant qui compte, pour que la bande ne
 * change pas d'allure d'une illustration à l'autre.
 */
function placeWidth(track: HTMLElement): number {
  const first = track.firstElementChild;
  if (!first) return 0;
  const ratio = /^auto ([\d.]+) \/ ([\d.]+)$/.exec(getComputedStyle(first).aspectRatio);
  if (!ratio) return firstWidth(track);
  const height = first.getBoundingClientRect().height;
  return (height * Number(ratio[1])) / Number(ratio[2]) + gapOf(track);
}

/**
 * Combien d'illustrations remplissent le bandeau même quand la première finit de sortir. Celles
 * de la page comptent pour leur vraie largeur ; après elles, le format courant.
 */
function placesToFill(track: HTMLElement, width: number, unit: number): number {
  const gap = gapOf(track);
  let count = 1;
  for (let filled = 0; filled < width; count += 1) {
    const real = track.children[count]?.getBoundingClientRect().width ?? 0;
    filled += real > 0 ? real + gap : unit;
  }
  return count;
}

/** Pousse la bande de tant de pixels vers la gauche. */
function push(track: HTMLElement, px: number): void {
  track.style.transform = px > 0 ? `translate3d(${String(-px)}px, 0, 0)` : '';
}

/** Une illustration de la bande, qui prévient si elle tarde à se charger. */
function ConveyorImage({
  place,
  src,
  known,
  late,
  waiting,
  onLoad,
  onLate,
  onBroken,
}: {
  /** Sa position sur le tapis et son adresse : elle change quand l'une des deux change. */
  place: string;
  src: string;
  /** Déjà chargée : sa largeur ne changera plus. */
  known: boolean;
  /** Arrivée trop tard, ou toujours pas : elle garde la place du format courant. */
  late: boolean;
  /** Une illustration d'avant peut encore changer de largeur. */
  waiting: boolean;
  onLoad: (image: HTMLImageElement) => void;
  onLate: (place: string) => void;
  onBroken: () => void;
}) {
  const settled = known || late;
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => {
      onLate(place);
    }, MAX_WAIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [settled, place, onLate]);
  return (
    <img
      src={src}
      alt=""
      data-attente={waiting ? '' : undefined}
      data-tardive={late ? '' : undefined}
      onLoad={(e) => {
        onLoad(e.currentTarget);
      }}
      onError={onBroken}
    />
  );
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
  /** Le temps que la bande met à avancer d'une illustration au format courant (la vitesse). */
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
  // Les illustrations déjà chargées : leur largeur ne changera plus.
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  // Les retardataires, par place sur le tapis : au passage suivant, elles auront leur largeur.
  const [late, setLate] = useState<ReadonlySet<string>>(new Set());
  const onLate = useCallback((place: string) => {
    setLate((known) => new Set([...known, place]));
  }, []);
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

  // Combien de places remplissent le bandeau : à chaque illustration sortie ou chargée (elle
  // prend sa vraie largeur), et au redimensionnement.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const unit = placeWidth(el);
      const width = el.parentElement?.clientWidth ?? 0;
      if (unit > 0 && width > 0) setVisible(placesToFill(el, width, unit));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [head, items.length, loaded]);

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
      // Vitesse constante : une place courante tous les `secondsPerCard`.
      offset.current += (unit / secondsPerCard) * (step / 1000);
      const first = firstWidth(el);
      if (offset.current >= first && leaving.current === 0) {
        // Entièrement sortie : elle laisse sa place à la suivante (voir l'effet sur `head`).
        leaving.current = first;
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

  const places = conveyorWindow(head, visible + PRELOADED, items.length, skipped).flatMap(
    ({ position, index }) => {
      const src = items[index]?.image;
      return src === undefined ? [] : [{ position, src, place: `${String(position)} ${src}` }];
    },
  );
  // Sur ordinateur, une illustration peut changer de largeur en se chargeant et pousser celles
  // d'après : elles ne se montrent qu'après elle, aucune ne saute sous les yeux.
  const firstMissing = places.findIndex(({ src, place }) => !loaded.has(src) && !late.has(place));

  const onLoad = (src: string, place: string, image: HTMLImageElement) => {
    setLoaded((known) => (known.has(src) ? known : new Set([...known, src])));
    // Une retardataire encore hors de vue prend sa vraie largeur : personne ne voit le décalage.
    const edge = track.current?.parentElement?.getBoundingClientRect().right ?? Infinity;
    if (late.has(place) && image.getBoundingClientRect().left >= edge) {
      setLate((known) => new Set([...known].filter((other) => other !== place)));
    }
  };

  return (
    <div ref={track} className="bandeau__piste" aria-hidden="true">
      {places.map(({ position, src, place }, i) => (
        // Clé : la position sur le tapis. Les illustrations déjà posées gardent leur élément
        // (et leur image chargée) quand la première sort ou qu'une suivante casse.
        <ConveyorImage
          key={position}
          place={place}
          src={src}
          known={loaded.has(src)}
          late={late.has(place)}
          waiting={firstMissing >= 0 && i > firstMissing}
          onLoad={(image) => {
            onLoad(src, place, image);
          }}
          onLate={onLate}
          onBroken={() => {
            onBroken(src);
          }}
        />
      ))}
    </div>
  );
}
