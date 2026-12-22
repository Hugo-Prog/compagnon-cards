import {
  COLORS,
  type Card,
  type CardFace,
  type CardImages,
  type Color,
} from '../../domain/cards/card';
import type { SetInfo } from '../../domain/sets/set-info';
import type { ScryfallCard, ScryfallCardFace, ScryfallSet } from './schemas';

/** Convertit une extension Scryfall en entité du domaine, en ne gardant que l'utile. */
export function toSetInfo(set: ScryfallSet): SetInfo {
  return {
    code: set.code,
    name: set.name,
    releasedAt: set.released_at ?? null,
    setType: set.set_type,
    cardCount: set.card_count,
    iconSvgUri: set.icon_svg_uri,
    digital: set.digital,
    parentSetCode: set.parent_set_code,
  };
}

/**
 * Choisit les adresses d'images de Scryfall : les versions WebP d'abord, les anciennes
 * clés JPEG en repli tant qu'elles existent (voir `imageUrisSchema`).
 * - vignette : `thumb`, sinon `small` ;
 * - carte : `grid`, sinon `jpeg`, sinon `normal` ;
 * - illustration seule : `art`, sinon `art_crop`.
 * Si l'une des deux tailles manque, l'autre la remplace (la même image entière, que le
 * navigateur affiche à la taille voulue) ; sans aucune des deux, la carte est sans image.
 */
function toImages(uris: ScryfallCard['image_uris']): CardImages | undefined {
  if (!uris) return undefined;
  const thumbnail = uris.thumb ?? uris.small;
  const full = uris.grid ?? uris.jpeg ?? uris.normal;
  const small = thumbnail ?? full;
  const normal = full ?? thumbnail;
  if (small === undefined || normal === undefined) return undefined;
  return { small, normal, artCrop: uris.art ?? uris.art_crop };
}

function toFace(face: ScryfallCardFace): CardFace {
  return {
    name: face.name,
    printedName: face.printed_name,
    manaCost: face.mana_cost,
    typeLine: face.type_line ?? '',
    printedTypeLine: face.printed_type_line,
    oracleText: face.oracle_text,
    printedText: face.printed_text,
    power: face.power,
    toughness: face.toughness,
    loyalty: face.loyalty,
    defense: face.defense,
    images: toImages(face.image_uris),
  };
}

/** Couleurs de la carte, ou réunion des couleurs de ses faces si elle n'en porte pas. */
function cardColors(card: ScryfallCard): Color[] {
  if (card.colors) return card.colors;
  const all = new Set((card.card_faces ?? []).flatMap((face) => face.colors ?? []));
  return COLORS.filter((color) => all.has(color));
}

/** Convertit une carte Scryfall en entité du domaine, en ne gardant que l'utile. */
export function toCard(card: ScryfallCard): Card {
  const faces = card.card_faces;
  return {
    id: card.id,
    oracleId: card.oracle_id,
    set: card.set,
    collectorNumber: card.collector_number,
    lang: card.lang,
    name: card.name,
    printedName: card.printed_name,
    flavorName: card.flavor_name,
    manaCost: card.mana_cost,
    cmc: card.cmc ?? 0,
    colors: cardColors(card),
    colorIdentity: card.color_identity,
    typeLine: card.type_line ?? (faces ?? []).map((f) => f.type_line ?? '').join(' // '),
    printedTypeLine: card.printed_type_line,
    oracleText: card.oracle_text,
    printedText: card.printed_text,
    power: card.power,
    toughness: card.toughness,
    loyalty: card.loyalty,
    defense: card.defense,
    keywords: card.keywords,
    rarity: card.rarity,
    booster: card.booster,
    artist: card.artist,
    securityStamp: card.security_stamp,
    borderColor: card.border_color,
    fullArt: card.full_art,
    // Une recto verso porte l'illustration de chaque face : celle de la face visible.
    illustrationId: card.illustration_id ?? card.card_faces?.[0]?.illustration_id,
    layout: card.layout,
    images: toImages(card.image_uris),
    faces: faces?.map(toFace),
  };
}

/** Vrai si l'impression n'a pas de vraie image (pas encore scannée). */
function lacksImage(card: ScryfallCard): boolean {
  const noImage =
    !toImages(card.image_uris) && !card.card_faces?.some((face) => toImages(face.image_uris));
  return noImage || card.image_status === 'missing' || card.image_status === 'placeholder';
}

/**
 * Choisit l'impression à afficher : la française si elle existe, sinon l'anglaise.
 * Une impression française sans image scannée garde ses textes français mais prend
 * les images de l'impression anglaise.
 */
export function pickLocalized(
  english: ScryfallCard | undefined,
  frenchPrint: ScryfallCard | undefined,
) {
  // Nom de collection absent de l'impression française : celui de l'anglaise.
  const french = frenchPrint && {
    ...frenchPrint,
    flavor_name: frenchPrint.flavor_name ?? english?.flavor_name,
  };
  if (!french) return english;
  if (!english || !lacksImage(french)) return french;
  return {
    ...french,
    image_status: english.image_status,
    image_uris: english.image_uris,
    card_faces: french.card_faces?.map((face, i) => ({
      ...face,
      image_uris: english.card_faces?.[i]?.image_uris,
    })),
  };
}
