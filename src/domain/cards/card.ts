/**
 * Une carte, réduite aux champs utiles à l'appli (sous-ensemble d'une carte Scryfall).
 * Les champs « printed… » portent le texte imprimé dans la langue de la carte (français
 * quand l'impression existe) ; les autres sont le texte de référence (Oracle, en anglais).
 */

export type Color = 'W' | 'U' | 'B' | 'R' | 'G';

export const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic' | 'special' | 'bonus';

/**
 * Adresses des images d'une carte, par usage. Les noms des champs datent des images JPEG de
 * Scryfall (`small`, `normal`, `art_crop`) ; ils sont gardés pour que les cartes déjà en
 * cache restent lisibles. Depuis la 0.4.0-beta.2, ils portent les versions WebP (`thumb`,
 * `grid`, `display`, `art`), les seules que Scryfall sert après le 1er janvier 2027.
 */
export interface CardImages {
  /** Vignette de la carte entière (146 × 204) : galerie et listes. */
  small: string;
  /** Carte entière (488 × 680) : fiche. */
  normal: string;
  /**
   * La grande image (672 × 936), pour les plus grands crans de la galerie. Absente des cartes
   * gardées en cache avant le 22 décembre 2026 : on retombe alors sur `normal`.
   */
  large?: string | undefined;
  /** Illustration seule ; artiste et copyright sont alors affichés ailleurs dans l'écran. */
  artCrop?: string | undefined;
}

/** Une face d'une carte recto verso (ou d'une carte partagée, à double face…). */
export interface CardFace {
  name: string;
  printedName?: string | undefined;
  manaCost?: string | undefined;
  typeLine: string;
  printedTypeLine?: string | undefined;
  oracleText?: string | undefined;
  printedText?: string | undefined;
  power?: string | undefined;
  toughness?: string | undefined;
  loyalty?: string | undefined;
  defense?: string | undefined;
  images?: CardImages | undefined;
}

export interface Card {
  /** Identifiant Scryfall de cette impression. */
  id: string;
  oracleId?: string | undefined;
  /** Code de l'extension, en minuscules. */
  set: string;
  collectorNumber: string;
  /** Langue de l'impression retenue (« fr » ou « en »). */
  lang: string;
  /**
   * Identifiant de l'impression anglaise jumelle, quand la carte montrée est sa française : la
   * même carte au même emplacement de collection, que l'appli ne montre plus à part. Un lot ou
   * un deck qui tient encore cet identifiant (carte saisie avant que la française existe, ou
   * avant que « 177† » soit appariée à « 177 ») retrouve ainsi sa carte (voir
   * `replacedCardIds`). Absent d'une carte sans jumelle et des cartes gardées avant son ajout.
   */
  englishId?: string | undefined;
  /** Nom de référence, en anglais. */
  name: string;
  /** Nom imprimé dans la langue de la carte. */
  printedName?: string | undefined;
  /**
   * Nom de collection, imprimé en gros sur certaines cartes « réhabillées » (Universes
   * Beyond, feuilles bonus) : « Doc Ock, armé et dangereux » sur une carte Lorthos.
   * Le nom de jeu (celui des règles) reste `printedName` / `name`.
   */
  flavorName?: string | undefined;
  manaCost?: string | undefined;
  /** Valeur de mana (coût converti). */
  cmc: number;
  colors: Color[];
  colorIdentity: Color[];
  /** Ligne de type de référence, en anglais (utilisée par les filtres). */
  typeLine: string;
  printedTypeLine?: string | undefined;
  oracleText?: string | undefined;
  printedText?: string | undefined;
  power?: string | undefined;
  toughness?: string | undefined;
  loyalty?: string | undefined;
  defense?: string | undefined;
  /** Mots-clés de la carte, en anglais (« Flying », « Trample »…). */
  keywords: string[];
  rarity: Rarity;
  /** Vrai si la carte peut sortir d'un booster. */
  booster: boolean;
  artist?: string | undefined;
  /**
   * Marque de sécurité imprimée (« oval », « triangle »…). Le triangle signale une carte
   * Universes Beyond (Marvel, Star Trek…). Absente des cartes gardées avant la v0.4.
   */
  securityStamp?: string | undefined;
  /** Couleur de la bordure (« black », « borderless »…). */
  borderColor?: string | undefined;
  /** Vrai si l'illustration couvre toute la carte. */
  fullArt?: boolean | undefined;
  /**
   * Même œuvre pour plusieurs impressions (variantes, réimpressions) : l'illustration_id de
   * Scryfall. Absent des cartes gardées avant son ajout.
   */
  illustrationId?: string | undefined;
  /**
   * Cadre de la carte (« 2015 », « 1997 » pour l'ancien cadre, « future »…). Scryfall le donne
   * toujours : absent, la carte a été gardée avant son ajout (voir `versionKey`).
   */
  frame?: string | undefined;
  /** Effets du cadre (« showcase », « extendedart », « legendary »…), s'il en a. */
  frameEffects?: string[] | undefined;
  /** Vrai pour une carte imprimée sans son texte de règles. */
  textless?: boolean | undefined;
  /** Numéros allumés d'une attraction (Unfinity) : ils changent d'une variante à l'autre. */
  attractionLights?: number[] | undefined;
  /** Disposition Scryfall (« normal », « transform », « modal_dfc », « split »…). */
  layout: string;
  /** Images de la carte ; absentes pour une carte recto verso (images par face). */
  images?: CardImages | undefined;
  faces?: CardFace[] | undefined;
  /**
   * Adresse de l'image du dos de la carte (le dos imprimé de son extension), tirée de son
   * `card_back_id` Scryfall. Absente d'une carte à deux faces (son dos est sa seconde face) et
   * des cartes gardées avant son ajout : l'ouverture prend alors le dos d'une autre carte.
   */
  backImage?: string | undefined;
}

/**
 * Numéro de collection à afficher dans une extension : « 12 » pour une carte de
 * l'extension, « MAR 12 » pour une carte d'une extension bonus.
 */
export function collectorLabel(
  card: Pick<Card, 'set' | 'collectorNumber'>,
  mainSet: string,
): string {
  return card.set.toLowerCase() === mainSet.toLowerCase()
    ? card.collectorNumber
    : `${card.set.toUpperCase()} ${card.collectorNumber}`;
}

/** Ce qu'il faut d'une face pour la nommer, et pour savoir si sa fiche est traduite. */
type NamedFace = Pick<CardFace, 'name' | 'printedName' | 'oracleText' | 'printedText'>;

/** Ce qu'il faut d'une carte, ou d'une de ses faces, pour la nommer. */
type Named = Pick<Card, 'name' | 'printedName'> & {
  flavorName?: string | undefined;
  faces?: readonly NamedFace[] | undefined;
};

/**
 * Le nom imprimé de chaque face, s'il est fiable (sinon `undefined` : la face garde son nom de
 * référence). Deux formes de fiches françaises portent, sur une face, un nom imprimé qui n'en
 * est pas un (8 cartes à aventure d'une même extension le 23 décembre 2026) :
 *
 * - la fiche est à moitié traduite : la face a un texte de règles de référence et aucun texte
 *   imprimé, alors qu'une autre face de la carte en a un. Ce qu'elle porte comme nom est une
 *   ligne de mots-clés (« Vol, célérité ») ou le nom de l'autre face ;
 * - le nom imprimé de la face est le nom de référence d'une autre face de la carte.
 *
 * Une carte dont aucune face n'a de texte imprimé n'est pas « à moitié traduite » : son texte
 * n'a jamais été saisi (5 fiches d'un coffret de 2005), et le nom français de sa face avant est
 * le bon. Elle le garde.
 */
function facePrintedNames(faces: readonly NamedFace[]): (string | undefined)[] {
  const hasPrintedText = (face: NamedFace) => (face.printedText ?? '') !== '';
  return faces.map((face) => {
    const others = faces.filter((other) => other !== face);
    const leftUntranslated =
      (face.oracleText ?? '') !== '' && !hasPrintedText(face) && others.some(hasPrintedText);
    const namedAfterAnother =
      face.printedName !== face.name && others.some((other) => other.name === face.printedName);
    return leftUntranslated || namedAfterAnother ? undefined : face.printedName;
  });
}

/**
 * Le nom imprimé de la carte, dans sa langue : celui de la fiche, sinon celui que composent les
 * noms imprimés de ses faces (« Face avant // Face arrière », comme Scryfall écrit le nom de
 * référence).
 *
 * Les fiches françaises de Scryfall ne portent aucun nom imprimé à la racine d'une carte à
 * plusieurs faces (recto verso, aventure, partagée… : 755 fiches sur 755 dans les extensions
 * chargées le 23 décembre 2026) : il est sur chaque face. Sans cette règle, ces cartes étaient
 * titrées en anglais. Trois formes de fiches sont à part :
 *
 * - une face sans nom imprimé (la seconde moitié de 106 cartes à aventure ou « prepare », que
 *   Scryfall n'a pas traduite) garde son nom de référence, pour que le titre reste entier ;
 * - une face dont le nom imprimé n'est pas fiable aussi (voir `facePrintedNames`) ;
 * - 16 cartes partagées des extensions chargées portent le titre entier sur chacune de leurs
 *   moitiés (« Recto de test // Verso de test » deux fois) : il n'est écrit qu'une fois.
 *
 * Si aucune face n'a de nom imprimé fiable, la carte n'en a pas.
 */
export function printedNameOf(card: Named): string | undefined {
  if (card.printedName !== undefined) return card.printedName;
  const faces = card.faces ?? [];
  const printed = facePrintedNames(faces);
  const [first] = printed;
  if (printed.every((name) => name === undefined)) return undefined;
  if (first?.includes(' // ') === true && printed.every((name) => name === first)) return first;
  return faces.map((face, index) => printed[index] ?? face.name).join(' // ');
}

/**
 * Nom à afficher : le nom de collection s'il existe (celui que le joueur lit en gros
 * sur sa carte), sinon le nom imprimé (français, voir `printedNameOf`), sinon le nom de
 * référence. Vaut pour une carte comme pour une de ses faces.
 */
export function displayName(card: Named): string {
  return card.flavorName ?? printedNameOf(card) ?? card.name;
}

/** Nom de jeu (celui des règles), quand la carte affiche un nom de collection. */
export function gameName(card: Named): string | undefined {
  return card.flavorName === undefined ? undefined : (printedNameOf(card) ?? card.name);
}

/**
 * L'artiste d'une carte, s'il est connu. Un nom vide vaut absence : certaines fiches françaises
 * de Scryfall en portent un, et un crédit « Illustration : » sans nom n'en est pas un.
 */
export function artistOf(card: Pick<Card, 'artist'>): string | undefined {
  return card.artist === undefined || card.artist.trim() === '' ? undefined : card.artist;
}

/** Images de la face visible : celles de la carte, sinon celles de sa première face. */
export function frontImages(card: Card): CardImages | undefined {
  return card.images ?? card.faces?.[0]?.images;
}

/**
 * Ligne de type de la face avant (en anglais) : celle qui range une carte recto verso
 * (une carte « sort // terrain » se range avec les sorts).
 */
export function frontTypeLine(card: Pick<Card, 'typeLine' | 'faces'>): string {
  return card.faces?.[0]?.typeLine ?? card.typeLine.split(' // ')[0] ?? '';
}

/** Mises en page Scryfall des cartes qui ne se jouent pas dans un deck. */
const EXTRA_LAYOUTS = new Set(['token', 'double_faced_token', 'emblem', 'art_series']);

/**
 * Jeton, emblème ou carte d'illustration : une carte annexe, glissée dans les boosters, que
 * d'autres cartes créent ou rappellent. Elle ne compte pas parmi les 40 cartes d'un deck.
 */
export function isToken(card: Pick<Card, 'layout' | 'typeLine'>): boolean {
  return EXTRA_LAYOUTS.has(card.layout) || /\b(Token|Emblem)\b/.test(card.typeLine);
}
