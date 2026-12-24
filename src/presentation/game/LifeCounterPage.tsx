import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Color } from '../../domain/cards/card';
import {
  change,
  flipCoin,
  formatDelta,
  hasLost,
  lifeSteps,
  newGame,
  rollDie,
  undo,
  winnerOf,
  type CoinSide,
  type Counter,
  type LifeStep,
  type PlayerCount,
} from '../../domain/game/life-counter';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import {
  backdropKey,
  backdropPool,
  drawAnother,
  resolveBackdrop,
  type BackdropPoolKind,
  type CardBackdrop,
} from '../../domain/game/card-backdrop';
import { compareByReleaseDesc, isLimitedSet } from '../../domain/sets/select-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import { unavailableSet } from '../../domain/sets/unavailable-sets';
import { FAN_CONTENT_NOTICE } from '../app/Layout';
import { useCardsStore, useCollectionStore, useSetsStore } from '../app/services';
import { CardSheet } from '../cards/CardSheet';
import { useSetName } from '../app/use-set-name';
import { COLOR_LABELS, ofPlayer } from '../labels';
import { BackdropGallery } from '../backdrop/BackdropGallery';
import { toggleFavoriteCard, useFavorites } from '../backdrop/backdrop-favorites';
import { CropDialog } from '../backdrop/CropDialog';
import type { Size } from '../backdrop/crop-geometry';
import { ImportImage } from '../backdrop/ImportImage';
import { useSetImages, type ImageTarget } from '../backdrop/use-set-images';
import { loadSavedGame, storeSavedGame, type SavedGame, type Side } from './life-game-storage';

const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Combien de changements l'historique de chaque moitié montre : les plus récents. */
const VISIBLE_STEPS = 6;

/** Garde l'écran allumé pendant la partie, si le navigateur le permet. */
function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    const { wakeLock } = navigator;
    let sentinel: WakeLockSentinel | null = null;
    const request = () => {
      wakeLock.request('screen').then(
        (s) => {
          sentinel = s;
        },
        () => undefined,
      );
    };
    // Revenir dans l'appli redemande le verrou, que le navigateur lâche en arrière-plan.
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };
    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release();
    };
  }, []);
}

/**
 * Un toucher compte un point ; un appui long répète le pas tant que le doigt reste posé,
 * pour enlever sept points sans taper sept fois. Le clavier garde le simple clic.
 */
function useRepeatPress(step: () => void) {
  const timer = useRef<number | null>(null);
  const repeated = useRef(false);
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const schedule = (run: () => void, delay: number) => {
    timer.current = window.setTimeout(() => {
      repeated.current = true;
      run();
      schedule(run, 120);
    }, delay);
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      repeated.current = false;
      stop();
      schedule(step, 450);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // Pas de menu contextuel du navigateur pendant un appui long.
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
    },
    onClick: () => {
      // L'appui long a déjà compté ses points : le clic qui le termine ne compte pas.
      if (repeated.current) {
        repeated.current = false;
        return;
      }
      step();
    },
  };
}

function ZoneButton(props: { className: string; label: string; step: () => void; sign: string }) {
  const press = useRepeatPress(props.step);
  return (
    <button type="button" className={props.className} aria-label={props.label} {...press}>
      <span className="partie__signe" aria-hidden="true">
        {props.sign}
      </span>
    </button>
  );
}

/* --- Icônes dessinées à la main, en SVG --- */

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Une pièce vue de biais : sa face et sa tranche. */
function CoinIcon() {
  return (
    <Icon>
      <ellipse cx="12" cy="9" rx="8" ry="4" />
      <path d="M4 9v5c0 2.2 3.6 4 8 4s8-1.8 8-4V9" />
      <path d="M9.5 8.2c.8.5 4.2.5 5 0" />
    </Icon>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [
    [7.5, 7.5],
    [16.5, 16.5],
  ],
  3: [
    [7.5, 7.5],
    [12, 12],
    [16.5, 16.5],
  ],
  4: [
    [7.5, 7.5],
    [16.5, 7.5],
    [7.5, 16.5],
    [16.5, 16.5],
  ],
  5: [
    [7.5, 7.5],
    [16.5, 7.5],
    [12, 12],
    [7.5, 16.5],
    [16.5, 16.5],
  ],
  6: [
    [7.5, 7],
    [16.5, 7],
    [7.5, 12],
    [16.5, 12],
    [7.5, 17],
    [16.5, 17],
  ],
};

/** Une face de dé à six faces. Elle se lit dans les deux sens : rien à retourner. */
function DieFace({ value, className }: { value: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      {(PIPS[value] ?? []).map(([cx, cy]) => (
        <circle key={`${String(cx)}-${String(cy)}`} cx={cx} cy={cy} r="1.7" fill="currentColor" />
      ))}
    </svg>
  );
}

function UndoIcon() {
  return (
    <Icon>
      <path d="M8 5 4 9l4 4" />
      <path d="M4 9h10.5a5 5 0 0 1 0 10H11" />
    </Icon>
  );
}

function QuitIcon() {
  return (
    <Icon>
      <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />
    </Icon>
  );
}

function MenuIcon() {
  return (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  );
}

/* --- Tirages : pièce et dés --- */

type DrawOutcome = { kind: 'piece'; side: CoinSide } | { kind: 'de'; sides: number; value: number };
type Draw = DrawOutcome & { id: number };

function drawText(draw: Draw): string {
  if (draw.kind === 'piece') return draw.side === 'pile' ? 'Pile !' : 'Face !';
  return draw.sides === 6
    ? `Dé : ${String(draw.value)}`
    : `Dé à ${String(draw.sides)} faces : ${String(draw.value)}`;
}

/**
 * Le résultat s'affiche au milieu, entre les deux joueurs. Le texte est écrit deux fois, une fois
 * à l'endroit pour chacun ; la face du dé, elle, se lit des deux côtés.
 */
function DrawResult({ draw, onClose }: { draw: Draw; onClose: () => void }) {
  const text =
    draw.kind === 'piece' ? (draw.side === 'pile' ? 'Pile' : 'Face') : String(draw.value);
  const d6 = draw.kind === 'de' && draw.sides === 6;
  return (
    <button
      type="button"
      className={`partie__resultat partie__resultat--${d6 ? 'de' : 'piece'}`}
      aria-label={`${drawText(draw)} Fermer`}
      onClick={onClose}
    >
      {d6 ? (
        <DieFace value={draw.value} className="partie__face" />
      ) : (
        <>
          <span className="partie__resultat-haut" aria-hidden="true">
            {text}
          </span>
          <span className="partie__resultat-bas" aria-hidden="true">
            {text}
          </span>
        </>
      )}
    </button>
  );
}

/**
 * Le nom d'une extension absente de la liste : celui d'une extension que l'appli ne propose pas
 * (« The List », gardée par une partie enregistrée avant), sinon son code.
 */
function setLabel(code: string): string {
  return unavailableSet(code)?.name ?? code.toUpperCase();
}

/**
 * Les extensions proposées pour un joueur : d'abord celles de tes lots, puis toutes celles qui
 * se jouent en limité, de la plus récente à la plus ancienne.
 */
function SetOptions(props: {
  sets: readonly SetInfo[];
  pools: readonly { set: string; extraSets: readonly string[] }[];
  current: string | null;
}) {
  const owned = new Set(props.pools.map((p) => p.set));
  const sorted = [...props.sets].sort(compareByReleaseDesc);
  const mine = sorted.filter((x) => owned.has(x.code));
  const others = sorted.filter(
    (x) => !owned.has(x.code) && (isLimitedSet(x) || x.code === props.current),
  );
  const known = props.current === null || props.sets.some((x) => x.code === props.current);
  return (
    <>
      {!known && props.current && (
        <option value={props.current}>
          {unavailableSet(props.current)
            ? `${setLabel(props.current)} (non proposée)`
            : setLabel(props.current)}
        </option>
      )}
      {mine.length > 0 && (
        <optgroup label="Tes extensions">
          {mine.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </optgroup>
      )}
      {others.length > 0 && (
        <optgroup label="Toutes les extensions">
          {others.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

/* --- Le fond d'un joueur, vu du menu --- */

/** Le fond d'un joueur tel qu'il est calculé : la carte, son tirage, son extension chargée. */
interface SideBackdrop {
  backdrop: CardBackdrop | undefined;
  /** D'où viendrait une carte tirée au hasard ; indéfini tant que les cartes ne sont pas là. */
  pool: BackdropPoolKind | undefined;
  loaded: { info: SetInfo; cards: Card[] } | null;
  /** Le message du chargement des cartes quand il a échoué (hors ligne, par exemple). */
  error: string | null;
}

const NO_BACKDROP: SideBackdrop = {
  backdrop: undefined,
  pool: undefined,
  loaded: null,
  error: null,
};

/** Pas de favorites : une seule liste vide, pour ne pas défaire les calculs mémorisés. */
const NO_FAVORITES: readonly string[] = [];

/** La vignette d'une carte dans le menu : la carte entière, en petit format (jamais rognée). */
function CardThumb({ card }: { card: Card | undefined }) {
  const src = card && frontImages(card)?.small;
  return (
    <span className="partie__miniature" aria-hidden="true">
      {src && <img src={src} alt="" width={146} height={204} />}
    </span>
  );
}

/** D'où vient le fond d'un joueur, en une ligne. */
function modeText(side: Side, resolved: SideBackdrop, favoriteCount: number): string {
  // Une extension que l'appli ne propose pas : réessayer ne changerait rien, on en change.
  if (resolved.error && side.set && unavailableSet(side.set)) {
    return `${resolved.error} Choisis une autre extension, ou la couleur seule.`;
  }
  if (resolved.error) return resolved.error;
  const shown = resolved.backdrop && backdropKey(resolved.backdrop.card);
  if (side.chosen && shown === side.card) {
    return 'Choisie dans la galerie : elle reste d’une partie à l’autre.';
  }
  switch (resolved.pool) {
    case 'favorites':
      return `Au hasard parmi ${favoriteCount > 1 ? `tes ${String(favoriteCount)} favorites` : 'ta favorite'} : les mêmes étoiles que le bandeau de l’extension.`;
    case 'emblematic':
      return side.source === 'favorites'
        ? 'Aucune favorite encore (étoile une carte) : au hasard parmi les cartes marquantes.'
        : 'Au hasard parmi les cartes marquantes (rares, mythiques, légendaires, sans bordure ou pleine image)';
    case 'all':
      return side.source === 'favorites'
        ? 'Aucune favorite encore (étoile une carte) : au hasard parmi toutes les cartes.'
        : 'Au hasard parmi toutes les cartes';
    default:
      return 'Cartes en chargement…';
  }
}

/** Les façons de choisir le fond d'un joueur, en pastilles. */
const SOURCE_PILLS: readonly { source: Side['source'] | 'chosen'; label: string }[] = [
  { source: 'favorites', label: '★ Favorites' },
  { source: 'emblematic', label: 'Marquantes' },
  { source: 'all', label: 'Toutes' },
  { source: 'chosen', label: 'Choisie' },
];

/**
 * L'en-tête d'une vue du menu : retour (sauf à l'accueil), titre qui prend le focus à
 * l'ouverture de la vue, et fermer.
 */
function MenuHeader(props: {
  title: ReactNode;
  back?: { label: string; onClick: () => void } | undefined;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="partie__menu-tete">
      {props.back && (
        <button
          type="button"
          className="partie__menu-retour"
          aria-label={props.back.label}
          onClick={props.back.onClick}
        >
          <span aria-hidden="true">‹</span>
        </button>
      )}
      <h2 ref={heading} tabIndex={-1} className="partie__menu-titre">
        {/* Un titre en texte seul passe dans une boîte : sinon, élément de grille anonyme, il
            ne recevrait pas les points de suspension d'un nom trop long. */}
        {typeof props.title === 'string' ? (
          <span className="partie__menu-titre-texte">{props.title}</span>
        ) : (
          props.title
        )}
      </h2>
      <button
        type="button"
        className="partie__fermer"
        aria-label="Fermer le menu"
        onClick={props.onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

/** Vrai quand le menu se range en colonne, à côté de la partie (paysage assez large). */
const COLUMN_MENU = '(min-aspect-ratio: 4/3) and (min-width: 34rem)';

/** Abonnement aux changements d'orientation ou de taille (fonction stable : un seul abonnement). */
function subscribeColumnMenu(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(COLUMN_MENU);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

function columnMenuSnapshot(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(COLUMN_MENU).matches;
}

function useColumnMenu(): boolean {
  return useSyncExternalStore(subscribeColumnMenu, columnMenuSnapshot);
}

/* --- Une moitié de l'écran --- */

interface PlayerHalfProps {
  side: Side;
  count: PlayerCount;
  steps: LifeStep[];
  top: boolean;
  showPoison: boolean;
  onChange: (counter: Counter, delta: number) => void;
  /** Présent quand ce joueur a perdu la manche et qu'un autre l'a gagnée. */
  onNextRound: (() => void) | undefined;
  /** L'image choisie sur l'appareil pour l'extension de ce joueur, s'il y en a une. */
  image: string | undefined;
  /** Ce que les cartes de son extension apportent : une illustration, ou une carte vedette. */
  backdrop: CardBackdrop | undefined;
  /** Montre en grand la carte du fond. */
  onShowCard: (card: Card) => void;
  /** Vrai quand le menu recouvre cette moitié : elle ne réagit plus aux touchers. */
  covered: boolean;
}

function PlayerHalf({
  side,
  count,
  steps,
  top,
  showPoison,
  onChange,
  onNextRound,
  image,
  backdrop,
  onShowCard,
  covered,
}: PlayerHalfProps) {
  const lost = hasLost(count);
  const shown = steps.slice(-VISIBLE_STEPS);
  const firstShown = steps.length - shown.length;
  // Une illustration qui ne se charge pas (hors ligne, jamais vue) : on revient à la couleur, et
  // son crédit disparaît avec elle.
  const [broken, setBroken] = useState<string | null>(null);
  // Le fond, par ordre de préférence : l'image choisie sur l'appareil, la carte de son
  // extension (illustration ou carte entière), ou la couleur seule.
  const art =
    !image && backdrop?.kind === 'illustration' && backdrop.image !== broken ? backdrop : undefined;
  const featured = !image && backdrop?.kind === 'vedette' ? backdrop : undefined;
  const fond = image ? 'image' : art ? 'illustration' : undefined;
  const classes = ['partie__joueur'];
  if (top) classes.push('partie__joueur--face');
  if (fond) classes.push('partie__joueur--illustre');
  if (fond === 'illustration') classes.push('partie__joueur--carte');
  if (featured) classes.push('partie__joueur--vedette');
  const glow = featured?.card.colors[0];
  return (
    <section
      className={classes.join(' ')}
      style={
        {
          '--couleur-joueur': `var(--mana-${side.color})`,
          '--couleur-vedette': glow ? `var(--mana-${glow})` : 'var(--or)',
        } as React.CSSProperties
      }
      aria-label={side.name}
      data-fond={fond}
      inert={covered}
    >
      {fond && (
        <div
          className={`partie__illustration${fond === 'illustration' ? ' partie__illustration--carte' : ''}`}
          aria-hidden="true"
        >
          {image ? (
            <img src={image} alt="" />
          ) : art ? (
            // L'illustration seule d'une carte, telle quelle : le dégradé est posé par-dessus.
            <img
              src={art.image}
              alt=""
              onError={() => {
                setBroken(art.image);
              }}
            />
          ) : null}
        </div>
      )}
      {/* Deux grandes zones : la moitié haute ajoute un point, la basse en retire un. */}
      <ZoneButton
        className="partie__zone partie__zone--plus"
        label={`Ajouter un point de vie : ${side.name}`}
        sign="+"
        step={() => {
          onChange('life', 1);
        }}
      />
      <ZoneButton
        className="partie__zone partie__zone--moins"
        label={`Retirer un point de vie : ${side.name}`}
        sign="−"
        step={() => {
          onChange('life', -1);
        }}
      />

      {/* La carte vedette : la carte entière, intacte, posée sur sa moitié. Un toucher l'agrandit. */}
      {featured && (
        <button
          type="button"
          className="partie__vedette"
          aria-label={`Voir la carte : ${displayName(featured.card)}`}
          onClick={() => {
            onShowCard(featured.card);
          }}
        >
          <img src={featured.image} alt="" />
        </button>
      )}

      {shown.length > 0 && (
        <ol className="partie__suivi" aria-label={`Derniers changements ${ofPlayer(side.name)}`}>
          {shown.map((s, i) => (
            <li key={firstShown + i}>
              <s>{s.before}</s>{' '}
              <span className={`partie__delta partie__delta--${s.delta < 0 ? 'moins' : 'plus'}`}>
                {formatDelta(s.delta)}
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="partie__centre">
        <p className="partie__vie" aria-live="polite">
          <span className="visually-hidden">{side.name} : </span>
          <span className="partie__chiffre">{count.life}</span>
          <span className="visually-hidden"> points de vie</span>
        </p>
        {lost && <p className="partie__perdu">a perdu</p>}
        {lost && onNextRound && (
          <button type="button" onClick={onNextRound}>
            Manche suivante
          </button>
        )}
        {showPoison && (
          <div className="partie__poison">
            <button
              type="button"
              aria-label={`Retirer un marqueur poison : ${side.name}`}
              onClick={() => {
                onChange('poison', -1);
              }}
            >
              −
            </button>
            <span aria-live="polite">Poison {count.poison}</span>
            <button
              type="button"
              aria-label={`Ajouter un marqueur poison : ${side.name}`}
              onClick={() => {
                onChange('poison', 1);
              }}
            >
              +
            </button>
          </div>
        )}
      </div>

      {/* Le pied de la moitié : le nom au milieu, le crédit de l'illustration à droite. */}
      <div className="partie__pied">
        <p className="partie__nom" aria-hidden="true">
          {side.name}
        </p>
        {art && (
          <button
            type="button"
            className="partie__credit"
            aria-label={`Voir la carte : ${displayName(art.card)}. ${art.credit}`}
            onClick={() => {
              onShowCard(art.card);
            }}
          >
            <strong>{displayName(art.card)}</strong> · {art.credit}
          </button>
        )}
      </div>
    </section>
  );
}

/** L'extension d'un joueur, pour son image importée : son code. */
function imageTargetOf(side: Side): ImageTarget | null {
  return side.set ? { code: side.set } : null;
}
const isTarget = (t: ImageTarget | null): t is ImageTarget => t !== null;

/** La vue du menu : l'accueil, les réglages d'un joueur, ou la galerie de ses illustrations. */
type MenuView = { page: 'accueil' } | { page: 'cote' | 'galerie'; player: number };

/**
 * Compteur de points de vie pour une partie réelle : l'écran est coupé en deux, la moitié du
 * haut retournée pour l'adversaire assis en face. Chaque moitié : un très grand total, le nom du
 * joueur sur son bord, l'historique de ses changements, + et − sur le côté. Pile ou face et dé
 * au milieu ; Annuler et Menu dans un bandeau discret en bas.
 */
export function LifeCounterPage() {
  const [saved, setSaved] = useState<SavedGame>(loadSavedGame);
  const [menu, setMenu] = useState<MenuView | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const columnMenu = useColumnMenu();
  const [confirmReset, setConfirmReset] = useState(false);
  // Confirmation de « Nouvelle partie » : le focus va à « Non », puis revient au bouton.
  const confirmNo = useRef<HTMLButtonElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const backToReset = useRef(false);
  useEffect(() => {
    if (confirmReset) confirmNo.current?.focus();
    else if (backToReset.current) resetButton.current?.focus();
    backToReset.current = false;
  }, [confirmReset]);
  const [draw, setDraw] = useState<Draw | null>(null);
  const drawCount = useRef(0);
  // Les images importées des extensions des deux joueurs.
  const backgrounds = useSetImages(saved.sides.map(imageTargetOf).filter(isTarget));
  const pageRef = useRef<HTMLDivElement>(null);
  // L'image en cours de recadrage, avec son adresse locale, libérée en refermant.
  const [cropping, setCropping] = useState<{
    file: File;
    url: string;
    target: ImageTarget;
    setName: string;
    half: Size;
  } | null>(null);
  const openCrop = (target: ImageTarget, setName: string, file: File) => {
    if (!backgrounds.canCrop) {
      void backgrounds.save(target, setName, file);
      return;
    }
    // Les proportions d'une moitié menu fermé : toute la largeur de la partie (en paysage, la
    // colonne du menu la rétrécit) et la hauteur d'une moitié.
    const page = pageRef.current?.getBoundingClientRect();
    const rect = pageRef.current?.querySelector('.partie__joueur')?.getBoundingClientRect();
    const half =
      page && rect && page.width > 0 && rect.height > 0
        ? { width: page.width, height: rect.height }
        : { width: window.innerWidth || 400, height: (window.innerHeight || 800) / 2 };
    setCropping({ file, url: URL.createObjectURL(file), target, setName, half });
  };
  const closeCrop = () => {
    if (cropping) URL.revokeObjectURL(cropping.url);
    setCropping(null);
  };
  useWakeLock();
  // Lancée depuis un deck (?extension=spm), la partie prend le fond de son extension.
  const [params] = useSearchParams();
  const extensionName = useSetName(params.get('extension')?.toLowerCase() ?? undefined);
  // Lancée depuis un deck, la partie donne au joueur du bas l'extension de ce deck. Une fois par
  // extension : le menu reste libre. Même extension qu'avant : sa carte reste.
  const [appliedFor, setAppliedFor] = useState<string | undefined>(undefined);
  const launchedSet = params.get('extension')?.toLowerCase();
  if (extensionName !== undefined && launchedSet && extensionName !== appliedFor) {
    setAppliedFor(extensionName);
    setSaved((s) => ({
      ...s,
      sides: s.sides.map((side, i) =>
        i !== 0 || side.set === launchedSet
          ? side
          : { ...side, set: launchedSet, seed: Math.random(), card: null, chosen: false },
      ),
    }));
  }
  useEffect(() => {
    storeSavedGame(saved);
  }, [saved]);

  const { game, sides, showPoison, wins } = saved;

  // Les extensions (pour le menu) et les cartes de celles des joueurs (pour leur fond).
  const sets = useSetsStore((st) => st.sets);
  const setsStatus = useSetsStore((st) => st.status);
  const loadSets = useSetsStore((st) => st.load);
  const pools = useCollectionStore((st) => st.pools);
  const poolsStatus = useCollectionStore((st) => st.status);
  const loadPools = useCollectionStore((st) => st.load);
  const cardsBySet = useCardsStore((st) => st.bySet);
  const loadCards = useCardsStore((st) => st.load);
  const sideSetsKey = sides.flatMap((side) => (side.set ? [side.set] : [])).join(',');
  useEffect(() => {
    if (setsStatus === 'idle') void loadSets();
  }, [setsStatus, loadSets]);
  useEffect(() => {
    if (poolsStatus === 'idle') void loadPools();
  }, [poolsStatus, loadPools]);
  useEffect(() => {
    for (const code of sideSetsKey.split(',')) if (code) void loadCards(code);
  }, [sideSetsKey, loadCards]);
  const [shownCard, setShownCard] = useState<Card | null>(null);
  // Cartes favorites par extension, partagées avec le bandeau de l'extension.
  const favorites = useFavorites();

  // Les deux fonds, calculés une fois par changement (pas à chaque point de vie, ni pendant un
  // appui long). Deux joueurs de la même extension n'ont pas la même carte, quand c'est possible.
  const resolved = useMemo((): SideBackdrop[] => {
    const resolveFor = (side: Side | undefined, avoid: string | undefined): SideBackdrop => {
      const info = side?.set ? sets.find((x) => x.code === side.set) : undefined;
      const entry = side?.set ? cardsBySet[side.set] : undefined;
      if (entry?.status === 'error') {
        return { ...NO_BACKDROP, error: entry.errorMessage ?? 'Cartes indisponibles.' };
      }
      // Sans le nom de l'extension, on ne sait pas si elle est Universes Beyond : rien.
      if (!side || !info || entry?.status !== 'ready') return NO_BACKDROP;
      const set = { code: info.code, name: info.name };
      const result = resolveBackdrop(entry.cards, set, {
        seed: side.seed,
        card: side.card,
        favorites: favorites[set.code],
        prefer: side.source,
        avoid,
      });
      return { ...result, loaded: { info, cards: entry.cards }, error: null };
    };
    const [s0, s1] = sides;
    const sameSet = s0?.set != null && s0.set === s1?.set;
    const r0 = resolveFor(s0, sameSet ? (s1.card ?? undefined) : undefined);
    const key0 = r0.backdrop && backdropKey(r0.backdrop.card);
    const r1 = resolveFor(s1, sameSet ? key0 : undefined);
    return [r0, r1];
  }, [sides, sets, cardsBySet, favorites]);
  const displayedKey = (index: number) => {
    const card = resolved[index]?.backdrop?.card;
    return card && backdropKey(card);
  };

  const update = (next: Partial<SavedGame>) => {
    setSaved((s) => ({ ...s, ...next }));
  };
  const updateSide = (index: number, next: Partial<Side>) => {
    setSaved((s) => ({
      ...s,
      sides: s.sides.map((side, j) => (j === index ? { ...side, ...next } : side)),
    }));
  };
  /** Vrai si le joueur montre bien la carte qu'il a choisie (elle peut avoir disparu). */
  const keepsChosen = (index: number) => {
    const side = sides[index];
    return side?.chosen === true && side.card !== null && displayedKey(index) === side.card;
  };
  /**
   * Retient la carte affichée de l'autre joueur, s'il tire au hasard dans la même extension :
   * sans cela, quand ce joueur-ci change de carte, celle de l'autre peut changer sous ses yeux
   * (les deux tirages s'évitent).
   */
  const withOtherKept = (next: Side[], index: number): Side[] => {
    const side = next[index];
    const other = next[1 - index];
    const shown = displayedKey(1 - index);
    if (!side || !other || other.set !== sides[index]?.set || other.card !== null || !shown) {
      return next;
    }
    return next.map((s, j) => (j === 1 - index ? { ...other, card: shown } : s));
  };
  /** Change les réglages d'un joueur sans faire changer le fond de l'autre. */
  const updateSideKeepingOther = (index: number, change: Partial<Side>) => {
    const next = sides.map((side, j) => (j === index ? { ...side, ...change } : side));
    update({ sides: withOtherKept(next, index) });
  };
  /**
   * Une autre carte pour les joueurs dont le fond est tiré au hasard, jamais la carte qu'ils
   * avaient, ni celle de l'autre joueur quand c'est possible. Une carte choisie dans la galerie
   * reste, sauf si on redemande le hasard (`release`) : le joueur repasse alors au tirage. Une
   * carte choisie qui n'est plus dans l'extension ne bloque pas le tirage.
   */
  const redrawn = (indexes: readonly number[], release = false): Side[] => {
    let next = [...sides];
    if (indexes.length === 1 && indexes[0] !== undefined) next = withOtherKept(next, indexes[0]);
    indexes.forEach((i) => {
      const side = next[i];
      if (!side || (keepsChosen(i) && !release)) return;
      const loaded = resolved[i]?.loaded;
      if (!loaded) {
        next[i] = { ...side, card: null, chosen: false, seed: Math.random() };
        return;
      }
      const other = next[1 - i];
      // La carte que l'autre joueur montre vraiment (pas une carte choisie disparue).
      const otherKey = other?.set === side.set ? displayedKey(1 - i) : undefined;
      const pool = backdropPool(
        loaded.cards,
        loaded.info.code,
        favorites[loaded.info.code],
        side.source,
      );
      const exclude = [displayedKey(i), otherKey].filter((k): k is string => k !== undefined);
      const card = drawAnother(pool.cards, exclude, Math.random);
      next[i] = card
        ? { ...side, card: backdropKey(card), chosen: false }
        : { ...side, card: null, chosen: false, seed: Math.random() };
    });
    return next;
  };
  /**
   * L'étoile d'une carte. Avant tout, chaque joueur de cette extension dont le fond est tiré au
   * hasard garde sa carte affichée : sinon le tirage change sous ses yeux. Les favorites valent
   * pour le tirage suivant.
   */
  const toggleBackdropFavorite = (setCode: string, key: string) => {
    sides.forEach((side, j) => {
      const shown = displayedKey(j);
      if (side.set === setCode && side.card === null && shown) updateSide(j, { card: shown });
    });
    toggleFavoriteCard(setCode, key);
  };
  const apply = (player: number, counter: Counter, delta: number) => {
    setSaved((s) => ({ ...s, game: change(s.game, player, counter, delta) }));
  };
  const newDraw = (outcome: DrawOutcome) => {
    drawCount.current += 1;
    // Un identifiant neuf rejoue l'animation, même si le résultat est le même.
    setDraw({ ...outcome, id: drawCount.current });
  };
  const last = game.history[game.history.length - 1];
  const winner = winnerOf(game);
  const nextRound = () => {
    if (winner === null) return;
    update({
      game: newGame(),
      wins: wins.map((w, i) => (i === winner ? w + 1 : w)),
      sides: redrawn([0, 1]),
    });
    setDraw(null);
  };

  // Le menu, et la moitié qu'il recouvre : jamais celle du joueur qu'on règle.
  const closeMenu = () => {
    setMenu(null);
    setConfirmReset(false);
    menuButton.current?.focus();
  };
  const menuPlace = menu && menu.page !== 'accueil' && menu.player === 1 ? 'bas' : 'haut';
  const coveredPlayer = menu && !columnMenu ? (menuPlace === 'haut' ? 1 : 0) : null;
  // Échap revient d'une vue en arrière, puis ferme le menu (pas quand une fiche ou le recadrage
  // est ouvert par-dessus : ils ont leur propre Échap).
  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Échap déjà traité par une fenêtre ouverte par-dessus (recadrage, fiche d'une carte) :
      // elle se ferme seule, le menu ne recule pas. La garde sur l'état ne suffit pas : React
      // peut avoir déjà refermé la fenêtre et réabonné cet écouteur pour la même frappe.
      if (e.key !== 'Escape' || e.defaultPrevented || shownCard || cropping) return;
      if (e.target instanceof Element && e.target.closest('[aria-modal="true"]')) return;
      if (menu.page === 'galerie') setMenu({ page: 'cote', player: menu.player });
      else if (menu.page === 'cote') setMenu({ page: 'accueil' });
      else {
        setMenu(null);
        setConfirmReset(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menu, shownCard, cropping]);

  const half = (player: number) => {
    const count = game.players[player];
    const side = sides[player];
    if (!count || !side) return null;
    return (
      <PlayerHalf
        key={player}
        side={side}
        count={count}
        steps={lifeSteps(game, player)}
        top={player === 1}
        showPoison={showPoison}
        onChange={(counter, delta) => {
          apply(player, counter, delta);
        }}
        onNextRound={winner !== null && winner !== player ? nextRound : undefined}
        image={backgrounds.imageOf(imageTargetOf(side))}
        backdrop={resolved[player]?.backdrop}
        onShowCard={setShownCard}
        covered={coveredPlayer === player}
      />
    );
  };

  /** La ligne d'un joueur à l'accueil du menu : sa vignette, son extension, son fond. */
  const sideLine = (side: Side, i: number) => {
    const r = resolved[i] ?? NO_BACKDROP;
    const image = backgrounds.imageOf(imageTargetOf(side));
    const setName = side.set ? (r.loaded?.info.name ?? setLabel(side.set)) : 'Couleur seule';
    const fondText = image
      ? 'Ton image'
      : r.backdrop
        ? displayName(r.backdrop.card)
        : r.error
          ? side.set && unavailableSet(side.set)
            ? 'Extension non proposée'
            : 'Cartes indisponibles'
          : side.set
            ? 'Cartes en chargement…'
            : 'Couleur seule';
    return (
      <li key={i}>
        <button
          type="button"
          className="partie__ligne"
          style={{ '--couleur-joueur': `var(--mana-${side.color})` } as React.CSSProperties}
          aria-label={`Réglages ${ofPlayer(side.name)}`}
          aria-describedby={`partie-ligne-${String(i)}`}
          onClick={() => {
            setMenu({ page: 'cote', player: i });
          }}
        >
          <CardThumb card={image ? undefined : r.backdrop?.card} />
          {/* Le résumé (extension, fond) est lu après le nom du bouton. */}
          <span className="partie__ligne-texte" id={`partie-ligne-${String(i)}`}>
            <strong>{side.name}</strong>
            <small>{setName}</small>
            {side.set && <small>Fond : {fondText}</small>}
          </span>
          <span className="partie__ligne-chevron" aria-hidden="true">
            ›
          </span>
        </button>
      </li>
    );
  };

  /** Les réglages d'un joueur : son extension, son fond, son image, son nom, sa couleur. */
  const sideSettings = (i: number) => {
    const side = sides[i];
    if (!side) return null;
    const r = resolved[i] ?? NO_BACKDROP;
    const card = r.backdrop?.card;
    const key = card && backdropKey(card);
    const code = r.loaded?.info.code;
    const favoriteList = code ? (favorites[code] ?? NO_FAVORITES) : NO_FAVORITES;
    const favorite = key !== undefined && favoriteList.includes(key);
    const target = imageTargetOf(side);
    const imageActive = backgrounds.imageOf(target) !== undefined;
    const blocked = !r.loaded || imageActive;
    return (
      <>
        <MenuHeader
          title={side.name.trim() || (i === 0 ? 'Joueur du bas' : 'Joueur du haut')}
          back={{
            label: 'Retour au menu de la partie',
            onClick: () => {
              setMenu({ page: 'accueil' });
            },
          }}
          onClose={closeMenu}
        />
        <div className="partie__menu-corps">
          <div className="partie__champs">
            <label className="partie__champ">
              <span>Nom</span>
              <input
                type="text"
                value={side.name}
                maxLength={20}
                onChange={(e) => {
                  updateSide(i, { name: e.target.value });
                }}
              />
            </label>
            <label className="partie__champ">
              <span>Extension de son deck</span>
              <select
                value={side.set ?? ''}
                onChange={(e) => {
                  const setCode = e.target.value || null;
                  updateSideKeepingOther(i, {
                    set: setCode,
                    seed: Math.random(),
                    card: null,
                    chosen: false,
                  });
                }}
              >
                <option value="">Aucune : la couleur seule</option>
                <SetOptions sets={sets} pools={pools} current={side.set} />
              </select>
            </label>
          </div>
          <span
            className="partie__couleurs"
            role="group"
            aria-label={`Couleur ${ofPlayer(side.name)}`}
          >
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`color-dot color-dot--${c} partie__couleur`}
                aria-label={COLOR_LABELS[c]}
                aria-pressed={side.color === c}
                onClick={() => {
                  updateSide(i, { color: c });
                }}
              />
            ))}
          </span>
          <h3 className="partie__sous-titre">Fond de la partie</h3>

          {side.set && (
            <div
              className="partie__sources"
              role="group"
              aria-label={`Fond de la partie ${ofPlayer(side.name)}`}
            >
              {SOURCE_PILLS.map((pill) => {
                const active =
                  pill.source === 'chosen'
                    ? side.chosen
                    : !side.chosen && side.source === pill.source;
                return (
                  <button
                    key={pill.source}
                    type="button"
                    className="partie__source"
                    aria-pressed={active}
                    disabled={blocked}
                    onClick={() => {
                      if (pill.source === 'chosen') {
                        setMenu({ page: 'galerie', player: i });
                        return;
                      }
                      updateSideKeepingOther(i, {
                        source: pill.source,
                        card: null,
                        chosen: false,
                        seed: Math.random(),
                      });
                    }}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          )}

          {side.set && (
            <section className="partie__fond-bloc" aria-label={`Fond ${ofPlayer(side.name)}`}>
              <button
                type="button"
                className="partie__apercu"
                disabled={blocked}
                aria-label={`Choisir l’illustration ${ofPlayer(side.name)}`}
                onClick={() => {
                  setMenu({ page: 'galerie', player: i });
                }}
              >
                <CardThumb card={card} />
              </button>
              <p className="partie__apercu-texte">
                <strong>{card ? displayName(card) : 'Aucune illustration'}</strong>
                {card?.artist && <small>Illustration : {card.artist}</small>}
                <small>
                  {imageActive
                    ? 'Ton image passe avant les illustrations des cartes : retire-la pour revenir aux cartes.'
                    : modeText(side, r, favoriteList.length)}
                </small>
              </p>
              <div className="partie__apercu-actions">
                {/* Pas pour une extension que l'appli ne propose pas : rien ne se chargerait. */}
                {r.error && !unavailableSet(side.set) && (
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => {
                      if (side.set) void loadCards(side.set);
                    }}
                  >
                    Réessayer
                  </button>
                )}
                <button
                  type="button"
                  className="button-secondary"
                  disabled={blocked}
                  aria-label={`Illustration au hasard ${ofPlayer(side.name)}`}
                  onClick={() => {
                    setSaved((s) => ({ ...s, sides: redrawn([i], true) }));
                  }}
                >
                  Une autre
                </button>
                <button
                  type="button"
                  className="partie__etoile"
                  disabled={blocked || !key || !code}
                  aria-pressed={favorite}
                  aria-label={card ? `Favorite : ${displayName(card)}` : 'Favorite'}
                  onClick={() => {
                    if (key && code) toggleBackdropFavorite(code, key);
                  }}
                >
                  <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
                </button>
              </div>
              {/* Une autre carte tirée (« Au hasard ») est annoncée aux lecteurs d'écran. */}
              <p className="visually-hidden" role="status">
                {card && !imageActive ? `Fond ${ofPlayer(side.name)} : ${displayName(card)}.` : ''}
              </p>
            </section>
          )}

          {target && (
            <ImportImage
              setName={r.loaded?.info.name ?? setLabel(target.code)}
              use="Fond des parties"
              hasImage={imageActive}
              onChoose={(file) => {
                openCrop(target, r.loaded?.info.name ?? setLabel(target.code), file);
              }}
              onReset={() => {
                void backgrounds.reset(target);
              }}
            />
          )}

          <p className="partie__fond-message" role="status">
            {backgrounds.message}
          </p>
        </div>
      </>
    );
  };

  const homeView = () => (
    <>
      <MenuHeader title="Partie" onClose={closeMenu} />
      <div className="partie__menu-corps">
        <div className="partie__actions">
          {confirmReset ? (
            <div
              className="partie__confirmation"
              role="group"
              aria-labelledby="partie-confirmation"
            >
              <span id="partie-confirmation">
                Tout reprendre à zéro : 20 points de vie, aucune manche gagnée ?
              </span>
              <button
                type="button"
                onClick={() => {
                  update({ game: newGame(), wins: [0, 0], sides: redrawn([0, 1]) });
                  backToReset.current = true;
                  setConfirmReset(false);
                  setDraw(null);
                }}
              >
                Oui, nouvelle partie
              </button>
              <button
                ref={confirmNo}
                type="button"
                className="button-secondary"
                onClick={() => {
                  backToReset.current = true;
                  setConfirmReset(false);
                }}
              >
                Non
              </button>
            </div>
          ) : (
            <>
              <button
                ref={resetButton}
                type="button"
                className="partie__action partie__tuile"
                onClick={() => {
                  setConfirmReset(true);
                }}
              >
                <span className="partie__tuile-icone" aria-hidden="true">
                  ↺
                </span>
                Nouvelle partie
                <small aria-hidden="true">20 points chacun</small>
              </button>
              <button
                type="button"
                className="partie__action partie__tuile"
                onClick={() => {
                  newDraw({ kind: 'de', sides: 20, value: rollDie(Math.random, 20) });
                  closeMenu();
                }}
              >
                <span className="partie__tuile-icone" aria-hidden="true">
                  ⚀
                </span>
                Dé à 20 faces
                <small aria-hidden="true">résultat au milieu</small>
              </button>
              <label className="partie__action partie__action--bascule partie__tuile">
                <input
                  type="checkbox"
                  checked={showPoison}
                  onChange={(e) => {
                    update({ showPoison: e.target.checked });
                  }}
                />
                <span>Marqueurs poison (Toxique, Infection)</span>
              </label>
            </>
          )}
        </div>

        <ul className="partie__joueurs" aria-label="Les deux côtés">
          {sides.map(sideLine)}
        </ul>

        <details className="partie__historique-replie">
          <summary>Historique ({game.history.length})</summary>
          {game.history.length === 0 ? (
            <p>Aucun changement pour l'instant.</p>
          ) : (
            <ol className="partie__historique">
              {game.history.map((h, i) => (
                <li key={i}>
                  {sides[h.player]?.name} : {formatDelta(h.delta)}{' '}
                  {h.counter === 'poison' ? 'poison' : 'points de vie'}
                </li>
              ))}
            </ol>
          )}
        </details>
        <p className="partie__fond-message" role="status">
          {backgrounds.message}
        </p>

        <Link to="/" className="partie__quitter">
          Quitter la partie
        </Link>
        <p className="partie__quitter-note">
          Le compte reste sur cet appareil : tu le retrouves en revenant.
        </p>
        <p className="partie__mention">{FAN_CONTENT_NOTICE}</p>
      </div>
    </>
  );

  const galleryView = (i: number) => {
    const side = sides[i];
    const r = resolved[i];
    if (!side || !r?.loaded) return sideSettings(i);
    const loaded = r.loaded;
    const code = loaded.info.code;
    return (
      <BackdropGallery
        set={{ code, name: loaded.info.name }}
        cards={loaded.cards}
        sideName={side.name}
        current={displayedKey(i)}
        favorites={favorites[code] ?? NO_FAVORITES}
        onChoose={(key) => {
          updateSideKeepingOther(i, { card: key, chosen: true });
        }}
        onToggleFavorite={(key) => {
          toggleBackdropFavorite(code, key);
        }}
        onBack={() => {
          setMenu({ page: 'cote', player: i });
        }}
        onClose={closeMenu}
      />
    );
  };

  return (
    <div className={`partie${menu ? ' partie--menu' : ''}`} ref={pageRef}>
      {half(1)}

      <div className="partie__milieu" inert={menu !== null && !columnMenu}>
        <div className="partie__outils" role="group" aria-label="Tirages">
          <button
            type="button"
            className="partie__rond"
            aria-label="Pile ou face"
            title="Pile ou face"
            onClick={() => {
              newDraw({ kind: 'piece', side: flipCoin(Math.random) });
            }}
          >
            <CoinIcon />
          </button>
          <button
            type="button"
            className="partie__rond"
            aria-label="Lancer un dé"
            title="Lancer un dé"
            onClick={() => {
              newDraw({ kind: 'de', sides: 6, value: rollDie(Math.random) });
            }}
          >
            <DieFace value={5} />
          </button>
        </div>
        {/* Les manches gagnées, dès la première : chaque chiffre tourné vers son joueur. */}
        {wins.some((w) => w > 0) && (
          <p className="partie__score" title="Manches gagnées">
            <span className="partie__score-haut" aria-hidden="true">
              {wins[1]}
            </span>
            <span className="partie__score-bas" aria-hidden="true">
              {wins[0]}
            </span>
            <span className="visually-hidden">
              Manches gagnées : {sides[0]?.name} {wins[0]}, {sides[1]?.name} {wins[1]}
            </span>
          </p>
        )}
        {draw && (
          <DrawResult
            key={draw.id}
            draw={draw}
            onClose={() => {
              setDraw(null);
            }}
          />
        )}
      </div>

      {half(0)}

      <div className="partie__bandeau">
        <button
          type="button"
          disabled={!last}
          aria-label={
            last
              ? `Annuler ${formatDelta(last.delta)} ${last.counter === 'poison' ? 'poison' : 'points de vie'} ${ofPlayer(sides[last.player]?.name ?? '')}`
              : 'Annuler'
          }
          onClick={() => {
            update({ game: undo(game) });
          }}
        >
          <UndoIcon />
          <span>Annuler</span>
        </button>
        <button
          ref={menuButton}
          type="button"
          aria-expanded={menu !== null}
          aria-controls={menu ? 'menu-partie' : undefined}
          onClick={() => {
            if (menu) closeMenu();
            else setMenu({ page: 'accueil' });
          }}
        >
          <MenuIcon />
          <span>Menu</span>
        </button>
        {/* Quitter : le compte reste gardé, rien à confirmer. */}
        <Link to="/" className="partie__quitter-bas" aria-label="Quitter la partie">
          <QuitIcon />
          <span>Quitter</span>
        </Link>
        <small className="partie__mention-courte">Contenu de fan non officiel</small>
      </div>
      {/* Le résultat d'un tirage, pour les lecteurs d'écran : hors de la ligne de partage, que le
          menu masque, pour être lu même quand le tirage part du menu (« Dé à 20 faces »). */}
      <p className="visually-hidden" role="status">
        {draw ? drawText(draw) : ''}
      </p>

      {menu && (
        <div
          id="menu-partie"
          // Sur une seule moitié (jamais celle du joueur qu'on règle : elle sert d'aperçu en
          // direct) ; en paysage, une colonne à côté de la partie.
          className={`partie__menu partie__menu--${menuPlace}`}
          role="region"
          aria-label="Menu de la partie"
        >
          <div
            className="partie__menu-vue"
            key={menu.page === 'accueil' ? 'accueil' : `${menu.page}-${String(menu.player)}`}
          >
            {menu.page === 'accueil'
              ? homeView()
              : menu.page === 'cote'
                ? sideSettings(menu.player)
                : galleryView(menu.player)}
          </div>
        </div>
      )}

      {shownCard && (
        <CardSheet
          card={shownCard}
          onClose={() => {
            setShownCard(null);
          }}
        />
      )}

      {cropping && (
        <CropDialog
          file={cropping.file}
          url={cropping.url}
          setName={cropping.setName}
          target={cropping.half}
          targetLabel="la moitié d'écran d'un joueur"
          onSave={(image) => {
            closeCrop();
            void backgrounds.save(cropping.target, cropping.setName, image);
          }}
          onCancel={closeCrop}
        />
      )}
    </div>
  );
}
