import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { TAP_SLOP } from '../../domain/boosters/gestures';
import {
  dragAngle,
  dragSteps,
  ringRotation,
  shortestSteps,
  stepAngle,
  wrapIndex,
} from '../../domain/boosters/carousel';

/*
 * Le carrousel des boosters d'un scellé (maquette « Carrousel ») : les sachets sont posés en
 * cercle, en 3D, avec leur reflet au sol, et tournent autour d'un axe vertical. Celui du milieu,
 * face à soi, est celui qu'on ouvre. On le fait tourner en glissant, avec les flèches de part et
 * d'autre, au clavier (flèches gauche et droite, Début, Fin) ou avec les points dessous.
 * Animations réduites : pas de 3D, le booster du milieu seul, qui change en fondu.
 */

export interface BoosterCarouselProps {
  /** Nombre de boosters. */
  count: number;
  /** Position du carrousel (peut dépasser `count` : on tourne sans à-coup d'un tour à l'autre). */
  position: number;
  onPositionChange: (position: number) => void;
  /** Les boosters déjà ouverts (numéros à partir de 0). */
  opened: ReadonlySet<number>;
  /** Le sachet d'un booster. */
  renderSachet: (index: number) => ReactNode;
  /** Faux quand on réduit les animations : fondus, sans 3D. */
  motion: boolean;
  /** La scène, qui porte les variables d'inclinaison du sachet du milieu. */
  scene: RefObject<HTMLDivElement | null>;
  /** Le pointeur bouge au-dessus de la scène (inclinaison vers la souris). */
  onScenePointerMove?: ((event: PointerEvent<HTMLElement>) => void) | undefined;
  onScenePointerLeave?: (() => void) | undefined;
  /** Vrai pendant une agitation forte : le sachet du milieu tangue. */
  shaking?: boolean | undefined;
  /**
   * Vrai pendant l'ouverture d'un booster : le carrousel ne tourne plus, les autres sachets,
   * les flèches et les points s'effacent (sans changer la mise en page).
   */
  locked?: boolean | undefined;
}

/**
 * Le nom d'un sachet pour les lecteurs d'écran : « Sachet 2 sur 6 », « …, déjà ouvert ». C'est sa
 * place dans le carrousel, à ne pas confondre avec le titre « Booster n sur 6 », qui donne le rang
 * dans l'ordre d'ouverture : le 4e sachet ouvert en premier est le « Booster 1 sur 6 ».
 */
export function boosterLabel(index: number, count: number, opened: boolean): string {
  return `Sachet ${String(index + 1)} sur ${String(count)}${opened ? ', déjà ouvert' : ''}`;
}

export function BoosterCarousel({
  count,
  position,
  onPositionChange,
  opened,
  renderSachet,
  motion,
  scene,
  onScenePointerMove,
  onScenePointerLeave,
  shaking = false,
  locked = false,
}: BoosterCarouselProps) {
  const current = wrapIndex(position, count);
  // Le glissement en cours : point de départ et déplacement horizontal.
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const [dragDx, setDragDx] = useState(0);
  const [dragWidth, setDragWidth] = useState(1);

  const turn = (steps: number) => {
    if (steps !== 0 && !locked) onPositionChange(position + steps);
  };
  const goTo = (index: number) => {
    turn(shortestSteps(current, index, count));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => void> = {
      ArrowRight: () => {
        turn(1);
      },
      ArrowLeft: () => {
        turn(-1);
      },
      Home: () => {
        goTo(0);
      },
      End: () => {
        goTo(count - 1);
      },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || locked) return;
    const sachet = scene.current?.querySelector('[data-actif] .sachet');
    const width = sachet?.getBoundingClientRect().width ?? 0;
    drag.current = { id: event.pointerId, x: event.clientX, width: width > 0 ? width : 200 };
    setDragWidth(drag.current.width);
    try {
      // Le glissement continue même si le doigt sort de la scène.
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Navigateur sans capture du pointeur : le glissement s'arrête au bord, c'est tout.
    }
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    onScenePointerMove?.(event);
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    // Un toucher (petit déplacement) ne fait pas bouger le cercle.
    setDragDx(Math.abs(dx) < TAP_SLOP ? 0 : dx);
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    drag.current = null;
    setDragDx(0);
    turn(dragSteps(event.clientX - start.x, start.width));
  };

  const dragging = dragDx !== 0;
  const rotation =
    ringRotation(position, count) + (motion ? dragAngle(dragDx, dragWidth, count) : 0);
  const classes = ['carrousel', motion ? 'carrousel--3d' : 'carrousel--fondu'];
  if (dragging) classes.push('carrousel--glisse');
  if (shaking) classes.push('carrousel--tangue');
  if (locked) classes.push('carrousel--verrouille');

  return (
    <div className={classes.join(' ')}>
      <div className="carrousel__cadre">
        <div
          ref={scene}
          className="carrousel__scene"
          role="region"
          aria-roledescription="carrousel"
          aria-label="Les boosters du scellé"
          // Le carrousel se tourne au clavier, une fois qu'il a le focus.
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={onScenePointerLeave}
          style={
            {
              '--rotation': `${String(rotation)}deg`,
              '--pas': `${String(stepAngle(count))}deg`,
            } as CSSProperties
          }
        >
          <div className="carrousel__anneau">
            {Array.from({ length: count }, (_, index) => {
              const active = index === current;
              const isOpened = opened.has(index);
              return (
                <div
                  key={index}
                  className={`carrousel__diapo${active ? ' carrousel__diapo--active' : ''}${isOpened ? ' carrousel__diapo--ouvert' : ''}`}
                  style={{ '--i': index } as CSSProperties}
                  role="group"
                  aria-roledescription="booster"
                  aria-label={boosterLabel(index, count, isOpened)}
                  aria-hidden={!active}
                  inert={!active}
                  data-actif={active ? '' : undefined}
                >
                  <div className="carrousel__sachet">{renderSachet(index)}</div>
                  {isOpened && <span className="carrousel__ouvert">Ouvert</span>}
                  <span className="carrousel__reflet" aria-hidden="true">
                    <span className="carrousel__reflet-soudure" />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          inert={locked}
          className="carrousel__fleche carrousel__fleche--avant"
          aria-label="Sachet précédent"
          onClick={() => {
            turn(-1);
          }}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          inert={locked}
          className="carrousel__fleche carrousel__fleche--apres"
          aria-label="Sachet suivant"
          onClick={() => {
            turn(1);
          }}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className="carrousel__points" role="group" aria-label="Choisir un sachet" inert={locked}>
        {Array.from({ length: count }, (_, index) => (
          <button
            key={index}
            type="button"
            className={`carrousel__point${opened.has(index) ? ' carrousel__point--ouvert' : ''}`}
            aria-label={boosterLabel(index, count, opened.has(index))}
            aria-current={index === current ? 'true' : undefined}
            onClick={() => {
              goTo(index);
            }}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
