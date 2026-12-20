import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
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
import { displayName, type Card } from '../../domain/cards/card';
import {
  cardBackdrop,
  galleryThumbnail,
  isUniversesBeyondSet,
  type CardBackdrop,
} from '../../domain/game/card-backdrop';
import { AMBIANCES, ambianceOfSet, type AmbianceId } from '../../domain/sets/ambiance';
import { compareByReleaseDesc, isLimitedSet } from '../../domain/sets/select-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import { FAN_CONTENT_NOTICE } from '../app/Layout';
import { useCardsStore, useCollectionStore, useServices, useSetsStore } from '../app/services';
import { CardSheet } from '../cards/CardSheet';
import { useExtensionAmbiance } from '../app/use-extension-ambiance';
import { COLOR_LABELS } from '../labels';
import { AmbianceIllustration } from './AmbianceIllustration';
import { BackdropGallery } from './BackdropGallery';
import {
  loadFavorites,
  storeFavorites,
  toggleFavorite,
  type BackdropFavorites,
} from './backdrop-favorites';
import { CropDialog } from './CropDialog';
import type { Size } from './crop-geometry';
import { loadSavedGame, storeSavedGame, type SavedGame, type Side } from './life-game-storage';

export const LIFE_COUNTER_PATH = '/partie';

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

/* --- Images de fond choisies sur l'appareil --- */

type BackgroundUrls = Partial<Record<AmbianceId, string>>;

const canShowBlobs = () => typeof URL.createObjectURL === 'function';

/**
 * Les images de fond que la personne a choisies, une par ambiance d'extension, prêtes à
 * afficher. Elles viennent de l'appareil et y restent : rien n'est envoyé.
 */
function useBackgroundImages() {
  const { backgroundImages } = useServices();
  const [urls, setUrls] = useState<BackgroundUrls>({});
  const [message, setMessage] = useState<string | null>(null);
  // Copie des adresses affichées, pour les libérer même une fois l'écran quitté.
  const shown = useRef<BackgroundUrls>({});
  const show = (ambiance: AmbianceId, image: Blob | undefined) => {
    const previous = shown.current[ambiance];
    if (previous) URL.revokeObjectURL(previous);
    const next = { ...shown.current };
    if (image && canShowBlobs()) next[ambiance] = URL.createObjectURL(image);
    else Reflect.deleteProperty(next, ambiance);
    shown.current = next;
    setUrls(next);
  };
  useEffect(() => {
    let active = true;
    for (const { id } of AMBIANCES) {
      void backgroundImages.load(id).then((image) => {
        if (active && image) show(id, image);
      });
    }
    return () => {
      active = false;
      Object.values(shown.current).forEach((url) => {
        URL.revokeObjectURL(url);
      });
      shown.current = {};
    };
  }, [backgroundImages]);

  const save = async (ambiance: AmbianceId, image: Blob) => {
    setMessage(null);
    const result = await backgroundImages.save(ambiance, image);
    const forSets = AMBIANCES.find((a) => a.id === ambiance)?.forSets ?? '';
    if (result === 'saved') {
      show(ambiance, image);
      setMessage(`Image gardée pour ${forSets}, sur cet appareil.`);
    } else {
      setMessage(
        result === 'too-big'
          ? 'Cette image est trop lourde : choisis-en une plus petite.'
          : 'Ce fichier n’est pas une image.',
      );
    }
  };
  const reset = async (ambiance: AmbianceId) => {
    setMessage(null);
    await backgroundImages.remove(ambiance);
    show(ambiance, undefined);
  };
  return { urls, message, save, reset };
}

/**
 * L'aperçu du fond d'un joueur dans le menu : la vignette de l'illustration en cours, son nom et
 * son artiste, puis « Choisir » (la galerie de l'extension) et « Au hasard ». Vignette selon les
 * règles des images : l'illustration seule d'une carte classique, la carte entière sinon.
 */
function BackdropPreview(props: {
  sideName: string;
  backdrop: CardBackdrop | undefined;
  loaded: { info: SetInfo; cards: Card[] } | null;
  chosen: boolean;
  onOpenGallery: () => void;
  onRandom: () => void;
}) {
  const card = props.backdrop?.card;
  const thumb =
    card && props.loaded
      ? galleryThumbnail(
          card,
          isUniversesBeyondSet(props.loaded.cards, props.loaded.info),
          props.loaded.info.name,
        )
      : undefined;
  return (
    <div className="partie__apercu">
      <button
        type="button"
        className={`partie__vignette partie__vignette--${thumb?.kind ?? 'vide'}`}
        disabled={!props.loaded}
        aria-label={`Choisir l'illustration de ${props.sideName}`}
        onClick={props.onOpenGallery}
      >
        {thumb && <img src={thumb.url} alt="" />}
      </button>
      <p className="partie__apercu-texte">
        <strong>
          {card ? displayName(card) : props.loaded ? 'Aucune illustration' : 'Chargement…'}
        </strong>
        {card?.artist && <small>Illustration : {card.artist}</small>}
        <small>
          {props.chosen ? 'Choisie dans la galerie' : 'Tirée au hasard à chaque partie'}
        </small>
      </p>
      <button
        type="button"
        className="partie__apercu-hasard"
        aria-label={`Illustration au hasard pour ${props.sideName}`}
        aria-pressed={!props.chosen}
        disabled={!props.loaded}
        onClick={props.onRandom}
      >
        <DieFace value={3} />
      </button>
    </div>
  );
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
        <option value={props.current}>{props.current.toUpperCase()}</option>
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

/** Choisir l'image de fond d'une extension sur l'appareil, ou revenir à notre dessin. */
function BackgroundChoice(props: {
  ambiance: AmbianceId;
  hasImage: boolean;
  onChoose: (file: File) => void;
  onReset: () => void;
}) {
  const inputId = useId();
  const forSets = AMBIANCES.find((a) => a.id === props.ambiance)?.forSets ?? '';
  return (
    <div className="partie__fond">
      <label htmlFor={inputId} className="button-like button-secondary">
        {props.hasImage ? 'Changer d’image' : 'Choisir une image sur l’appareil'}
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) props.onChoose(file);
            e.target.value = '';
          }}
        />
      </label>
      {props.hasImage && (
        <button type="button" className="button-secondary" onClick={props.onReset}>
          Reprendre le dessin
        </button>
      )}
      <small>
        Fond des parties {forSets}. L’image reste sur cet appareil : elle n’est envoyée nulle part.
      </small>
    </div>
  );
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
  /** Montre en grand la carte vedette. */
  onShowCard: (card: Card) => void;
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
}: PlayerHalfProps) {
  const lost = hasLost(count);
  const shown = steps.slice(-VISIBLE_STEPS);
  const firstShown = steps.length - shown.length;
  // Le fond, par ordre de préférence : l'image choisie sur l'appareil, l'illustration d'une
  // carte de son extension (classique), notre dessin de l'ambiance, ou la couleur seule.
  const art = backdrop?.kind === 'illustration' ? backdrop : undefined;
  const featured = backdrop?.kind === 'vedette' ? backdrop : undefined;
  const fond = image ? 'image' : art ? 'illustration' : side.ambiance ? 'dessin' : undefined;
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
      data-illustration={side.ambiance ?? undefined}
      data-fond={fond}
    >
      {fond && (
        <div
          className={`partie__illustration${fond === 'illustration' ? ' partie__illustration--carte' : ''}`}
          aria-hidden="true"
        >
          {image ? (
            <img src={image} alt="" />
          ) : art ? (
            // L'illustration seule d'une carte, telle quelle : ni voile, ni filtre.
            <img src={art.image} alt="" />
          ) : side.ambiance ? (
            <AmbianceIllustration ambiance={side.ambiance} />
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
      {/* Le crédit de l'illustration : la carte, l'artiste et le copyright. Un toucher ouvre la carte. */}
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

      {shown.length > 0 && (
        <ol className="partie__suivi" aria-label={`Derniers changements de ${side.name}`}>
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

      <p className="partie__nom" aria-hidden="true">
        {side.name}
      </p>
    </section>
  );
}

/**
 * Compteur de points de vie pour une partie réelle : l'écran est coupé en deux, la moitié du
 * haut retournée pour l'adversaire assis en face. Chaque moitié : un très grand total, le nom du
 * joueur sur son bord, l'historique de ses changements, + et − sur le côté. Pile ou face et dé
 * au milieu ; Annuler et Menu dans un bandeau discret en bas.
 */
export function LifeCounterPage() {
  const [saved, setSaved] = useState<SavedGame>(loadSavedGame);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draw, setDraw] = useState<Draw | null>(null);
  const drawCount = useRef(0);
  const backgrounds = useBackgroundImages();
  const pageRef = useRef<HTMLDivElement>(null);
  // L'image en cours de recadrage, avec son adresse locale, libérée en refermant.
  const [cropping, setCropping] = useState<{
    file: File;
    url: string;
    ambiance: AmbianceId;
    half: Size;
  } | null>(null);
  const openCrop = (ambiance: AmbianceId, file: File) => {
    if (!canShowBlobs()) {
      void backgrounds.save(ambiance, file);
      return;
    }
    const rect = pageRef.current?.querySelector('.partie__joueur')?.getBoundingClientRect();
    const half =
      rect && rect.width > 0 && rect.height > 0
        ? { width: rect.width, height: rect.height }
        : { width: window.innerWidth || 400, height: (window.innerHeight || 800) / 2 };
    setCropping({ file, url: URL.createObjectURL(file), ambiance, half });
  };
  const closeCrop = () => {
    if (cropping) URL.revokeObjectURL(cropping.url);
    setCropping(null);
  };
  useWakeLock();
  // Lancée depuis un deck (?extension=spm), la partie prend l'ambiance de son extension.
  const [params] = useSearchParams();
  const extensionName = useExtensionAmbiance(params.get('extension')?.toLowerCase() ?? undefined);
  // Lancée depuis un deck, la partie donne au joueur du bas l'illustration de son extension
  // (ou aucune, si l'extension n'a pas d'ambiance). Une fois par extension : le menu reste libre.
  const [appliedFor, setAppliedFor] = useState<string | undefined>(undefined);
  const launchedSet = params.get('extension')?.toLowerCase();
  if (extensionName !== undefined && launchedSet && extensionName !== appliedFor) {
    setAppliedFor(extensionName);
    const ambiance = ambianceOfSet(extensionName) ?? null;
    setSaved((s) => ({
      ...s,
      sides: s.sides.map((side, i) =>
        i === 0 ? { ...side, set: launchedSet, ambiance, seed: Math.random(), card: null } : side,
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
  const sideSets = sides.flatMap((side) => (side.set ? [side.set] : []));
  const sideSetsKey = sideSets.join(',');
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
  // Cartes favorites par extension : le hasard ne tire que parmi elles.
  const [favorites, setFavorites] = useState<BackdropFavorites>(loadFavorites);
  useEffect(() => {
    storeFavorites(favorites);
  }, [favorites]);
  // La galerie des illustrations ouverte pour un joueur (son numéro), ou aucune.
  const [galleryFor, setGalleryFor] = useState<number | null>(null);
  /** L'extension d'un joueur et ses cartes, une fois chargées (null sinon). */
  const setOf = (side: Side) => {
    const info = side.set ? sets.find((x) => x.code === side.set) : undefined;
    const entry = side.set ? cardsBySet[side.set] : undefined;
    // Sans le nom de l'extension, on ne sait pas si elle est Universes Beyond : rien.
    if (!info || entry?.status !== 'ready') return null;
    return { info, cards: entry.cards };
  };
  const backdropOf = (side: Side): CardBackdrop | undefined => {
    const loaded = setOf(side);
    if (!loaded) return undefined;
    return cardBackdrop(
      loaded.cards,
      { code: loaded.info.code, name: loaded.info.name },
      side.seed,
      { chosen: side.card, favorites: favorites[loaded.info.code] },
    );
  };
  const updateSide = (index: number, next: Partial<Side>) => {
    setSaved((s) => ({
      ...s,
      sides: s.sides.map((side, j) => (j === index ? { ...side, ...next } : side)),
    }));
  };
  /** Une nouvelle carte pour chacun : à chaque nouvelle partie ou manche (sauf carte choisie). */
  const reshuffled = (list: Side[]) => list.map((side) => ({ ...side, seed: Math.random() }));
  const update = (next: Partial<SavedGame>) => {
    setSaved((s) => ({ ...s, ...next }));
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
      sides: reshuffled(sides),
    });
    setDraw(null);
  };

  const gallerySide = galleryFor === null ? undefined : sides[galleryFor];
  const galleryLoaded = gallerySide ? setOf(gallerySide) : null;
  const gallery =
    galleryFor !== null && gallerySide && galleryLoaded
      ? { index: galleryFor, side: gallerySide, loaded: galleryLoaded }
      : null;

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
        image={side.ambiance ? backgrounds.urls[side.ambiance] : undefined}
        backdrop={backdropOf(side)}
        onShowCard={setShownCard}
      />
    );
  };

  return (
    <div className={`partie${menuOpen ? ' partie--menu' : ''}`} ref={pageRef}>
      {half(1)}

      <div className="partie__milieu">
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
        <p className="visually-hidden" role="status">
          {draw ? drawText(draw) : ''}
        </p>
      </div>

      {half(0)}

      <div className="partie__bandeau">
        <button
          type="button"
          disabled={!last}
          aria-label={
            last
              ? `Annuler ${formatDelta(last.delta)} ${last.counter === 'poison' ? 'poison' : 'points de vie'} de ${sides[last.player]?.name ?? ''}`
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
          type="button"
          aria-expanded={menuOpen}
          aria-controls="menu-partie"
          onClick={() => {
            setMenuOpen((o) => !o);
            setConfirmReset(false);
            setGalleryFor(null);
          }}
        >
          <MenuIcon />
          <span>Menu</span>
        </button>
      </div>

      {menuOpen && (
        <div
          id="menu-partie"
          // Sur téléphone, le menu couvre une seule moitié : celle d'en haut, ou celle d'en bas
          // quand on règle le fond du joueur d'en haut, pour voir le résultat en direct.
          className={`partie__menu${gallery?.index === 1 ? ' partie__menu--bas' : ''}`}
          role="region"
          aria-label="Menu de la partie"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            // Échap referme d'abord la galerie, puis le menu.
            if (galleryFor !== null) setGalleryFor(null);
            else setMenuOpen(false);
          }}
        >
          {gallery ? (
            <BackdropGallery
              set={{ code: gallery.loaded.info.code, name: gallery.loaded.info.name }}
              cards={gallery.loaded.cards}
              universesBeyond={isUniversesBeyondSet(gallery.loaded.cards, gallery.loaded.info)}
              chosen={gallery.side.card}
              current={backdropOf(gallery.side)?.card.id}
              favorites={favorites[gallery.loaded.info.code] ?? []}
              onChoose={(cardId) => {
                updateSide(gallery.index, { card: cardId });
              }}
              onRandom={() => {
                updateSide(gallery.index, { card: null, seed: Math.random() });
              }}
              onToggleFavorite={(cardId) => {
                const code = gallery.loaded.info.code;
                setFavorites((f) => toggleFavorite(f, code, cardId));
              }}
              onClose={() => {
                setGalleryFor(null);
              }}
            />
          ) : (
            <>
              <div className="partie__menu-entete">
                <h2 className="partie__titre">Partie</h2>
                <button
                  type="button"
                  className="partie__fermer"
                  aria-label="Fermer le menu"
                  onClick={() => {
                    setMenuOpen(false);
                  }}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>

              <div className="partie__actions">
                {confirmReset ? (
                  <>
                    <span>Tout reprendre à zéro : 20 points de vie, aucune manche gagnée ?</span>
                    <button
                      type="button"
                      onClick={() => {
                        update({ game: newGame(), wins: [0, 0], sides: reshuffled(sides) });
                        setConfirmReset(false);
                        setDraw(null);
                      }}
                    >
                      Oui, nouvelle partie
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => {
                        setConfirmReset(false);
                      }}
                    >
                      Non
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(true);
                      }}
                    >
                      Nouvelle partie
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => {
                        newDraw({ kind: 'de', sides: 20, value: rollDie(Math.random, 20) });
                        setMenuOpen(false);
                      }}
                    >
                      Dé à 20 faces
                    </button>
                    <label className="partie__option">
                      <input
                        type="checkbox"
                        checked={showPoison}
                        onChange={(e) => {
                          update({ showPoison: e.target.checked });
                        }}
                      />{' '}
                      Marqueurs poison (Toxique, Infection)
                    </label>
                  </>
                )}
              </div>

              {sides.map((side, i) => (
                <section key={i} className="partie__cote" aria-label={`Réglages de ${side.name}`}>
                  <div className="partie__cote-ligne">
                    <label className="partie__nom-champ">
                      <span className="visually-hidden">Nom</span>
                      <input
                        type="text"
                        value={side.name}
                        maxLength={20}
                        aria-label="Nom"
                        onChange={(e) => {
                          updateSide(i, { name: e.target.value });
                        }}
                      />
                    </label>
                    <span
                      className="partie__couleurs"
                      role="group"
                      aria-label={`Couleur de ${side.name}`}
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
                  </div>
                  <label className="partie__extension">
                    <span>Extension de son deck</span>
                    <select
                      value={side.set ?? ''}
                      onChange={(e) => {
                        const code = e.target.value || null;
                        const name = sets.find((x) => x.code === code)?.name;
                        const ambiance = name ? (ambianceOfSet(name) ?? null) : null;
                        updateSide(i, { set: code, ambiance, seed: Math.random(), card: null });
                      }}
                    >
                      <option value="">Aucune : la couleur seule</option>
                      <SetOptions sets={sets} pools={pools} current={side.set} />
                    </select>
                  </label>
                  {side.set && (
                    <BackdropPreview
                      sideName={side.name}
                      backdrop={backdropOf(side)}
                      loaded={setOf(side)}
                      chosen={side.card !== null}
                      onOpenGallery={() => {
                        setGalleryFor(i);
                      }}
                      onRandom={() => {
                        updateSide(i, { card: null, seed: Math.random() });
                      }}
                    />
                  )}
                  {side.ambiance && (
                    <BackgroundChoice
                      ambiance={side.ambiance}
                      hasImage={backgrounds.urls[side.ambiance] !== undefined}
                      onChoose={(file) => {
                        if (side.ambiance) openCrop(side.ambiance, file);
                      }}
                      onReset={() => {
                        if (side.ambiance) void backgrounds.reset(side.ambiance);
                      }}
                    />
                  )}
                </section>
              ))}
              <p className="partie__fond-message" role="status">
                {backgrounds.message}
              </p>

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

              <p className="partie__quitter">
                <Link to="/">Quitter la partie</Link> (le compte est gardé sur cet appareil)
              </p>
              <p className="partie__mention">{FAN_CONTENT_NOTICE}</p>
            </>
          )}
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
          ambiance={cropping.ambiance}
          half={cropping.half}
          onSave={(ambiance, image) => {
            closeCrop();
            void backgrounds.save(ambiance, image);
          }}
          onCancel={closeCrop}
        />
      )}
    </div>
  );
}
