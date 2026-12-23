import {
  COLORS,
  artistOf,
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
 * - grande carte : `display`, sinon `large` (facultative) ;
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
  const large = uris.display ?? uris.large;
  return {
    small,
    normal,
    ...(large === undefined ? {} : { large }),
    artCrop: uris.art ?? uris.art_crop,
  };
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

/** Un identifiant de dos tel que Scryfall les écrit (UUID) : rien d'autre n'entre dans l'adresse. */
const CARD_BACK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Adresse de l'image d'un dos de carte, à partir de son `card_back_id` :
 * `https://backs.scryfall.io/large/<1er caractère>/<2e caractère>/<id>.jpg`.
 * À confirmer en conditions réelles : Scryfall n'est pas joignable depuis les sessions de
 * développement, ce format vient de la documentation et des adresses observées ailleurs. Une
 * image qui ne se charge pas laisse place au dos dessiné de l'appli.
 */
export function cardBackImage(cardBackId: string | undefined): string | undefined {
  if (cardBackId === undefined || !CARD_BACK_ID.test(cardBackId)) return undefined;
  const id = cardBackId.toLowerCase();
  return `https://backs.scryfall.io/large/${id.charAt(0)}/${id.charAt(1)}/${id}.jpg`;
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
    // Un nom d'artiste vide vaut absence : jamais de crédit « Illustration : » sans nom.
    artist: artistOf(card),
    securityStamp: card.security_stamp,
    borderColor: card.border_color,
    fullArt: card.full_art,
    // Une recto verso porte l'illustration de chaque face : celle de la face visible.
    illustrationId: card.illustration_id ?? card.card_faces?.[0]?.illustration_id,
    frame: card.frame,
    frameEffects: card.frame_effects,
    textless: card.textless,
    attractionLights: card.attraction_lights,
    layout: card.layout,
    images: toImages(card.image_uris),
    faces: faces?.map(toFace),
    backImage: cardBackImage(card.card_back_id),
  };
}

/** Vrai si l'impression n'a pas de vraie image (pas encore scannée). */
function lacksImage(card: ScryfallCard): boolean {
  const noImage =
    !toImages(card.image_uris) && !card.card_faces?.some((face) => toImages(face.image_uris));
  return noImage || card.image_status === 'missing' || card.image_status === 'placeholder';
}

/**
 * L'illustration que dit une fiche : celle de la racine, sinon celle de sa face avant (une
 * recto verso ne la porte que sur ses faces).
 */
function saysIllustration(card: ScryfallCard): boolean {
  return (
    card.illustration_id !== undefined ||
    card.card_faces?.some((face) => face.illustration_id !== undefined) === true
  );
}

/**
 * L'illustration que l'anglaise donne à la racine de la française. Une anglaise réversible ne la
 * porte que sur ses faces : si la française est une fiche ordinaire, sans faces, elle reçoit celle
 * de la première face, au lieu de perdre la sienne.
 */
function rootIllustration(english: ScryfallCard, frenchPrint: ScryfallCard): string | undefined {
  if (english.illustration_id !== undefined || frenchPrint.card_faces) {
    return english.illustration_id;
  }
  return english.card_faces?.[0]?.illustration_id;
}

/**
 * Choisit l'impression à afficher : la française si elle existe, sinon l'anglaise.
 * `english` est la jumelle anglaise de l'impression française, c'est-à-dire la même carte au
 * même emplacement de collection (voir `ScryfallCardCatalog`, qui les apparie).
 *
 * La règle (vérifiée sur 18 extensions réelles, 23 décembre 2026) : **l'aspect d'une impression
 * se lit sur sa fiche anglaise ; la fiche française ne donne que la langue.** Les fiches
 * françaises de Scryfall sont incomplètes sur l'aspect près d'une fois sur trois : un effet de
 * cadre absent (« showcase », « extendedart », « inverted »…), une bordure « black » au lieu de
 * « borderless », une illustration intégrale dite à tort. La carte française passait alors pour
 * une autre version que sa propre impression brillante, anglaise seule, et la galerie montrait
 * les deux ; ou bien elle passait pour la version courante, et une vraie variante était masquée.
 *
 * - Pris **en bloc** sur l'anglaise : l'illustration (racine et faces), le cadre, ses effets, la
 *   bordure, l'illustration intégrale, « sans texte » et les numéros allumés d'une attraction.
 *   « En bloc » : si l'anglaise n'a aucun effet de cadre, la carte n'en a aucun, quoi qu'en dise
 *   la française. Seule exception : une anglaise sans illustration connue (pas encore scannée)
 *   laisse celle de la française.
 * - La française garde son identifiant, sa langue, son nom, son texte et son type imprimés, et
 *   ses images ; pas encore scannée, elle prend les images de l'anglaise.
 * - L'artiste : celui de la française ; vide ou absent sur sa fiche, celui de l'anglaise.
 * - Le nom de collection absent de la française : celui de l'anglaise.
 * - La marque « dans les boosters » tient à l'emplacement de collection, pas à la langue : il
 *   suffit qu'une des deux impressions la porte. (Ce n'est pas elle qui a vidé les boosters de
 *   Star Trek et de The Hobbit : là, Scryfall ne marque aucune carte, en aucune langue, et c'est
 *   le repli du domaine, « aucune carte marquée dans l'extension : toutes comptent », qui les
 *   remplit. Voir `boosterMarkedSets`.)
 *
 * Une anglaise réversible (deux faces, rien à la racine) dont la française est une fiche ordinaire
 * (9 paires réelles relevées le 23 décembre 2026) : l'illustration et, s'il le faut, les images
 * données à la française sont celles de la première face de l'anglaise.
 *
 * Sans jumelle anglaise, la française garde ses propres champs.
 */
export function pickLocalized(
  english: ScryfallCard | undefined,
  frenchPrint: ScryfallCard | undefined,
): ScryfallCard | undefined {
  if (!frenchPrint) return english;
  if (!english) return frenchPrint;
  const englishArt = saysIllustration(english);
  const french: ScryfallCard = {
    ...frenchPrint,
    flavor_name: frenchPrint.flavor_name ?? english.flavor_name,
    booster: frenchPrint.booster || english.booster,
    artist: artistOf(frenchPrint) ?? english.artist,
    // L'aspect, en bloc : ce que dit la fiche anglaise, y compris quand elle ne dit rien.
    illustration_id: englishArt
      ? rootIllustration(english, frenchPrint)
      : frenchPrint.illustration_id,
    frame: english.frame,
    frame_effects: english.frame_effects,
    border_color: english.border_color,
    full_art: english.full_art,
    textless: english.textless,
    attraction_lights: english.attraction_lights,
    card_faces: frenchPrint.card_faces?.map((face, i) => ({
      ...face,
      illustration_id: english.card_faces?.[i]?.illustration_id ?? face.illustration_id,
    })),
  };
  if (!lacksImage(french)) return french;
  return {
    ...french,
    image_status: english.image_status,
    // Une anglaise réversible n'a d'images que sur ses faces : une française ordinaire, sans
    // faces, prend celles de la première.
    image_uris:
      english.image_uris ?? (french.card_faces ? undefined : english.card_faces?.[0]?.image_uris),
    card_faces: french.card_faces?.map((face, i) => ({
      ...face,
      image_uris: english.card_faces?.[i]?.image_uris,
    })),
  };
}
