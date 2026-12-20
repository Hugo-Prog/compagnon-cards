import { frontImages, isToken, type Card } from '../cards/card';

/*
 * Fond de partie tiré des cartes de l'extension d'un joueur (CLAUDE.md, « Images des cartes ») :
 * l'illustration seule (art_crop) d'une carte, Universes Beyond compris depuis la décision de
 * Hugo du 20 décembre 2026, sert de fond sous un dégradé sombre, avec l'artiste et le copyright
 * affichés à côté. Une carte sans artiste connu est montrée entière, en « carte vedette ».
 */

/** Copyright des cartes Magic de Wizards, affiché avec l'artiste sous une illustration seule. */
export const WIZARDS_COPYRIGHT = '™ & © Wizards of the Coast';

/**
 * Extensions Universes Beyond reconnues à leur nom : un filet de sécurité quand les cartes ne
 * portent pas leur marque (gardées avant la v0.4). Dans le doute, on traite en Universes Beyond.
 */
const UNIVERSES_BEYOND_NAMES =
  /marvel|spider-man|star trek|lord of the rings|middle-earth|warhammer|doctor who|fallout|assassin'?s creed|final fantasy|jurassic world|transformers|street fighter|fortnite|walking dead|stranger things|tomb raider|avatar|ninja turtles|monty python|hatsune miku|sonic the hedgehog/i;

/** Vrai pour une carte Universes Beyond : marque triangle, ou extension connue comme telle. */
export function isUniversesBeyond(card: Pick<Card, 'securityStamp'>, setName: string): boolean {
  return card.securityStamp === 'triangle' || UNIVERSES_BEYOND_NAMES.test(setName);
}

/** Les cartes qui peuvent orner un fond : jouables (ni jeton ni terrain de base), avec une image. */
export function backdropCandidates(cards: readonly Card[]): Card[] {
  return cards
    .filter((c) => !isToken(c) && !/\bBasic\b/.test(c.typeLine) && frontImages(c) !== undefined)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Vrai pour une impression sans bordure ou toute en illustration. */
function isFullArt(card: Card): boolean {
  return card.borderColor === 'borderless' || card.fullArt === true;
}

/** La carte d'indice `seed` (entre 0 et 1) dans une liste : la même graine redonne la même carte. */
function pickFrom<T>(list: readonly T[], seed: number): T | undefined {
  return list[Math.min(list.length - 1, Math.max(0, Math.floor(seed * list.length)))];
}

/**
 * Une carte tirée au hasard ; `seed`, entre 0 et 1, fixe le tirage (la même graine redonne la
 * même carte). Pour une carte vedette, de préférence une impression sans bordure.
 */
export function pickBackdropCard(
  cards: readonly Card[],
  seed: number,
  preferFullArt: boolean,
): Card | undefined {
  const all = backdropCandidates(cards);
  const fullArt = preferFullArt ? all.filter(isFullArt) : [];
  return pickFrom(fullArt.length > 0 ? fullArt : all, seed);
}

/**
 * Carte « emblématique » : rare, mythique ou légendaire. Ce sont souvent les illustrations les
 * plus marquantes d'une extension (ses héros, ses lieux) ; les communes sont plus génériques.
 */
export function isEmblematic(card: Pick<Card, 'rarity' | 'typeLine'>): boolean {
  return card.rarity === 'rare' || card.rarity === 'mythic' || /\bLegendary\b/.test(card.typeLine);
}

/** Il faut au moins autant de cartes emblématiques pour ne tirer que parmi elles. */
export const MIN_EMBLEMATIC = 6;

/**
 * Les cartes parmi lesquelles le hasard tire : les favorites de la personne, s'il y en a ; sinon
 * les emblématiques, s'il y en a assez ; sinon toutes. Les favorites peuvent venir des feuilles
 * bonus ; le reste vient de l'extension elle-même quand elle a des cartes.
 */
export function backdropPool(
  cards: readonly Card[],
  setCode: string,
  favorites: readonly string[] = [],
): Card[] {
  const all = backdropCandidates(cards);
  const wanted = new Set(favorites);
  const favored = all.filter((c) => wanted.has(c.id));
  if (favored.length > 0) return favored;
  const own = all.filter((c) => c.set === setCode);
  const source = own.length > 0 ? own : all;
  const emblematic = source.filter(isEmblematic);
  return emblematic.length >= MIN_EMBLEMATIC ? emblematic : source;
}

export type CardBackdrop =
  /** Illustration seule en fond, avec son crédit. */
  | { kind: 'illustration'; card: Card; image: string; credit: string }
  /** Carte entière, posée sur la moitié du joueur (artiste inconnu). */
  | { kind: 'vedette'; card: Card; image: string };

/** Ayants droit des extensions Universes Beyond connues, nommés dans le crédit. */
const RIGHTS_HOLDERS: readonly { matches: RegExp; copyright: string }[] = [
  { matches: /marvel|spider-man/i, copyright: '™ & © Marvel' },
  { matches: /star trek/i, copyright: '™ & © CBS Studios Inc.' },
];

/** Le copyright à afficher sous une illustration seule : celui des ayants droit, puis Wizards. */
export function copyrightOf(universesBeyond: boolean, setName: string): string {
  if (!universesBeyond) return WIZARDS_COPYRIGHT;
  const holder =
    RIGHTS_HOLDERS.find((h) => h.matches.test(setName))?.copyright ?? '™ & © leurs ayants droit';
  return `${holder}, ${WIZARDS_COPYRIGHT}`;
}

/** Vrai pour une extension Universes Beyond : nom connu, ou une de ses cartes marquée du triangle. */
export function isUniversesBeyondSet(
  cards: readonly Card[],
  set: { code: string; name: string },
): boolean {
  return (
    UNIVERSES_BEYOND_NAMES.test(set.name) ||
    cards.some((c) => c.set === set.code && c.securityStamp === 'triangle')
  );
}

/** Le fond que donne une carte précise : son illustration et son crédit, ou la carte entière. */
export function backdropForCard(
  card: Card,
  setName: string,
  universesBeyondSet: boolean,
): CardBackdrop | undefined {
  const images = frontImages(card);
  if (!images) return undefined;
  if (card.artist === undefined) return { kind: 'vedette', card, image: images.normal };
  const universesBeyond = universesBeyondSet || isUniversesBeyond(card, setName);
  return {
    kind: 'illustration',
    card,
    image: images.artCrop,
    credit: `Illustration : ${card.artist} — ${copyrightOf(universesBeyond, setName)}`,
  };
}

/** Ce que la personne a décidé pour le fond d'un joueur. */
export interface BackdropChoice {
  /** Une carte choisie dans la galerie : toujours elle, tant qu'elle est dans l'extension. */
  chosen?: string | null | undefined;
  /** Les cartes favorites de l'extension : le hasard ne tire que parmi elles. */
  favorites?: readonly string[] | undefined;
}

/**
 * Le fond tiré des cartes d'une extension : la carte choisie à la main, sinon une carte tirée
 * (graine `seed`) parmi les favorites, les emblématiques ou toutes (voir `backdropPool`).
 */
export function cardBackdrop(
  cards: readonly Card[],
  set: { code: string; name: string },
  seed: number,
  choice: BackdropChoice = {},
): CardBackdrop | undefined {
  const chosen = choice.chosen
    ? backdropCandidates(cards).find((c) => c.id === choice.chosen)
    : undefined;
  const card = chosen ?? pickFrom(backdropPool(cards, set.code, choice.favorites), seed);
  return card && backdropForCard(card, set.name, isUniversesBeyondSet(cards, set));
}

/**
 * La vignette d'une carte dans la galerie des fonds (CLAUDE.md, « Images des cartes ») :
 * l'illustration seule pour une carte classique (l'artiste et le copyright sont affichés à
 * côté), la carte entière pour une carte Universes Beyond (hors fond plein écran, jamais son
 * illustration seule).
 */
export function galleryThumbnail(
  card: Card,
  universesBeyondSet: boolean,
  setName: string,
): { kind: 'illustration' | 'carte'; url: string } | undefined {
  const images = frontImages(card);
  if (!images) return undefined;
  return universesBeyondSet || isUniversesBeyond(card, setName)
    ? { kind: 'carte', url: images.small }
    : { kind: 'illustration', url: images.artCrop };
}
