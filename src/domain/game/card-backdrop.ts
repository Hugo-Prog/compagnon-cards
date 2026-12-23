import { artistOf, displayName, frontImages, isToken, type Card } from '../cards/card';
import { normalizeText } from '../sets/select-sets';
import { rightsHolderOf } from './rights-holders';

/*
 * Fond de partie tiré des cartes de l'extension d'un joueur (CLAUDE.md, « Images des cartes ») :
 * l'illustration seule (art_crop) d'une carte, Universes Beyond compris depuis la décision de
 * Hugo du 20 décembre 2026, sert de fond sous un dégradé sombre, avec l'artiste et le copyright
 * affichés à côté : celui de Wizards et, pour Universes Beyond, celui de l'ayant droit de la
 * licence. Seule une carte sans artiste connu est montrée entière, en « carte vedette ».
 * Ailleurs (galerie, aperçus), les cartes sont toujours montrées entières.
 */

/** Copyright des cartes Magic de Wizards, affiché avec l'artiste sous une illustration seule. */
export const WIZARDS_COPYRIGHT = '™ & © Wizards of the Coast';

/**
 * Extensions Universes Beyond reconnues à leur nom : un filet de sécurité quand les cartes ne
 * portent pas leur marque (gardées avant la v0.4). Dans le doute, on traite en Universes Beyond.
 */
const UNIVERSES_BEYOND_NAMES =
  /marvel|spider-man|star trek|lord of the rings|middle-earth|warhammer|doctor who|fallout|assassin'?s creed|final fantasy|jurassic world|transformers|street fighter|fortnite|walking dead|stranger things|tomb raider|avatar|ninja turtles|monty python|hatsune miku|sonic the hedgehog|hobbit|masters of the universe/i;

/** Vrai pour une carte Universes Beyond : marque triangle, ou extension connue comme telle. */
export function isUniversesBeyond(card: Pick<Card, 'securityStamp'>, setName: string): boolean {
  return card.securityStamp === 'triangle' || UNIVERSES_BEYOND_NAMES.test(setName);
}

/**
 * Clé stable d'une carte : « extension/numéro » (« spm/123 »). L'identifiant Scryfall est celui
 * de l'impression retenue (la française quand elle existe) : il change le jour où Scryfall ajoute
 * l'impression française. Cette clé, non : le catalogue fusionne déjà les deux langues sur elle.
 */
export function backdropKey(card: Pick<Card, 'set' | 'collectorNumber'>): string {
  return `${card.set}/${card.collectorNumber}`;
}

const BACKDROP_KEY = /^[a-z0-9]{2,8}\/[^\s/]{1,12}$/u;

/** Vrai pour une clé « extension/numéro » bien formée (une donnée relue de l'appareil). */
export function isBackdropKey(value: string): boolean {
  return BACKDROP_KEY.test(value);
}

/** La même œuvre pour plusieurs impressions : l'identifiant d'illustration, sinon nom et artiste. */
export function illustrationKey(card: Pick<Card, 'illustrationId' | 'name' | 'artist'>): string {
  return card.illustrationId ?? `${card.name}|${card.artist ?? ''}`;
}

/** Compare les numéros de collection comme des nombres (« 9 » avant « 10 »). Créé une fois. */
const NUMBERS = new Intl.Collator('fr', { numeric: true });

/** Les cartes de l'extension d'abord, puis celles des feuilles bonus, chacune par numéro. */
function catalogOrder(setCode: string) {
  const rank = (card: Card) => (card.set === setCode ? '' : card.set);
  return (a: Card, b: Card) =>
    rank(a).localeCompare(rank(b)) || NUMBERS.compare(a.collectorNumber, b.collectorNumber);
}

/**
 * Les cartes qui peuvent orner un fond : ni jeton ni terrain de base, avec une image. Une seule
 * impression par illustration (la première dans l'ordre : celle de l'extension, au plus petit
 * numéro), pour qu'une œuvre imprimée trois fois ne sorte pas trois fois plus souvent.
 */
export function backdropCandidates(cards: readonly Card[], setCode: string): Card[] {
  const seen = new Set<string>();
  return cards
    .filter((c) => !isToken(c) && !/\bBasic\b/.test(c.typeLine) && frontImages(c) !== undefined)
    .sort(catalogOrder(setCode))
    .filter((c) => {
      const key = illustrationKey(c);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/**
 * Carte « emblématique » : rare, mythique, légendaire, ou impression sans bordure ou toute en
 * illustration. Ce sont souvent les illustrations les plus marquantes (héros, lieux, vitrines) ;
 * les communes sont plus génériques.
 */
export function isEmblematic(
  card: Pick<Card, 'rarity' | 'typeLine' | 'borderColor' | 'fullArt'>,
): boolean {
  return (
    card.rarity === 'rare' ||
    card.rarity === 'mythic' ||
    /\bLegendary\b/.test(card.typeLine) ||
    card.borderColor === 'borderless' ||
    card.fullArt === true
  );
}

/** Il faut au moins autant de cartes emblématiques pour ne tirer que parmi elles. */
export const MIN_EMBLEMATIC = 6;

export type BackdropPoolKind = 'favorites' | 'emblematic' | 'all';

/**
 * Les cartes parmi lesquelles le hasard tire, selon ce qu'on préfère (`prefer`) :
 * - « favorites » (par défaut) : les favorites de la personne (feuilles bonus permises), s'il y
 *   en a ; sinon comme « emblematic » ;
 * - « emblematic » : les emblématiques de l'extension elle-même, s'il y en a assez ; sinon
 *   toutes ses cartes ;
 * - « all » : toutes ses cartes (toutes celles chargées, si elle n'en a aucune en propre).
 */
export function backdropPool(
  cards: readonly Card[],
  setCode: string,
  favorites: readonly string[] = [],
  prefer: BackdropPoolKind = 'favorites',
): { kind: BackdropPoolKind; cards: Card[] } {
  const all = backdropCandidates(cards, setCode);
  if (prefer === 'favorites') {
    const wanted = new Set(favorites);
    const favored = all.filter((c) => wanted.has(backdropKey(c)));
    if (favored.length > 0) return { kind: 'favorites', cards: favored };
  }
  const own = all.filter((c) => c.set === setCode);
  const source = own.length > 0 ? own : all;
  if (prefer === 'all') return { kind: 'all', cards: source };
  const emblematic = source.filter(isEmblematic);
  return emblematic.length >= MIN_EMBLEMATIC
    ? { kind: 'emblematic', cards: emblematic }
    : { kind: 'all', cards: source };
}

/**
 * La carte que donne une graine (entre 0 et 1) : la même graine redonne la même carte. Si c'est
 * la carte à éviter (celle de l'autre joueur) et qu'il y en a d'autres, la suivante.
 */
export function pickBySeed(pool: readonly Card[], seed: number, avoid?: string): Card | undefined {
  if (pool.length === 0) return undefined;
  let index = Math.min(pool.length - 1, Math.max(0, Math.floor(seed * pool.length)));
  const found = pool[index];
  if (avoid !== undefined && pool.length > 1 && found && backdropKey(found) === avoid) {
    index = (index + 1) % pool.length;
  }
  return pool[index];
}

/**
 * « Au hasard » : une autre carte que celles à exclure (d'abord la carte affichée, puis celle de
 * l'autre joueur), tant qu'il en reste ; sinon on n'exclut que la carte affichée, puis rien.
 */
export function drawAnother(
  pool: readonly Card[],
  exclude: readonly string[],
  random: () => number,
): Card | undefined {
  const excluded = new Set(exclude);
  let choices = pool.filter((c) => !excluded.has(backdropKey(c)));
  const displayed = exclude[0];
  if (choices.length === 0 && displayed !== undefined) {
    choices = pool.filter((c) => backdropKey(c) !== displayed);
  }
  if (choices.length === 0) choices = [...pool];
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
}

export type CardBackdrop =
  /** Illustration seule en fond, avec son crédit. */
  | { kind: 'illustration'; card: Card; image: string; credit: string }
  /** Carte entière, posée sur la moitié du joueur (artiste inconnu). */
  | { kind: 'vedette'; card: Card; image: string };

/** Le crédit des licences dont l'ayant droit n'est pas connu ici (Secret Lair, licence nouvelle). */
export const UNKNOWN_RIGHTS_HOLDERS = '© leurs ayants droit respectifs';

/**
 * Le copyright à afficher sous une illustration seule : celui de l'ayant droit de la licence,
 * puis Wizards. Pour une licence Universes Beyond dont l'ayant droit n'est pas connu ici, le
 * crédit le dit sans le nommer (CLAUDE.md).
 */
export function copyrightOf(
  universesBeyond: boolean,
  setName: string,
  codes: readonly (string | undefined)[] = [],
): string {
  if (!universesBeyond) return WIZARDS_COPYRIGHT;
  const holder = rightsHolderOf(codes, setName)?.copyright;
  return holder === undefined
    ? `${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`
    : `${holder}, ${WIZARDS_COPYRIGHT}`;
}

/**
 * Le copyright d'une carte précise, montrée en illustration seule : l'ayant droit par l'extension
 * de la carte (une feuille bonus), puis par celle ouverte, et Wizards (voir `copyrightOf`).
 */
export function cardCopyright(
  card: Card,
  set: { code?: string | undefined; name: string },
  universesBeyondSet: boolean,
): string {
  return copyrightOf(universesBeyondSet || isUniversesBeyond(card, set.name), set.name, [
    card.set,
    set.code,
  ]);
}

/**
 * Le copyright de plusieurs illustrations montrées ensemble : leurs ayants droit, chacun une
 * fois, puis Wizards.
 */
export function mergeCopyrights(copyrights: readonly string[]): string {
  const holders = [
    ...new Set(
      copyrights
        .map((c) =>
          c
            .replace(`, ${WIZARDS_COPYRIGHT}`, '')
            .replace(`${WIZARDS_COPYRIGHT}, `, '')
            .replace(WIZARDS_COPYRIGHT, ''),
        )
        .filter((h) => h !== ''),
    ),
  ];
  return [...holders, WIZARDS_COPYRIGHT].join(', ');
}

/**
 * Vrai pour une extension Universes Beyond : nom ou code connu, ou une de ses cartes marquée du
 * triangle.
 */
export function isUniversesBeyondSet(
  cards: readonly Card[],
  set: { code: string; name: string },
): boolean {
  return (
    UNIVERSES_BEYOND_NAMES.test(set.name) ||
    rightsHolderOf([set.code], '') !== undefined ||
    cards.some((c) => c.set === set.code && c.securityStamp === 'triangle')
  );
}

/** Le fond que donne une carte précise : son illustration et son crédit, ou la carte entière. */
export function backdropForCard(
  card: Card,
  setName: string,
  universesBeyondSet: boolean,
  setCode?: string,
): CardBackdrop | undefined {
  const images = frontImages(card);
  if (!images) return undefined;
  const copyright = cardCopyright(card, { code: setCode, name: setName }, universesBeyondSet);
  // Artiste inconnu (nom absent ou vide) : la carte entière, dont la ligne du bas le nomme. De
  // même si Scryfall ne donne pas d'illustration seule pour cette carte : la carte entière porte
  // ses crédits.
  const artist = artistOf(card);
  if (artist === undefined || images.artCrop === undefined) {
    return { kind: 'vedette', card, image: images.normal };
  }
  return {
    kind: 'illustration',
    card,
    image: images.artCrop,
    credit: `Illustration : ${artist} — ${copyright}`,
  };
}

/** Ce qui décide du fond d'un joueur. */
export interface BackdropOptions {
  /** Graine du tirage, tant qu'aucune carte n'est retenue. */
  seed: number;
  /** La clé de la carte retenue (choisie dans la galerie, ou tirée et gardée), ou null. */
  card?: string | null | undefined;
  /** Les clés des cartes favorites de l'extension. */
  favorites?: readonly string[] | undefined;
  /** Où tirer au hasard : favorites (par défaut), marquantes ou toutes (voir `backdropPool`). */
  prefer?: BackdropPoolKind | undefined;
  /** La clé de la carte de l'autre joueur, à éviter s'il joue la même extension. */
  avoid?: string | undefined;
}

export interface ResolvedBackdrop {
  backdrop: CardBackdrop | undefined;
  /** D'où viendrait une carte tirée au hasard (pour le dire à la personne). */
  pool: BackdropPoolKind;
}

/**
 * Le fond d'un joueur : la carte retenue si elle est encore dans l'extension, sinon la carte
 * que donne la graine parmi les favorites, les emblématiques ou toutes (voir `backdropPool`).
 */
export function resolveBackdrop(
  cards: readonly Card[],
  set: { code: string; name: string },
  options: BackdropOptions,
): ResolvedBackdrop {
  const pool = backdropPool(cards, set.code, options.favorites, options.prefer);
  const kept = options.card
    ? backdropCandidates(cards, set.code).find((c) => backdropKey(c) === options.card)
    : undefined;
  const card = kept ?? pickBySeed(pool.cards, options.seed, options.avoid);
  return {
    backdrop: card && backdropForCard(card, set.name, isUniversesBeyondSet(cards, set), set.code),
    pool: pool.kind,
  };
}

/** Le fond seul (voir `resolveBackdrop`). */
export function cardBackdrop(
  cards: readonly Card[],
  set: { code: string; name: string },
  options: BackdropOptions,
): CardBackdrop | undefined {
  return resolveBackdrop(cards, set, options).backdrop;
}

/**
 * Les cartes de la galerie des fonds : les emblématiques d'abord, puis les autres, chacune dans
 * l'ordre du catalogue (l'extension avant ses feuilles bonus, puis par numéro).
 */
export function galleryCards(cards: readonly Card[], setCode: string): Card[] {
  const candidates = backdropCandidates(cards, setCode);
  return [...candidates.filter(isEmblematic), ...candidates.filter((c) => !isEmblematic(c))];
}

/** Recherche dans la galerie, sans accents ni casse : nom français, anglais ou de collection. */
export function searchCards(list: readonly Card[], query: string): Card[] {
  const wanted = normalizeText(query);
  if (wanted === '') return [...list];
  return list.filter((c) =>
    [displayName(c), c.name, c.printedName, c.flavorName].some(
      (name) => name !== undefined && normalizeText(name).includes(wanted),
    ),
  );
}
