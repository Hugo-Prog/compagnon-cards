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
  const pool = fullArt.length > 0 ? fullArt : all;
  return pool[Math.min(pool.length - 1, Math.max(0, Math.floor(seed * pool.length)))];
}

export type CardBackdrop =
  /** Illustration seule en fond, avec son crédit (extension classique). */
  | { kind: 'illustration'; card: Card; image: string; credit: string }
  /** Carte entière, posée sur la moitié du joueur (Universes Beyond, ou artiste inconnu). */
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

/**
 * Le fond tiré des cartes d'une extension, pour une graine donnée. Les cartes de l'extension
 * elle-même passent avant celles de ses feuilles bonus. Une extension dont une carte porte le
 * triangle est Universes Beyond.
 */
export function cardBackdrop(
  cards: readonly Card[],
  set: { code: string; name: string },
  seed: number,
): CardBackdrop | undefined {
  const own = cards.filter((c) => c.set === set.code);
  const universesBeyondSet =
    UNIVERSES_BEYOND_NAMES.test(set.name) || own.some((c) => c.securityStamp === 'triangle');
  const card = pickBackdropCard(own.length > 0 ? own : cards, seed, false);
  const images = card && frontImages(card);
  if (!card || !images) return undefined;
  if (card.artist === undefined) return { kind: 'vedette', card, image: images.normal };
  const universesBeyond = universesBeyondSet || isUniversesBeyond(card, set.name);
  return {
    kind: 'illustration',
    card,
    image: images.artCrop,
    credit: `Illustration : ${card.artist} — ${copyrightOf(universesBeyond, set.name)}`,
  };
}
