import { z } from 'zod';

/**
 * Schémas zod des réponses Scryfall utilisées par l'appli.
 * Seuls les champs utiles sont décrits ; zod ignore les autres.
 * Référence : https://scryfall.com/docs/api
 */

/** Objet « error » renvoyé par Scryfall avec un code HTTP d'erreur. */
export const scryfallErrorSchema = z.object({
  object: z.literal('error'),
  status: z.number().int(),
  code: z.string(),
  details: z.string(),
});

/**
 * Objet « list » : une page de résultats, éventuellement suivie d'autres. `total_cards` est le
 * nombre de cartes de toute la recherche, que Scryfall donne sur chaque page d'une recherche de
 * cartes : il ne sert qu'à montrer l'avancement, et une valeur absente ou inattendue ne fait
 * pas refuser la page.
 */
export function scryfallListSchema<T extends z.ZodType>(item: T) {
  return z.object({
    object: z.literal('list'),
    data: z.array(item),
    has_more: z.boolean(),
    next_page: z.url().optional(),
    total_cards: z.number().int().nonnegative().optional().catch(undefined),
  });
}

/** Objet « set » : une extension. */
export const scryfallSetSchema = z.object({
  object: z.literal('set'),
  code: z.string().min(1),
  name: z.string().min(1),
  released_at: z.iso.date().optional(),
  set_type: z.string(),
  card_count: z.number().int().nonnegative(),
  digital: z.boolean(),
  icon_svg_uri: z.url(),
  parent_set_code: z.string().optional(),
});

export type ScryfallSet = z.infer<typeof scryfallSetSchema>;

export const scryfallSetListSchema = scryfallListSchema(scryfallSetSchema);

/** Couleurs de Scryfall. */
const colorSchema = z.enum(['W', 'U', 'B', 'R', 'G']);

/** Une adresse d'image : absente ou illisible, elle est ignorée sans faire refuser la carte. */
const imageUriSchema = z.url().optional().catch(undefined);

/**
 * Adresses des images d'une carte (seuls les formats utilisés par l'appli).
 *
 * Depuis le 14 octobre 2026, Scryfall sert des images WebP sous de nouvelles clés (`thumb`,
 * `grid`, `display`, `art`) à côté des anciennes images JPEG (`small`, `normal`, `large`,
 * `art_crop`). Après le 1er janvier 2027, `small`, `large` et `art_crop` ne sont plus
 * disponibles et `normal` est renommée `jpeg`. Toutes les clés sont donc facultatives : une carte est acceptée avec les nouvelles
 * clés, avec les anciennes, ou avec les deux. Le choix entre elles est fait dans `mappers.ts`.
 * Source : https://scryfall.com/blog/new-webp-images-jpeg-deprecations-237
 */
const imageUrisSchema = z.object({
  /** WebP, 146 × 204 : remplace `small`. */
  thumb: imageUriSchema,
  /** WebP, 488 × 680 : remplace `normal`. */
  grid: imageUriSchema,
  /** WebP, 672 × 936 : remplace `large`. */
  display: imageUriSchema,
  /** WebP, illustration seule : remplace `art_crop`. */
  art: imageUriSchema,
  /** JPEG, 488 × 680 : nouveau nom de `normal`, seul JPEG gardé par Scryfall. */
  jpeg: imageUriSchema,
  small: imageUriSchema,
  normal: imageUriSchema,
  large: imageUriSchema,
  art_crop: imageUriSchema,
});

/** Une face d'une carte à plusieurs faces (recto verso, partagée, aventure…). */
export const scryfallCardFaceSchema = z.object({
  /** Présent sur les faces d'une carte réversible, qui n'a pas d'`oracle_id` à la racine. */
  oracle_id: z.string().optional(),
  name: z.string(),
  printed_name: z.string().optional(),
  mana_cost: z.string().optional(),
  type_line: z.string().optional(),
  printed_type_line: z.string().optional(),
  oracle_text: z.string().optional(),
  printed_text: z.string().optional(),
  power: z.string().optional(),
  toughness: z.string().optional(),
  loyalty: z.string().optional(),
  defense: z.string().optional(),
  colors: z.array(colorSchema).optional(),
  illustration_id: z.string().optional(),
  image_uris: imageUrisSchema.optional(),
});

/** Objet « card » : une impression d'une carte. */
export const scryfallCardSchema = z.object({
  object: z.literal('card'),
  id: z.string(),
  oracle_id: z.string().optional(),
  lang: z.string(),
  set: z.string(),
  collector_number: z.string(),
  name: z.string(),
  printed_name: z.string().optional(),
  /** Nom de collection imprimé en gros sur certaines cartes (« Doc Ock… » sur une carte Lorthos). */
  flavor_name: z.string().optional(),
  mana_cost: z.string().optional(),
  cmc: z.number().optional(),
  colors: z.array(colorSchema).optional(),
  color_identity: z.array(colorSchema),
  type_line: z.string().optional(),
  printed_type_line: z.string().optional(),
  oracle_text: z.string().optional(),
  printed_text: z.string().optional(),
  power: z.string().optional(),
  toughness: z.string().optional(),
  loyalty: z.string().optional(),
  defense: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  rarity: z.enum(['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus']),
  booster: z.boolean(),
  artist: z.string().optional(),
  security_stamp: z.string().optional(),
  border_color: z.string().optional(),
  full_art: z.boolean().optional(),
  illustration_id: z.string().optional(),
  /*
   * Ce qui distingue les versions d'une même carte : cadre (« 2015 », « 1997 »…), effets du
   * cadre (« showcase », « extendedart »…), carte sans texte, numéros allumés d'une attraction.
   * Une valeur inattendue est ignorée (`catch`) : elle ne doit pas écarter la carte entière.
   */
  frame: z.string().optional().catch(undefined),
  frame_effects: z.array(z.string()).optional().catch(undefined),
  textless: z.boolean().optional().catch(undefined),
  attraction_lights: z.array(z.number()).optional().catch(undefined),
  layout: z.string(),
  /** « highres_scan », « lowres », « placeholder » ou « missing ». */
  image_status: z.string().optional(),
  image_uris: imageUrisSchema.optional(),
  card_faces: z.array(scryfallCardFaceSchema).optional(),
  /** Identifiant du dos imprimé de la carte ; absent d'une carte à deux faces. */
  card_back_id: z.string().optional(),
});

export type ScryfallCard = z.infer<typeof scryfallCardSchema>;
export type ScryfallCardFace = z.infer<typeof scryfallCardFaceSchema>;

/**
 * Page de résultats d'une recherche de cartes. Les cartes sont validées une par une
 * ensuite : une carte inattendue ne doit pas faire échouer toute l'extension.
 */
export const scryfallCardPageSchema = scryfallListSchema(z.unknown());

/** Objet « card_symbol » de `/symbology` : un symbole et son icône (parfois absente). */
export const scryfallSymbolSchema = z.object({
  object: z.literal('card_symbol'),
  symbol: z.string(),
  svg_uri: z.url().nullish(),
});

export const scryfallSymbolListSchema = scryfallListSchema(scryfallSymbolSchema);
